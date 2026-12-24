/**
 * Packet Simulation Engine.
 *
 * A deterministic discrete-event model of store-and-forward packet switching:
 *   - Each node is a single-server FIFO queue with a finite buffer.
 *   - Forwarding is hop by hop: every node looks up the next hop for the
 *     destination in a forwarding table computed with Dijkstra on link cost.
 *   - End hosts (clients, servers, DNS servers) never forward transit traffic.
 *   - Links add transmission delay (size / bandwidth) and propagation delay
 *     (latency), and may lose packets with a configurable probability.
 *   - Firewalls apply the first-match security policy before forwarding.
 *
 * All randomness comes from a seeded generator, so a seed reproduces a run.
 */
import { EventScheduler } from "./scheduler";
import { createRng, type Rng } from "./random";
import type { NetLink, NetNode, NodeType, Topology, WeightedEdge } from "./graph";
import { dijkstra, forwardingTable, reconstructPath } from "../algorithms/dijkstra";
import { evaluate, type FirewallRule, type Protocol } from "../security/firewall";

export type DropReason = "queue-full" | "no-route" | "link-loss" | "firewall" | "link-down" | "ttl";
export type PacketState = "queued" | "service" | "transit" | "delivered" | "dropped";

export interface Transit {
  linkId: string;
  from: string;
  to: string;
  depart: number;
  arrive: number;
  /** If set, the packet is lost on the link at this time. */
  lostAt: number | null;
}

export interface SimPacket {
  id: number;
  src: string;
  dst: string;
  protocol: Protocol;
  port: number | null;
  createdAt: number;
  hops: string[];
  state: PacketState;
  at: string;
  transit: Transit | null;
  dropReason: DropReason | null;
  finishedAt: number | null;
  flowId: string | null;
}

export interface NodeStats {
  queue: number[];
  inService: number | null;
  received: number;
  sent: number;
  dropped: number;
  delivered: number;
  generated: number;
}

export type LogKind = "generated" | "route" | "enqueued" | "forwarded" | "dropped" | "delivered" | "allowed";

export interface LogEntry {
  seq: number;
  time: number;
  kind: LogKind;
  packetId: number;
  node: string;
  to?: string;
  reason?: DropReason;
  queue?: number;
  path?: string[];
  cost?: number;
}

export interface Flow {
  id: string;
  src: string;
  dst: string;
  /** Mean packets per second (Poisson arrivals). */
  rate: number;
  protocol: Protocol;
  port: number | null;
}

type SimEvent =
  | { kind: "arrive"; packetId: number; node: string; linkId: string | null }
  | { kind: "lost"; packetId: number }
  | { kind: "serviceDone"; node: string }
  | { kind: "generate"; flowId: string };

export interface SimOptions {
  seed: number;
  packetSizeBytes?: number;
  rules?: FirewallRule[];
  maxLog?: number;
  maxHops?: number;
  /** Keep finished packets this long (ms of simulated time) for fade-out rendering. */
  retainFinishedMs?: number;
}

export interface SimTotals {
  generated: number;
  delivered: number;
  dropped: number;
  dropsByReason: Record<DropReason, number>;
  totalDelay: number;
  /** Deliveries keyed by "destination:protocol/port" (port "-" for ICMP). */
  deliveredBy: Record<string, number>;
}

const FORWARDERS: NodeType[] = ["router", "switch", "firewall"];

export function isForwarder(type: NodeType) {
  return FORWARDERS.includes(type);
}

/** Directed edges in which only forwarding devices (or the origin itself) may relay traffic. */
export function routingEdges(topology: Topology, origin: string): WeightedEdge[] {
  const types = new Map(topology.nodes.map((n) => [n.id, n.type]));
  const edges: WeightedEdge[] = [];
  for (const l of topology.links) {
    if (!l.up) continue;
    const ta = types.get(l.source);
    const tb = types.get(l.target);
    if (!ta || !tb) continue;
    if (isForwarder(ta) || l.source === origin) edges.push({ from: l.source, to: l.target, weight: l.cost });
    if (isForwarder(tb) || l.target === origin) edges.push({ from: l.target, to: l.source, weight: l.cost });
  }
  return edges;
}

export function computeRoute(topology: Topology, src: string, dst: string) {
  const ids = topology.nodes.map((n) => n.id);
  const { dist, prev } = dijkstra(ids, routingEdges(topology, src), src, { directed: true });
  return reconstructPath(prev, src, dst, dist);
}

