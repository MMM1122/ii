"use client";
import Link from "next/link";
import { GUIDED_PATH } from "@/lib/content/path";
import { useProgress } from "@/store/progress";
import { useT, l } from "@/lib/i18n";

/** A first tour through the site; each stop is ticked from saved local progress. */
export function GuidedPath() {
  const { t } = useT();
  const topics = useProgress((s) => s.topics);
  const labs = useProgress((s) => s.labs);
  const experiments = useProgress((s) => s.experiments);
  const practice = useProgress((s) => s.practice);
  const snapshot = { topics, labs, experiments, practice };
  const status = GUIDED_PATH.map((stop) => stop.done(snapshot));
  const doneCount = status.filter(Boolean).length;
  const nextIndex = status.findIndex((d) => !d);
  const next = nextIndex >= 0 ? GUIDED_PATH[nextIndex] : null;

  return (
    <section className="border-t border-line" aria-labelledby="guided-path-title">
      <div className="mx-auto max-w-[1440px] px-5 py-14">
        <div className="mb-8 flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-faint">{t(l("Start here", "从这里开始"))}</p>
            <h2 id="guided-path-title" className="mt-2 text-2xl font-semibold tracking-tight md:text-3xl">{t(l("A first path through the laboratory", "穿越实验室的第一条路径"))}</h2>
            <p className="mt-2 max-w-2xl text-[14px] leading-relaxed text-muted">
              {t(l("Eight stops, from one page load down to the bits on the wire and back up to trust. Each stop ticks itself off when you actually do it, and progress stays in this browser.", "八个站点：从一次页面加载深入到线路上的比特，再回到信任问题。每个站点在你真正完成时会自动勾选，进度只保存在本浏览器中。"))}
            </p>
          </div>
          <div className="flex flex-col items-start gap-2 md:items-end">
            <div className="font-mono text-[12px] text-muted">
              <span className="text-teal">{doneCount}</span> / {GUIDED_PATH.length} {t(l("stops done", "站已完成"))}
            </div>
            <div className="h-1 w-48 overflow-hidden rounded-full bg-panel-2" role="progressbar" aria-valuemin={0} aria-valuemax={GUIDED_PATH.length} aria-valuenow={doneCount} aria-label={t(l("Guided path progress", "引导路径进度"))}>
              <div className="h-full rounded-full bg-teal transition-[width]" style={{ width: `${(doneCount / GUIDED_PATH.length) * 100}%` }} />
            </div>
            <Link href="/progress" className="text-[12px] text-muted hover:text-fg">{t(l("All your progress and backups", "全部进度与备份"))} →</Link>
            {next ? (
              <Link href={next.href} className="mt-1 rounded-md bg-cyan px-3.5 py-1.5 text-[13px] font-medium text-bg hover:opacity-90">
                {doneCount === 0 ? t(l("Begin", "开始")) : t(l("Continue", "继续"))}: {t(next.title)} →
              </Link>
            ) : (
              <span className="mt-1 text-[13px] text-teal">{t(l("Path complete. Try the Advanced labs next.", "路径已完成。接下来试试进阶实验室。"))}</span>
            )}
          </div>
        </div>
        <ol className="grid gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-2 lg:grid-cols-4">
          {GUIDED_PATH.map((stop, i) => {
            const done = status[i];
            const isNext = i === nextIndex;
            return (
              <li key={stop.id} className="bg-bg">
                <Link href={stop.href} className={`group flex h-full gap-3 p-4 transition-colors hover:bg-panel ${isNext ? "bg-panel/60" : ""}`} aria-current={isNext ? "step" : undefined}>
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border font-mono text-[12px] ${
                      done ? "border-teal bg-teal/10 text-teal" : isNext ? "border-cyan text-cyan" : "border-line-strong text-muted"
                    }`}
                  >
                    {done ? "✓" : i + 1}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[14px] font-medium text-fg group-hover:text-cyan">{t(stop.title)}</span>
                    <span className="mt-1 block text-[12.5px] leading-relaxed text-muted">{t(stop.task)}</span>
                    {done && <span className="sr-only">{t(l("(done)", "（已完成）"))}</span>}
                  </span>
                </Link>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
