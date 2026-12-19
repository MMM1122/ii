"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { ReliabilitySim, type ReliabilityConfig, type TimelineKind } from "@/lib/engine/reliability";
import { useT, l, type L } from "@/lib/i18n";
import { Note, NumberInput, Panel, Slider, Stat } from "@/components/ui/primitives";
import { SimControls } from "@/components/simulation/SimControls";
import { SaveResult } from "@/components/simulation/SaveResult";
import { useAnimationFrame } from "@/components/simulation/hooks";

const SCALE = 0.55; // px per simulated ms
const BASE = 300; // simulated ms per real second at 1×

const KIND_TEXT: Record<TimelineKind, L> = {
  send: l("sender transmits", "发送方发送"),
  retransmit: l("sender RETRANSMITS", "发送方重传"),
  lost: l("lost in the network", "在网络中丢失"),
  "receive-in-order": l("receiver gets it in order", "接收方按序收到"),
  "receive-out-of-order": l("arrives out of order → buffered", "乱序到达 → 缓存"),
  duplicate: l("DUPLICATE detected → discarded, re-ACKed", "检测到重复 → 丢弃并重新确认"),
  deliver: l("delivered to application", "交付给应用"),
  "ack-sent": l("receiver sends ACK", "接收方发送确认"),
  "ack-received": l("sender gets ACK", "发送方收到确认"),
  "ack-duplicate": l("stale ACK ignored", "忽略过时的确认"),
  timeout: l("TIMEOUT", "超时"),
  complete: l("all packets acknowledged", "所有包都已确认"),
};
const KIND_COLOR: Partial<Record<TimelineKind, string>> = {
  retransmit: "text-amber",
  lost: "text-red",
  timeout: "text-red",
  duplicate: "text-violet",
  "receive-out-of-order": "text-violet",
  deliver: "text-teal",
  complete: "text-teal",
};

