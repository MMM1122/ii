"use client";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { useT, l, type Text } from "@/lib/i18n";

export function PageHeader({ eyebrow, title, lead, children }: { eyebrow?: Text; title: Text; lead?: Text; children?: ReactNode }) {
  const { t } = useT();
  return (
    <div className="border-b border-line">
      <div className="mx-auto max-w-[1440px] px-5 pb-8 pt-10">
        {eyebrow && <p className="mb-3 font-mono text-[11px] uppercase tracking-[0.18em] text-cyan">{t(eyebrow)}</p>}
        <h1 className="text-3xl font-semibold tracking-tight text-fg md:text-[40px] md:leading-[1.1]">{t(title)}</h1>
        {lead && <p className="mt-4 max-w-3xl text-[15px] leading-relaxed text-muted">{t(lead)}</p>}
        {children}
      </div>
    </div>
  );
}

export function Panel({
  title,
  subtitle,
  actions,
  children,
  className = "",
  bodyClassName = "p-4",
}: {
  title?: Text;
  subtitle?: Text;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  const { t } = useT();
  return (
    <section className={`rounded-xl border border-line bg-panel ${className}`}>
      {(title || actions) && (
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-4 py-3">
          <div>
            {title && <h2 className="text-[13px] font-medium text-fg">{t(title)}</h2>}
            {subtitle && <p className="mt-0.5 text-[12px] text-muted">{t(subtitle)}</p>}
          </div>
          {actions && <div className="flex max-w-full flex-wrap items-center gap-2">{actions}</div>}
        </div>
      )}
      <div className={bodyClassName}>{children}</div>
    </section>
  );
}

type Variant = "primary" | "ghost" | "subtle" | "danger";
export function Button({
  variant = "subtle",
  size = "md",
  className = "",
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: "sm" | "md" }) {
  const v: Record<Variant, string> = {
    primary: "bg-cyan text-bg hover:opacity-90 border border-transparent font-medium",
    ghost: "border border-transparent text-muted hover:text-fg hover:bg-panel-2",
    subtle: "border border-line bg-panel-2/60 text-fg hover:border-line-strong",
    danger: "border border-red/40 text-red hover:bg-red/10",
  };
  const s = size === "sm" ? "h-7 px-2.5 text-[12px]" : "h-8 px-3 text-[13px]";
  return (
    <button
      type="button"
      className={`inline-flex items-center justify-center gap-1.5 rounded-md transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${v[variant]} ${s} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

export function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
  format,
  hint,
  disabled,
}: {
  label: Text;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
  format?: (v: number) => string;
  hint?: Text;
  disabled?: boolean;
}) {
  const { t } = useT();
  const id = `s-${t(label).replace(/\W+/g, "-")}`;
  return (
    <div className={disabled ? "opacity-50" : ""}>
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-[12px] text-muted">{t(label)}</label>
        <span className="font-mono text-[12px] text-fg">{format ? format(value) : value}</span>
      </div>
      <input id={id} type="range" min={min} max={max} step={step} value={value} disabled={disabled} onChange={(e) => onChange(Number(e.target.value))} />
      {hint && <p className="text-[11px] text-faint">{t(hint)}</p>}
    </div>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  size = "md",
  ariaLabel,
}: {
  options: { value: T; label: Text }[];
  value: T;
  onChange: (v: T) => void;
  size?: "sm" | "md";
  ariaLabel?: string;
}) {
  const { t } = useT();
  return (
    <div role="radiogroup" aria-label={ariaLabel} className="inline-flex flex-wrap rounded-lg border border-line bg-panel-2/50 p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={`rounded-md ${size === "sm" ? "px-2 py-0.5 text-[11.5px]" : "px-3 py-1 text-[12.5px]"} transition-colors ${
            value === o.value ? "bg-panel text-fg shadow-[0_0_0_1px_var(--line-strong)]" : "text-muted hover:text-fg"
          }`}
        >
          {t(o.label)}
        </button>
      ))}
    </div>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: Text }) {
  const { t } = useT();
  return (
    <label className="inline-flex cursor-pointer items-center gap-2 text-[12.5px] text-muted select-none">
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative h-4 w-7 rounded-full transition-colors ${checked ? "bg-cyan" : "bg-line-strong"}`}
      >
        <span className={`absolute top-0.5 h-3 w-3 rounded-full bg-bg transition-all ${checked ? "left-3.5" : "left-0.5"}`} />
      </button>
      <span className={checked ? "text-fg" : ""}>{t(label)}</span>
    </label>
  );
}

const toneClass = {
  default: "text-fg",
  cyan: "text-cyan",
  teal: "text-teal",
  violet: "text-violet",
  amber: "text-amber",
  red: "text-red",
  muted: "text-muted",
} as const;
export type Tone = keyof typeof toneClass;

export function Stat({ label, value, tone = "default", hint }: { label: Text; value: ReactNode; tone?: Tone; hint?: Text }) {
  const { t } = useT();
  return (
    <div className="min-w-0">
      <div className="truncate text-[11px] uppercase tracking-wider text-faint">{t(label)}</div>
      <div className={`mt-0.5 font-mono text-[17px] tabular-nums ${toneClass[tone]}`}>{value}</div>
      {hint && <div className="text-[11px] text-faint">{t(hint)}</div>}
    </div>
  );
}

export type SourceKind = "verified" | "derived" | "generated" | "open" | "simplified";
const SOURCE_META: Record<SourceKind, { label: Text; cls: string }> = {
  verified: { label: l("Verified source", "已核实来源"), cls: "text-teal border-teal/40" },
  derived: { label: l("Derived explanation", "推导性解释"), cls: "text-cyan border-cyan/40" },
  generated: { label: l("Generated example", "生成的教学示例"), cls: "text-violet border-violet/40" },
  open: { label: l("Open question", "开放问题"), cls: "text-amber border-amber/40" },
  simplified: { label: l("Simplified model", "简化模型"), cls: "text-amber border-amber/40" },
};
export function SourceTag({ kind }: { kind: SourceKind }) {
  const { t } = useT();
  const m = SOURCE_META[kind];
  return <span className={`inline-flex items-center rounded-full border px-2 py-[1px] font-mono text-[10px] uppercase tracking-wider ${m.cls}`}>{t(m.label)}</span>;
}

export function Note({ children, tone = "cyan", title }: { children: ReactNode; tone?: "cyan" | "amber" | "violet" | "red" | "teal"; title?: Text }) {
  const { t } = useT();
  const c = { cyan: "border-cyan/50", amber: "border-amber/60", violet: "border-violet/60", red: "border-red/60", teal: "border-teal/60" }[tone];
  const tc = { cyan: "text-cyan", amber: "text-amber", violet: "text-violet", red: "text-red", teal: "text-teal" }[tone];
  return (
    <div className={`border-l-2 ${c} bg-panel-2/40 py-2 pl-3 pr-3 text-[13px] leading-relaxed text-muted`}>
      {title && <div className={`mb-0.5 text-[11px] font-medium uppercase tracking-wider ${tc}`}>{t(title)}</div>}
      {children}
    </div>
  );
}

export function NumberInput({ label, value, onChange, min, max, step = 1 }: { label: Text; value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number }) {
  const { t } = useT();
  return (
    <label className="flex items-center justify-between gap-2 text-[12px] text-muted">
      <span>{t(label)}</span>
      <input
        type="number"
        className="w-24 rounded-md border border-line bg-bg px-2 py-1 text-right font-mono text-[12px] text-fg"
        value={Number.isFinite(value) ? value : 0}
        min={min}
        max={max}
        step={step}
        onChange={(e) => {
          const v = Number(e.target.value);
          if (!Number.isNaN(v)) onChange(min !== undefined && v < min ? min : max !== undefined && v > max ? max : v);
        }}
      />
    </label>
  );
}

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: { value: T; label: Text; badge?: ReactNode }[]; value: T; onChange: (v: T) => void }) {
  const { t } = useT();
  return (
    <div role="tablist" className="scrollbar-thin flex gap-1 overflow-x-auto border-b border-line">
      {tabs.map((tab) => (
        <button
          key={tab.value}
          role="tab"
          type="button"
          aria-selected={value === tab.value}
          onClick={() => onChange(tab.value)}
          className={`-mb-px flex shrink-0 items-center gap-2 border-b-2 px-3 py-2.5 text-[13px] transition-colors ${
            value === tab.value ? "border-cyan text-fg" : "border-transparent text-muted hover:text-fg"
          }`}
        >
          {t(tab.label)}
          {tab.badge}
        </button>
      ))}
    </div>
  );
}

export function fmt(n: number, digits = 1) {
  if (!Number.isFinite(n)) return n > 0 ? "∞" : "—";
  return n.toFixed(digits);
}

export function pct(n: number, digits = 1) {
  if (!Number.isFinite(n)) return "—";
  return `${(n * 100).toFixed(digits)}%`;
}
