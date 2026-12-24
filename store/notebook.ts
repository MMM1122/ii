"use client";
import { create } from "zustand";
import { buildNotebookBackup, IMAGE_TYPES, planRestore, type NotebookBackup, type ParsedNotebook } from "@/lib/notebook/backup";
import * as db from "@/lib/notebook/db";
import { createRecord, hasContent, isUsed, makeVersion, newId, readRecord, readVersion, sameContent } from "@/lib/notebook/records";
import type { Activity, NotebookRecord, NotebookVersion } from "@/lib/notebook/types";

/**
 * The notebook in memory, saved to IndexedDB.
 *
 * Edits update memory at once and are written after a short pause. When the page
 * is hidden or closed, unsaved records are first copied to localStorage, which is
 * synchronous, and replayed on the next visit if the database write did not finish.
 */
export type SaveState = { state: "pending" | "saving" | "saved" | "error"; at: number };
type Status = "loading" | "ready" | "unavailable" | "newer";
type Editable = Partial<Omit<NotebookRecord, keyof Activity | "schema" | "rev" | "createdAt" | "updatedAt">>;

interface NotebookState {
  status: Status;
  records: Record<string, NotebookRecord>;
  versions: Record<string, NotebookVersion[]>;
  save: Record<string, SaveState>;
  /** Records written by a newer version of the site. They are kept but cannot be shown here. */
  newerRecords: number;
  init: () => Promise<void>;
  /** Changes the note of an activity, creating it (from `seed`) on the first edit. */
  edit: (activity: Activity, change: Editable | ((r: NotebookRecord) => Editable), seed?: Editable) => void;
  flush: () => Promise<boolean>;
  loadVersions: (id: string) => Promise<void>;
  snapshot: (id: string, name: string, reason: string) => Promise<void>;
  restoreVersion: (v: NotebookVersion) => Promise<void>;
  addImage: (activity: Activity, file: File) => Promise<void>;
  removeImage: (id: string, blobId: string) => Promise<void>;
  purge: (id: string) => Promise<void>;
  backup: () => Promise<NotebookBackup>;
  restoreBackup: (incoming: ParsedNotebook) => Promise<{ added: number; updated: number; kept: number }>;
}

const SAVE_DELAY = 400;
const RETRY_DELAY = 5000;
export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
/** Unsaved records are parked here while the page is closing. */
export const PENDING_KEY = "ii-notebook-pending";

let handle: IDBDatabase | null = null;
let opening: Promise<IDBDatabase> | null = null;
let channel: BroadcastChannel | null = null;
let started: Promise<void> | null = null;
const dirty = new Set<string>();
const timers = new Map<string, ReturnType<typeof setTimeout>>();
const inflight = new Map<string, Promise<void>>();

function database(): Promise<IDBDatabase> {
  if (handle) return Promise.resolve(handle);
  opening ??= db
    .openNotebook(() => {
      handle = null;
    })
    .then((d) => (handle = d))
    .finally(() => (opening = null));
  return opening;
}

const announce = (msg: { id?: string }) => channel?.postMessage(msg);

function readPending(): NotebookRecord[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(PENDING_KEY) ?? "[]");
    return (Array.isArray(raw) ? raw : []).map(readRecord).flatMap((r) => (r.ok ? [r.record] : []));
  } catch {
    return [];
  }
}
function writePending(list: NotebookRecord[]) {
  try {
    if (list.length) localStorage.setItem(PENDING_KEY, JSON.stringify(list));
    else localStorage.removeItem(PENDING_KEY);
  } catch {
    // Storage is full or blocked. The IndexedDB write is still attempted.
  }
}
/** Drops a parked copy once the same or a later edit is safely in the database. */
function settlePending(id: string, updatedAt: number) {
  const list = readPending();
  const rest = list.filter((r) => r.id !== id || r.updatedAt > updatedAt);
  if (rest.length !== list.length) writePending(rest);
}

