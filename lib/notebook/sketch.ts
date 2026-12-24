/** Geometry and conversions for architecture sketches. No DOM access. */
import type { Topology } from "../engine/graph";
import type { Sketch, SketchEdge, SketchNode, SketchStroke } from "./types";

const LINE = 16;
/** Approximate width of 12px text; CJK characters are about twice as wide as Latin ones. */
export function textWidth(s: string): number {
  let w = 0;
  for (const ch of s) w += /[\u2e80-\uffef]/.test(ch) ? 12 : 6.9;
  return w;
}

/** Size used by both the live canvas and the exported image, so they always match. */
export function nodeSize(n: Pick<SketchNode, "kind" | "label">): { w: number; h: number } {
  if (n.kind === "text") {
    const lines = n.label.split("\n");
    return { w: Math.ceil(Math.max(40, ...lines.map(textWidth)) + 16), h: lines.length * LINE + 12 };
  }
  return { w: Math.ceil(Math.min(260, Math.max(96, textWidth(n.label) + 50))), h: 42 };
}

/** Shortens a label to fit its box in the exported image. */
export function fitLabel(label: string, width: number): string {
  if (textWidth(label) <= width) return label;
  let out = "";
  for (const ch of label) {
    if (textWidth(out + ch + "…") > width) break;
    out += ch;
  }
  return out + "…";
}

const center = (n: SketchNode) => {
  const { w, h } = nodeSize(n);
  return { x: n.x + w / 2, y: n.y + h / 2, w, h };
};
type Box = ReturnType<typeof center>;

/** Point where the ray from a box's center toward `to` leaves the box, plus a small gap. */
function border(b: Box, to: { x: number; y: number }, gap: number) {
  const dx = to.x - b.x;
  const dy = to.y - b.y;
  const len = Math.hypot(dx, dy);
  if (len === 0) return { x: b.x, y: b.y };
  const k = Math.min(dx ? b.w / 2 / Math.abs(dx) : Infinity, dy ? b.h / 2 / Math.abs(dy) : Infinity);
  const t = Math.min(0.5, k + gap / len);
  return { x: b.x + dx * t, y: b.y + dy * t };
}

export interface EdgeLine {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  mx: number;
  my: number;
}
const round = (n: number) => Math.round(n * 10) / 10;

/** Straight line between two nodes. Opposite edges of the same pair are drawn side by side. */
export function edgeLine(edge: SketchEdge, nodes: Map<string, SketchNode>, edges: SketchEdge[]): EdgeLine | null {
  const from = nodes.get(edge.from);
  const to = nodes.get(edge.to);
  if (!from || !to) return null;
  const a = center(from);
  const b = center(to);
  const siblings = edges.filter((e) => (e.from === edge.from && e.to === edge.to) || (e.from === edge.to && e.to === edge.from));
  const i = siblings.findIndex((e) => e.id === edge.id);
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const flip = edge.from < edge.to ? 1 : -1;
  const offset = (i - (siblings.length - 1) / 2) * 14 * flip;
  const ox = (-(b.y - a.y) / len) * offset;
  const oy = ((b.x - a.x) / len) * offset;
  const p = border(a, b, 3);
  const q = border(b, a, 3);
  return { x1: round(p.x + ox), y1: round(p.y + oy), x2: round(q.x + ox), y2: round(q.y + oy), mx: round((p.x + q.x) / 2 + ox), my: round((p.y + q.y) / 2 + oy) };
}

export function strokePath(points: number[]): string {
  if (points.length < 2) return "";
  if (points.length === 2) return `M${points[0]},${points[1]} l0.1,0`;
  let d = `M${points[0]},${points[1]}`;
  for (let i = 2; i < points.length; i += 2) d += ` L${points[i]},${points[i + 1]}`;
  return d;
}

/** Ramer–Douglas–Peucker: drops points that sit within `tolerance` of the line, to keep saved strokes small. */
export function simplify(points: number[], tolerance = 0.8): number[] {
  const n = points.length / 2;
  if (n < 3) return points.map(round);
  const keep = new Set([0, n - 1]);
  const stack: [number, number][] = [[0, n - 1]];
  while (stack.length) {
    const [s, e] = stack.pop()!;
    const [ax, ay, bx, by] = [points[s * 2], points[s * 2 + 1], points[e * 2], points[e * 2 + 1]];
    const len = Math.hypot(bx - ax, by - ay);
    let far = -1;
    let max = tolerance;
    for (let i = s + 1; i < e; i++) {
      const [px, py] = [points[i * 2], points[i * 2 + 1]];
      const d = len ? Math.abs((bx - ax) * (ay - py) - (ax - px) * (by - ay)) / len : Math.hypot(px - ax, py - ay);
      if (d > max) {
        max = d;
        far = i;
      }
    }
    if (far > 0) {
      keep.add(far);
      stack.push([s, far], [far, e]);
    }
  }
  return [...keep].sort((a, b) => a - b).flatMap((i) => [round(points[i * 2]), round(points[i * 2 + 1])]);
}

