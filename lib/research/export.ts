/** Pure helpers for exporting notebook data. No DOM access here, so they are unit-testable. */

export interface ExportResult {
  source: string;
  label: string;
  at: number;
  params: Record<string, number | string | boolean>;
  metrics: Record<string, number | string>;
}

function csvCell(v: unknown): string {
  if (v === undefined || v === null) return "";
  const s = String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/**
 * Flattens results into one CSV table. Columns: source, label, timestamp, then every
 * parameter as `param.<key>` and every metric as `metric.<key>` (union across rows, sorted).
 */
export function resultsToCsv(results: ExportResult[]): string {
  const paramKeys = [...new Set(results.flatMap((r) => Object.keys(r.params)))].sort();
  const metricKeys = [...new Set(results.flatMap((r) => Object.keys(r.metrics)))].sort();
  const header = ["source", "label", "timestamp", ...paramKeys.map((k) => `param.${k}`), ...metricKeys.map((k) => `metric.${k}`)];
  const rows = results.map((r) => [
    r.source,
    r.label,
    new Date(r.at).toISOString(),
    ...paramKeys.map((k) => r.params[k]),
    ...metricKeys.map((k) => r.metrics[k]),
  ]);
  return [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\n") + "\n";
}

export function toJson(data: unknown): string {
  return JSON.stringify(data, null, 2) + "\n";
}

/** Triggers a client-side download. Data never leaves the browser. */
export function download(filename: string, content: string | Uint8Array, mime: string) {
  const blob = new Blob([content as BlobPart], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