export class PacketSimulation {
  topology: Topology;
  readonly options: Required<SimOptions>;
  private rng: Rng;
  private scheduler = new EventScheduler<SimEvent>();
  packets = new Map<number, SimPacket>();
  nodes = new Map<string, NodeStats>();
  flows = new Map<string, Flow>();
  log: LogEntry[] = [];
  totals: SimTotals = emptyTotals();
  time = 0;
  private nextPacketId = 1;
  private logSeq = 0;
  private linkBusy = new Map<string, number>();
  private tables = new Map<string, Record<string, string | null>>();
  private rules: FirewallRule[];

  constructor(topology: Topology, options: SimOptions) {
    this.options = {
      packetSizeBytes: 1500,
      rules: [],
      maxLog: 400,
      maxHops: 32,
      retainFinishedMs: 1500,
      ...options,
    };
    this.topology = topology;
    this.rules = this.options.rules;
    this.rng = createRng(options.seed);
    this.initNodes();
  }

  private initNodes() {
    const next = new Map<string, NodeStats>();
    for (const n of this.topology.nodes) {
      next.set(n.id, this.nodes.get(n.id) ?? emptyNodeStats());
    }
    this.nodes = next;
  }

  /** Replace the topology (e.g. after an edit). Routing tables are recomputed lazily. */
  setTopology(topology: Topology) {
    this.topology = topology;
    this.tables.clear();
    this.initNodes();
    for (const [id, f] of this.flows) {
      if (!this.nodes.has(f.src) || !this.nodes.has(f.dst)) this.flows.delete(id);
    }
  }

  setRules(rules: FirewallRule[]) {
    this.rules = rules;
  }

  reset(seed = this.options.seed) {
    this.options.seed = seed;
    this.rng = createRng(seed);
    this.scheduler.clear();
    this.packets.clear();
    this.nodes.clear();
    this.initNodes();
    this.log = [];
    this.totals = emptyTotals();
    this.time = 0;
    this.nextPacketId = 1;
    this.logSeq = 0;
    this.linkBusy.clear();
    this.tables.clear();
    const flows = [...this.flows.values()];
    this.flows.clear();
    for (const f of flows) this.addFlow(f);
  }

  node(id: string): NetNode | undefined {
    return this.topology.nodes.find((n) => n.id === id);
  }

  link(id: string): NetLink | undefined {
    return this.topology.links.find((l) => l.id === id);
  }

  private table(nodeId: string) {
    let t = this.tables.get(nodeId);
    if (!t) {
      const ids = this.topology.nodes.map((n) => n.id);
      t = forwardingTableDirected(ids, routingEdges(this.topology, nodeId), nodeId);
      this.tables.set(nodeId, t);
    }
    return t;
  }

  /** Next hop from a node toward a destination, or null if unreachable. */
  nextHop(nodeId: string, dst: string): string | null {
    return this.table(nodeId)[dst] ?? null;
  }

  addFlow(flow: Flow) {
    this.flows.set(flow.id, flow);
    if (flow.rate > 0) {
      this.scheduler.schedule(this.time + this.rng.exponential(flow.rate / 1000), { kind: "generate", flowId: flow.id });
    }
  }

  removeFlow(id: string) {
    this.flows.delete(id);
    this.scheduler.removeWhere((e) => e.kind === "generate" && e.flowId === id);
  }

  clearFlows() {
    this.flows.clear();
    this.scheduler.removeWhere((e) => e.kind === "generate");
  }

  /** Inject packets at a source, spaced `spacingMs` apart starting now. */
  sendPackets(src: string, dst: string, count: number, opts: { spacingMs?: number; protocol?: Protocol; port?: number | null } = {}) {
    const ids: number[] = [];
    for (let i = 0; i < count; i++) {
      ids.push(this.createPacket(src, dst, opts.protocol ?? "TCP", opts.port ?? 443, null, this.time + i * (opts.spacingMs ?? 0)));
    }
    return ids;
  }

  private createPacket(src: string, dst: string, protocol: Protocol, port: number | null, flowId: string | null, at: number): number {
    const id = this.nextPacketId++;
    const p: SimPacket = {
      id,
      src,
      dst,
      protocol,
      port,
      createdAt: at,
      hops: [],
      state: "queued",
      at: src,
      transit: null,
      dropReason: null,
      finishedAt: null,
      flowId,
    };
    this.packets.set(id, p);
    this.scheduler.schedule(at, { kind: "arrive", packetId: id, node: src, linkId: null });
    return id;
  }

  get pendingEvents() {
    return this.scheduler.size;
  }

  get nextEventTime(): number | null {
    return this.scheduler.peek()?.time ?? null;
  }

  /** Process exactly one event. Returns false if nothing was scheduled. */
  step(): boolean {
    const ev = this.scheduler.pop();
    if (!ev) return false;
    this.time = ev.time;
    this.handle(ev.payload);
    this.prune();
    return true;
  }

