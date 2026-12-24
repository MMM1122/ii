"use client";
import { useT } from "@/lib/i18n";
import type { SimRun } from "@/lib/notebook/types";

/** One recorded simulation run: its parameters, then what came out. */
export function RunCard({ run, actions }: { run: SimRun; actions?: React.ReactNode }) {
  const { lang } = useT();
  const cells = (o: SimRun["params"], tone: string) =>
    Object.entries(o).map(([k, v]) => (
      <div key={k} className="flex min-w-0 justify-between gap-2">
        <dt className="shrink-0 text-faint">{k}</dt>
        <dd className={`truncate ${tone}`} title={String(v)}>{String(v)}</dd>
      </div>
    ));
  return (
    <div className="rounded-md border border-line bg-bg/40 p-2.5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <span className="min-w-0 break-words font-mono text-[12px] text-fg">{run.label}</span>
        <span className="flex items-baseline gap-2 text-[10.5px] text-faint">
          <span className="font-mono">{new Date(run.at).toLocaleString(lang === "zh" ? "zh-CN" : "en-CA", { dateStyle: "medium", timeStyle: "short" })}</span>
          {actions}
        </span>
      </div>
      <dl className="mt-1.5 grid grid-cols-1 gap-x-4 gap-y-0.5 border-l border-line pl-2 font-mono text-[11.5px] sm:grid-cols-2">{cells(run.params, "text-muted")}</dl>
      <dl className="mt-1.5 grid grid-cols-1 gap-x-4 gap-y-0.5 border-l border-teal/60 pl-2 font-mono text-[11.5px] sm:grid-cols-2">{cells(run.metrics, "text-fg")}</dl>
    </div>
  );
}