export const useNotebook = create<NotebookState>()((set, get) => {
  const setSave = (id: string, state: SaveState["state"]) => set((s) => ({ save: { ...s.save, [id]: { state, at: Date.now() } } }));

  const schedule = (id: string, delay: number) => {
    clearTimeout(timers.get(id));
    timers.set(id, setTimeout(() => void saveRecord(id), delay));
  };

  const saveRecord = async (id: string): Promise<void> => {
    clearTimeout(timers.get(id));
    timers.delete(id);
    const running = inflight.get(id);
    if (running) {
      await running;
      if (dirty.has(id)) await saveRecord(id);
      return;
    }
    const rec = get().records[id];
    if (!rec || !dirty.has(id)) return;
    dirty.delete(id);
    if (rec.rev === 0 && !isUsed(rec)) return; // Opened or cleared before anything was kept.
    setSave(id, "saving");
    const work = (async () => {
      try {
        const { rev, conflict } = await db.commitRecord(await database(), rec);
        // Keep anything typed while the write was running; only the revision changes.
        set((s) => (s.records[id] ? { records: { ...s.records, [id]: { ...s.records[id], rev } } } : s));
        settlePending(id, rec.updatedAt);
        setSave(id, dirty.has(id) ? "pending" : "saved");
        announce({ id });
        if (conflict) void get().loadVersions(id);
      } catch {
        dirty.add(id);
        setSave(id, "error");
        park();
        schedule(id, RETRY_DELAY);
      }
    })();
    inflight.set(id, work);
    await work;
    inflight.delete(id);
  };

  /** Copies every unsaved record to localStorage. */
  const park = () => {
    const ids = [...new Set([...dirty, ...inflight.keys()])];
    const mine = ids.map((id) => get().records[id]).filter((r) => r && (r.rev > 0 || isUsed(r)));
    if (mine.length) writePending([...readPending().filter((r) => !ids.includes(r.id)), ...mine]);
  };

  const replayPending = async (d: IDBDatabase) => {
    for (const rec of readPending()) {
      const cur = await db.loadRecord(d, rec.id);
      if (cur && cur.updatedAt > rec.updatedAt) {
        // The database moved on, so keep the parked text beside it instead of on top of it.
        const id = `recovered:${rec.id}:${rec.updatedAt}`;
        const known = (await db.loadVersions(d, rec.id)).some((v) => v.id === id || sameContent(v.content, rec));
        if (!known && !sameContent(cur, rec)) await db.addVersion(d, makeVersion(rec, "auto:recovered", "", "auto", rec.updatedAt, id));
      } else await db.commitRecord(d, rec, "auto:recovered");
      settlePending(rec.id, rec.updatedAt);
    }
  };

  const reload = async (id?: string) => {
    const d = await database();
    const busy = (x: string) => dirty.has(x) || inflight.has(x);
    if (id !== undefined) {
      const rec = await db.loadRecord(d, id);
      if (busy(id)) return;
      set((s) => {
        const records = { ...s.records };
        if (rec) records[id] = rec;
        else delete records[id];
        return { records };
      });
    } else {
      const { records } = await db.loadRecords(d);
      set((s) => ({ records: Object.fromEntries([...records.filter((r) => !busy(r.id)), ...Object.values(s.records).filter((r) => busy(r.id))].map((r) => [r.id, r])) }));
    }
    await Promise.all(Object.keys(get().versions).filter((x) => id === undefined || x === id).map((x) => get().loadVersions(x)));
  };

  const listen = () => {
    if (typeof BroadcastChannel !== "undefined") {
      channel = new BroadcastChannel("ii-notebook");
      channel.onmessage = (e: MessageEvent<{ id?: string }>) => void reload(e.data?.id).catch(() => {});
    }
    const leaving = () => {
      if (!dirty.size && !inflight.size) return;
      park();
      void get().flush();
    };
    document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && leaving());
    window.addEventListener("pagehide", leaving);
    window.addEventListener("beforeunload", (e) => {
      if (Object.entries(get().save).some(([id, s]) => s.state === "error" && dirty.has(id))) e.preventDefault();
    });
  };

  const requireRecord = (id: string) => {
    const r = get().records[id];
    if (!r) throw new Error(`Unknown note ${id}`);
    return r;
  };

  return {
    status: "loading",
    records: {},
    versions: {},
    save: {},
    newerRecords: 0,

    init: () =>
      (started ??= (async () => {
        listen();
        try {
          const d = await database();
          try {
            await replayPending(d);
          } catch {
            // Parked copies stay in localStorage and are retried on the next visit.
          }
          const { records, newer } = await db.loadRecords(d);
          set({ status: "ready", newerRecords: newer, records: Object.fromEntries(records.map((r) => [r.id, r])) });
        } catch (e) {
          set({ status: e instanceof DOMException && e.name === "VersionError" ? "newer" : "unavailable" });
        }
      })()),

    edit: (activity, change, seed) => {
      const cur = get().records[activity.id] ?? { ...createRecord(activity), ...seed };
      const patch = typeof change === "function" ? change(cur) : change;
      const next = { ...cur, ...patch, updatedAt: Math.max(Date.now(), cur.updatedAt + 1) };
      set((s) => ({ records: { ...s.records, [cur.id]: next } }));
      dirty.add(cur.id);
      setSave(cur.id, "pending");
      schedule(cur.id, SAVE_DELAY);
    },

    flush: async () => {
      await Promise.all([...new Set([...dirty, ...inflight.keys()])].map((id) => saveRecord(id)));
      return dirty.size === 0;
    },

    loadVersions: async (id) => {
      const list = await db.loadVersions(await database(), id);
      set((s) => ({ versions: { ...s.versions, [id]: list } }));
    },

    snapshot: async (id, name, reason) => {
      const v = makeVersion(requireRecord(id), name, reason, "named");
      await saveRecord(id);
      await db.addVersion(await database(), v);
      await get().loadVersions(id);
      announce({ id });
    },

    restoreVersion: async (v) => {
      const d = await database();
      const saved = await db.loadVersions(d, v.recordId);
      const cur = requireRecord(v.recordId);
      // Keep the current text first, unless an identical version already exists.
      if (hasContent(cur) && !saved.some((x) => sameContent(x.content, cur))) await db.addVersion(d, makeVersion(cur, "auto:before-restore", "", "auto"));
      get().edit(cur, structuredClone(v.content));
      await saveRecord(v.recordId);
      await get().loadVersions(v.recordId);
      announce({ id: v.recordId });
    },

    addImage: async (activity, file) => {
      if (!IMAGE_TYPES.includes(file.type)) throw new Error("type");
      if (file.size > MAX_IMAGE_BYTES) throw new Error("size");
      const id = newId("img");
      await db.addBlob(await database(), { id, recordId: activity.id, mime: file.type, data: new Blob([await file.arrayBuffer()], { type: file.type }) });
      get().edit(activity, (r) => ({ attachments: [...r.attachments, { id, name: file.name || "image", mime: file.type, size: file.size }] }));
    },

    removeImage: async (id, blobId) => {
      get().edit(requireRecord(id), (r) => ({ attachments: r.attachments.filter((a) => a.id !== blobId) }));
      await saveRecord(id);
      if (!dirty.has(id)) await db.deleteBlobIfUnused(await database(), id, blobId);
    },

    purge: async (id) => {
      clearTimeout(timers.get(id));
      dirty.delete(id);
      await inflight.get(id);
      await db.purgeRecord(await database(), id);
      settlePending(id, Infinity);
      set((s) => {
        const records = { ...s.records };
        const versions = { ...s.versions };
        const save = { ...s.save };
        delete records[id];
        delete versions[id];
        delete save[id];
        return { records, versions, save };
      });
      announce({ id });
    },

    backup: async () => {
      if (!(await get().flush())) throw new Error("unsaved");
      return buildNotebookBackup(await db.dumpAll(await database()));
    },

    restoreBackup: async (incoming) => {
      if (!(await get().flush())) throw new Error("unsaved");
      const d = await database();
      const [{ records }, dump] = await Promise.all([db.loadRecords(d), db.dumpAll(d)]);
      // Never write over a note that only a newer version of the site can read.
      const readable = new Set(records.map((r) => r.id));
      const locked = new Set(dump.records.map((r) => (r as { id: string }).id).filter((id) => !readable.has(id)));
      const plan = planRestore(
        { records, versionIds: new Set(dump.versions.map((v) => readVersion(v)?.id ?? "")), blobIds: new Set(dump.blobs.map((b) => b.id)) },
        { ...incoming, records: incoming.records.filter((r) => !locked.has(r.id)) },
      );
      await db.applyRestore(d, plan);
      await reload();
      announce({});
      return { added: plan.added, updated: plan.updated, kept: plan.kept };
    },
  };
});

/** An image of a note, or null if it is missing. */
export async function loadImage(id: string): Promise<Blob | null> {
  const data: unknown = (await db.loadBlob(await database(), id))?.data;
  return data instanceof Blob ? data : null;
}
