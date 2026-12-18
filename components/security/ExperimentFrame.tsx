"use client";
import { useEffect, useState, type ReactNode } from "react";
import { useT, l, type L } from "@/lib/i18n";
import { useProgress } from "@/store/progress";

export type PhaseId = "normal" | "threat" | "failure" | "defense" | "tradeoff";

export interface Phase {
  id: PhaseId;
  text: L;
  apply?: () => void;
}

const PHASE_LABEL: Record<PhaseId, L> = {
  normal: l("Normal behavior", "正常行为"),
  threat: l("Threat model", "威胁模型"),
  failure: l("Failure", "失效"),
  defense: l("Defense", "防御"),
  tradeoff: l("Trade-off", "权衡"),
};
const PHASE_COLOR: Record<PhaseId, string> = {
  normal: "var(--teal)",
  threat: "var(--amber)",
  failure: "var(--red)",
  defense: "var(--cyan)",
  tradeoff: "var(--violet)",
};

/** Normal Behavior → Threat Model → Failure → Defense → Trade-off stepper shared by every experiment. */
export function ExperimentFrame({ id, title, question, phases, children }: { id: string; title: L; question: L; phases: Phase[]; children: ReactNode }) {
  const { t } = useT();
  const [active, setActive] = useState<PhaseId>("normal");
  const [seen, setSeen] = useState<Set<PhaseId>>(new Set(["normal"]));
  const complete = useProgress((s) => s.completeExperiment);
  const done = useProgress((s) => !!s.experiments[id]);

  useEffect(() => {
    if (seen.size === phases.length) complete(id);
  }, [seen, phases.length, complete, id]);

  const select = (p: Phase) => {
    setActive(p.id);
    setSeen((s) => new Set(s).add(p.id));
    p.apply?.();
  };
  const cur = phases.find((p) => p.id === active)!;
  const idx = phases.findIndex((p) => p.id === active);

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-line bg-panel">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-4 py-3">
          <div>
            <h2 className="text-[16px] font-medium">{t(title)}</h2>
            <p className="mt-0.5 text-[12.5px] text-muted">{t(question)}</p>
          </div>
          <span className={`rounded-full border px-2 py-0.5 font-mono text-[10.5px] ${done ? "border-teal/50 text-teal" : "border-line text-faint"}`}>
            {done ? t(l("all phases explored ✓", "所有阶段已探索 ✓")) : `${seen.size}/${phases.length} ${t(l("phases explored", "个阶段已探索"))}`}
          </span>
        </div>
        <ol className="grid grid-cols-5 border-b border-line">
          {phases.map((p, i) => (
            <li key={p.id} className="relative">
              <button
                type="button"
                onClick={() => select(p)}
                className={`w-full px-2 py-2.5 text-left transition-colors ${active === p.id ? "bg-panel-2/70" : "hover:bg-panel-2/40"}`}
              >
                <div className="flex items-center gap-1.5">
                  <span className="font-mono text-[10px] text-faint">{i + 1}</span>
                  <span className="h-1.5 w-1.5 rounded-full" style={{ background: seen.has(p.id) ? PHASE_COLOR[p.id] : "var(--line-strong)" }} />
                </div>
                <div className={`mt-0.5 text-[12px] leading-tight ${active === p.id ? "text-fg" : "text-muted"}`}>{t(PHASE_LABEL[p.id])}</div>
              </button>
              {active === p.id && <span className="absolute inset-x-0 bottom-0 h-[2px]" style={{ background: PHASE_COLOR[p.id] }} />}
            </li>
          ))}
        </ol>
        <div className="flex flex-wrap items-start justify-between gap-3 px-4 py-3">
          <p className="max-w-4xl text-[13.5px] leading-relaxed text-fg/90">
            <span className="mr-2 text-[11px] font-medium uppercase tracking-wider" style={{ color: PHASE_COLOR[active] }}>{t(PHASE_LABEL[active])}</span>
            {t(cur.text)}
          </p>
          {idx < phases.length - 1 && (
            <button type="button" onClick={() => select(phases[idx + 1])} className="shrink-0 rounded-md border border-line px-2.5 py-1 text-[12px] text-muted hover:border-line-strong hover:text-fg">
              {t(l("Next phase", "下一阶段"))}: {t(PHASE_LABEL[phases[idx + 1].id])} →
            </button>
          )}
        </div>
      </div>
      {children}
    </div>
  );
}
