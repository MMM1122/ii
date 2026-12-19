/**
 * Backup and restore of the site's local data. Everything lives in this
 * browser's localStorage; a backup is a plain JSON file the learner keeps.
 * Pure functions only, so they are unit-testable.
 */

/** localStorage keys written by the site's persisted stores. */
export const BACKUP_KEYS = ["ii-progress", "ii-research", "ii-playground", "ii-settings"] as const;
export type BackupKey = (typeof BACKUP_KEYS)[number];

export interface Backup {
  app: "the-invisible-internet";
  version: 1;
  exportedAt: string;
  data: Partial<Record<BackupKey, unknown>>;
}

export function buildBackup(read: (key: string) => string | null, now = new Date()): Backup {
  const data: Backup["data"] = {};
  for (const key of BACKUP_KEYS) {
    const raw = read(key);
    if (raw === null) continue;
    try {
      data[key] = JSON.parse(raw);
    } catch {
      // Skip a corrupted entry rather than failing the whole export.
    }
  }
  return { app: "the-invisible-internet", version: 1, exportedAt: now.toISOString(), data };
}

export type ParseResult = { ok: true; entries: [BackupKey, string][] } | { ok: false; error: string };

/** Validates a backup file and returns the localStorage entries to write. Unknown keys are ignored. */
export function parseBackup(text: string): ParseResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, error: "not-json" };
  }
  if (!parsed || typeof parsed !== "object") return { ok: false, error: "not-backup" };
  const b = parsed as Partial<Backup>;
  if (b.app !== "the-invisible-internet" || b.version !== 1 || !b.data || typeof b.data !== "object") return { ok: false, error: "not-backup" };
  const entries: [BackupKey, string][] = [];
  for (const key of BACKUP_KEYS) {
    const value = (b.data as Record<string, unknown>)[key];
    if (value === undefined) continue;
    // Each persisted store saves { state, version }; anything else is rejected.
    if (!value || typeof value !== "object" || !("state" in value) || typeof (value as { state: unknown }).state !== "object") {
      return { ok: false, error: `bad-entry:${key}` };
    }
    entries.push([key, JSON.stringify(value)]);
  }
  if (!entries.length) return { ok: false, error: "empty" };
  return { ok: true, entries };
}
