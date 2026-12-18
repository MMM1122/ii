import { describe, expect, it } from "vitest";
import { RaftSim, DEFAULT_RAFT } from "@/lib/distributed/raft";

describe("Raft simulation", () => {
  it("elects exactly one leader and replicates committed entries to a majority", () => {
    const sim = new RaftSim(DEFAULT_RAFT);
    sim.advanceTo(1000);
    expect(sim.leaders().length).toBe(1);
    for (let i = 0; i < 3; i++) expect(sim.clientRequest().ok).toBe(true);
    sim.advanceTo(1400);
    const leader = sim.leader()!;
    expect(leader.commitIndex).toBe(3);
    expect(sim.nodes.filter((n) => n.log.length >= 3).length).toBeGreaterThanOrEqual(sim.majority);
    expect(sim.committedLogsConsistent()).toBe(true);
  });

  it("re-elects after the leader crashes, keeping committed entries", () => {
    const sim = new RaftSim(DEFAULT_RAFT);
    sim.advanceTo(1000);
    sim.clientRequest();
    sim.advanceTo(1300);
    const old = sim.leader()!;
    sim.crash(old.id);
    sim.advanceTo(2500);
    const next = sim.leader()!;
    expect(next.id).not.toBe(old.id);
    expect(next.term).toBeGreaterThan(old.term);
    expect(next.log[0].cmd).toBe("x=1");
    sim.restart(old.id);
    sim.advanceTo(3200);
    expect(sim.nodes[old.id].role).toBe("follower");
    expect(sim.committedLogsConsistent()).toBe(true);
  });

  it("a leader in a minority partition cannot commit; the majority side elects a new leader and wins after healing", () => {
    const sim = new RaftSim(DEFAULT_RAFT);
    sim.advanceTo(1000);
    const old = sim.leader()!;
    const groups = sim.nodes.map((n) => (n.id === old.id || n.id === (old.id + 1) % 5 ? 0 : 1));
    sim.setPartition(groups);
    const r = sim.clientRequest(old.id);
    expect(r.ok).toBe(true);
    sim.advanceTo(2500);
    expect(sim.nodes[old.id].commitIndex).toBe(0);
    const majorityLeader = sim.leaders().find((n) => groups[n.id] === 1)!;
    expect(majorityLeader).toBeDefined();
    expect(sim.clientRequest(majorityLeader.id).ok).toBe(true);
    sim.advanceTo(3000);
    expect(majorityLeader.commitIndex).toBe(1);
    sim.setPartition(null);
    sim.advanceTo(4500);
    expect(sim.leaders().length).toBe(1);
    // The minority's uncommitted entry was replaced by the majority's committed one.
    expect(sim.nodes[old.id].log[0].cmd).toBe("x=2");
    expect(sim.committedLogsConsistent()).toBe(true);
    expect(sim.electionSafe()).toBe(true);
  });

  it("stays safe under message loss and is deterministic", () => {
    const run = () => {
      const sim = new RaftSim({ ...DEFAULT_RAFT, loss: 0.2, seed: 99 });
      for (let t = 500; t <= 6000; t += 250) {
        sim.advanceTo(t);
        if (t % 1000 === 0) sim.clientRequest();
        if (t === 3000 && sim.leader()) sim.crash(sim.leader()!.id);
      }
      return sim;
    };
    const a = run(), b = run();
    expect(a.committedLogsConsistent()).toBe(true);
    expect(a.electionSafe()).toBe(true);
    expect(a.events.map((e) => e.text)).toEqual(b.events.map((e) => e.text));
  });
});
