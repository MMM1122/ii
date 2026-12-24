"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { MISSIONS, missionKey, type Mission, type MissionContext } from "@/lib/content/missions";
import { TOPIC_BY_ID } from "@/lib/content/curriculum";
import { computeRoute } from "@/lib/engine/packetSim";
import { usePlayground } from "@/store/playground";
import { useProgress } from "@/store/progress";
import { useT, l } from "@/lib/i18n";
import { Button, Panel } from "@/components/ui/primitives";
import { useSimCtx } from "./context";

/** Guided challenges whose goals are checked against the live simulation. */
export function Missions() {
  const { t } = useT();
  const { sim, tick } = useSimCtx();
  const { topology, source, destination, port, scenarioId, loadScenario } = usePlayground();
  const experiments = useProgress((s) => s.experiments);
  const completeExperiment = useProgress((s) => s.completeExperiment);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [hints, setHints] = useState(0);
  const [open, setOpen] = useState(true);

  const doneIds = MISSIONS.filter((m) => experiments[missionKey(m.id)]).map((m) => m.id);
  const active: Mission = MISSIONS.find((m) => m.id === activeId) ?? MISSIONS.find((m) => !doneIds.includes(m.id)) ?? MISSIONS[0];

  const route = useMemo(() => (source && destination ? computeRoute(topology, source, destination) : null), [topology, source, destination]);
  const ctx: MissionContext = {
    totals: sim.totals,
    topology,
    route,
    source,
    destination,
    port,
    nodeStats: (id) => sim.nodes.get(id),
  };
  // `tick` changes whenever the simulation advances, so the check re-runs on every HUD refresh.
  void tick;
  const achieved = active.check(ctx);
  const progress = active.progress?.(ctx);
  const onScenario = scenarioId === active.scenario || scenarioId === "custom";
  const recorded = doneIds.includes(active.id);
  // Pin the mission the learner is on once it succeeds, so the default
  // "first incomplete mission" does not jump past the completion message.
  if (activeId === null && achieved) setActiveId(active.id);

  useEffect(() => {
    if (achieved) completeExperiment(missionKey(active.id));
  }, [achieved, active.id, completeExperiment]);

  const choose = (id: string) => {
    setActiveId(id);
    setHints(0);
  };
  const start = () => {
    loadScenario(active.scenario);
    setHints(0);
  };

  return (
    <Panel
      title={l("Missions", "任务")}
      subtitle={l(`${doneIds.length} of ${MISSIONS.length} complete · checked against the live simulation`, `已完成 ${doneIds.length} / ${MISSIONS.length} · 根据实时模拟判定`)}
      actions={
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="rounded-md border border-line px-2 py-0.5 text-[11.5px] text-muted hover:text-fg">
          {open ? t(l("Hide", "收起")) : t(l("Show", "展开"))}
        </button>
      }
    >
      {open && (
        <div className="space-y-3">
          <ol className="flex flex-wrap gap-1" aria-label={t(l("Mission list", "任务列表"))}>
            {MISSIONS.map((m, i) => {
              const done = doneIds.includes(m.id);
              const current = m.id === active.id;
              return (
                <li key={m.id}>
                  <button
                    type="button"
                    onClick={() => choose(m.id)}
                    aria-current={current ? "step" : undefined}
                    title={t(m.title)}
                    className={`flex h-7 min-w-7 items-center justify-center rounded-md border px-1.5 font-mono text-[11.5px] ${
                      current ? "border-cyan text-cyan" : done ? "border-teal/50 text-teal" : "border-line text-muted hover:text-fg"
                    }`}
                  >
                    {done ? "✓" : i + 1}
                    <span className="sr-only"> {t(m.title)}{done ? ` (${t(l("complete", "已完成"))})` : ""}</span>
                  </button>
                </li>
              );
            })}
          </ol>

          <div>
            <h3 className="text-[14px] font-medium text-fg">{t(active.title)}</h3>
            <p className="mt-1 text-[13px] leading-relaxed text-muted">{t(active.goal)}</p>
          </div>

          {!onScenario && (
            <div className="flex items-center justify-between gap-2 rounded-md border border-line bg-bg px-3 py-2 text-[12px] text-muted">
              <span>{t(l("This mission uses a different scenario.", "此任务使用另一个场景。"))}</span>
              <Button size="sm" variant="primary" onClick={start}>{t(l("Load it", "载入"))}</Button>
            </div>
          )}

          <div aria-live="polite">
            {achieved ? (
              <div className="rounded-md border border-teal/50 bg-teal/5 px-3 py-2">
                <div className="text-[12px] font-medium uppercase tracking-wider text-teal">{t(l("Mission complete", "任务完成"))}</div>
                <p className="mt-1 text-[13px] leading-relaxed text-fg/90">{t(active.explain)}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {TOPIC_BY_ID[active.topic] && (
                    <Link href={`/learn?topic=${active.topic}`} className="text-[12.5px] text-cyan hover:underline">
                      {t(l("Related lesson", "相关课程"))}: {t(TOPIC_BY_ID[active.topic].title)} →
                    </Link>
                  )}
                  {MISSIONS.some((m) => !doneIds.includes(m.id) && m.id !== active.id) && (
                    <button type="button" onClick={() => choose(MISSIONS.find((m) => !doneIds.includes(m.id) && m.id !== active.id)!.id)} className="text-[12.5px] text-muted hover:text-fg">
                      {t(l("Next mission", "下一个任务"))} →
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="rounded-md border border-line bg-bg px-3 py-2 text-[12.5px] text-muted">
                {progress ? (
                  <>
                    <div className="flex justify-between font-mono text-[11.5px]">
                      <span>{t(l("Progress", "进度"))}</span>
                      <span className="text-fg">{progress.value} / {progress.target}</span>
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-panel-2" role="progressbar" aria-valuemin={0} aria-valuemax={progress.target} aria-valuenow={progress.value} aria-label={t(l("Mission progress", "任务进度"))}>
                      <div className="h-full rounded-full bg-cyan transition-[width]" style={{ width: `${(progress.value / progress.target) * 100}%` }} />
                    </div>
                  </>
                ) : (
                  <span>{recorded ? t(l("Completed before. Do it again to see it live.", "之前已完成。再做一次可以实时观察。")) : t(l("Not yet. The goal is checked every time the simulation changes.", "尚未完成。每当模拟发生变化都会重新判定目标。"))}</span>
                )}
              </div>
            )}
          </div>

          {!achieved && (
            <div>
              {active.hints.slice(0, hints).map((h, i) => (
                <p key={i} className="mb-1.5 border-l-2 border-amber/50 pl-2.5 text-[12.5px] leading-relaxed text-muted">{t(h)}</p>
              ))}
              {hints < active.hints.length && (
                <button type="button" onClick={() => setHints((h) => h + 1)} className="text-[12px] text-amber hover:underline">
                  {hints === 0 ? t(l("Show a hint", "显示提示")) : t(l("Another hint", "再给一个提示"))}
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </Panel>
  );
}
