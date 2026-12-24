/** Comparison of two versions of a design. */
import { FIELD_IDS, type FieldId, type RecordContent, type Sketch } from "./types";

export interface DiffLine {
  kind: "same" | "add" | "del";
  text: string;
}

/** Line diff based on the longest common subsequence. */
export function diffLines(a: string, b: string): DiffLine[] {
  const x = a ? a.split("\n") : [];
  const y = b ? b.split("\n") : [];
  let start = 0;
  while (start < x.length && start < y.length && x[start] === y[start]) start++;
  let end = 0;
  while (end < x.length - start && end < y.length - start && x[x.length - 1 - end] === y[y.length - 1 - end]) end++;
  const mx = x.slice(start, x.length - end);
  const my = y.slice(start, y.length - end);
  const mid: DiffLine[] = [];
  if (mx.length * my.length > 4_000_000) {
    // Too large to align: show it as replaced.
    mid.push(...mx.map((text): DiffLine => ({ kind: "del", text })), ...my.map((text): DiffLine => ({ kind: "add", text })));
  } else {
    const w = my.length + 1;
    const lcs = new Uint32Array((mx.length + 1) * w);
    for (let i = mx.length - 1; i >= 0; i--) for (let j = my.length - 1; j >= 0; j--) lcs[i * w + j] = mx[i] === my[j] ? lcs[(i + 1) * w + j + 1] + 1 : Math.max(lcs[(i + 1) * w + j], lcs[i * w + j + 1]);
    let i = 0;
    let j = 0;
    while (i < mx.length || j < my.length) {
      if (i < mx.length && j < my.length && mx[i] === my[j]) {
        mid.push({ kind: "same", text: mx[i++] });
        j++;
      } else if (i < mx.length && (j >= my.length || lcs[(i + 1) * w + j] >= lcs[i * w + j + 1])) mid.push({ kind: "del", text: mx[i++] });
      else mid.push({ kind: "add", text: my[j++] });
    }
  }
  const same = (text: string): DiffLine => ({ kind: "same", text });
  return [...x.slice(0, start).map(same), ...mid, ...x.slice(x.length - end).map(same)];
}

export interface SketchDiff {
  added: string[];
  removed: string[];
  renamed: { from: string; to: string }[];
  edgesAdded: string[];
  edgesRemoved: string[];
  strokesAdded: number;
  strokesRemoved: number;
  moved: number;
}

const edgeNames = (s: Sketch) => {
  const label = new Map(s.nodes.map((n) => [n.id, n.label || n.kind]));
  return new Map(s.edges.map((e) => [e.id, `${label.get(e.from)} ${e.directed ? "→" : "—"} ${label.get(e.to)}${e.label ? ` (${e.label})` : ""}`]));
};
/** What defines a connection, apart from the names of the nodes it joins. */
const edgeKey = (e: Sketch["edges"][number]) => JSON.stringify([e.from, e.to, e.directed, e.label]);

export function diffSketch(a: Sketch | null, b: Sketch | null): SketchDiff | null {
  const x = a ?? { nodes: [], edges: [], strokes: [] };
  const y = b ?? { nodes: [], edges: [], strokes: [] };
  const xn = new Map(x.nodes.map((n) => [n.id, n]));
  const yn = new Map(y.nodes.map((n) => [n.id, n]));
  const xe = new Map(x.edges.map((e) => [e.id, edgeKey(e)]));
  const ye = new Map(y.edges.map((e) => [e.id, edgeKey(e)]));
  const xNames = edgeNames(x);
  const yNames = edgeNames(y);
  const both = y.nodes.filter((n) => xn.has(n.id));
  const xs = new Set(x.strokes.map((s) => s.id));
  const ys = new Set(y.strokes.map((s) => s.id));
  const d: SketchDiff = {
    added: y.nodes.filter((n) => !xn.has(n.id)).map((n) => n.label || n.kind),
    removed: x.nodes.filter((n) => !yn.has(n.id)).map((n) => n.label || n.kind),
    renamed: both.filter((n) => xn.get(n.id)!.label !== n.label).map((n) => ({ from: xn.get(n.id)!.label, to: n.label })),
    edgesAdded: y.edges.filter((e) => xe.get(e.id) !== ye.get(e.id)).map((e) => yNames.get(e.id)!),
    edgesRemoved: x.edges.filter((e) => xe.get(e.id) !== ye.get(e.id)).map((e) => xNames.get(e.id)!),
    strokesAdded: y.strokes.filter((s) => !xs.has(s.id)).length,
    strokesRemoved: x.strokes.filter((s) => !ys.has(s.id)).length,
    moved: both.filter((n) => xn.get(n.id)!.x !== n.x || xn.get(n.id)!.y !== n.y).length,
  };
  const changed = d.added.length + d.removed.length + d.renamed.length + d.edgesAdded.length + d.edgesRemoved.length + d.strokesAdded + d.strokesRemoved + d.moved;
  return changed ? d : null;
}

export interface ContentDiff {
  texts: { field: "title" | "body" | FieldId; lines: DiffLine[] }[];
  sketch: SketchDiff | null;
  imagesAdded: string[];
  imagesRemoved: string[];
}
export function diffContent(a: RecordContent, b: RecordContent): ContentDiff {
  const texts: ContentDiff["texts"] = [];
  const compare = (field: ContentDiff["texts"][number]["field"], x = "", y = "") => {
    if (x !== y) texts.push({ field, lines: diffLines(x, y) });
  };
  compare("title", a.title, b.title);
  compare("body", a.body, b.body);
  for (const f of FIELD_IDS) compare(f, a.fields[f], b.fields[f]);
  return {
    texts,
    sketch: diffSketch(a.sketch, b.sketch),
    imagesAdded: b.attachments.filter((x) => !a.attachments.some((y) => y.id === x.id)).map((x) => x.name),
    imagesRemoved: a.attachments.filter((x) => !b.attachments.some((y) => y.id === x.id)).map((x) => x.name),
  };
}
export const diffIsEmpty = (d: ContentDiff) => !d.texts.length && !d.sketch && !d.imagesAdded.length && !d.imagesRemoved.length;