export function ReliabilityLab() {
  const { t } = useT();
  const [cfg, setCfg] = useState<ReliabilityConfig>({ totalPackets: 8, window: 3, timeout: 380, latency: 120, jitter: 60, dataLoss: 0.2, ackLoss: 0.1, seed: 5 });
  const [sim] = useState(() => new ReliabilitySim(cfg));
  const [running, setRunning] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [, setTick] = useState(0);
  const scrollRef = useRef<HTMLDivElement | null>(null);


  useAnimationFrame((dt) => {
    sim.advanceTo(sim.time + dt * BASE * speed);
    if (sim.done) setRunning(false);
    setTick((n) => n + 1);
  }, running);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = Math.max(0, (30 + sim.time * SCALE) * (el.clientWidth / 600) - el.clientHeight + 60);
  });

  const set = (patch: Partial<ReliabilityConfig>) => {
    const next = { ...cfg, ...patch };
    setCfg(next);
    sim.reset(next);
    setRunning(false);
  };
  const now = sim.time;
  const height = Math.max(420, now * SCALE + 80);
  const SX = 90;
  const RX = 510;
  const timeline = useMemo(() => sim.timeline.slice(-60).reverse(), [sim.timeline.length]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
      <div className="space-y-4">
        <Panel title={l("Lab D — TCP-style reliability", "实验 D —— TCP 式可靠传输")} subtitle={l("Sliding-window ARQ with selective acknowledgments", "带选择性确认的滑动窗口 ARQ")}>
          {/* Windows */}
          <div className="grid gap-3 md:grid-cols-2">
            <div>
              <div className="mb-1 text-[11px] uppercase tracking-wider text-faint">{t(l("Sender window", "发送窗口"))} (base {sim.base}, next {sim.nextSeq})</div>
              <div className="flex flex-wrap gap-1">
                {Array.from({ length: cfg.totalPackets }, (_, i) => {
                  const acked = sim.acked.has(i);
                  const inWin = i >= sim.base && i < sim.base + cfg.window;
                  const sent = i < sim.nextSeq;
                  return (
                    <span
                      key={i}
                      className={`flex h-7 w-7 items-center justify-center rounded border font-mono text-[11px] ${acked ? "border-teal/60 bg-teal/15 text-teal" : sent ? "border-cyan bg-cyan/10 text-cyan" : inWin ? "border-dashed border-cyan/60 text-muted" : "border-line text-faint"}`}
                    >
                      {i}
                    </span>
                  );
                })}
              </div>
            </div>
            <div>
              <div className="mb-1 text-[11px] uppercase tracking-wider text-faint">{t(l("Receiver", "接收方"))} ({t(l("expecting", "期望"))} {sim.expected})</div>
              <div className="flex flex-wrap gap-1">
                {Array.from({ length: cfg.totalPackets }, (_, i) => {
                  const delivered = i < sim.expected;
                  const buffered = sim.buffered.has(i);
                  return (
                    <span key={i} className={`flex h-7 w-7 items-center justify-center rounded border font-mono text-[11px] ${delivered ? "border-teal/60 bg-teal/15 text-teal" : buffered ? "border-violet bg-violet/15 text-violet" : "border-line text-faint"}`}>
                      {i}
                    </span>
                  );
                })}
              </div>
            </div>
          </div>
          <div className="mt-2 flex flex-wrap gap-4 text-[11px] text-muted">
            <span><i className="mr-1 inline-block h-2 w-2 rounded-sm bg-teal/60" />{t(l("acknowledged / delivered", "已确认 / 已交付"))}</span>
            <span><i className="mr-1 inline-block h-2 w-2 rounded-sm bg-cyan/60" />{t(l("sent, awaiting ACK", "已发送，等待确认"))}</span>
            <span><i className="mr-1 inline-block h-2 w-2 rounded-sm border border-dashed border-cyan" />{t(l("usable window", "可用窗口"))}</span>
            <span><i className="mr-1 inline-block h-2 w-2 rounded-sm bg-violet/60" />{t(l("buffered out of order", "乱序缓存"))}</span>
          </div>

          {/* Sequence diagram */}
          <div ref={scrollRef} tabIndex={0} role="log" aria-label="Event timeline" className="scrollbar-thin mt-3 h-[420px] overflow-y-auto rounded-lg border border-line bg-bg">
            <svg viewBox={`0 0 600 ${height}`} style={{ width: "100%", height: "auto" }}>
              <text x={SX} y={16} textAnchor="middle" fontSize="12" fill="var(--fg)">{t(l("Sender", "发送方"))}</text>
              <text x={RX} y={16} textAnchor="middle" fontSize="12" fill="var(--fg)">{t(l("Receiver", "接收方"))}</text>
              <line x1={SX} x2={SX} y1={24} y2={height} stroke="var(--line-strong)" />
              <line x1={RX} x2={RX} y1={24} y2={height} stroke="var(--line-strong)" />
              {[...Array(Math.ceil(now / 200) + 1)].map((_, i) => (
                <text key={i} x={6} y={30 + i * 200 * SCALE} fontSize="9" fill="var(--faint)" fontFamily="var(--font-mono)">{i * 200}ms</text>
              ))}
              {sim.messages
                .filter((m) => m.sendTime <= now)
                .map((m) => {
                  const fromX = m.kind === "data" ? SX : RX;
                  const toX = m.kind === "data" ? RX : SX;
                  const end = m.lostAt ?? m.arriveTime;
                  const tt = Math.min(now, end);
                  const f = (tt - m.sendTime) / (m.arriveTime - m.sendTime);
                  const x2 = fromX + (toX - fromX) * f;
                  const y1 = 30 + m.sendTime * SCALE;
                  const y2 = 30 + tt * SCALE;
                  const color = m.kind === "ack" ? "var(--violet)" : m.retransmission ? "var(--amber)" : "var(--cyan)";
                  const lost = m.lostAt !== null && now >= m.lostAt;
                  return (
                    <g key={m.id}>
                      <line x1={fromX} y1={y1} x2={x2} y2={y2} stroke={color} strokeWidth={1.4} strokeDasharray={m.kind === "ack" ? "4 3" : undefined} opacity={lost ? 0.6 : 1} />
                      {lost && <text x={x2} y={y2 + 4} textAnchor="middle" fontSize="13" fill="var(--red)">✕</text>}
                      {!lost && tt < end && <circle cx={x2} cy={y2} r={3.5} fill={color} />}
                      <text x={fromX + (m.kind === "data" ? 8 : -8)} y={y1 - 3} textAnchor={m.kind === "data" ? "start" : "end"} fontSize="10" fill={color} fontFamily="var(--font-mono)">
                        {m.kind === "data" ? `${m.retransmission ? "re-" : ""}DATA ${m.seq}` : `ACK ${m.seq}`}
                      </text>
                      {m.outcome === "duplicate" && now >= m.arriveTime && <text x={RX + 8} y={30 + m.arriveTime * SCALE + 4} fontSize="10" fill="var(--violet)">dup</text>}
                      {m.outcome === "buffered" && now >= m.arriveTime && <text x={RX + 8} y={30 + m.arriveTime * SCALE + 4} fontSize="10" fill="var(--violet)">buffered</text>}
                    </g>
                  );
                })}
              {sim.timeline.filter((e) => e.kind === "timeout").map((e, i) => (
                <text key={i} x={SX - 8} y={30 + e.time * SCALE + 4} textAnchor="end" fontSize="10" fill="var(--red)" fontFamily="var(--font-mono)">⏱ {e.seq}</text>
              ))}
              <line x1={0} x2={600} y1={30 + now * SCALE} y2={30 + now * SCALE} stroke="var(--cyan)" strokeOpacity={0.25} />
            </svg>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <SimControls
              running={running}
              onToggle={() => setRunning((r) => !r)}
              onStep={() => { sim.step(); setTick((n) => n + 1); }}
              onReset={() => { sim.reset(cfg); setRunning(false); setTick((n) => n + 1); }}
              speed={speed}
              onSpeed={setSpeed}
              disabledStep={sim.done}
            />
            <span className="ml-auto font-mono text-[11.5px] text-muted">t = {now.toFixed(0)} ms {sim.done && `· ${t(l("complete", "完成"))}`}</span>
          </div>
        </Panel>
        <Note tone="amber" title={l("Not a production TCP", "并非生产环境的 TCP")}>
          {t(
            l(
              "This model numbers whole packets, acknowledges each packet individually (Selective Repeat), and uses a fixed timeout. Real TCP numbers bytes, uses cumulative ACKs with SACK options, adapts its retransmission timeout from measured RTT, retransmits quickly on three duplicate ACKs, and runs flow and congestion control. Window 1 turns this into stop-and-wait.",
              "该模型以整个包编号，单独确认每个包（选择重传），并使用固定超时。真实的 TCP 以字节编号，使用带 SACK 选项的累积确认，根据测得的 RTT 自适应调整重传超时，收到三个重复确认时快速重传，并运行流量控制和拥塞控制。窗口为 1 时退化为停止等待。",
            ),
          )}
        </Note>
      </div>
      <div className="space-y-4">
        <Panel title={l("Parameters", "参数")} subtitle={l("Changing a parameter restarts the run", "修改参数会重新开始")}>
          <div className="space-y-3">
            <Slider label={l("Packets to send", "要发送的包数")} value={cfg.totalPackets} min={2} max={16} onChange={(v) => set({ totalPackets: v })} />
            <Slider label={l("Window size", "窗口大小")} value={cfg.window} min={1} max={8} onChange={(v) => set({ window: v })} />
            <Slider label={l("Data loss probability", "数据丢失概率")} value={cfg.dataLoss} min={0} max={0.6} step={0.05} onChange={(v) => set({ dataLoss: v })} format={(v) => `${Math.round(v * 100)}%`} />
            <Slider label={l("ACK loss probability", "确认丢失概率")} value={cfg.ackLoss} min={0} max={0.6} step={0.05} onChange={(v) => set({ ackLoss: v })} format={(v) => `${Math.round(v * 100)}%`} />
            <Slider label={l("One-way latency (ms)", "单向时延（毫秒）")} value={cfg.latency} min={20} max={300} step={10} onChange={(v) => set({ latency: v })} />
            <Slider label={l("Jitter (ms) — causes reordering", "抖动（毫秒）——会导致乱序")} value={cfg.jitter} min={0} max={300} step={10} onChange={(v) => set({ jitter: v })} />
            <Slider label={l("Timeout (ms)", "超时（毫秒）")} value={cfg.timeout} min={100} max={1500} step={20} onChange={(v) => set({ timeout: v })} hint={cfg.timeout < 2 * (cfg.latency + cfg.jitter) ? l("Shorter than the worst-case RTT: expect spurious retransmissions.", "比最坏情况的 RTT 还短：会出现不必要的重传。") : undefined} />
            <NumberInput label={l("Random seed", "随机种子")} value={cfg.seed} min={0} max={999999} onChange={(v) => set({ seed: Math.round(v) })} />
          </div>
        </Panel>
        <Panel title={l("Counters", "计数")} actions={<SaveResult build={() => ({ source: "reliability-lab", label: `W=${cfg.window} loss=${cfg.dataLoss}/${cfg.ackLoss}`, params: { ...cfg }, metrics: { ...sim.stats, completedMs: sim.done ? Math.round(sim.time) : "incomplete" } })} />}>
          <div className="grid grid-cols-3 gap-3">
            <Stat label={l("Sent", "已发送")} value={sim.stats.sent} />
            <Stat label={l("Retransmits", "重传")} value={sim.stats.retransmissions} tone={sim.stats.retransmissions ? "amber" : "muted"} />
            <Stat label={l("Timeouts", "超时")} value={sim.stats.timeouts} tone={sim.stats.timeouts ? "red" : "muted"} />
            <Stat label={l("Data lost", "数据丢失")} value={sim.stats.dataLost} tone={sim.stats.dataLost ? "red" : "muted"} />
            <Stat label={l("ACKs lost", "确认丢失")} value={sim.stats.acksLost} tone={sim.stats.acksLost ? "red" : "muted"} />
            <Stat label={l("Duplicates", "重复")} value={sim.stats.duplicates} tone={sim.stats.duplicates ? "violet" : "muted"} />
            <Stat label={l("Out of order", "乱序")} value={sim.stats.outOfOrder} tone={sim.stats.outOfOrder ? "violet" : "muted"} />
            <Stat label={l("Delivered", "已交付")} value={sim.deliveredInOrder.length} tone="teal" />
          </div>
        </Panel>
        <Panel title={l("Timeline", "时间线")} bodyClassName="p-0">
          <ol className="scrollbar-thin h-[260px] overflow-y-auto px-3 py-2 font-mono text-[11.5px]">
            {timeline.length === 0 && <li className="font-sans text-[12px] text-faint">{t(l("Press Run or Step.", "点击运行或单步。"))}</li>}
            {timeline.map((e, i) => (
              <li key={`${e.time}-${i}`} className="flex gap-2 py-0.5">
                <span className="w-12 shrink-0 text-right text-faint">{e.time.toFixed(0)}</span>
                <span className={KIND_COLOR[e.kind] ?? "text-muted"}>
                  {e.seq >= 0 ? `#${e.seq} ` : ""}
                  {t(KIND_TEXT[e.kind])}
                </span>
              </li>
            ))}
          </ol>
        </Panel>
      </div>
    </div>
  );
}
