import { describe, expect, it } from "vitest";
import { TOPICS } from "@/lib/content/curriculum";
import { QUESTIONS } from "@/lib/content/questions";
import { TRACKS } from "@/lib/content/research";
import { deriveItems, designActivity, LAB_ACTIVITY, noteHref, practiceActivity, recallActivity, researchActivity, runActivity } from "@/lib/notebook/activities";
import { mergeResearch, planRestore } from "@/lib/notebook/backup";
import { diffContent, diffIsEmpty, diffLines, diffSketch } from "@/lib/notebook/diff";
import { notebookToMarkdown, recordToMarkdown } from "@/lib/notebook/markdown";
import { createRecord, hasContent, isUsed, makeVersion, matches, migrate, parseTags, readRecord, safeHref, sameContent, searchText, wordCount } from "@/lib/notebook/records";
import { addTopology, edgeLine, freeSpot, nodeSize, removeItems, simplify, sketchBounds, sketchToMermaid } from "@/lib/notebook/sketch";
import { RECORD_SCHEMA, type NotebookRecord, type Sketch } from "@/lib/notebook/types";
import { playgroundScenarios } from "@/lib/content/topologies";

const tcp = TOPICS.find((x) => x.id === "tcp")!;
const note = (patch: Partial<NotebookRecord> = {}, now = 1000): NotebookRecord => ({ ...createRecord(designActivity(tcp), now), ...patch });
const sketch: Sketch = {
  nodes: [
    { id: "a", kind: "client", label: "Browser", x: 0, y: 0 },
    { id: "b", kind: "database", label: 'Main "DB"', x: 300, y: 0 },
  ],
  edges: [{ id: "e", from: "a", to: "b", directed: true, label: "query" }],
  strokes: [{ id: "s", points: [0, 100, 50, 120], color: "cyan" }],
};

describe("activities", () => {
  const all = [...TOPICS.flatMap((x) => [designActivity(x), recallActivity(x)]), ...TRACKS.flatMap((tr) => tr.questions.map((q) => researchActivity(tr, q))), ...QUESTIONS.map(practiceActivity), ...Object.values(LAB_ACTIVITY)];
  it("covers every design challenge and open question with a unique id", () => {
    expect(new Set(all.map((a) => a.id)).size).toBe(all.length);
    expect(all.filter((a) => a.module === "design").length).toBe(TOPICS.length);
    expect(all.some((a) => a.id === "design:distributed-systems")).toBe(true);
    expect(all.filter((a) => a.module === "open-question").length).toBe(9);
  });
  it("keeps a bilingual question and an internal link", () => {
    for (const a of all) {
      expect(a.question.en && a.question.zh && a.topic.en && a.topic.zh).toBeTruthy();
      expect(safeHref(a.href)).toBe(a.href);
    }
  });
  it("opens the note from its link", () => {
    expect(noteHref(designActivity(tcp))).toBe("/learn?topic=tcp&mode=design&notes=design%3Atcp");
    expect(noteHref(LAB_ACTIVITY.playground)).toBe("/playground?notes=lab%3Aplayground");
  });
  it("shows Research page data without the site's own suggestions", () => {
    const q = TRACKS[0].questions[0];
    const key = `${TRACKS[0].id}.${q.id}`;
    const run = { id: "r1", source: "loss-lab", label: "p=0.1", at: 5, params: { p: 0.1 }, metrics: { lost: 3 } };
    const items = deriveItems({ hypotheses: { [key]: "Mine", [`${TRACKS[0].id}.${TRACKS[0].questions[1].id}`]: TRACKS[0].questions[1].hypothesis.zh }, entries: [{ id: "x", track: "ai-sec", title: "T", body: "B", createdAt: 1, updatedAt: 2 }], results: [run] });
    expect(items.map((i) => i.activity.id)).toEqual([`open:${key}`, "research:x", "run:r1"]);
    expect(runActivity(run).href).toBe("/math-lab?lab=loss");
  });
});

