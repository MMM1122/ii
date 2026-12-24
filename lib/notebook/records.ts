/** Pure helpers for notebook records: creation, migration, comparison and search. */
import { l, type L } from "../i18n/plain";
import {
  FIELD_IDS,
  RECORD_SCHEMA,
  sketchIsEmpty,
  type Activity,
  type Attachment,
  type FieldId,
  type NotebookRecord,
  type NotebookVersion,
  type RecordContent,
  type RecordLink,
  type SimRun,
  type Sketch,
  type SketchColor,
  type SketchNodeKind,
  type SourceModule,
} from "./types";

/** Random id that works on insecure origins too, where crypto.randomUUID is missing. */
export function newId(prefix: string): string {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return `${prefix}:${[...bytes].map((b) => b.toString(16).padStart(2, "0")).join("")}`;
}

export function createRecord(activity: Activity, now = Date.now()): NotebookRecord {
  const { id, module, topicId, topic, question, href } = activity;
  return {
    id, module, topicId, topic, question, href,
    schema: RECORD_SCHEMA,
    title: "", body: "", fields: {}, sketch: null, attachments: [],
    tags: [], bookmarked: false, links: [], runs: [],
    createdAt: now, updatedAt: now, deletedAt: null, rev: 0,
  };
}

export function independentActivity(): Activity {
  return { id: newId("note"), module: "independent", topicId: null, topic: l("Independent note", "独立笔记"), question: l("", ""), href: "/notebook" };
}

/* ---------- Content ---------- */

export function contentOf(r: RecordContent): RecordContent {
  return structuredClone({ title: r.title, body: r.body, fields: r.fields, sketch: r.sketch, attachments: r.attachments });
}

const canonical = (c: RecordContent) =>
  JSON.stringify([
    c.title,
    c.body,
    FIELD_IDS.map((f) => c.fields[f] ?? ""),
    sketchIsEmpty(c.sketch) ? null : [
      c.sketch!.nodes.map((n) => [n.id, n.kind, n.label, n.x, n.y]),
      c.sketch!.edges.map((e) => [e.id, e.from, e.to, e.directed, e.label]),
      c.sketch!.strokes.map((s) => [s.id, s.color, s.points]),
    ],
    c.attachments.map((a) => a.id),
  ]);
export const sameContent = (a: RecordContent, b: RecordContent) => canonical(a) === canonical(b);

export function hasContent(c: RecordContent): boolean {
  return !!c.title.trim() || !!c.body.trim() || Object.values(c.fields).some((v) => v?.trim()) || !sketchIsEmpty(c.sketch) || c.attachments.length > 0;
}
/** True when the learner has put anything at all into the record. */
export const isUsed = (r: NotebookRecord) => hasContent(r) || r.tags.length > 0 || r.bookmarked || r.links.length > 0 || r.runs.length > 0;

export function makeVersion(r: NotebookRecord, name: string, reason: string, kind: NotebookVersion["kind"], now = Date.now(), id = newId("ver")): NotebookVersion {
  return { id, recordId: r.id, name, reason, createdAt: now, kind, content: contentOf(r) };
}

