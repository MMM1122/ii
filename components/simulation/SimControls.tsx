"use client";
import { Button } from "@/components/ui/primitives";
import { useT, l } from "@/lib/i18n";

export function SimControls({
  running,
  onToggle,
  onStep,
  onReset,
  speed,
  onSpeed,
  speeds = [0.25, 0.5, 1, 2, 4],
  stepLabel,
  disabledStep,
}: {
  running: boolean;
  onToggle: () => void;
  onStep?: () => void;
  onReset: () => void;
  speed?: number;
  onSpeed?: (s: number) => void;
  speeds?: number[];
  stepLabel?: string;
  disabledStep?: boolean;
}) {
  const { t } = useT();
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <Button variant={running ? "subtle" : "primary"} onClick={onToggle} aria-label={running ? "Pause" : "Run"}>
        {running ? (
          <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor"><rect x="2" y="1.5" width="3" height="9" rx="0.5" /><rect x="7" y="1.5" width="3" height="9" rx="0.5" /></svg>
        ) : (
          <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor"><path d="M3 1.5v9l7.5-4.5z" /></svg>
        )}
        {running ? t(l("Pause", "暂停")) : t(l("Run", "运行"))}
      </Button>
      {onStep && (
        <Button onClick={onStep} disabled={running || disabledStep} title={t(l("Process the next event", "处理下一个事件"))}>
          <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor"><path d="M2 1.5v9l6-4.5z" /><rect x="8.5" y="1.5" width="1.6" height="9" /></svg>
          {stepLabel ?? t(l("Step", "单步"))}
        </Button>
      )}
      <Button onClick={onReset}>
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.4"><path d="M2.5 6a3.5 3.5 0 1 0 1-2.5M2.5 1.5v2.5H5" /></svg>
        {t(l("Reset", "重置"))}
      </Button>
      {onSpeed && speed !== undefined && (
        <div className="ml-1 flex items-center gap-1">
          <span className="text-[11px] text-faint">{t(l("Speed", "速度"))}</span>
          {speeds.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => onSpeed(s)}
              className={`rounded px-1.5 py-0.5 font-mono text-[11px] ${speed === s ? "bg-panel-2 text-cyan" : "text-muted hover:text-fg"}`}
            >
              {s}×
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
