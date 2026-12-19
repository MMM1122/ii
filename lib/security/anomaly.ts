/**
 * Anomaly detection on synthetic traffic: a single feature (requests per
 * minute from a source) and a threshold detector. Ground-truth labels let us
 * compute a confusion matrix. Some benign traffic is unusual (backups, flash
 * crowds) and some malicious traffic is quiet (low-and-slow), so no threshold
 * is perfect.
 */
import { createRng } from "../engine/random";

export type RecordKind = "normal" | "backup" | "flash-crowd" | "flood" | "scan" | "low-slow";

export interface TrafficRecord {
  id: number;
  rpm: number;
  kind: RecordKind;
  malicious: boolean;
}

export const KIND_MALICIOUS: Record<RecordKind, boolean> = {
  normal: false,
  backup: false,
  "flash-crowd": false,
  flood: true,
  scan: true,
  "low-slow": true,
};

export function generateRecords(seed: number, count = 400): TrafficRecord[] {
  const rng = createRng(seed);
  const mix: { kind: RecordKind; share: number; mean: number; sd: number }[] = [
    { kind: "normal", share: 0.72, mean: 40, sd: 14 },
    { kind: "backup", share: 0.05, mean: 150, sd: 30 },
    { kind: "flash-crowd", share: 0.06, mean: 115, sd: 28 },
    { kind: "flood", share: 0.07, mean: 230, sd: 45 },
    { kind: "scan", share: 0.06, mean: 135, sd: 30 },
    { kind: "low-slow", share: 0.04, mean: 48, sd: 12 },
  ];
  const out: TrafficRecord[] = [];
  for (let i = 0; i < count; i++) {
    let r = rng.next();
    let m = mix[0];
    for (const x of mix) {
      r -= x.share;
      if (r <= 0) {
        m = x;
        break;
      }
    }
    const rpm = Math.max(1, Math.round(rng.normal(m.mean, m.sd)));
    out.push({ id: i, rpm, kind: m.kind, malicious: KIND_MALICIOUS[m.kind] });
  }
  return out;
}

export interface Confusion {
  tp: number;
  fp: number;
  tn: number;
  fn: number;
  precision: number;
  recall: number;
  falsePositiveRate: number;
  accuracy: number;
}

export function confusion(records: TrafficRecord[], threshold: number): Confusion {
  let tp = 0, fp = 0, tn = 0, fn = 0;
  for (const r of records) {
    const flagged = r.rpm >= threshold;
    if (flagged && r.malicious) tp++;
    else if (flagged && !r.malicious) fp++;
    else if (!flagged && r.malicious) fn++;
    else tn++;
  }
  return {
    tp,
    fp,
    tn,
    fn,
    precision: tp + fp ? tp / (tp + fp) : NaN,
    recall: tp + fn ? tp / (tp + fn) : NaN,
    falsePositiveRate: fp + tn ? fp / (fp + tn) : 0,
    accuracy: records.length ? (tp + tn) / records.length : 0,
  };
}