export function parseTags(text: string): string[] {
  return [...new Set(text.split(/[,，\n]/).map((x) => x.trim().replace(/^#+/, "").trim()).filter(Boolean).map((x) => x.slice(0, 40)))];
}

/** Word count that treats each CJK character as one word. */
export function wordCount(r: RecordContent): number {
  const text = [r.title, r.body, ...Object.values(r.fields)].join(" ");
  const cjk = text.match(/[\u3400-\u9fff\uf900-\ufaff]/g)?.length ?? 0;
  const words = text.replace(/[\u3400-\u9fff\uf900-\ufaff]/g, " ").match(/[\p{L}\p{N}]+(?:['’.-][\p{L}\p{N}]+)*/gu)?.length ?? 0;
  return cjk + words;
}

/* ---------- Migration and validation ---------- */

type Raw = Record<string, unknown>;
/**
 * RECORD_MIGRATIONS[n] turns a record of schema n into schema n + 1. Records are
 * migrated when they are read and when a backup is restored, never dropped.
 */
export const RECORD_MIGRATIONS: Record<number, (r: Raw) => Raw> = {};

export function migrate(raw: Raw, steps = RECORD_MIGRATIONS, target = RECORD_SCHEMA): Raw {
  let r = raw;
  for (let v = Number(raw.schema) || 1; v < target; v++) {
    const step = steps[v];
    if (!step) throw new Error(`No migration from record schema ${v}`);
    r = { ...step(r), schema: v + 1 };
  }
  return r;
}

const obj = (v: unknown): Raw | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Raw) : null);
const str = (v: unknown, fallback = "") => (typeof v === "string" ? v : fallback);
const num = (v: unknown, fallback = 0) => (typeof v === "number" && Number.isFinite(v) ? v : fallback);
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const text = (v: unknown): L => {
  const o = obj(v);
  return o ? l(str(o.en), str(o.zh, str(o.en))) : l(str(v), str(v));
};

const MODULES: SourceModule[] = ["open-question", "design", "simulation", "math", "security", "research", "practice", "independent"];
const KINDS: SketchNodeKind[] = ["client", "server", "database", "replica", "router", "switch", "firewall", "dns", "text"];
const COLORS: SketchColor[] = ["fg", "cyan", "teal", "violet", "amber", "red"];

function readSketch(v: unknown): Sketch | null {
  const s = obj(v);
  if (!s) return null;
  const nodes = arr(s.nodes).map(obj).filter((n): n is Raw => !!n && !!str(n.id)).map((n) => ({
    id: str(n.id), kind: KINDS.includes(n.kind as SketchNodeKind) ? (n.kind as SketchNodeKind) : ("text" as const), label: str(n.label), x: num(n.x), y: num(n.y),
  }));
  const ids = new Set(nodes.map((n) => n.id));
  const edges = arr(s.edges).map(obj).filter((e): e is Raw => !!e && ids.has(str(e.from)) && ids.has(str(e.to))).map((e) => ({
    id: str(e.id) || newId("e"), from: str(e.from), to: str(e.to), directed: e.directed !== false, label: str(e.label),
  }));
  const strokes = arr(s.strokes).map(obj).filter((x): x is Raw => !!x).map((x) => ({
    id: str(x.id) || newId("s"), points: arr(x.points).map((p) => num(p)), color: COLORS.includes(x.color as SketchColor) ? (x.color as SketchColor) : ("fg" as const),
  }));
  return { nodes, edges, strokes };
}

function readAttachments(v: unknown): Attachment[] {
  return arr(v).map(obj).filter((a): a is Raw => !!a && !!str(a.id)).map((a) => ({ id: str(a.id), name: str(a.name, "image"), mime: str(a.mime), size: num(a.size) }));
}

export function readContent(v: unknown): RecordContent {
  const c = obj(v) ?? {};
  const f = obj(c.fields) ?? {};
  const fields: Partial<Record<FieldId, string>> = {};
  for (const id of FIELD_IDS) if (typeof f[id] === "string") fields[id] = f[id] as string;
  return { title: str(c.title), body: str(c.body), fields, sketch: readSketch(c.sketch), attachments: readAttachments(c.attachments) };
}

function primitives<T>(v: unknown, ok: (x: unknown) => boolean): Record<string, T> {
  return Object.fromEntries(Object.entries(obj(v) ?? {}).filter(([, x]) => ok(x))) as Record<string, T>;
}
export function readRun(v: unknown): SimRun | null {
  const r = obj(v);
  if (!r || !str(r.id)) return null;
  return {
    id: str(r.id), source: str(r.source), label: str(r.label), at: num(r.at),
    params: primitives(r.params, (x) => ["string", "number", "boolean"].includes(typeof x)),
    metrics: primitives(r.metrics, (x) => ["string", "number"].includes(typeof x)),
  };
}

/** Only same-site paths are kept, so a crafted backup cannot plant an external or script link. */
export const safeHref = (v: unknown) => (typeof v === "string" && /^\/(?![/\\])/.test(v) ? v : "/notebook");

export type ReadResult = { ok: true; record: NotebookRecord } | { ok: false; reason: "invalid" | "newer" };

/** Reads a stored or imported record: migrates it, then coerces every field to a known shape. */
export function readRecord(v: unknown): ReadResult {
  let r = obj(v);
  if (!r || !str(r.id)) return { ok: false, reason: "invalid" };
  if (num(r.schema, 1) > RECORD_SCHEMA) return { ok: false, reason: "newer" };
  r = migrate(r);
  const createdAt = num(r.createdAt, 0);
  return {
    ok: true,
    record: {
      id: str(r.id),
      schema: RECORD_SCHEMA,
      module: MODULES.includes(r.module as SourceModule) ? (r.module as SourceModule) : "independent",
      topicId: typeof r.topicId === "string" ? r.topicId : null,
      topic: text(r.topic),
      question: text(r.question),
      href: safeHref(r.href),
      ...readContent(r),
      tags: arr(r.tags).filter((x): x is string => typeof x === "string"),
      bookmarked: r.bookmarked === true,
      links: arr(r.links).map(obj).filter((x): x is Raw => !!x && !!str(x.to)).map((x): RecordLink => ({ to: str(x.to), note: str(x.note) })),
      runs: arr(r.runs).map(readRun).filter((x): x is SimRun => !!x),
      createdAt,
      updatedAt: num(r.updatedAt, createdAt),
      deletedAt: typeof r.deletedAt === "number" ? r.deletedAt : null,
      rev: num(r.rev),
    },
  };
}

export function readVersion(v: unknown): NotebookVersion | null {
  const r = obj(v);
  if (!r || !str(r.id) || !str(r.recordId)) return null;
  return { id: str(r.id), recordId: str(r.recordId), name: str(r.name), reason: str(r.reason), createdAt: num(r.createdAt), kind: r.kind === "auto" ? "auto" : "named", content: readContent(r.content) };
}

/* ---------- Search ---------- */

export function searchText(r: NotebookRecord, extra = ""): string {
  return [
    r.title, r.body, ...Object.values(r.fields), ...r.tags, ...r.links.map((x) => x.note),
    r.topic.en, r.topic.zh, r.question.en, r.question.zh,
    ...(r.sketch?.nodes.map((n) => n.label) ?? []), ...(r.sketch?.edges.map((e) => e.label) ?? []),
    ...r.attachments.map((a) => a.name),
    ...r.runs.flatMap((x) => [x.label, x.source, ...Object.keys(x.params), ...Object.keys(x.metrics)]),
    extra,
  ].join("\n").toLowerCase();
}
/** Every word of the query must appear somewhere. */
export function matches(haystack: string, query: string): boolean {
  return query.toLowerCase().split(/\s+/).filter(Boolean).every((w) => haystack.includes(w));
}
