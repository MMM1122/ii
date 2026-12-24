import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TOPICS } from "@/lib/content/curriculum";
import { designActivity } from "@/lib/notebook/activities";
import * as db from "@/lib/notebook/db";
import { createRecord, makeVersion } from "@/lib/notebook/records";
import { RECORD_SCHEMA } from "@/lib/notebook/types";
import { buildBackup, parseBackup } from "@/lib/progress/backup";

const activity = designActivity(TOPICS[0]);
const rec = (body: string, updatedAt: number, rev = 0) => ({ ...createRecord(activity, 1), body, updatedAt, rev });

let n = 0;
let conn: IDBDatabase;
beforeEach(async () => {
  conn = await db.openNotebook(() => {}, `test-${n++}`);
});

describe("notebook database", () => {
  it("saves and reads back a record", async () => {
    expect(await db.commitRecord(conn, rec("one", 2))).toEqual({ rev: 1, conflict: false });
    expect(await db.commitRecord(conn, rec("two", 3, 1))).toEqual({ rev: 2, conflict: false });
    expect((await db.loadRecord(conn, activity.id))?.body).toBe("two");
  });
  it("keeps the other tab's text when both edited the same note", async () => {
    await db.commitRecord(conn, rec("base", 2));
    await db.commitRecord(conn, rec("tab A", 3, 1));
    expect(await db.commitRecord(conn, rec("tab B", 4, 1))).toEqual({ rev: 3, conflict: true });
    expect((await db.loadRecord(conn, activity.id))?.body).toBe("tab B");
    expect((await db.loadVersions(conn, activity.id)).map((v) => v.content.body)).toEqual(["tab A"]);
  });
  it("treats a repeated save as already done", async () => {
    await db.commitRecord(conn, rec("same", 2));
    expect(await db.commitRecord(conn, rec("same", 2))).toEqual({ rev: 1, conflict: false });
    expect(await db.loadVersions(conn, activity.id)).toEqual([]);
  });
  it("refuses to overwrite a version", async () => {
    const v = makeVersion(rec("v1", 2), "First", "", "named");
    await db.addVersion(conn, v);
    await expect(db.addVersion(conn, { ...v, name: "Changed" })).rejects.toBeTruthy();
    expect((await db.loadVersions(conn, activity.id))[0].name).toBe("First");
  });
  it("never writes over a record from a newer version of the site", async () => {
    const tx = conn.transaction("records", "readwrite");
    tx.objectStore("records").put({ id: activity.id, schema: RECORD_SCHEMA + 1, future: true });
    await new Promise((r) => (tx.oncomplete = r));
    await expect(db.commitRecord(conn, rec("mine", 2))).rejects.toMatchObject({ name: "VersionError" });
    expect(await db.loadRecords(conn)).toEqual({ records: [], newer: 1 });
    expect((await db.dumpAll(conn)).records).toMatchObject([{ future: true }]);
  });
  it("deletes an image only when no version still shows it", async () => {
    const image = { id: "img", name: "a.png", mime: "image/png", size: 1 };
    await db.addBlob(conn, { id: "img", recordId: activity.id, mime: "image/png", data: new Blob(["x"]) });
    await db.addVersion(conn, makeVersion({ ...rec("", 1), attachments: [image] }, "v", "", "named"));
    await db.deleteBlobIfUnused(conn, activity.id, "img");
    expect(await db.loadBlob(conn, "img")).not.toBeNull();
    await db.purgeRecord(conn, activity.id);
    expect(await db.loadBlob(conn, "img")).toBeNull();
  });
});

