/**
 * Queue Model: a single-server FIFO queue with a finite buffer, fed by one or
 * more traffic classes. Shared by the Network Congestion lab and the
 * Availability (resource exhaustion) security experiment.
 *
 * Time advances in fixed ticks. Arrivals are Poisson "burst events"; each
 * burst event delivers `burst` packets from one randomly chosen source. The
 * server drains `serviceRate` packets per second (deterministic service).
 * An optional per-source token-bucket rate limiter drops packets before they
 * reach the queue.
 */
import { createRng, type Rng } from "./random";

export interface TrafficClass {
  id: string;
  /** Number of distinct sources in this class. */
  sources: number;
  /** Mean packets per second sent by each source. */
  ratePerSource: number;
  /** Packets per burst event (1 = smooth Poisson). */
  burst: number;
  /** Ground truth: is this traffic legitimate? Used to score defenses. */
  legitimate: boolean;
}

export interface QueueConfig {
  serviceRate: number;
  capacity: number;
  classes: TrafficClass[];
  /** Per-source limit in packets per second; null disables rate limiting. */
  rateLimit: number | null;
  seed: number;
}

export interface ClassCounters {
  arrived: number;
  served: number;
  droppedQueue: number;
  droppedLimiter: number;
  delaySum: number;
}

export interface QueueSample {
  t: number;
  queue: number;
  drops: number;
  throughput: number;
  delay: number;
  lossRate: number;
}

export interface QueueVisualEvent {
  t: number;
  kind: "arrive" | "drop" | "limit" | "serve";
  cls: number;
}

interface Waiting {
  cls: number;
  t: number;
}

export class QueueModel {
  config: QueueConfig;
  time = 0;
  queue: Waiting[] = [];
  counters: ClassCounters[] = [];
  history: QueueSample[] = [];
  visual: QueueVisualEvent[] = [];
  private rng: Rng;
  private credit = 0;
  private tokens = new Map<string, number>();
  private recentServed: number[] = [];
  private recentDelay: number[] = [];
  private nextSampleAt = 0;
  readonly sampleInterval = 0.1;
  readonly historyLimit = 600;

  constructor(config: QueueConfig) {
    this.config = config;
    this.rng = createRng(config.seed);
    this.counters = config.classes.map(emptyCounters);
  }

  /** Change parameters without resetting accumulated state. */
  update(config: Partial<QueueConfig>) {
    const classesChanged = config.classes && config.classes.length !== this.config.classes.length;
    this.config = { ...this.config, ...config };
    if (classesChanged) this.counters = this.config.classes.map(emptyCounters);
    while (this.queue.length > this.config.capacity) {
      const w = this.queue.pop()!;
      if (this.counters[w.cls]) this.counters[w.cls].droppedQueue++;
    }
  }

  reset(seed = this.config.seed) {
    this.config = { ...this.config, seed };
    this.rng = createRng(seed);
    this.time = 0;
    this.queue = [];
    this.counters = this.config.classes.map(emptyCounters);
    this.history = [];
    this.visual = [];
    this.credit = 0;
    this.tokens.clear();
    this.recentServed = [];
    this.recentDelay = [];
    this.nextSampleAt = 0;
  }

  /** Advance the model by dt seconds (internally split into ≤10 ms ticks). */
  advance(dt: number) {
    let remaining = dt;
    while (remaining > 1e-9) {
      const h = Math.min(0.01, remaining);
      this.tick(h);
      remaining -= h;
    }
  }

  private tick(h: number) {
    const { classes, capacity, serviceRate, rateLimit } = this.config;
    const t0 = this.time;
    this.time += h;

    // Refill token buckets (bucket depth = one second of allowance, at least 1).
    if (rateLimit !== null) {
      const depth = Math.max(1, rateLimit);
      for (const [k, v] of this.tokens) this.tokens.set(k, Math.min(depth, v + rateLimit * h));
    }

    // Arrivals.
    classes.forEach((c, ci) => {
      const burst = Math.max(1, Math.round(c.burst));
      const eventRate = (c.sources * c.ratePerSource) / burst;
      const events = this.rng.poisson(eventRate * h);
      for (let e = 0; e < events; e++) {
        const src = `${c.id}:${this.rng.int(0, Math.max(0, c.sources - 1))}`;
        for (let b = 0; b < burst; b++) {
          const at = t0 + this.rng.next() * h;
          this.counters[ci].arrived++;
          if (rateLimit !== null) {
            const depth = Math.max(1, rateLimit);
            const tk = this.tokens.has(src) ? this.tokens.get(src)! : depth;
            if (tk < 1) {
              this.tokens.set(src, tk);
              this.counters[ci].droppedLimiter++;
              this.pushVisual({ t: at, kind: "limit", cls: ci });
              continue;
            }
            this.tokens.set(src, tk - 1);
          }
          if (this.queue.length >= capacity) {
            this.counters[ci].droppedQueue++;
            this.pushVisual({ t: at, kind: "drop", cls: ci });
          } else {
            this.queue.push({ cls: ci, t: at });
            this.pushVisual({ t: at, kind: "arrive", cls: ci });
          }
        }
      }
    });

    // Service: deterministic rate; idle capacity cannot be banked beyond one packet.
    this.credit += serviceRate * h;
    while (this.credit >= 1 && this.queue.length > 0) {
      const w = this.queue.shift()!;
      this.credit -= 1;
      const delay = this.time - w.t;
      this.counters[w.cls].served++;
      this.counters[w.cls].delaySum += delay;
      this.recentServed.push(this.time);
      this.recentDelay.push(delay);
      this.pushVisual({ t: this.time, kind: "serve", cls: w.cls });
    }
    if (this.queue.length === 0) this.credit = Math.min(this.credit, 1);

    // Sampling for charts.
    if (this.time >= this.nextSampleAt) {
      this.nextSampleAt = this.time + this.sampleInterval;
      const windowStart = this.time - 1;
      while (this.recentServed.length && this.recentServed[0] < windowStart) {
        this.recentServed.shift();
        this.recentDelay.shift();
      }
      const totals = this.totals();
      this.history.push({
        t: this.time,
        queue: this.queue.length,
        drops: totals.droppedQueue + totals.droppedLimiter,
        throughput: this.recentServed.length,
        delay: this.recentDelay.length ? this.recentDelay.reduce((a, b) => a + b, 0) / this.recentDelay.length : 0,
        lossRate: totals.arrived ? (totals.droppedQueue + totals.droppedLimiter) / totals.arrived : 0,
      });
      if (this.history.length > this.historyLimit) this.history.shift();
    }
  }

  private pushVisual(e: QueueVisualEvent) {
    this.visual.push(e);
    if (this.visual.length > 400) this.visual.splice(0, this.visual.length - 400);
  }

  totals(filter?: (c: TrafficClass) => boolean): ClassCounters {
    const out = emptyCounters();
    this.counters.forEach((c, i) => {
      if (filter && !filter(this.config.classes[i])) return;
      out.arrived += c.arrived;
      out.served += c.served;
      out.droppedQueue += c.droppedQueue;
      out.droppedLimiter += c.droppedLimiter;
      out.delaySum += c.delaySum;
    });
    return out;
  }

  /** Offered load ρ = λ / μ. */
  utilization() {
    const lambda = this.config.classes.reduce((s, c) => s + c.sources * c.ratePerSource, 0);
    return this.config.serviceRate > 0 ? lambda / this.config.serviceRate : Infinity;
  }
}

function emptyCounters(): ClassCounters {
  return { arrived: 0, served: 0, droppedQueue: 0, droppedLimiter: 0, delaySum: 0 };
}
