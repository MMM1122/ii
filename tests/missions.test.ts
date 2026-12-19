import { describe, expect, it } from "vitest";
import { MISSIONS, MISSION_BY_ID, type MissionContext } from "@/lib/content/missions";
import { playgroundScenarios } from "@/lib/content/topologies";
import { PacketSimulation, computeRoute } from "@/lib/engine/packetSim";
import { DEFAULT_RULES, type FirewallRule, type Protocol } from "@/lib/security/firewall";
import type { Topology } from "@/lib/engine/graph";
import { TOPIC_BY_ID } from "@/lib/content/curriculum";

/** A tiny stand-in for the Playground: a scenario, an engine and the learner's choices. */
function setup(scenarioId: string) {
  const sc = playgroundScenarios().find((s) => s.id === scenarioId)!;
  let topology: Topology = sc.topology;
  let rules: FirewallRule[] = sc.rules ?? DEFAULT_RULES;
  const sim = new PacketSimulation(topology, { seed: 317, rules });
  const state = { source: sc.source as string | null, destination: sc.destination as string | null, port: 443, protocol: "TCP" as Protocol };
  const ctx = (): MissionContext => ({
    totals: sim.totals,
    topology,
    route: state.source && state.destination ? computeRoute(topology, state.source, state.destination) : null,
    source: state.source,
    destination: state.destination,
    port: state.port,
    nodeStats: (id) => sim.nodes.get(id),
  });
  return {
    sim,
    state,
    ctx,
    editTopology(fn: (t: Topology) => Topology) {
      topology = fn(topology);
      sim.setTopology(topology);
    },
    setRules(next: FirewallRule[]) {
      rules = next;
      sim.setRules(rules);
    },
    send(count: number) {
      sim.sendPackets(state.source!, state.destination!, count, { protocol: state.protocol, port: state.port });
      sim.runUntilIdle();
    },
  };
}

const linkPatch = (t: Topology, a: string, b: string, patch: object): Topology => ({
  ...t,
  links: t.links.map((l) => ((l.source === a && l.target === b) || (l.source === b && l.target === a) ? { ...l, ...patch } : l)),
});
const nodePatch = (t: Topology, id: string, patch: object): Topology => ({ ...t, nodes: t.nodes.map((n) => (n.id === id ? { ...n, ...patch } : n)) });

describe("playground missions", () => {
  it("reference real scenarios and lessons, with unique ids", () => {
    const ids = new Set(playgroundScenarios().map((s) => s.id));
    expect(new Set(MISSIONS.map((m) => m.id)).size).toBe(MISSIONS.length);
    for (const m of MISSIONS) {
      expect(ids.has(m.scenario), m.id).toBe(true);
      expect(TOPIC_BY_ID[m.topic], m.id).toBeDefined();
      expect(m.goal.zh.length).toBeGreaterThan(0);
    }
  });

  it("none is complete on a freshly loaded scenario", () => {
    for (const m of MISSIONS) expect(m.check(setup(m.scenario).ctx()), m.id).toBe(false);
  });

  it("first-delivery: sending 5 packets completes it", () => {
    const s = setup("client-server");
    s.send(5);
    expect(MISSION_BY_ID["first-delivery"].check(s.ctx())).toBe(true);
  });

  it("detour: raising the R2–R4 cost sends traffic through R5", () => {
    const s = setup("multi-router");
    s.send(1);
    expect(MISSION_BY_ID.detour.check(s.ctx())).toBe(false);
    s.editTopology((t) => linkPatch(t, "r2", "r4", { cost: 20 }));
    s.send(1);
    expect(s.ctx().route!.path).toContain("r5");
    expect(MISSION_BY_ID.detour.check(s.ctx())).toBe(true);
  });

  it("detour: deleting a link does not count", () => {
    const s = setup("multi-router");
    s.editTopology((t) => ({ ...t, links: t.links.filter((l) => !(l.source === "r2" && l.target === "r4")) }));
    s.send(1);
    expect(MISSION_BY_ID.detour.check(s.ctx())).toBe(false);
  });

  it("no-route: taking RC–RD down makes the server unreachable", () => {
    const s = setup("failure");
    s.editTopology((t) => linkPatch(t, "rc", "rd", { up: false }));
    s.send(1);
    expect(MISSION_BY_ID["no-route"].check(s.ctx())).toBe(true);
  });

  it("overflow and absorb: a 40-packet burst overflows, a bigger buffer absorbs it", () => {
    const a = setup("congested");
    a.send(40);
    expect(MISSION_BY_ID.overflow.check(a.ctx())).toBe(true);
    expect(MISSION_BY_ID.absorb.check(a.ctx())).toBe(false);

    const b = setup("congested");
    b.editTopology((t) => nodePatch(t, "bottle", { queueCapacity: 60 }));
    b.send(40);
    expect(MISSION_BY_ID.absorb.check(b.ctx())).toBe(true);
  });

  it("lossy: a 50% lossy link loses at least one of 20 packets", () => {
    const s = setup("client-server");
    s.editTopology((t) => linkPatch(t, "router", "server", { loss: 0.5 }));
    s.send(20);
    expect(MISSION_BY_ID.lossy.check(s.ctx())).toBe(true);
  });

  it("firewall: 443 is delivered, 5432 is blocked", () => {
    const s = setup("protected");
    s.send(1);
    s.state.port = 5432;
    s.send(1);
    expect(MISSION_BY_ID.firewall.check(s.ctx())).toBe(true);
  });

  it("open-db: needs an allow for TCP/5432 above the deny, and 443 to the database does not count", () => {
    const s = setup("protected");
    s.state.destination = "db";
    s.send(1); // TCP/443 to the database is allowed by rule p1, but is not the goal
    expect(MISSION_BY_ID["open-db"].check(s.ctx())).toBe(false);
    s.state.port = 5432;
    s.send(1);
    expect(MISSION_BY_ID["open-db"].check(s.ctx())).toBe(false);
    s.setRules([{ id: "x", action: "allow", protocol: "TCP", port: 5432 }, ...playgroundScenarios().find((x) => x.id === "protected")!.rules!]);
    s.send(1);
    expect(MISSION_BY_ID["open-db"].check(s.ctx())).toBe(true);
  });
});

describe("guided path", () => {
  it("starts with nothing done and finishes when every stop's evidence exists", async () => {
    const { GUIDED_PATH, DIJKSTRA_PREDICT_KEY } = await import("@/lib/content/path");
    const { missionKey } = await import("@/lib/content/missions");
    const empty = { topics: {}, labs: {}, experiments: {}, practice: {} };
    expect(GUIDED_PATH.filter((s) => s.done(empty))).toEqual([]);
    const full = {
      topics: { a: "mastered", b: "mastered", c: "mastered" },
      labs: { journey: 1, protocols: 1, "math-congestion": 1 },
      experiments: { [missionKey("first-delivery")]: true, [missionKey("detour")]: true, [DIJKSTRA_PREDICT_KEY]: true, confidentiality: true },
      practice: Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`q${i}`, {}])),
    };
    expect(GUIDED_PATH.every((s) => s.done(full))).toBe(true);
    expect(new Set(GUIDED_PATH.map((s) => s.id)).size).toBe(GUIDED_PATH.length);
  });
});