describe("records", () => {
  it("counts a record as used only once something is in it", () => {
    expect(isUsed(note())).toBe(false);
    expect(hasContent(note({ fields: { math: "  " } }))).toBe(false);
    expect(isUsed(note({ bookmarked: true }))).toBe(true);
  });
  it("runs migrations in order and refuses gaps", () => {
    const steps = { 1: (r: Record<string, unknown>) => ({ ...r, b: 1 }), 2: (r: Record<string, unknown>) => ({ ...r, c: (r.b as number) + 1 }) };
    expect(migrate({ id: "x", schema: 1 }, steps, 3)).toEqual({ id: "x", schema: 3, b: 1, c: 2 });
    expect(() => migrate({ id: "x", schema: 1 }, {}, 2)).toThrow();
  });
  it("repairs malformed records and never drops a newer one silently", () => {
    const r = readRecord({ id: "n", module: "nope", body: 5, tags: ["a", 1], href: "javascript:alert(1)", sketch: { nodes: [{ id: "a" }], edges: [{ from: "a", to: "zz" }] } });
    expect(r.ok && r.record).toMatchObject({ module: "independent", body: "", tags: ["a"], href: "/notebook", sketch: { nodes: [{ id: "a", kind: "text" }], edges: [] } });
    expect(readRecord({ id: "n", schema: RECORD_SCHEMA + 1 })).toEqual({ ok: false, reason: "newer" });
    expect(safeHref("//evil.test")).toBe("/notebook");
  });
  it("parses tags and counts words in both languages", () => {
    expect(parseTags("#raft, quorum，raft , ")).toEqual(["raft", "quorum"]);
    expect(wordCount(note({ body: "don't retry twice 重试两次" }))).toBe(7);
  });
  it("searches content, sketch labels and both languages of the question", () => {
    const h = searchText(note({ body: "Exponential backoff", sketch, tags: ["raft"] }));
    expect(matches(h, "backoff RAFT")).toBe(true);
    expect(matches(h, "browser")).toBe(true);
    expect(matches(h, "握手")).toBe(true);
    expect(matches(h, "backoff missing")).toBe(false);
  });
});

describe("restoring a backup", () => {
  const local = (records: NotebookRecord[]) => ({ records, versionIds: new Set<string>(), blobIds: new Set<string>() });
  it("keeps the older text as a version when the backup is newer", () => {
    const plan = planRestore(local([note({ body: "local", updatedAt: 10, rev: 4, tags: ["l"] })]), { records: [note({ body: "backup", updatedAt: 20, tags: ["b"] })], versions: [], blobs: [] });
    expect(plan.records[0]).toMatchObject({ body: "backup", rev: 5, tags: ["l", "b"] });
    expect(plan.versions.map((v) => v.content.body)).toEqual(["local"]);
  });
  it("keeps newer local text and files the backup's copy once", () => {
    const mine = note({ body: "local", updatedAt: 30, rev: 4 });
    const file = { records: [note({ body: "backup", updatedAt: 20 })], versions: [], blobs: [] };
    const first = planRestore(local([mine]), file);
    expect(first.records).toEqual([]);
    expect(first.versions.map((v) => v.content.body)).toEqual(["backup"]);
    const again = planRestore({ ...local([mine]), versionIds: new Set(first.versions.map((v) => v.id)) }, file);
    expect(again.versions).toEqual([]);
  });
  it("brings a trashed note back", () => {
    const plan = planRestore(local([note({ body: "x", updatedAt: 30, deletedAt: 30 })]), { records: [note({ body: "x", updatedAt: 20 })], versions: [], blobs: [] });
    expect(plan.records[0].deletedAt).toBeNull();
    expect(plan.updated).toBe(1);
  });
  it("merges research data without dropping local entries", () => {
    const e = (id: string, body: string, updatedAt: number) => ({ id, track: "ai-sec", title: id, body, createdAt: 1, updatedAt });
    const out = mergeResearch({ hypotheses: { a: "mine" }, variables: {}, entries: [e("1", "new", 5), e("2", "only here", 1)], results: [] }, { hypotheses: { a: "theirs", b: "extra" }, entries: [e("1", "old", 2), e("3", "added", 1), { bad: true }], results: [{ id: "r", source: "s", label: "l", at: 1, params: {}, metrics: {} }] });
    expect(out.hypotheses).toEqual({ a: "mine", b: "extra" });
    expect(Object.fromEntries(out.entries.map((x) => [x.id, x.body]))).toEqual({ 1: "new", 2: "only here", 3: "added" });
    expect(out.results).toHaveLength(1);
  });
});

