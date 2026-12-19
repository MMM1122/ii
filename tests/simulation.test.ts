import { describe, expect, it } from "vitest";
import { PacketSimulation, computeRoute } from "@/lib/engine/packetSim";
import { defaultLink, type NetNode, type Topology } from "@/lib/engine/graph";
import { QueueModel } from "@/lib/engine/queue";
import { ReliabilitySim, runLossExperiment, summarizeLoss } from "@/lib/engine/reliability";

function node(id: string, type: NetNode["type"], extra: Partial<NetNode> = {}): NetNode {
  return { id, name: id, type, address: id, x: 0, y: 0, serviceRate: 100, queueCapacity: 10, ...extra };
}

function lineTopology(): Topology {
  return {
    nodes: [node("C", "client"), node("R1", "router"), node("R2", "router"), node("R3", "router"), node("S", "server")],
    links: [
      defaultLink("l1", "C", "R1"),
      defaultLink("l2", "R1", "R2"),
      defaultLink("l3", "R2", "S"),
      defaultLink("l4", "R1", "R3", { cost: 2 }),
      defaultLink("l5", "R3", "S", { cost: 2 }),
    ],
  };
}

describe("packet simulation engine", () => {
  it("delivers a packet from source to destination along the cheapest path", () => {
    const sim = new PacketSimulation(lineTopology(), { seed: 1 });
    const [id] = sim.sendPackets("C", "S", 1);
    const p = sim.packets.get(id)!;
    sim.runUntilIdle();
    expect(p.state).toBe("delivered");
    expect(p.hops).toEqual(["C", "R1", "R2", "S"]);
    expect(sim.totals.delivered).toBe(1);
    expect(sim.log.some((e) => e.kind === "route" && e.path?.join(">") === "C>R1>R2>S")).toBe(true);
  });

  it("moves the packet across the link over time (visible travel)", () => {
    const sim = new PacketSimulation(lineTopology(), { seed: 1 });
    const [id] = sim.sendPackets("C", "S", 1);
    const p = sim.packets.get(id)!;
    sim.advanceTo(15); // service at C takes 5 ms, link latency 20 ms
    expect(p.state).toBe("transit");
    const prog = sim.transitProgress(p);
    expect(prog).toBeGreaterThan(0);
    expect(prog).toBeLessThan(1);
  });

  it("reroutes when a link goes down and drops when no route exists", () => {
    const topo = lineTopology();
    topo.links.find((l) => l.id === "l2")!.up = false;
    expect(computeRoute(topo, "C", "S").path).toEqual(["C", "R1", "R3", "S"]);
    const sim = new PacketSimulation(topo, { seed: 1 });
    const [id] = sim.sendPackets("C", "S", 1);
    sim.runUntilIdle();
    expect(sim.packets.get(id)!.hops).toEqual(["C", "R1", "R3", "S"]);

    topo.links.find((l) => l.id === "l4")!.up = false;
    expect(computeRoute(topo, "C", "S").reachable).toBe(false);
    const sim2 = new PacketSimulation(topo, { seed: 1 });
    const [id2] = sim2.sendPackets("C", "S", 1);
    sim2.runUntilIdle();
    expect(sim2.packets.get(id2)!.state).toBe("dropped");
    expect(sim2.packets.get(id2)!.dropReason).toBe("no-route");
  });

  it("never uses an end host as a transit node", () => {
    const topo: Topology = {
      nodes: [node("A", "client"), node("H", "server"), node("B", "server"), node("R", "router")],
      links: [defaultLink("1", "A", "H"), defaultLink("2", "H", "B"), defaultLink("3", "A", "R", { cost: 5 }), defaultLink("4", "R", "B", { cost: 5 })],
    };
    expect(computeRoute(topo, "A", "B").path).toEqual(["A", "R", "B"]);
  });

  it("drops packets when a queue overflows", () => {
    const topo = lineTopology();
    topo.nodes.find((n) => n.id === "R1")!.serviceRate = 10;
    topo.nodes.find((n) => n.id === "R1")!.queueCapacity = 3;
    const sim = new PacketSimulation(topo, { seed: 1 });
    sim.sendPackets("C", "S", 30);
    sim.runUntilIdle();
    expect(sim.totals.dropsByReason["queue-full"]).toBeGreaterThan(0);
    expect(sim.totals.delivered + sim.totals.dropped).toBe(30);
  });

  it("enforces firewall policy with default deny", () => {
    const topo: Topology = {
      nodes: [node("C", "client"), node("F", "firewall"), node("S", "server")],
      links: [defaultLink("1", "C", "F"), defaultLink("2", "F", "S")],
    };
    const sim = new PacketSimulation(topo, { seed: 1, rules: [{ id: "a", action: "allow", protocol: "TCP", port: 443 }] });
    const [ok] = sim.sendPackets("C", "S", 1, { protocol: "TCP", port: 443 });
    const [blocked] = sim.sendPackets("C", "S", 1, { protocol: "TCP", port: 22 });
    sim.runUntilIdle();
    expect(sim.packets.get(ok)!.state).toBe("delivered");
    expect(sim.packets.get(blocked)!.dropReason).toBe("firewall");
  });

  it("is deterministic for a given seed, including random loss", () => {
    const run = (seed: number) => {
      const topo = lineTopology();
      topo.links.forEach((l) => (l.loss = 0.3));
      const sim = new PacketSimulation(topo, { seed });
      sim.sendPackets("C", "S", 40, { spacingMs: 3 });
      sim.runUntilIdle();
      return [sim.totals.delivered, sim.totals.dropsByReason["link-loss"]];
    };
    expect(run(9)).toEqual(run(9));
    expect(run(9)[1]).toBeGreaterThan(0);
  });

  it("supports single-event stepping and reset", () => {
    const sim = new PacketSimulation(lineTopology(), { seed: 3 });
    sim.sendPackets("C", "S", 2);
    let steps = 0;
    while (sim.step()) steps++;
    expect(steps).toBeGreaterThan(4);
    sim.reset();
    expect(sim.totals.generated).toBe(0);
    expect(sim.packets.size).toBe(0);
    expect(sim.time).toBe(0);
  });
});

