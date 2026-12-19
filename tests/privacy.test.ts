import { describe, expect, it } from "vitest";
import { SITES, applyDefense, runFingerprinting, paddingSweep, type FingerprintConfig } from "@/lib/privacy/fingerprint";

const cfg = (over: Partial<FingerprintConfig> = {}): FingerprintConfig => ({
  siteIds: SITES.map((s) => s.id),
  trainPerSite: 20,
  testPerSite: 30,
  visit: { noise: 0.08, cacheProb: 0.1 },
  defense: { padBlock: 0, fixedCount: 0 },
  seed: 11,
  ...over,
});

describe("website fingerprinting from encrypted sizes", () => {
  it("identifies sites far above chance with no defense", () => {
    const r = runFingerprinting(cfg());
    expect(r.accuracy).toBeGreaterThan(0.85);
    expect(r.baseline).toBeCloseTo(1 / SITES.length);
    expect(r.overhead).toBe(0);
    expect(r.confusion.flat().reduce((a, b) => a + b, 0)).toBe(SITES.length * 30);
  });

  it("padding to large blocks plus a fixed record count drives accuracy towards chance at a large bandwidth cost", () => {
    const r = runFingerprinting(cfg({ defense: { padBlock: 524_288, fixedCount: 12 } }));
    expect(r.accuracy).toBeLessThan(0.35);
    expect(r.overhead).toBeGreaterThan(5);
  });

  it("padding alone leaves the record count, so some leakage remains", () => {
    const sweep = paddingSweep(cfg());
    for (let i = 1; i < sweep.length; i++) expect(sweep[i].overhead).toBeGreaterThanOrEqual(sweep[i - 1].overhead);
    const last = sweep[sweep.length - 1];
    expect(last.accuracy).toBeLessThan(sweep[0].accuracy);
    expect(last.accuracy).toBeGreaterThan(1 / SITES.length + 0.1);
  });

  it("applyDefense rounds up and adds dummies", () => {
    expect(applyDefense([100, 1500], { padBlock: 1024, fixedCount: 4 })).toEqual([1024, 2048, 1024, 1024]);
    expect(applyDefense([100], { padBlock: 0, fixedCount: 0 })).toEqual([100]);
  });

  it("is reproducible by seed", () => {
    expect(runFingerprinting(cfg()).confusion).toEqual(runFingerprinting(cfg()).confusion);
  });
});
