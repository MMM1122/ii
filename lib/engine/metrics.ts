/**
 * Metrics Collector: bounded time series plus running summary statistics.
 */
export interface Sample {
  t: number;
  [key: string]: number;
}

export class MetricsCollector {
  private samples: Sample[] = [];
  constructor(private readonly capacity = 600) {}

  record(sample: Sample) {
    this.samples.push(sample);
    if (this.samples.length > this.capacity) this.samples.splice(0, this.samples.length - this.capacity);
  }

  series(): Sample[] {
    return this.samples;
  }

  last(): Sample | undefined {
    return this.samples[this.samples.length - 1];
  }

  clear() {
    this.samples = [];
  }
}

export function mean(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

export function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx];
}

/** Converts a cumulative counter into a windowed rate series (e.g. requests served per second). */
export class RateMeter {
  values: number[] = [];
  private acc = 0;
  private last = 0;
  constructor(private window: number, private maxSamples: number) {}
  reset() {
    this.values = [];
    this.acc = 0;
    this.last = 0;
  }
  /** Adds dt seconds with the counter's current total. Returns true when a new sample was recorded. */
  add(dt: number, total: number): boolean {
    this.acc += dt;
    if (this.acc < this.window) return false;
    this.values = [...this.values, (total - this.last) / this.acc].slice(-this.maxSamples);
    this.last = total;
    this.acc = 0;
    return true;
  }
}
