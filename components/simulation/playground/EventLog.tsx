"use client";
import { useT, l } from "@/lib/i18n";
import { Panel } from "@/components/ui/primitives";
import { describeLog } from "@/lib/content/labels";
import { useSimCtx } from "./context";
import type { LogKind } from "@/lib/engine/packetSim";

const KIND_COLOR: Record<LogKind, string> = {
  generated: "text-cyan",
  route: "text-violet",
  enqueued: "text-amber",
  forwarded: "text-muted",
  allowed: "text-teal",
  dropped: "text-red",
  delivered: "text-teal",
};

export function EventLog() {
  const { t, lang } = useT();
  const { sim } = useSimCtx();
  const entries = sim.log.slice(-150).reverse();
  const name = (id: string) => sim.node(id)?.name ?? id;
  return (
    <Panel title={l("Event log", "事件日志")} subtitle={l("Newest first", "最新在前")} bodyClassName="p-0">
      <ol className="scrollbar-thin h-[420px] overflow-y-auto px-3 py-2 font-mono text-[11.5px] leading-relaxed" aria-live="polite">
        {entries.length === 0 && <li className="py-2 font-sans text-[12.5px] text-faint">{t(l("No events yet. Send packets to begin.", "暂无事件。发送数据包开始。"))}</li>}
        {entries.map((e) => (
          <li key={e.seq} className="flex gap-2 border-b border-line/50 py-1 last:border-0">
            <span className="w-14 shrink-0 text-right text-faint">{e.time.toFixed(1)}</span>
            <span className={KIND_COLOR[e.kind]}>{describeLog(e, name, lang)}</span>
          </li>
        ))}
      </ol>
    </Panel>
  );
}
