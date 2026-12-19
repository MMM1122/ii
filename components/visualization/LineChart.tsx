"use client";
import { useT, type Text } from "@/lib/i18n";

export interface Series {
  label: Text;
  color: string;
  data: number[];
  dashed?: boolean;
}

/** Minimal responsive SVG line chart for live simulation series. */
export function LineChart({
  series,
  height = 140,
  yMax,
  yLabel,
  xLabel,
  formatY = (v) => (Math.abs(v) >= 100 ? v.toFixed(0) : v.toFixed(1)),
  markers,
}: {
  series: Series[];
  height?: number;
  yMax?: number;
  yLabel?: Text;
  xLabel?: Text;
  formatY?: (v: number) => string;
  markers?: { y: number; color: string; label: Text }[];
}) {
  const { t } = useT();
  const W = 600;
  const H = height;
  const pad = { l: 36, r: 8, t: 10, b: 20 };
  const n = Math.max(2, ...series.map((s) => s.data.length));
  const maxVal = yMax ?? Math.max(1, ...series.flatMap((s) => s.data), ...(markers?.map((m) => m.y) ?? []));
  const x = (i: number) => pad.l + (i / (n - 1)) * (W - pad.l - pad.r);
  const y = (v: number) => pad.t + (1 - Math.min(v, maxVal) / maxVal) * (H - pad.t - pad.b);
  const ticks = [0, 0.5, 1].map((f) => f * maxVal);
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ height }} preserveAspectRatio="none" role="img" aria-label={[yLabel ? t(yLabel) : null, series.map((s) => `${t(s.label)}: ${s.data.length ? formatY(s.data[s.data.length - 1]) : "–"}`).join(", ")].filter(Boolean).join(" · ")}>
        {ticks.map((v) => (
          <g key={v}>
            <line x1={pad.l} x2={W - pad.r} y1={y(v)} y2={y(v)} stroke="var(--line)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
            <text x={pad.l - 6} y={y(v) + 3} textAnchor="end" fontSize="10" fill="var(--faint)" fontFamily="var(--font-mono)">
              {formatY(v)}
            </text>
          </g>
        ))}
        {markers?.map((m, i) => (
          <line key={i} x1={pad.l} x2={W - pad.r} y1={y(m.y)} y2={y(m.y)} stroke={m.color} strokeDasharray="4 4" strokeWidth="1" vectorEffect="non-scaling-stroke" opacity={0.8} />
        ))}
        {series.map((s, si) =>
          s.data.length > 1 ? (
            <polyline
              key={si}
              fill="none"
              stroke={s.color}
              strokeWidth="1.6"
              strokeDasharray={s.dashed ? "5 4" : undefined}
              vectorEffect="non-scaling-stroke"
              points={s.data.map((v, i) => `${x(i + (n - s.data.length))},${y(v)}`).join(" ")}
            />
          ) : null,
        )}
        {xLabel && (
          <text x={W - pad.r} y={H - 4} textAnchor="end" fontSize="10" fill="var(--faint)">
            {t(xLabel)}
          </text>
        )}
      </svg>
      <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted">
        {yLabel && <span className="text-faint">{t(yLabel)}</span>}
        {series.map((s, i) => (
          <span key={i} className="inline-flex items-center gap-1.5">
            <span className="inline-block h-[2px] w-3" style={{ background: s.color }} />
            {t(s.label)}
          </span>
        ))}
        {markers?.map((m, i) => (
          <span key={`m${i}`} className="inline-flex items-center gap-1.5">
            <span className="inline-block h-0 w-3 border-t border-dashed" style={{ borderColor: m.color }} />
            {t(m.label)}
          </span>
        ))}
      </div>
    </div>
  );
}