  /** Process every event up to and including time t, then set the clock to t. */
  advanceTo(t: number, maxEvents = 20000) {
    let n = 0;
    while (n < maxEvents) {
      const top = this.scheduler.peek();
      if (!top || top.time > t) break;
      this.scheduler.pop();
      this.time = top.time;
      this.handle(top.payload);
      n++;
    }
    this.time = Math.max(this.time, t);
    this.prune();
  }

  /** Run until no events remain (ignores flows, which never end) or a time limit is hit. */
  runUntilIdle(limitMs = 60_000) {
    while (this.scheduler.size > 0) {
      const top = this.scheduler.peek()!;
      if (top.time > limitMs) break;
      if (this.flows.size > 0 && this.scheduler.size === this.flows.size) break;
      this.step();
    }
  }

  private addLog(entry: Omit<LogEntry, "seq" | "time">) {
    this.log.push({ seq: this.logSeq++, time: this.time, ...entry });
    if (this.log.length > this.options.maxLog) this.log.splice(0, this.log.length - this.options.maxLog);
  }

  private handle(ev: SimEvent) {
    switch (ev.kind) {
      case "generate": {
        const f = this.flows.get(ev.flowId);
        if (!f) return;
        this.createPacket(f.src, f.dst, f.protocol, f.port, f.id, this.time);
        this.scheduler.schedule(this.time + this.rng.exponential(f.rate / 1000), { kind: "generate", flowId: f.id });
        return;
      }
      case "arrive":
        return this.onArrive(ev.packetId, ev.node, ev.linkId);
      case "lost": {
        const p = this.packets.get(ev.packetId);
        if (p && p.state === "transit") this.drop(p, p.transit?.from ?? p.at, "link-loss");
        return;
      }
      case "serviceDone":
        return this.onServiceDone(ev.node);
    }
  }

  private onArrive(packetId: number, nodeId: string, linkId: string | null) {
    const p = this.packets.get(packetId);
    if (!p || p.state === "dropped" || p.state === "delivered") return;
    const stats = this.nodes.get(nodeId);
    if (!stats) {
      // Node was deleted while the packet was in flight.
      p.state = "dropped";
      p.dropReason = "link-down";
      p.finishedAt = this.time;
      this.totals.dropped++;
      this.totals.dropsByReason["link-down"]++;
      return;
    }
    if (linkId) {
      const link = this.link(linkId);
      if (!link || !link.up) {
        this.drop(p, p.transit?.from ?? nodeId, "link-down");
        return;
      }
    }
    p.transit = null;
    p.at = nodeId;
    p.hops.push(nodeId);

    if (linkId === null) {
      // Freshly generated at its source.
      stats.generated++;
      this.totals.generated++;
      this.addLog({ kind: "generated", packetId: p.id, node: nodeId, to: p.dst });
      const route = computeRoute(this.topology, p.src, p.dst);
      if (route.reachable) this.addLog({ kind: "route", packetId: p.id, node: nodeId, path: route.path, cost: route.cost });
    } else {
      stats.received++;
    }

    if (nodeId === p.dst) {
      p.state = "delivered";
      p.finishedAt = this.time;
      stats.delivered++;
      this.totals.delivered++;
      this.totals.totalDelay += this.time - p.createdAt;
      const key = deliveryKey(nodeId, p.protocol, p.port);
      this.totals.deliveredBy[key] = (this.totals.deliveredBy[key] ?? 0) + 1;
      this.addLog({ kind: "delivered", packetId: p.id, node: nodeId });
      return;
    }

    if (p.hops.length > this.options.maxHops) {
      this.drop(p, nodeId, "ttl");
      return;
    }

    const node = this.node(nodeId)!;
    if (stats.inService === null) {
      stats.inService = p.id;
      p.state = "service";
      this.scheduler.schedule(this.time + 1000 / node.serviceRate, { kind: "serviceDone", node: nodeId });
    } else if (stats.queue.length >= node.queueCapacity) {
      this.drop(p, nodeId, "queue-full");
    } else {
      stats.queue.push(p.id);
      p.state = "queued";
      this.addLog({ kind: "enqueued", packetId: p.id, node: nodeId, queue: stats.queue.length });
    }
  }