export function sketchBounds(s: Sketch, pad = 24): { x: number; y: number; w: number; h: number } {
  const xs: number[] = [];
  const ys: number[] = [];
  for (const n of s.nodes) {
    const { w, h } = nodeSize(n);
    xs.push(n.x, n.x + w);
    ys.push(n.y, n.y + h);
  }
  for (const st of s.strokes) st.points.forEach((p, i) => (i % 2 ? ys : xs).push(p));
  if (!xs.length) return { x: 0, y: 0, w: 320, h: 180 };
  const min = (a: number[]) => a.reduce((m, v) => Math.min(m, v), Infinity);
  const max = (a: number[]) => a.reduce((m, v) => Math.max(m, v), -Infinity);
  const x = Math.floor(min(xs) - pad);
  const y = Math.floor(min(ys) - pad);
  return { x, y, w: Math.ceil(max(xs) + pad - x), h: Math.ceil(max(ys) + pad - y) };
}

/** The clear position closest to `center` for a new node, so it never lands on top of another. */
export function freeSpot(nodes: SketchNode[], size: { w: number; h: number }, center: { x: number; y: number }, gap = 56): { x: number; y: number } {
  const boxes = nodes.map((n) => ({ x: n.x, y: n.y, ...nodeSize(n) }));
  const at = (dx: number, dy: number) => ({ x: Math.round(center.x - size.w / 2 + dx), y: Math.round(center.y - size.h / 2 + dy) });
  const clear = (p: { x: number; y: number }) => boxes.every((b) => p.x + size.w + gap <= b.x || b.x + b.w + gap <= p.x || p.y + size.h + gap <= b.y || b.y + b.h + gap <= p.y);
  for (let ring = 0; ring <= 20; ring++) {
    const steps = ring === 0 ? 1 : ring * 8;
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const p = at(Math.cos(a) * ring * 60, Math.sin(a) * ring * 45);
      if (clear(p)) return p;
    }
  }
  return at(0, 0);
}

/** Copies a Playground topology into a sketch, next to whatever is already drawn. */
export function addTopology(s: Sketch, topology: Topology, id: (prefix: string) => string): Sketch {
  const top = s.nodes.length || s.strokes.length ? sketchBounds(s, 0).y + sketchBounds(s, 0).h + 60 : 0;
  const minX = Math.min(...topology.nodes.map((n) => n.x));
  const minY = Math.min(...topology.nodes.map((n) => n.y));
  const ids = new Map(topology.nodes.map((n) => [n.id, id("n")]));
  const nodes = topology.nodes.map((n): SketchNode => ({ id: ids.get(n.id)!, kind: n.type, label: n.name, x: Math.round(n.x - minX), y: Math.round(n.y - minY + top) }));
  const edges = topology.links.map((k): SketchEdge => ({ id: id("e"), from: ids.get(k.source)!, to: ids.get(k.target)!, directed: false, label: k.up ? `${k.latency} ms` : "down" }));
  return { nodes: [...s.nodes, ...nodes], edges: [...s.edges, ...edges], strokes: s.strokes };
}

export function removeItems(s: Sketch, ids: Set<string>): Sketch {
  return {
    nodes: s.nodes.filter((n) => !ids.has(n.id)),
    edges: s.edges.filter((e) => !ids.has(e.id) && !ids.has(e.from) && !ids.has(e.to)),
    strokes: s.strokes.filter((x: SketchStroke) => !ids.has(x.id)),
  };
}

/** Mermaid flowchart, which many Markdown viewers draw. Freehand strokes have no equivalent and are left out. */
export function sketchToMermaid(s: Sketch): string {
  const name = new Map(s.nodes.map((n, i) => [n.id, `n${i + 1}`]));
  const q = (t: string) => `"${t.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/`/g, "'").replace(/\n/g, "<br/>")}"`;
  const shape = (n: SketchNode) => {
    const t = q(n.label || n.kind);
    if (n.kind === "database") return `[(${t})]`;
    if (n.kind === "router" || n.kind === "switch") return `((${t}))`;
    if (n.kind === "text") return `>${t}]`;
    return `[${t}]`;
  };
  return [
    "flowchart LR",
    ...s.nodes.map((n) => `  ${name.get(n.id)}${shape(n)}`),
    ...s.edges.map((e) => `  ${name.get(e.from)} ${e.directed ? "-->" : "---"}${e.label ? `|${q(e.label)}|` : ""} ${name.get(e.to)}`),
  ].join("\n");
}
