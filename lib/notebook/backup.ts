/** Notebook section of the site's backup file, and the rules for merging one back in. */
import { makeVersion, readRecord, readRun, readVersion, sameContent } from "./records";
import { RECORD_SCHEMA, type NotebookBlob, type NotebookRecord, type NotebookVersion } from "./types";
import type { Dump } from "./db";

export interface NotebookBackup {
  schema: number;
  records: unknown[];
  versions: unknown[];
  blobs: { id: string; recordId: string; mime: string; base64: string }[];
}

export const IMAGE_TYPES = ["image/png", "image/jpeg", "image/gif", "image/webp", "image/svg+xml"];

async function toBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

export async function buildNotebookBackup(dump: Dump): Promise<NotebookBackup> {
  return {
    schema: RECORD_SCHEMA,
    records: dump.records,
    versions: dump.versions,
    blobs: await Promise.all(dump.blobs.map(async (b) => ({ id: b.id, recordId: b.recordId, mime: b.mime, base64: await toBase64(b.data) }))),
  };
}

export interface ParsedNotebook {
  records: NotebookRecord[];
  versions: NotebookVersion[];
  blobs: NotebookBlob[];
}
export type ParseNotebookResult = { ok: true; notebook: ParsedNotebook } | { ok: false; error: "bad-notebook" | "newer-notebook" };

/** Validates the notebook section. Anything unreadable fails the whole restore, so nothing is lost silently. */
export function parseNotebookBackup(value: unknown): ParseNotebookResult {
  const v = value as Partial<NotebookBackup> | null;
  if (!v || typeof v !== "object" || !Array.isArray(v.records) || !Array.isArray(v.versions) || !Array.isArray(v.blobs)) return { ok: false, error: "bad-notebook" };
  if (typeof v.schema === "number" && v.schema > RECORD_SCHEMA) return { ok: false, error: "newer-notebook" };
  const records: NotebookRecord[] = [];
  for (const raw of v.records) {
    const r = readRecord(raw);
    if (!r.ok) return { ok: false, error: r.reason === "newer" ? "newer-notebook" : "bad-notebook" };
    records.push(r.record);
  }
  const versions = v.versions.map(readVersion);
  if (versions.some((x) => !x)) return { ok: false, error: "bad-notebook" };
  const blobs: NotebookBlob[] = [];
  for (const b of v.blobs) {
    if (!b || typeof b.id !== "string" || typeof b.recordId !== "string" || typeof b.base64 !== "string" || !IMAGE_TYPES.includes(b.mime)) return { ok: false, error: "bad-notebook" };
    try {
      const bytes = Uint8Array.from(atob(b.base64), (c) => c.charCodeAt(0));
      blobs.push({ id: b.id, recordId: b.recordId, mime: b.mime, data: new Blob([bytes], { type: b.mime }) });
    } catch {
      return { ok: false, error: "bad-notebook" };
    }
  }
  return { ok: true, notebook: { records, versions: versions as NotebookVersion[], blobs } };
}

export interface RestorePlan extends ParsedNotebook {
  added: number;
  updated: number;
  kept: number;
}

const unionBy = <T>(a: T[], b: T[], key: (x: T) => string) => [...a, ...b.filter((x) => !a.some((y) => key(y) === key(x)))];

/**
 * Merges a backup into the local notebook without ever discarding text:
 * the newer copy of a note wins and the other becomes an automatic version.
 */
export function planRestore(local: { records: NotebookRecord[]; versionIds: Set<string>; blobIds: Set<string> }, incoming: ParsedNotebook, now = Date.now()): RestorePlan {
  const plan: RestorePlan = { records: [], versions: [], blobs: [], added: 0, updated: 0, kept: 0 };
  const versionIds = new Set(local.versionIds);
  const addVersion = (v: NotebookVersion) => {
    if (versionIds.has(v.id)) return;
    versionIds.add(v.id);
    plan.versions.push(v);
  };
  const byId = new Map(local.records.map((r) => [r.id, r]));
  incoming.versions.forEach(addVersion);
  for (const inc of incoming.records) {
    const cur = byId.get(inc.id);
    if (!cur) {
      plan.records.push(inc);
      plan.added++;
      continue;
    }
    const newer = inc.updatedAt > cur.updatedAt;
    const base = newer ? inc : cur;
    const next: NotebookRecord = {
      ...base,
      tags: [...new Set([...cur.tags, ...inc.tags])],
      links: unionBy(cur.links, inc.links, (x) => x.to),
      runs: unionBy(cur.runs, inc.runs, (x) => x.id),
      bookmarked: cur.bookmarked || inc.bookmarked,
      createdAt: Math.min(cur.createdAt, inc.createdAt),
      // Restoring a backup brings a trashed note back.
      deletedAt: cur.deletedAt && inc.deletedAt ? base.deletedAt : null,
      rev: cur.rev,
    };
    if (!sameContent(cur, inc)) {
      if (newer) addVersion(makeVersion(cur, "auto:before-backup", "", "auto", now));
      // A fixed id keeps repeated restores of the same file from piling up copies.
      else addVersion(makeVersion(inc, "auto:from-backup", "", "auto", inc.updatedAt, `backup:${inc.id}:${inc.updatedAt}`));
    }
    if (JSON.stringify(next) === JSON.stringify(cur)) {
      plan.kept++;
      continue;
    }
    plan.records.push({ ...next, rev: cur.rev + 1 });
    if (newer || (cur.deletedAt && !next.deletedAt)) plan.updated++;
    else plan.kept++;
  }
  plan.blobs = incoming.blobs.filter((b) => !local.blobIds.has(b.id));
  return plan;
}

/* ---------- Research page data ---------- */

interface ResearchData {
  hypotheses: Record<string, string>;
  variables: Record<string, string>;
  entries: { id: string; track: string; title: string; body: string; createdAt: number; updatedAt: number }[];
  results: { id: string; source: string; label: string; at: number; params: Record<string, number | string | boolean>; metrics: Record<string, number | string> }[];
}
const strings = (v: unknown) => Object.fromEntries(Object.entries((v && typeof v === "object" ? v : {}) as object).filter(([, x]) => typeof x === "string")) as Record<string, string>;

/** Adds research entries, results and hypotheses from a backup. Local text wins unless the backup's entry is newer. */
export function mergeResearch(local: ResearchData, incoming: unknown): ResearchData {
  const inc = (incoming && typeof incoming === "object" ? incoming : {}) as Partial<Record<keyof ResearchData, unknown>>;
  const entries = (Array.isArray(inc.entries) ? inc.entries : []).filter(
    (e): e is ResearchData["entries"][number] => !!e && [e.id, e.track, e.title, e.body].every((x) => typeof x === "string") && [e.createdAt, e.updatedAt].every(Number.isFinite),
  );
  const byId = new Map(local.entries.map((e) => [e.id, e]));
  for (const e of entries) if (e.updatedAt > (byId.get(e.id)?.updatedAt ?? -Infinity)) byId.set(e.id, e);
  const results = (Array.isArray(inc.results) ? inc.results : []).map(readRun).filter((r) => !!r);
  return {
    hypotheses: { ...strings(inc.hypotheses), ...local.hypotheses },
    variables: { ...strings(inc.variables), ...local.variables },
    entries: [...byId.values()].sort((a, b) => b.createdAt - a.createdAt),
    results: unionBy(local.results, results, (r) => r.id).sort((a, b) => b.at - a.at),
  };
}
