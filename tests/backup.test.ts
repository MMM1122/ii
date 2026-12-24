import { describe, expect, it } from "vitest";
import { buildBackup, parseBackup } from "@/lib/progress/backup";

const store: Record<string, string> = {
  "ii-progress": JSON.stringify({ state: { topics: { tcp: "mastered" } }, version: 1 }),
  "ii-settings": JSON.stringify({ state: { theme: "light", lang: "zh" }, version: 0 }),
  "ii-research": "{broken",
  "other-app": JSON.stringify({ secret: true }),
};

describe("progress backup", () => {
  it("exports only the site's keys and skips corrupted entries", () => {
    const b = buildBackup((k) => store[k] ?? null, new Date("2026-12-19T00:00:00Z"));
    expect(Object.keys(b.data).sort()).toEqual(["ii-progress", "ii-settings"]);
    expect(b.exportedAt).toBe("2026-12-19T00:00:00.000Z");
  });
  it("round-trips through parseBackup", () => {
    const b = buildBackup((k) => store[k] ?? null);
    const r = parseBackup(JSON.stringify(b));
    expect(r.ok).toBe(true);
    if (r.ok) expect(Object.fromEntries(r.entries)["ii-progress"]).toBe(store["ii-progress"]);
  });
  it("rejects files that are not backups", () => {
    expect(parseBackup("nope")).toEqual({ ok: false, error: "not-json" });
    expect(parseBackup(JSON.stringify({ hello: 1 }))).toEqual({ ok: false, error: "not-backup" });
    expect(parseBackup(JSON.stringify({ app: "the-invisible-internet", version: 1, data: { "ii-progress": 5 } }))).toEqual({ ok: false, error: "bad-entry:ii-progress" });
    expect(parseBackup(JSON.stringify({ app: "the-invisible-internet", version: 1, data: { "evil-key": { state: {} } } }))).toEqual({ ok: false, error: "empty" });
  });
});
