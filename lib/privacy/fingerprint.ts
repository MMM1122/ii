/**
 * Synthetic website-fingerprinting experiment.
 *
 * An on-path observer cannot read encrypted content, but can see the sizes and
 * directions of encrypted records. Each fictional site loads a characteristic set
 * of resources, so the sequence of response sizes acts as a fingerprint. The
 * attacker records labelled training visits, then classifies new visits with a
 * nearest-neighbour rule on simple size features.
 *
 * Simplifications: one record per resource, no timing, no HTTP/2 multiplexing or
 * TCP segmentation effects, and Gaussian size noise. All sites and data are fictional.
 */
import { createRng, type Rng } from "@/lib/engine/random";

export interface SiteProfile {
  id: string;
  name: string;
  /** Approximate response sizes in bytes; the first is the HTML document. */
  objects: number[];
  sensitive?: boolean;
}

export const SITES: SiteProfile[] = [
  { id: "news", name: "news.example.test", objects: [48_000, 120_000, 95_000, 64_000, 31_000, 22_000, 18_000, 9_000, 7_500, 4_200, 3_100, 2_400] },
  { id: "clinic", name: "clinic.example.test", objects: [21_000, 54_000, 12_000, 3_800, 2_200], sensitive: true },
  { id: "bank", name: "bank.example.test", objects: [16_000, 210_000, 8_400, 1_900], sensitive: true },
  { id: "forum", name: "forum.example.test", objects: [36_000, 41_000, 15_000, 14_000, 13_500, 6_000, 5_800, 1_200] },
  { id: "video", name: "video.example.test", objects: [28_000, 380_000, 450_000, 440_000, 12_000, 3_000] },
  { id: "search", name: "search.example.test", objects: [14_000, 30_000, 2_100] },
  { id: "jobs", name: "jobs.example.test", objects: [33_000, 88_000, 17_000, 16_500, 4_400, 2_000, 1_100] },
  { id: "support", name: "support-group.example.test", objects: [19_000, 47_000, 11_000, 3_900, 2_500, 1_000], sensitive: true },
];

export interface VisitOptions {
  /** Relative standard deviation of each resource's size (dynamic content). */
  noise: number;
  /** Probability that a non-HTML resource is served from cache (absent). */
  cacheProb: number;
}

export interface Defense {
  /** Pad every record up to a multiple of this many bytes (0 = off). */
  padBlock: number;
  /** Add dummy records so every visit has the same number of records. */
  fixedCount: number;
}

export function simulateVisit(site: SiteProfile, rng: Rng, opt: VisitOptions): number[] {
  const out: number[] = [];
  site.objects.forEach((size, i) => {
    if (i > 0 && rng.next() < opt.cacheProb) return;
    out.push(Math.max(200, Math.round(size * (1 + opt.noise * rng.normal()))));
  });
  // Resources after the HTML may arrive in a different order.
  for (let i = out.length - 1; i > 1; i--) {
    const j = 1 + Math.floor(rng.next() * i);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function applyDefense(trace: number[], d: Defense): number[] {
  let t = d.padBlock > 0 ? trace.map((s) => Math.ceil(s / d.padBlock) * d.padBlock) : trace.slice();
  if (d.fixedCount > 0 && t.length < d.fixedCount) {
    const filler = d.padBlock > 0 ? d.padBlock : 1_000;
    t = [...t, ...Array.from({ length: d.fixedCount - t.length }, () => filler)];
  }
  return t;
}

const BINS = [0, 2_000, 5_000, 10_000, 20_000, 50_000, 100_000, 200_000, Infinity];

/** Features: log record count, log total bytes, and a log-scaled size histogram. */
export function features(trace: number[]): number[] {
  const hist = new Array(BINS.length - 1).fill(0);
  for (const s of trace) {
    const k = BINS.findIndex((b, i) => s >= b && s < BINS[i + 1]);
    hist[k]++;
  }
  const total = trace.reduce((a, b) => a + b, 0);
  return [Math.log1p(trace.length) * 2, Math.log1p(total) / 2, ...hist.map((h) => Math.log1p(h))];
}

function dist(a: number[], b: number[]) {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += (a[i] - b[i]) ** 2;
  return s;
}

export interface FingerprintConfig {
  siteIds: string[];
  trainPerSite: number;
  testPerSite: number;
  visit: VisitOptions;
  defense: Defense;
  seed: number;
}

export interface FingerprintResult {
  accuracy: number;
  baseline: number;
  /** Extra bytes sent because of the defense, relative to undefended traffic. */
  overhead: number;
  /** confusion[actual][predicted] counts, in siteIds order. */
  confusion: number[][];
  examples: { siteId: string; raw: number[]; observed: number[] }[];
  sensitiveRecall: number | null;
}

export function runFingerprinting(cfg: FingerprintConfig): FingerprintResult {
  const rng = createRng(cfg.seed);
  const sites = cfg.siteIds.map((id) => SITES.find((s) => s.id === id)!).filter(Boolean);
  const train: { label: number; f: number[] }[] = [];
  sites.forEach((s, label) => {
    for (let i = 0; i < cfg.trainPerSite; i++) train.push({ label, f: features(applyDefense(simulateVisit(s, rng, cfg.visit), cfg.defense)) });
  });
  const confusion = sites.map(() => sites.map(() => 0));
  let correct = 0, total = 0, rawBytes = 0, sentBytes = 0;
  const examples: FingerprintResult["examples"] = [];
  sites.forEach((s, label) => {
    for (let i = 0; i < cfg.testPerSite; i++) {
      const raw = simulateVisit(s, rng, cfg.visit);
      const observed = applyDefense(raw, cfg.defense);
      if (i === 0) examples.push({ siteId: s.id, raw, observed });
      rawBytes += raw.reduce((a, b) => a + b, 0);
      sentBytes += observed.reduce((a, b) => a + b, 0);
      const f = features(observed);
      let best = -1, bestD = Infinity;
      for (const t of train) {
        const d = dist(f, t.f);
        if (d < bestD) { bestD = d; best = t.label; }
      }
      confusion[label][best]++;
      if (best === label) correct++;
      total++;
    }
  });
  const sens = sites.map((s, i) => (s.sensitive ? i : -1)).filter((i) => i >= 0);
  const sensitiveRecall = sens.length ? sens.reduce((a, i) => a + confusion[i][i], 0) / (sens.length * cfg.testPerSite) : null;
  return {
    accuracy: total ? correct / total : 0,
    baseline: sites.length ? 1 / sites.length : 0,
    overhead: rawBytes ? sentBytes / rawBytes - 1 : 0,
    confusion,
    examples,
    sensitiveRecall,
  };
}

export const PAD_STEPS = [0, 512, 2_048, 8_192, 32_768, 131_072, 524_288];

export function paddingSweep(cfg: FingerprintConfig): { padBlock: number; accuracy: number; overhead: number }[] {
  return PAD_STEPS.map((padBlock) => {
    const r = runFingerprinting({ ...cfg, defense: { ...cfg.defense, padBlock } });
    return { padBlock, accuracy: r.accuracy, overhead: r.overhead };
  });
}