describe("comparing versions", () => {
  it("aligns unchanged lines", () => {
    expect(diffLines("a\nb\nc", "a\nx\nc\nd").map((d) => `${d.kind}:${d.text}`)).toEqual(["same:a", "del:b", "add:x", "same:c", "add:d"]);
  });
  it("describes sketch changes by name", () => {
    const next: Sketch = { ...sketch, nodes: [{ ...sketch.nodes[0], label: "Phone", x: 5 }, sketch.nodes[1], { id: "c", kind: "replica", label: "Copy", x: 0, y: 200 }], edges: [{ ...sketch.edges[0], directed: false }] };
    expect(diffSketch(sketch, next)).toMatchObject({ added: ["Copy"], renamed: [{ from: "Browser", to: "Phone" }], edgesRemoved: ['Browser → Main "DB" (query)'], edgesAdded: ['Phone — Main "DB" (query)'], moved: 1 });
    expect(diffSketch(sketch, structuredClone(sketch))).toBeNull();
  });
  it("snapshots a copy that later edits cannot change", () => {
    const r = note({ sketch: structuredClone(sketch) });
    const v = makeVersion(r, "v1", "", "named");
    r.sketch!.nodes[0].label = "changed";
    expect(v.content.sketch!.nodes[0].label).toBe("Browser");
    expect(sameContent(v.content, r)).toBe(false);
    expect(diffIsEmpty(diffContent(v.content, v.content))).toBe(true);
  });
});

describe("sketch geometry", () => {
  it("ends connections at the node borders", () => {
    const line = edgeLine(sketch.edges[0], new Map(sketch.nodes.map((n) => [n.id, n])), sketch.edges)!;
    expect(line.x1).toBeGreaterThanOrEqual(nodeSize(sketch.nodes[0]).w);
    expect(line.x2).toBeLessThanOrEqual(300);
  });
  it("simplifies strokes, bounds everything and removes attached connections", () => {
    expect(simplify([0, 0, 5, 0.1, 10, 0, 10, 10])).toEqual([0, 0, 10, 0, 10, 10]);
    const b = sketchBounds(sketch);
    expect(b.y + b.h).toBeGreaterThanOrEqual(120);
    expect(removeItems(sketch, new Set(["a"]))).toMatchObject({ nodes: [{ id: "b" }], edges: [] });
  });
  it("places new nodes clear of the others", () => {
    const size = nodeSize({ kind: "server", label: "Server" });
    expect(freeSpot([], size, { x: 0, y: 0 })).toEqual({ x: -size.w / 2, y: -21 });
    const p = freeSpot(sketch.nodes, size, { x: 50, y: 20 });
    for (const n of sketch.nodes) {
      const s = nodeSize(n);
      expect(p.x >= n.x + s.w || p.x + size.w <= n.x || p.y >= n.y + s.h || p.y + size.h <= n.y).toBe(true);
    }
  });
  it("copies a Playground network with fresh ids", () => {
    let n = 0;
    const topo = playgroundScenarios()[2].topology;
    const out = addTopology(sketch, topo, (p) => `${p}${n++}`);
    expect(out.nodes).toHaveLength(sketch.nodes.length + topo.nodes.length);
    expect(out.edges).toHaveLength(sketch.edges.length + topo.links.length);
    expect(new Set(out.nodes.map((x) => x.id)).size).toBe(out.nodes.length);
  });
});

describe("Markdown export", () => {
  it("includes provenance, sections, diagram and history", () => {
    const r = note({ title: "Mine", body: "Body", fields: { tradeoffs: "Cost vs latency" }, sketch, tags: ["two words"], createdAt: Date.UTC(2026, 0, 2), updatedAt: Date.UTC(2026, 0, 3) });
    const md = recordToMarkdown({ record: r, links: [{ name: "Other", note: "same idea" }], versions: [makeVersion(r, "auto:before-restore", "", "auto")] }, "en", "https://example.test");
    for (const s of ["# Mine", "> Why does the handshake", "https://example.test/learn?topic=tcp&mode=design", "2026-01-02", "#two-words", "## Trade-off analysis", "```mermaid", "- Other: same idea", "Before restoring an earlier version", "1 freehand stroke"]) expect(md).toContain(s);
    expect(recordToMarkdown({ record: r }, "zh")).toContain("权衡分析");
  });
  it("escapes labels in Mermaid and separates notes with a rule", () => {
    expect(sketchToMermaid(sketch)).toContain('n2[("Main &quot;DB&quot;")]');
    expect(notebookToMarkdown([{ record: note({ body: "a" }) }, { record: note({ body: "b" }) }], "en")).toMatch(/\n\n---\n\n## /);
  });
});