  private onServiceDone(nodeId: string) {
    const stats = this.nodes.get(nodeId);
    const node = this.node(nodeId);
    if (!stats || !node) return;
    const pid = stats.inService;
    stats.inService = null;
    if (pid !== null) {
      const p = this.packets.get(pid);
      if (p && p.state === "service") this.forward(p, node, stats);
    }
    const nextId = stats.queue.shift();
    if (nextId !== undefined) {
      const np = this.packets.get(nextId);
      if (np) {
        stats.inService = nextId;
        np.state = "service";
        this.scheduler.schedule(this.time + 1000 / node.serviceRate, { kind: "serviceDone", node: nodeId });
      }
    }
  }

  private forward(p: SimPacket, node: NetNode, stats: NodeStats) {
    if (node.type === "firewall") {
      const d = evaluate(this.rules, { protocol: p.protocol, dstPort: p.port });
      if (d.action === "deny") {
        this.drop(p, node.id, "firewall");
        return;
      }
      this.addLog({ kind: "allowed", packetId: p.id, node: node.id });
    }
    const hop = this.nextHop(node.id, p.dst);
    if (!hop) {
      this.drop(p, node.id, "no-route");
      return;
    }
    const link = this.topology.links.find(
      (l) => l.up && ((l.source === node.id && l.target === hop) || (l.target === node.id && l.source === hop)),
    );
    if (!link) {
      this.drop(p, node.id, "no-route");
      return;
    }
    const key = `${link.id}:${node.id}`;
    const txMs = (this.options.packetSizeBytes * 8) / (Math.max(0.001, link.bandwidth) * 1000);
    const depart = Math.max(this.time, this.linkBusy.get(key) ?? 0);
    this.linkBusy.set(key, depart + txMs);
    const arrive = depart + txMs + link.latency;
    const lost = this.rng.chance(link.loss);
    p.state = "transit";
    p.transit = { linkId: link.id, from: node.id, to: hop, depart, arrive, lostAt: lost ? depart + (arrive - depart) / 2 : null };
    stats.sent++;
    this.addLog({ kind: "forwarded", packetId: p.id, node: node.id, to: hop });
    if (lost) this.scheduler.schedule(p.transit.lostAt!, { kind: "lost", packetId: p.id });
    else this.scheduler.schedule(arrive, { kind: "arrive", packetId: p.id, node: hop, linkId: link.id });
  }

  private drop(p: SimPacket, nodeId: string, reason: DropReason) {
    p.state = "dropped";
    p.dropReason = reason;
    p.finishedAt = this.time;
    const stats = this.nodes.get(nodeId);
    if (stats) stats.dropped++;
    this.totals.dropped++;
    this.totals.dropsByReason[reason]++;
    this.addLog({ kind: "dropped", packetId: p.id, node: nodeId, reason });
  }

  private prune() {
    const horizon = this.time - this.options.retainFinishedMs;
    for (const [id, p] of this.packets) {
      if (p.finishedAt !== null && p.finishedAt < horizon) this.packets.delete(id);
    }
  }

  /** Fraction (0..1) of the way along the link for a packet in transit. */
  transitProgress(p: SimPacket, t = this.time): number {
    if (!p.transit) return 0;
    const { depart, arrive } = p.transit;
    if (arrive <= depart) return 1;
    return Math.min(1, Math.max(0, (t - depart) / (arrive - depart)));
  }

  queueLength(nodeId: string) {
    const s = this.nodes.get(nodeId);
    return s ? s.queue.length + (s.inService !== null ? 1 : 0) : 0;
  }

  averageDelay() {
    return this.totals.delivered ? this.totals.totalDelay / this.totals.delivered : 0;
  }
}

function forwardingTableDirected(ids: string[], edges: WeightedEdge[], self: string) {
  const { dist, prev } = dijkstra(ids, edges, self, { directed: true });
  const table: Record<string, string | null> = {};
  for (const dst of ids) {
    if (dst === self) {
      table[dst] = self;
      continue;
    }
    const p = reconstructPath(prev, self, dst, dist);
    table[dst] = p.reachable && p.path.length > 1 ? p.path[1] : null;
  }
  return table;
}

// Re-exported for callers that work with undirected graphs.
export { forwardingTable };

function emptyNodeStats(): NodeStats {
  return { queue: [], inService: null, received: 0, sent: 0, dropped: 0, delivered: 0, generated: 0 };
}

/** Key used in SimTotals.deliveredBy. */
export function deliveryKey(node: string, protocol: Protocol, port: number | null) {
  return `${node}:${protocol}/${port ?? "-"}`;
}

function emptyTotals(): SimTotals {
  return {
    generated: 0,
    delivered: 0,
    dropped: 0,
    deliveredBy: {},
    dropsByReason: { "queue-full": 0, "no-route": 0, "link-loss": 0, firewall: 0, "link-down": 0, ttl: 0 },
    totalDelay: 0,
  };
}
