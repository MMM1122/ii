import { createRng, type Rng } from "./random";

/**
 * Round-based (one step = one RTT) model of TCP congestion control.
 *
 * Simplifications, stated explicitly:
 * - Time advances in whole RTT rounds; every flow has the same base RTT.
 * - A flow sends `floor(cwnd)` packets per round. The bottleneck forwards `capacity`
 *   packets per round; up to `buffer` more wait in the queue; the excess is dropped.
 * - Loss is detected at the end of the round. Reno and CUBIC treat it as a triple
 *   duplicate ACK (multiplicative decrease); Tahoe always restarts from cwnd = 1.
 * - CUBIC uses the RFC 9438 window curve with C = 0.4 and β = 0.7, with one RTT
 *   mapped to `rttSeconds`. TCP-friendly region, HyStart and pacing are omitted.
 */

export type Algorithm = "tahoe" | "reno" | "cubic";

export interface FlowConfig {
  algorithm: Algorithm;
  /** Round in which the flow starts sending. */
  start: number;
}

export interface CcConfig {
  flows: FlowConfig[];
  /** Bottleneck service in packets per RTT (bandwidth-delay product). */
  capacity: number;
  /** Bottleneck buffer in packets. */
  buffer: number;
  /** Independent random loss per packet (e.g. wireless errors). */
  randomLoss: number;
  initialSsthresh: number;
  rttSeconds: number;
  seed: number;
}

export interface FlowState {
  cwnd: number;
  ssthresh: number;
  phase: "idle" | "slow-start" | "avoidance";
  /** CUBIC: window before the last reduction and time of that reduction (seconds). */
  wMax: number;
  epochStart: number;
  delivered: number;
  losses: number;
}

export interface RoundSample {
  round: number;
  cwnd: number[];
  ssthresh: number[];
  sent: number[];
  delivered: number[];
  lost: boolean[];
  queue: number;
  /** RTT including queueing delay, in base-RTT units. */
  rtt: number;
  utilization: number;
}

export const CUBIC_C = 0.4;
export const CUBIC_BETA = 0.7;

export function cubicWindow(tSeconds: number, wMax: number): number {
  const k = Math.cbrt((wMax * (1 - CUBIC_BETA)) / CUBIC_C);
  return CUBIC_C * Math.pow(tSeconds - k, 3) + wMax;
}

/** Jain's fairness index: 1 when all equal, 1/n when one flow takes everything. */
export function jainIndex(xs: number[]): number {
  const n = xs.length;
  if (n === 0) return 1;
  const sum = xs.reduce((a, b) => a + b, 0);
  const sq = xs.reduce((a, b) => a + b * b, 0);
  return sq === 0 ? 1 : (sum * sum) / (n * sq);
}

export class CongestionControlSim {
  config: CcConfig;
  round = 0;
  flows: FlowState[] = [];
  history: RoundSample[] = [];
  private rng: Rng;

  constructor(config: CcConfig) {
    this.config = config;
    this.rng = createRng(config.seed);
    this.reset(config);
  }

  reset(config: CcConfig = this.config) {
    this.config = config;
    this.rng = createRng(config.seed);
    this.round = 0;
    this.history = [];
    this.flows = config.flows.map(() => ({
      cwnd: 0,
      ssthresh: config.initialSsthresh,
      phase: "idle" as const,
      wMax: 0,
      epochStart: 0,
      delivered: 0,
      losses: 0,
    }));
  }

  private onLoss(f: FlowState, algo: Algorithm) {
    f.losses++;
    const now = this.round * this.config.rttSeconds;
    if (algo === "tahoe") {
      f.ssthresh = Math.max(2, f.cwnd / 2);
      f.cwnd = 1;
      f.phase = "slow-start";
    } else if (algo === "reno") {
      f.ssthresh = Math.max(2, f.cwnd / 2);
      f.cwnd = f.ssthresh;
      f.phase = "avoidance";
    } else {
      f.wMax = f.cwnd;
      f.ssthresh = Math.max(2, f.cwnd * CUBIC_BETA);
      f.cwnd = f.ssthresh;
      f.epochStart = now;
      f.phase = "avoidance";
    }
  }

  private grow(f: FlowState, algo: Algorithm) {
    if (f.phase === "slow-start") {
      f.cwnd = Math.min(f.cwnd * 2, Math.max(f.ssthresh, f.cwnd + 1));
      if (f.cwnd >= f.ssthresh) {
        f.phase = "avoidance";
        if (algo === "cubic") {
          f.wMax = f.cwnd;
          f.epochStart = this.round * this.config.rttSeconds;
        }
      }
      return;
    }
    if (algo === "cubic") {
      const t = (this.round + 1) * this.config.rttSeconds - f.epochStart;
      const target = cubicWindow(t, f.wMax);
      // Follow the cubic curve (growth capped at 1.5x per RTT). RFC 9438 also has a TCP-friendly floor; omitted here.
      f.cwnd = Math.max(f.cwnd + 0.1, Math.min(target, f.cwnd * 1.5));
    } else {
      f.cwnd += 1;
    }
  }

  /** Advances one RTT round. */
  step(): RoundSample {
    const { capacity, buffer, randomLoss, flows: cfgFlows } = this.config;
    const r = this.round;
    for (let i = 0; i < this.flows.length; i++) {
      const f = this.flows[i];
      if (f.phase === "idle" && r >= cfgFlows[i].start) {
        f.phase = "slow-start";
        f.cwnd = 1;
      }
    }
    const sent = this.flows.map((f) => (f.phase === "idle" ? 0 : Math.max(1, Math.floor(f.cwnd))));
    const total = sent.reduce((a, b) => a + b, 0);
    const overflow = Math.max(0, total - capacity - buffer);
    const queue = Math.min(buffer, Math.max(0, total - capacity));
    // Overflow drops are shared in proportion to each flow's share of the offered load.
    const dropped = sent.map((s) => (total > 0 ? (overflow * s) / total : 0));
    const lost = sent.map((s, i) => {
      if (s === 0) return false;
      if (dropped[i] >= 0.5) return true;
      if (randomLoss > 0 && this.rng.next() < 1 - Math.pow(1 - randomLoss, s)) return true;
      return false;
    });
    const deliveredScale = total > 0 ? Math.min(total, capacity + buffer) / total : 0;
    const delivered = sent.map((s) => s * deliveredScale);
    const sample: RoundSample = {
      round: r,
      cwnd: this.flows.map((f) => f.cwnd),
      ssthresh: this.flows.map((f) => f.ssthresh),
      sent,
      delivered,
      lost,
      queue,
      rtt: 1 + queue / capacity,
      utilization: Math.min(1, total / capacity),
    };
    this.flows.forEach((f, i) => {
      if (f.phase === "idle") return;
      f.delivered += delivered[i];
      if (lost[i]) this.onLoss(f, cfgFlows[i].algorithm);
      else this.grow(f, cfgFlows[i].algorithm);
    });
    this.history.push(sample);
    this.round++;
    return sample;
  }

  run(rounds: number) {
    for (let i = 0; i < rounds; i++) this.step();
  }

  /** Mean throughput (packets/RTT) of each flow over the last `window` rounds. */
  recentThroughput(window = 40): number[] {
    const h = this.history.slice(-window);
    return this.flows.map((_, i) => (h.length ? h.reduce((a, s) => a + s.delivered[i], 0) / h.length : 0));
  }
}
