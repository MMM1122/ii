/**
 * Routing Engine: Dijkstra's single-source shortest path, with a full
 * step-by-step trace for visualization.
 */
import type { WeightedEdge } from "../engine/graph";

export interface Relaxation {
  from: string;
  to: string;
  oldDist: number;
  newDist: number;
  improved: boolean;
}

export interface DijkstraStep {
  /** Node removed from the frontier in this step (null for the initial state). */
  current: string | null;
  dist: Record<string, number>;
  prev: Record<string, string | null>;
  visited: string[];
  frontier: string[];
  relaxations: Relaxation[];
}

export interface DijkstraResult {
  dist: Record<string, number>;
  prev: Record<string, string | null>;
  steps: DijkstraStep[];
}

export interface PathResult {
  reachable: boolean;
  path: string[];
  cost: number;
}

function buildAdj(nodes: string[], edges: WeightedEdge[], directed: boolean) {
  const adj = new Map<string, { to: string; w: number }[]>();
  for (const n of nodes) adj.set(n, []);
  for (const e of edges) {
    if (!adj.has(e.from) || !adj.has(e.to)) continue;
    if (e.weight < 0) throw new Error("Dijkstra requires non-negative edge weights");
    adj.get(e.from)!.push({ to: e.to, w: e.weight });
    if (!directed) adj.get(e.to)!.push({ to: e.from, w: e.weight });
  }
  // Deterministic neighbour order.
  for (const list of adj.values()) list.sort((a, b) => (a.to < b.to ? -1 : a.to > b.to ? 1 : a.w - b.w));
  return adj;
}

export function dijkstra(
  nodes: string[],
  edges: WeightedEdge[],
  source: string,
  options: { directed?: boolean } = {},
): DijkstraResult {
  const adj = buildAdj(nodes, edges, options.directed ?? false);
  const dist: Record<string, number> = {};
  const prev: Record<string, string | null> = {};
  for (const n of nodes) {
    dist[n] = Infinity;
    prev[n] = null;
  }
  const steps: DijkstraStep[] = [];
  if (!adj.has(source)) return { dist, prev, steps };

  dist[source] = 0;
  const visited = new Set<string>();
  const frontier = new Set<string>([source]);
  const snapshot = (current: string | null, relaxations: Relaxation[]): DijkstraStep => ({
    current,
    dist: { ...dist },
    prev: { ...prev },
    visited: [...visited],
    frontier: [...frontier].sort(),
    relaxations,
  });
  steps.push(snapshot(null, []));

  while (frontier.size > 0) {
    // Pick the frontier node with the smallest tentative distance; ties broken by id.
    let u: string | null = null;
    for (const n of frontier) {
      if (u === null || dist[n] < dist[u] || (dist[n] === dist[u] && n < u)) u = n;
    }
    if (u === null) break;
    frontier.delete(u);
    visited.add(u);
    const relaxations: Relaxation[] = [];
    for (const { to, w } of adj.get(u)!) {
      if (visited.has(to)) continue;
      const alt = dist[u] + w;
      const improved = alt < dist[to];
      relaxations.push({ from: u, to, oldDist: dist[to], newDist: improved ? alt : dist[to], improved });
      if (improved) {
        dist[to] = alt;
        prev[to] = u;
        frontier.add(to);
      }
    }
    steps.push(snapshot(u, relaxations));
  }
  return { dist, prev, steps };
}

export function reconstructPath(prev: Record<string, string | null>, source: string, target: string, dist: Record<string, number>): PathResult {
  if (dist[target] === undefined || !isFinite(dist[target])) return { reachable: false, path: [], cost: Infinity };
  const path: string[] = [];
  let cur: string | null = target;
  const guard = new Set<string>();
  while (cur !== null) {
    if (guard.has(cur)) return { reachable: false, path: [], cost: Infinity };
    guard.add(cur);
    path.unshift(cur);
    if (cur === source) break;
    cur = prev[cur];
  }
  if (path[0] !== source) return { reachable: false, path: [], cost: Infinity };
  return { reachable: true, path, cost: dist[target] };
}

export function shortestPath(
  nodes: string[],
  edges: WeightedEdge[],
  source: string,
  target: string,
  options: { directed?: boolean } = {},
): PathResult {
  const { dist, prev } = dijkstra(nodes, edges, source, options);
  return reconstructPath(prev, source, target, dist);
}

/** Next-hop forwarding table for one node: destination -> neighbour to forward to. */
export function forwardingTable(nodes: string[], edges: WeightedEdge[], self: string): Record<string, string | null> {
  const { dist, prev } = dijkstra(nodes, edges, self);
  const table: Record<string, string | null> = {};
  for (const dst of nodes) {
    if (dst === self) {
      table[dst] = self;
      continue;
    }
    const p = reconstructPath(prev, self, dst, dist);
    table[dst] = p.reachable && p.path.length > 1 ? p.path[1] : null;
  }
  return table;
}
