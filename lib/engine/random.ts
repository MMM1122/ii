/**
 * Seeded pseudo-random number generator (mulberry32).
 * Every simulation receives its randomness from here so that the same seed
 * always reproduces the same experiment.
 */
export interface Rng {
  /** Uniform float in [0, 1). */
  next(): number;
  /** Uniform integer in [min, max] inclusive. */
  int(min: number, max: number): number;
  /** Returns true with probability p. */
  chance(p: number): boolean;
  /** Standard normal sample (Box–Muller). */
  normal(mean?: number, sd?: number): number;
  /** Exponential sample with the given rate (events per unit time). */
  exponential(rate: number): number;
  /** Poisson-distributed count with the given mean (Knuth; fine for small means). */
  poisson(mean: number): number;
  pick<T>(items: readonly T[]): T;
  /** Current internal state, so a stream can be resumed. */
  state(): number;
}

export function hashSeed(input: string | number): number {
  const s = String(input);
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function createRng(seed: number | string): Rng {
  let a = typeof seed === "number" ? seed >>> 0 : hashSeed(seed);
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const rng: Rng = {
    next,
    int: (min, max) => Math.floor(next() * (max - min + 1)) + min,
    chance: (p) => next() < p,
    normal: (mean = 0, sd = 1) => {
      let u = 0;
      while (u === 0) u = next();
      const v = next();
      return mean + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    },
    exponential: (rate) => {
      if (rate <= 0) return Infinity;
      let u = 0;
      while (u === 0) u = next();
      return -Math.log(u) / rate;
    },
    poisson: (mean) => {
      if (mean <= 0) return 0;
      if (mean > 50) return Math.max(0, Math.round(rng.normal(mean, Math.sqrt(mean))));
      const L = Math.exp(-mean);
      let k = 0;
      let p = 1;
      do {
        k++;
        p *= next();
      } while (p > L);
      return k - 1;
    },
    pick: (items) => items[Math.floor(next() * items.length)],
    state: () => a,
  };
  return rng;
}