describe("queue model", () => {
  const base = { capacity: 20, rateLimit: null, seed: 5 };
  it("grows the queue when arrival rate exceeds service rate", () => {
    const q = new QueueModel({ ...base, serviceRate: 10, classes: [{ id: "x", sources: 1, ratePerSource: 15, burst: 1, legitimate: true }], capacity: 1000 });
    q.advance(5);
    const early = q.queue.length;
    q.advance(10);
    expect(q.queue.length).toBeGreaterThan(early);
    expect(q.queue.length).toBeGreaterThan(30);
  });
  it("stays small when the server keeps up", () => {
    const q = new QueueModel({ ...base, serviceRate: 20, classes: [{ id: "x", sources: 1, ratePerSource: 5, burst: 1, legitimate: true }] });
    q.advance(20);
    expect(q.queue.length).toBeLessThan(5);
    expect(q.totals().droppedQueue).toBe(0);
  });
  it("drops packets once the buffer is full", () => {
    const q = new QueueModel({ ...base, serviceRate: 5, capacity: 8, classes: [{ id: "x", sources: 1, ratePerSource: 30, burst: 1, legitimate: true }] });
    q.advance(10);
    expect(q.queue.length).toBeLessThanOrEqual(8);
    expect(q.totals().droppedQueue).toBeGreaterThan(0);
  });
  it("rate limiting stops a heavy source but lets light sources through", () => {
    const classes = [
      { id: "users", sources: 50, ratePerSource: 0.5, burst: 1, legitimate: true },
      { id: "bot", sources: 2, ratePerSource: 100, burst: 1, legitimate: false },
    ];
    const q = new QueueModel({ serviceRate: 60, capacity: 30, rateLimit: 5, seed: 2, classes });
    q.advance(20);
    const legit = q.totals((c) => c.legitimate);
    const bad = q.totals((c) => !c.legitimate);
    expect(bad.droppedLimiter / bad.arrived).toBeGreaterThan(0.9);
    expect(legit.droppedLimiter).toBe(0);
  });
});

describe("reliability model", () => {
  const cfg = { totalPackets: 10, window: 4, timeout: 300, latency: 100, jitter: 40, dataLoss: 0, ackLoss: 0, seed: 1 };
  it("delivers everything in order without loss and without retransmissions", () => {
    const sim = new ReliabilitySim(cfg);
    sim.runToCompletion();
    expect(sim.done).toBe(true);
    expect(sim.deliveredInOrder).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(sim.stats.retransmissions).toBe(0);
  });
  it("retransmits after loss and still delivers every packet exactly once, in order", () => {
    const sim = new ReliabilitySim({ ...cfg, dataLoss: 0.3, ackLoss: 0.2, seed: 11 });
    sim.runToCompletion();
    expect(sim.done).toBe(true);
    expect(sim.stats.retransmissions).toBeGreaterThan(0);
    expect(sim.stats.timeouts).toBeGreaterThan(0);
    expect(sim.deliveredInOrder).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });
  it("detects duplicates when ACKs are lost", () => {
    const sim = new ReliabilitySim({ ...cfg, ackLoss: 0.5, seed: 4 });
    sim.runToCompletion();
    expect(sim.stats.duplicates).toBeGreaterThan(0);
    expect(new Set(sim.deliveredInOrder).size).toBe(10);
  });
  it("buffers out-of-order arrivals when jitter is large", () => {
    const sim = new ReliabilitySim({ ...cfg, jitter: 400, window: 8, timeout: 2000, seed: 3 });
    sim.runToCompletion();
    expect(sim.stats.outOfOrder).toBeGreaterThan(0);
    expect(sim.deliveredInOrder).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });
});

describe("loss experiment", () => {
  it("empirical loss approaches theory for large n", () => {
    const exp = runLossExperiment(0.2, 20000, 8);
    const s = summarizeLoss(exp);
    expect(s.observedLossRate).toBeCloseTo(0.2, 1);
    expect(s.meanAttempts).toBeCloseTo(1.25, 1);
    expect(s.retransmissions).toBeGreaterThan(0);
  });
  it("is reproducible from the seed", () => {
    expect(runLossExperiment(0.3, 100, 5)).toEqual(runLossExperiment(0.3, 100, 5));
  });
});