describe("notebook store", () => {
  /** Loads the store as a fresh page would, over the same browser storage. */
  async function visit() {
    vi.resetModules();
    vi.stubGlobal("window", new EventTarget());
    vi.stubGlobal("document", Object.assign(new EventTarget(), { visibilityState: "visible" }));
    const mod = await import("@/store/notebook");
    await mod.useNotebook.getState().init();
    return { store: mod.useNotebook, key: mod.PENDING_KEY };
  }
  const memory = new Map<string, string>();
  vi.stubGlobal("BroadcastChannel", undefined);
  vi.stubGlobal("localStorage", { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => memory.set(k, v), removeItem: (k: string) => memory.delete(k) });
  const image = () => Object.assign(new Blob([new Uint8Array([1, 2, 250])], { type: "image/png" }), { name: "a.png" }) as unknown as File;

  it("autosaves, versions, restores and backs up across visits", async () => {
    const { store } = await visit();
    store.getState().edit(activity, { body: "first" });
    expect(store.getState().save[activity.id].state).toBe("pending");
    expect(await store.getState().flush()).toBe(true);
    await store.getState().snapshot(activity.id, "v1", "start");
    store.getState().edit(activity, { body: "second", fields: { math: "x" } });
    await store.getState().addImage(activity, image());

    const next = (await visit()).store;
    await store.getState().flush();
    const again = (await visit()).store;
    expect(next.getState().status).toBe("ready");
    expect(again.getState().records[activity.id]).toMatchObject({ body: "second", fields: { math: "x" } });
    await again.getState().loadVersions(activity.id);
    await again.getState().restoreVersion(again.getState().versions[activity.id][0]);
    expect(again.getState().records[activity.id]).toMatchObject({ body: "first", attachments: [] });
    expect(again.getState().versions[activity.id].map((v) => [v.name, v.content.body])).toEqual([["auto:before-restore", "second"], ["v1", "first"]]);

    const file = JSON.stringify(buildBackup(() => null, new Date(), await again.getState().backup()));
    await again.getState().purge(activity.id);
    expect(again.getState().records[activity.id]).toBeUndefined();
    const parsed = parseBackup(file);
    if (!parsed.ok || !parsed.notebook) throw new Error("backup did not parse");
    expect(await again.getState().restoreBackup(parsed.notebook)).toEqual({ added: 1, updated: 0, kept: 0 });
    await again.getState().loadVersions(activity.id);
    expect(again.getState().versions[activity.id]).toHaveLength(2);
    expect(new Uint8Array(await parsed.notebook.blobs[0].data.arrayBuffer())).toEqual(new Uint8Array([1, 2, 250]));
  });

  it("recovers text parked while the page was closing", async () => {
    const { store, key } = await visit();
    const cur = store.getState().records[activity.id];
    memory.set(key, JSON.stringify([{ ...cur, body: "typed at the last moment", updatedAt: cur.updatedAt + 5 }, { ...createRecord(designActivity(TOPICS[1]), 5), body: "new note" }]));
    const next = (await visit()).store.getState();
    expect(next.records[activity.id].body).toBe("typed at the last moment");
    expect(next.records[designActivity(TOPICS[1]).id].body).toBe("new note");
    expect(memory.has(key)).toBe(false);
  });

  it("files parked text as a version if the note moved on since", async () => {
    const { store, key } = await visit();
    const cur = store.getState().records[activity.id];
    memory.set(key, JSON.stringify([{ ...cur, body: "older text", updatedAt: cur.updatedAt - 1 }]));
    const next = (await visit()).store;
    expect(next.getState().records[activity.id].body).toBe("typed at the last moment");
    await next.getState().loadVersions(activity.id);
    expect(next.getState().versions[activity.id].some((v) => v.name === "auto:recovered" && v.content.body === "older text")).toBe(true);
  });

  it("rejects damaged and newer backups whole", () => {
    const wrap = (notebook: unknown) => JSON.stringify({ app: "the-invisible-internet", version: 1, exportedAt: "", data: {}, notebook });
    expect(parseBackup(wrap({ schema: 1, records: [{}], versions: [], blobs: [] }))).toEqual({ ok: false, error: "bad-notebook" });
    expect(parseBackup(wrap({ schema: RECORD_SCHEMA + 1, records: [], versions: [], blobs: [] }))).toEqual({ ok: false, error: "newer-notebook" });
    expect(parseBackup(wrap({ schema: 1, records: [], versions: [], blobs: [{ id: "x", recordId: "r", mime: "text/html", base64: "" }] }))).toEqual({ ok: false, error: "bad-notebook" });
  });
});
