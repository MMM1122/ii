/**
 * Network Graph Engine: the shared topology model used by the playground,
 * the homepage visualization and the routing lab.
 */
export type NodeType = "client" | "server" | "router" | "switch" | "firewall" | "dns";

export const NODE_TYPES: NodeType[] = ["client", "server", "router", "switch", "firewall", "dns"];

export interface NetNode {
  id: string;
  name: string;
  type: NodeType;
  /** Simulated address, from documentation-only ranges (fictional). */
  address: string;
  x: number;
  y: number;
  /** Packets the node can process per second. */
  serviceRate: number;
  /** Maximum packets waiting in the queue (excluding the one in service). */
  queueCapacity: number;
}

export interface NetLink {
  id: string;
  source: string;
  target: string;
  /** One-way propagation delay in milliseconds. */
  latency: number;
  /** Link rate in Mbit/s, used for transmission (serialization) delay. */
  bandwidth: number;
  /** Probability in [0, 1] that a packet sent on this link is lost. */
  loss: number;
  /** Routing metric used by shortest-path routing. */
  cost: number;
  up: boolean;
}

export interface Topology {
  nodes: NetNode[];
  links: NetLink[];
}

export interface WeightedEdge {
  from: string;
  to: string;
  weight: number;
}

export const NODE_DEFAULTS: Record<NodeType, { serviceRate: number; queueCapacity: number }> = {
  client: { serviceRate: 200, queueCapacity: 50 },
  server: { serviceRate: 120, queueCapacity: 40 },
  router: { serviceRate: 80, queueCapacity: 12 },
  switch: { serviceRate: 300, queueCapacity: 30 },
  firewall: { serviceRate: 60, queueCapacity: 12 },
  dns: { serviceRate: 150, queueCapacity: 30 },
};

export function defaultLink(id: string, source: string, target: string, overrides: Partial<NetLink> = {}): NetLink {
  return { id, source, target, latency: 20, bandwidth: 10, loss: 0, cost: 1, up: true, ...overrides };
}

/** Undirected adjacency list over links that are up. */
export function adjacency(topology: Topology, includeDown = false): Map<string, { to: string; link: NetLink }[]> {
  const adj = new Map<string, { to: string; link: NetLink }[]>();
  for (const n of topology.nodes) adj.set(n.id, []);
  for (const l of topology.links) {
    if (!includeDown && !l.up) continue;
    if (!adj.has(l.source) || !adj.has(l.target)) continue;
    adj.get(l.source)!.push({ to: l.target, link: l });
    adj.get(l.target)!.push({ to: l.source, link: l });
  }
  return adj;
}

/** Convert a topology into the weighted edge list the routing engine consumes. */
export function toWeightedEdges(topology: Topology): WeightedEdge[] {
  return topology.links
    .filter((l) => l.up)
    .map((l) => ({ from: l.source, to: l.target, weight: l.cost }));
}

export function findLink(topology: Topology, a: string, b: string): NetLink | undefined {
  return topology.links.find(
    (l) => (l.source === a && l.target === b) || (l.source === b && l.target === a),
  );
}

let idCounter = 0;
export function uid(prefix: string) {
  idCounter = (idCounter + 1) % 1e9;
  return `${prefix}-${Date.now().toString(36)}${idCounter.toString(36)}`;
}

/** Generate a fictional address for a node type, using RFC 5737 / RFC 1918 style ranges. */
export function addressFor(type: NodeType, index: number): string {
  const host = (index % 250) + 2;
  switch (type) {
    case "client":
      return `192.168.1.${host}`;
    case "server":
      return `198.51.100.${host}`;
    case "dns":
      return `192.0.2.${host}`;
    case "router":
      return `10.0.${index % 250}.1`;
    case "firewall":
      return `10.255.0.${host}`;
    case "switch":
      return `L2 (no IP)`;
  }
}
