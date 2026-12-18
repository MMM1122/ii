import { describe, expect, it } from "vitest";
import { createRng } from "@/lib/engine/random";
import { EventScheduler } from "@/lib/engine/scheduler";
import { dijkstra, shortestPath, forwardingTable } from "@/lib/algorithms/dijkstra";

describe("seeded random generator", () => {
  it("reproduces the same stream for the same seed", () => {
    const a = createRng(42);
    const b = createRng(42);
    const sa = Array.from({ length: 20 }, () => a.next());
    const sb = Array.from({ length: 20 }, () => b.next());
    expect(sa).toEqual(sb);
  });
  it("differs for different seeds and stays in [0,1)", () => {
    const a = createRng(1);
    const b = createRng(2);
    const xs = Array.from({ length: 1000 }, () => a.next());
    expect(xs.every((x) => x >= 0 && x < 1)).toBe(true);
    expect(a.next()).not.toBe(b.next());
  });
  it("has a sensible mean for exponential samples", () => {
    const r = createRng(7);
    const n = 20000;
    let s = 0;
    for (let i = 0; i < n; i++) s += r.exponential(2);
    expect(s / n).toBeCloseTo(0.5, 1);
  });
});

describe("discrete event scheduler", () => {
  it("pops events in time order, breaking ties by insertion order", () => {
    const s = new EventScheduler<string>();
    s.schedule(5, "c");
    s.schedule(1, "a");
    s.schedule(5, "d");
    s.schedule(3, "b");
    const out: string[] = [];
    let e;
    while ((e = s.pop())) out.push(e.payload);
    expect(out).toEqual(["a", "b", "c", "d"]);
    expect(s.now).toBe(5);
  });
  it("can remove cancelled events", () => {
    const s = new EventScheduler<number>();
    [1, 2, 3, 4].forEach((n) => s.schedule(n, n));
    s.removeWhere((n) => n % 2 === 0);
    expect([s.pop()!.payload, s.pop()!.payload, s.pop()]).toEqual([1, 3, undefined]);
  });
});

// Classic textbook-style graph.
const NODES = ["A", "B", "C", "D", "E", "F"];
const EDGES = [
  { from: "A", to: "B", weight: 7 },
  { from: "A", to: "C", weight: 9 },
  { from: "A", to: "F", weight: 14 },
  { from: "B", to: "C", weight: 10 },
  { from: "B", to: "D", weight: 15 },
  { from: "C", to: "D", weight: 11 },
  { from: "C", to: "F", weight: 2 },
  { from: "D", to: "E", weight: 6 },
  { from: "E", to: "F", weight: 9 },
];

describe("Dijkstra routing engine", () => {
  it("computes correct distances on a known graph", () => {
    const { dist } = dijkstra(NODES, EDGES, "A");
    expect(dist).toEqual({ A: 0, B: 7, C: 9, D: 20, E: 20, F: 11 });
  });
  it("returns the shortest path and its cost", () => {
    const r = shortestPath(NODES, EDGES, "A", "E");
    expect(r.reachable).toBe(true);
    expect(r.path).toEqual(["A", "C", "F", "E"]);
    expect(r.cost).toBe(20);
  });
  it("changes the route when an edge is removed", () => {
    const without = EDGES.filter((e) => !(e.from === "C" && e.to === "F"));
    const r = shortestPath(NODES, without, "A", "E");
    expect(r.path).toEqual(["A", "F", "E"]);
    expect(r.cost).toBe(23);
  });
  it("reports unreachable destinations in a disconnected graph", () => {
    const r = shortestPath([...NODES, "Z"], EDGES, "A", "Z");
    expect(r.reachable).toBe(false);
    expect(r.cost).toBe(Infinity);
    expect(r.path).toEqual([]);
  });
  it("records one step per settled node plus the initial state", () => {
    const { steps } = dijkstra(NODES, EDGES, "A");
    expect(steps.length).toBe(NODES.length + 1);
    expect(steps[1].current).toBe("A");
    expect(steps.at(-1)!.frontier).toEqual([]);
    expect(steps.map((s) => s.current).slice(1)).toEqual(["A", "B", "C", "F", "D", "E"]);
  });
  it("rejects negative weights", () => {
    expect(() => dijkstra(["A", "B"], [{ from: "A", to: "B", weight: -1 }], "A")).toThrow();
  });
  it("builds next-hop forwarding tables", () => {
    const t = forwardingTable(NODES, EDGES, "A");
    expect(t.E).toBe("C");
    expect(t.B).toBe("B");
    expect(t.A).toBe("A");
  });
});
