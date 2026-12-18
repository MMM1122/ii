import { describe, expect, it } from "vitest";
import { CongestionControlSim, cubicWindow, jainIndex, CUBIC_BETA, CUBIC_C, type CcConfig } from "@/lib/engine/congestionControl";

const base = (over: Partial<CcConfig> = {}): CcConfig => ({
  flows: [{ algorithm: "reno", start: 0 }],
  capacity: 40,
  buffer: 10,
  randomLoss: 0,
  initialSsthresh: 64,
  rttSeconds: 0.1,
  seed: 1,
  ...over,
});

describe("TCP congestion control model", () => {
  it("slow start doubles cwnd each RTT while there is no loss", () => {
    const sim = new CongestionControlSim(base({ capacity: 1000, buffer: 0 }));
    sim.run(5);
    expect(sim.history.map((s) => s.cwnd[0])).toEqual([1, 2, 4, 8, 16]);
  });

  it("switches to additive increase at ssthresh", () => {
    const sim = new CongestionControlSim(base({ capacity: 1000, initialSsthresh: 8 }));
    sim.run(7);
    expect(sim.history.map((s) => s.cwnd[0])).toEqual([1, 2, 4, 8, 9, 10, 11]);
  });

  it("Reno halves cwnd on loss (sawtooth) and never exceeds capacity + buffer for long", () => {
    const sim = new CongestionControlSim(base());
    sim.run(200);
    const lossRounds = sim.history.filter((s) => s.lost[0]);
    expect(lossRounds.length).toBeGreaterThan(3);
    for (const s of lossRounds.slice(1)) {
      const next = sim.history[s.round + 1];
      expect(next.cwnd[0]).toBeCloseTo(Math.max(2, s.cwnd[0] / 2), 5);
    }
    expect(Math.max(...sim.history.slice(50).map((s) => s.sent[0]))).toBeLessThanOrEqual(51);
  });

  it("Tahoe restarts from cwnd = 1 after a loss", () => {
    const sim = new CongestionControlSim(base({ flows: [{ algorithm: "tahoe", start: 0 }] }));
    sim.run(120);
    const loss = sim.history.find((s, i) => i > 10 && s.lost[0])!;
    expect(sim.history[loss.round + 1].cwnd[0]).toBe(1);
  });

  it("CUBIC curve passes through W_max at t = K and reduces by β", () => {
    const wMax = 100;
    const k = Math.cbrt((wMax * (1 - CUBIC_BETA)) / CUBIC_C);
    expect(cubicWindow(k, wMax)).toBeCloseTo(wMax, 9);
    expect(cubicWindow(0, wMax)).toBeCloseTo(wMax * CUBIC_BETA, 9);
    const sim = new CongestionControlSim(base({ flows: [{ algorithm: "cubic", start: 0 }] }));
    sim.run(200);
    const loss = sim.history.find((s, i) => i > 10 && s.lost[0])!;
    expect(sim.history[loss.round + 1].cwnd[0]).toBeCloseTo(loss.cwnd[0] * CUBIC_BETA, 5);
  });

  it("two Reno flows converge towards a fair share (AIMD)", () => {
    const sim = new CongestionControlSim(base({ flows: [{ algorithm: "reno", start: 0 }, { algorithm: "reno", start: 60 }], capacity: 60, buffer: 15 }));
    sim.run(600);
    expect(jainIndex(sim.recentThroughput(200))).toBeGreaterThan(0.95);
  });

  it("random loss lowers throughput and runs are reproducible by seed", () => {
    const clean = new CongestionControlSim(base({ capacity: 80, buffer: 20 }));
    const lossy = new CongestionControlSim(base({ capacity: 80, buffer: 20, randomLoss: 0.01, seed: 7 }));
    const lossy2 = new CongestionControlSim(base({ capacity: 80, buffer: 20, randomLoss: 0.01, seed: 7 }));
    clean.run(300); lossy.run(300); lossy2.run(300);
    expect(lossy.recentThroughput(200)[0]).toBeLessThan(clean.recentThroughput(200)[0]);
    expect(lossy.history.map((s) => s.cwnd[0])).toEqual(lossy2.history.map((s) => s.cwnd[0]));
  });

  it("Jain index bounds", () => {
    expect(jainIndex([5, 5])).toBe(1);
    expect(jainIndex([10, 0])).toBe(0.5);
  });
});
