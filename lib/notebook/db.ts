/**
 * IndexedDB access for the notebook. All reads and writes stay in this browser.
 * Each function runs in one transaction, so a write either lands completely or not at all.
 */
import { makeVersion, readRecord, readVersion, sameContent } from "./records";
import { RECORD_SCHEMA, type NotebookBlob, type NotebookRecord, type NotebookVersion } from "./types";

export const DB_NAME = "ii-notebook";

/**
 * Database upgrades, applied in order. Append a step to change the stores;
 * never edit or remove one that has shipped, because visitors may be on any version.
 */
const UPGRADES: ((db: IDBDatabase) => void)[] = [
  (db) => {
    db.createObjectStore("records", { keyPath: "id" });
    db.createObjectStore("versions", { keyPath: "id" }).createIndex("recordId", "recordId");
    db.createObjectStore("blobs", { keyPath: "id" }).createIndex("recordId", "recordId");
  },
];
export const DB_VERSION = UPGRADES.length;

const request = <T>(r: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
const finished = (tx: IDBTransaction) =>
  new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new DOMException("Transaction aborted", "AbortError"));
  });

type Store = "records" | "versions" | "blobs";
const write = (db: IDBDatabase, stores: Store[]) => db.transaction(stores, "readwrite", { durability: "strict" });

export function openNotebook(onClosed: () => void = () => {}, name = DB_NAME): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") return reject(new DOMException("IndexedDB is not available", "NotSupportedError"));
    const open = indexedDB.open(name, DB_VERSION);
    open.onupgradeneeded = (e) => {
      for (let v = e.oldVersion; v < UPGRADES.length; v++) UPGRADES[v](open.result);
    };
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      // A newer version of the site in another tab wants to upgrade: let it.
      db.onversionchange = () => {
        db.close();
        onClosed();
      };
      db.onclose = onClosed;
      resolve(db);
    };
  });
}

export async function loadRecords(db: IDBDatabase): Promise<{ records: NotebookRecord[]; newer: number }> {
  const raw = await request<unknown[]>(db.transaction("records").objectStore("records").getAll());
  const records: NotebookRecord[] = [];
  let newer = 0;
  for (const v of raw) {
    const r = readRecord(v);
    if (r.ok) records.push(r.record);
    else if (r.reason === "newer") newer++;
  }
  return { records, newer };
}

export async function loadRecord(db: IDBDatabase, id: string): Promise<NotebookRecord | null> {
  const r = readRecord(await request<unknown>(db.transaction("records").objectStore("records").get(id)));
  return r.ok ? r.record : null;
}

export async function loadVersions(db: IDBDatabase, recordId: string): Promise<NotebookVersion[]> {
  const raw = await request<unknown[]>(db.transaction("versions").objectStore("versions").index("recordId").getAll(recordId));
  return raw.map(readVersion).filter((v): v is NotebookVersion => !!v).sort((a, b) => b.createdAt - a.createdAt);
}

/**
 * Saves a record. `rec.rev` is the revision this tab last saw. If another tab
 * has written since, its text is kept as an automatic version before being replaced.
 */
export async function commitRecord(db: IDBDatabase, rec: NotebookRecord, conflictName = "auto:other-tab"): Promise<{ rev: number; conflict: boolean }> {
  const tx = write(db, ["records", "versions"]);
  const done = finished(tx);
  const store = tx.objectStore("records");
  const stored = await request<unknown>(store.get(rec.id));
  const cur = stored === undefined ? null : readRecord(stored);
  if (cur && !cur.ok && cur.reason === "newer") {
    tx.abort();
    await done.catch(() => {});
    throw new DOMException("This note was saved by a newer version of the site", "VersionError");
  }
  let conflict = false;
  let rev = rec.rev;
  if (cur?.ok) {
    const c = cur.record;
    if (c.rev > rec.rev && c.updatedAt === rec.updatedAt && sameContent(c, rec)) {
      await done;
      return { rev: c.rev, conflict: false }; // Already written, e.g. by the save that ran while the page was closing.
    }
    if (c.rev !== rec.rev && !sameContent(c, rec)) {
      tx.objectStore("versions").add(makeVersion(c, conflictName, "", "auto"));
      conflict = true;
    }
    rev = Math.max(c.rev, rec.rev);
  }
  rev++;
  store.put({ ...rec, schema: RECORD_SCHEMA, rev });
  await done;
  return { rev, conflict };
}

/** Versions are only ever added. `add` fails if the id exists, so a snapshot cannot be overwritten. */
export async function addVersion(db: IDBDatabase, v: NotebookVersion): Promise<void> {
  const tx = write(db, ["versions"]);
  tx.objectStore("versions").add(v);
  await finished(tx);
}

export async function addBlob(db: IDBDatabase, blob: NotebookBlob): Promise<void> {
  const tx = write(db, ["blobs"]);
  tx.objectStore("blobs").add(blob);
  await finished(tx);
}
export async function loadBlob(db: IDBDatabase, id: string): Promise<NotebookBlob | null> {
  return (await request<NotebookBlob | undefined>(db.transaction("blobs").objectStore("blobs").get(id))) ?? null;
}

/** Deletes an image unless a saved version of the design still shows it. */
export async function deleteBlobIfUnused(db: IDBDatabase, recordId: string, blobId: string): Promise<void> {
  const tx = write(db, ["versions", "blobs"]);
  const done = finished(tx);
  const versions = await request<unknown[]>(tx.objectStore("versions").index("recordId").getAll(recordId));
  if (!versions.some((v) => readVersion(v)?.content.attachments.some((a) => a.id === blobId))) tx.objectStore("blobs").delete(blobId);
  await done;
}

/** Permanently removes a record with its versions and images. */
export async function purgeRecord(db: IDBDatabase, id: string): Promise<void> {
  const tx = write(db, ["records", "versions", "blobs"]);
  const done = finished(tx);
  tx.objectStore("records").delete(id);
  for (const name of ["versions", "blobs"] as const) {
    const store = tx.objectStore(name);
    for (const key of await request(store.index("recordId").getAllKeys(id))) store.delete(key);
  }
  await done;
}

export interface Dump {
  records: unknown[];
  versions: unknown[];
  blobs: NotebookBlob[];
}
/** Everything as stored, including records this version of the site cannot read. */
export async function dumpAll(db: IDBDatabase): Promise<Dump> {
  const tx = db.transaction(["records", "versions", "blobs"]);
  const [records, versions, blobs] = await Promise.all([
    request<unknown[]>(tx.objectStore("records").getAll()),
    request<unknown[]>(tx.objectStore("versions").getAll()),
    request<NotebookBlob[]>(tx.objectStore("blobs").getAll()),
  ]);
  return { records, versions, blobs };
}

/** Writes a restore plan in a single transaction. */
export async function applyRestore(db: IDBDatabase, plan: { records: NotebookRecord[]; versions: NotebookVersion[]; blobs: NotebookBlob[] }): Promise<void> {
  const tx = write(db, ["records", "versions", "blobs"]);
  for (const r of plan.records) tx.objectStore("records").put(r);
  for (const v of plan.versions) tx.objectStore("versions").add(v);
  for (const b of plan.blobs) tx.objectStore("blobs").add(b);
  await finished(tx);
}
