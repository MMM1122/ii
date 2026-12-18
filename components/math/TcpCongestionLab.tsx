"use client";
import { useRef, useState } from "react";
import { CongestionControlSim, jainIndex, type Algorithm, type CcConfig } from "@/lib/engine/congestionControl";
import { useT, l, type L } from "@/lib/i18n";
import { Note, NumberInput, Panel, Segmented, Slider, Stat, Toggle, fmt, pct } from "@/components/ui/primitives";
import { SimControls } from "@/components/simulation/SimControls";
import { SaveResult } from "@/components/simulation/SaveResult";
import { useAnimationFrame } from "@/components/simulation/hooks";

const VIEW = 160; // rounds shown
const ALGOS: { value: Algorithm; label: L }[] = [
  { value: "tahoe", label: l("Tahoe", "Tahoe") },
  { value: "reno", label: l("Reno", "Reno") },
  { value: "cubic", label: l("CUBIC", "CUBIC") },
];
const FLOW_COLORS = ["var(--cyan)", "var(--violet)"];

const ALGO_TEXT: Record<Algorithm, L> = {
  tahoe: l(
    "Tahoe: on any loss, ssthresh = cwnd/2 and cwnd restarts at 1 (slow start again). Simple, but it empties the pipe after every loss.",
    "Tahoe：任何丢包后，ssthresh = cwnd/2，cwnd 重置为 1（重新慢启动）。简单，但每次丢包都会让管道排空。",
  ),
  reno: l(
    "Reno: on a triple duplicate ACK, cwnd and ssthresh drop to cwnd/2 and growth continues at +1 packet per RTT. This AIMD sawtooth is the classic picture.",
    "Reno：收到三个重复确认后，cwnd 与 ssthresh 降为 cwnd/2，然后每个 RTT 增加 1 个包。这就是经典的 AIMD 锯齿。",
  ),
  cubic: l(
    "CUBIC: after a loss cwnd drops to 0.7·W_max, then follows a cubic curve in real time: fast at first, flat near the old maximum W_max, then probing beyond it. Growth does not depend on RTT.",
    "CUBIC：丢包后 cwnd 降至 0.7·W_max，然后按真实时间沿三次曲线增长：起初很快，接近旧的最大值 W_max 时趋平，之后再向上探测。增长与 RTT 无关。",
  ),
};

function CwndChart({ sim, height = 260 }: { sim: CongestionControlSim; height?: number }) {
  const { t } = useT();
  const W = 640;
  const H = height;
  const pad = { l: 38, r: 10, t: 12, b: 22 };
  const hist = sim.history.slice(-VIEW);
  const first = hist[0]?.round ?? 0;
  const limit = sim.config.capacity + sim.config.buffer;
  const yMax = Math.max(limit * 1.25, ...hist.flatMap((s) => s.cwnd)) || 10;
  const x = (round: number) => pad.l + ((round - first) / (VIEW - 1)) * (W - pad.l - pad.r);
  const y = (v: number) => pad.t + (1 - Math.min(v, yMax) / yMax) * (H - pad.t - pad.b);
  const path = (vals: number[], rounds: number[]) =>
    vals.map((v, i) => `${i === 0 ? "M" : "L"}${x(rounds[i]).toFixed(1)},${y(v).toFixed(1)}`).join("");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height: "auto" }} role="img" aria-label={t(l("Congestion window over time", "拥塞窗口随时间变化"))}>
      {[0, 0.5, 1].map((f) => (
        <g key={f}>
          <line x1={pad.l} x2={W - pad.r} y1={y(f * yMax)} y2={y(f * yMax)} stroke="var(--line)" strokeWidth={1} />
          <text x={pad.l - 6} y={y(f * yMax) + 3} textAnchor="end" className="fill-[var(--faint)] font-mono" fontSize={9.5}>{Math.round(f * yMax)}</text>
        </g>
      ))}
      <line x1={pad.l} x2={W - pad.r} y1={y(sim.config.capacity)} y2={y(sim.config.capacity)} stroke="var(--teal)" strokeDasharray="2 4" strokeWidth={1} />
      <text x={W - pad.r} y={y(sim.config.capacity) - 4} textAnchor="end" className="fill-[var(--teal)] font-mono" fontSize={9.5}>{t(l("capacity C", "容量 C"))}</text>
      <line x1={pad.l} x2={W - pad.r} y1={y(limit)} y2={y(limit)} stroke="var(--red)" strokeDasharray="5 4" strokeWidth={1} opacity={0.8} />
      <text x={W - pad.r} y={y(limit) - 4} textAnchor="end" className="fill-[var(--red)] font-mono" fontSize={9.5}>{t(l("C + buffer → drops", "C + 缓冲 → 丢包"))}</text>
      {sim.flows.map((_, i) => {
        const active = hist.filter((s) => s.sent[i] > 0);
        if (!active.length) return null;
        const rounds = active.map((s) => s.round);
        return (
          <g key={i}>
            <path d={path(active.map((s) => s.ssthresh[i]), rounds)} fill="none" stroke={FLOW_COLORS[i]} strokeWidth={1} strokeDasharray="3 3" opacity={0.55} />
            <path d={path(active.map((s) => s.cwnd[i]), rounds)} fill="none" stroke={FLOW_COLORS[i]} strokeWidth={1.8} />
            {active.filter((s) => s.lost[i]).map((s) => (
              <circle key={s.round} cx={x(s.round)} cy={y(s.cwnd[i])} r={3} fill="var(--bg)" stroke="var(--red)" strokeWidth={1.4} />
            ))}
          </g>
        );
      })}
      <text x={pad.l} y={H - 6} className="fill-[var(--faint)] font-mono" fontSize={9.5}>{t(l(`round ${first}`, `第 ${first} 轮`))}</text>
      <text x={W - pad.r} y={H - 6} textAnchor="end" className="fill-[var(--faint)] font-mono" fontSize={9.5}>{t(l("time (RTT rounds) →", "时间（RTT 轮次）→"))}</text>
    </svg>
  );
}

export function TcpCongestionLab() {
  const { t } = useT();
  const [algo1, setAlgo1] = useState<Algorithm>("reno");
  const [twoFlows, setTwoFlows] = useState(false);
  const [algo2, setAlgo2] = useState<Algorithm>("reno");
  const [start2, setStart2] = useState(40);
  const [capacity, setCapacity] = useState(40);
  const [buffer, setBuffer] = useState(12);
  const [randomLoss, setRandomLoss] = useState(0);
  const [seed, setSeed] = useState(3);
  const [running, setRunning] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [, setTick] = useState(0);

  const config: CcConfig = {
    flows: twoFlows ? [{ algorithm: algo1, start: 0 }, { algorithm: algo2, start: start2 }] : [{ algorithm: algo1, start: 0 }],
    capacity,
    buffer,
    randomLoss,
    initialSsthresh: 64,
    rttSeconds: 0.1,
    seed,
  };
  const key = JSON.stringify(config);
  const [sim] = useState(() => new CongestionControlSim(config));
  const [appliedKey, setAppliedKey] = useState(key);
  if (appliedKey !== key) {
    setAppliedKey(key);
    sim.reset(config);
    setRunning(false);
  }

  const acc = useRef(0);
  useAnimationFrame((dt) => {
    // 12 RTT rounds per second at 1×.
    acc.current += dt * 12 * speed;
    const n = Math.floor(acc.current);
    if (n > 0) {
      acc.current -= n;
      sim.run(n);
      setTick((k) => k + 1);
    }
  }, running);

  const last = sim.history[sim.history.length - 1];
  const thr = sim.recentThroughput(60);
  const recent = sim.history.slice(-60);
  const util = recent.length ? recent.reduce((a, s) => a + Math.min(1, s.delivered.reduce((x, y) => x + y, 0) / capacity), 0) / recent.length : 0;
  const avgRtt = recent.length ? recent.reduce((a, s) => a + s.rtt, 0) / recent.length : 1;
  const fairness = twoFlows && sim.flows.every((f) => f.phase !== "idle") ? jainIndex(thr) : null;

  return (
    <div className="grid gap-6 lg:grid-cols-[320px_minmax(0,1fr)]">
      <div className="space-y-4">
        <Panel title={l("Flows", "流")}>
          <div className="space-y-3">
            <div>
              <p className="mb-1.5 text-[12px] text-muted"><span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-cyan" />{t(l("Flow 1 algorithm", "流 1 算法"))}</p>
              <Segmented options={ALGOS} value={algo1} onChange={setAlgo1} size="sm" />
            </div>
            <Toggle checked={twoFlows} onChange={setTwoFlows} label={l("Add a competing flow", "添加一条竞争流")} />
            {twoFlows && (
              <>
                <div>
                  <p className="mb-1.5 text-[12px] text-muted"><span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-violet" />{t(l("Flow 2 algorithm", "流 2 算法"))}</p>
                  <Segmented options={ALGOS} value={algo2} onChange={setAlgo2} size="sm" />
                </div>
                <Slider label={l("Flow 2 starts at round", "流 2 起始轮次")} value={start2} min={0} max={150} onChange={setStart2} />
              </>
            )}
          </div>
        </Panel>
        <Panel title={l("Bottleneck link", "瓶颈链路")}>
          <div className="space-y-3">
            <Slider label={l("Capacity C (packets per RTT)", "容量 C（每 RTT 包数）")} value={capacity} min={10} max={120} onChange={setCapacity} hint={l("= bandwidth × RTT", "= 带宽 × RTT")} />
            <Slider label={l("Buffer (packets)", "缓冲（包）")} value={buffer} min={0} max={80} onChange={setBuffer} />
            <Slider label={l("Random loss per packet", "每包随机丢失率")} value={randomLoss} min={0} max={0.03} step={0.001} onChange={setRandomLoss} format={(v) => pct(v, 1)} hint={l("Losses not caused by congestion, e.g. radio errors", "非拥塞导致的丢包，例如无线误码")} />
            <NumberInput label={l("Seed", "种子")} value={seed} onChange={setSeed} min={0} />
          </div>
        </Panel>
        <Panel>
          <SimControls
            running={running}
            onToggle={() => setRunning((r) => !r)}
            onStep={() => { sim.step(); setTick((k) => k + 1); }}
            onReset={() => { sim.reset(config); setRunning(false); setTick((k) => k + 1); }}
            speed={speed}
            onSpeed={setSpeed}
            stepLabel={t(l("+1 RTT", "+1 RTT"))}
          />
        </Panel>
      </div>

      <div className="space-y-4">
        <Panel
          title={l("Congestion window (cwnd) over time", "拥塞窗口（cwnd）随时间变化")}
          subtitle={l("Solid: cwnd. Dashed: ssthresh. Red circles: loss detected in that round.", "实线：cwnd。虚线：ssthresh。红圈：该轮检测到丢包。")}
          actions={
            <SaveResult
              build={() => ({
                source: "tcp-cc-lab",
                label: `${config.flows.map((f) => f.algorithm).join(" vs ")} C=${capacity} B=${buffer}`,
                params: { flows: config.flows.map((f) => f.algorithm).join(","), capacity, buffer, randomLoss, seed, rounds: sim.round },
                metrics: {
                  utilization: Number(util.toFixed(3)),
                  avgRttBaseUnits: Number(avgRtt.toFixed(3)),
                  throughputFlow1: Number(thr[0]?.toFixed(2) ?? 0),
                  ...(twoFlows ? { throughputFlow2: Number(thr[1]?.toFixed(2) ?? 0), jain: fairness === null ? "n/a" : Number(fairness.toFixed(3)) } : {}),
                },
              })}
            />
          }
        >
          {sim.history.length === 0 ? (
            <p className="py-16 text-center text-[13px] text-faint">{t(l("Press Run or +1 RTT to start the connection.", "按“运行”或“+1 RTT”开始连接。"))}</p>
          ) : (
            <CwndChart sim={sim} />
          )}
        </Panel>

        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat label={l("Round", "轮次")} value={sim.round} />
          <Stat label={l("Link utilization", "链路利用率")} value={pct(util, 0)} tone="teal" hint={l("last 60 RTTs", "最近 60 个 RTT")} />
          <Stat label={l("Avg RTT", "平均 RTT")} value={`${fmt(avgRtt, 2)}×`} tone={avgRtt > 1.2 ? "amber" : "default"} hint={l("queueing inflates RTT", "排队会增大 RTT")} />
          {twoFlows ? (
            <Stat label={l("Jain fairness", "Jain 公平指数")} value={fairness === null ? "—" : fmt(fairness, 3)} tone={fairness !== null && fairness > 0.9 ? "teal" : "amber"} hint={l("1 = equal shares", "1 = 平均分配")} />
          ) : (
            <Stat label={l("Losses", "丢包事件")} value={sim.flows[0]?.losses ?? 0} tone="red" />
          )}
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <Panel title={l("This round", "本轮")}>
            {last ? (
              <table className="w-full font-mono text-[12px]">
                <thead className="text-faint">
                  <tr>
                    <th className="text-left font-normal">{t(l("flow", "流"))}</th>
                    <th className="text-right font-normal">cwnd</th>
                    <th className="text-right font-normal">ssthresh</th>
                    <th className="text-right font-normal">{t(l("phase", "阶段"))}</th>
                    <th className="text-right font-normal">{t(l("thr/RTT", "吞吐/RTT"))}</th>
                  </tr>
                </thead>
                <tbody>
                  {sim.flows.map((f, i) => (
                    <tr key={i} className="border-t border-line">
                      <td className="py-1" style={{ color: FLOW_COLORS[i] }}>{i + 1} · {config.flows[i].algorithm}</td>
                      <td className="text-right text-fg">{fmt(f.cwnd, 1)}</td>
                      <td className="text-right text-muted">{fmt(f.ssthresh, 1)}</td>
                      <td className="text-right text-muted">{f.phase === "idle" ? t(l("waiting", "等待")) : f.phase === "slow-start" ? t(l("slow start", "慢启动")) : t(l("avoidance", "拥塞避免"))}</td>
                      <td className="text-right text-fg">{fmt(thr[i] ?? 0, 1)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="text-[12.5px] text-faint">—</p>
            )}
            {last && <p className="mt-2 font-mono text-[11.5px] text-muted">{t(l("queue", "队列"))} {last.queue}/{buffer} · {t(l("sent", "发送"))} {last.sent.reduce((a, b) => a + b, 0)}/{capacity}</p>}
          </Panel>
          <Panel title={l("What to look for", "观察要点")}>
            <div className="space-y-2 text-[13px] leading-relaxed text-muted">
              <p>{t(ALGO_TEXT[algo1])}</p>
              {twoFlows && algo2 !== algo1 && <p>{t(ALGO_TEXT[algo2])}</p>}
              <p>
                {t(
                  twoFlows
                    ? l(
                        "Additive increase, multiplicative decrease pulls two identical flows towards equal shares: each loss cuts the larger window by more. Try Reno vs CUBIC — the shares need not be equal.",
                        "加性增、乘性减会把两条相同的流拉向平均分配：每次丢包，较大的窗口被削减得更多。试试 Reno 对 CUBIC——份额不一定相等。",
                      )
                    : l(
                        "Predict first: if you double the buffer, does utilization rise, and what happens to the RTT?",
                        "先预测：如果把缓冲加倍，利用率会提高吗？RTT 会怎样变化？",
                      ),
                )}
              </p>
            </div>
          </Panel>
        </div>

        <Note tone="amber" title={l("Simplified model", "简化模型")}>
          {t(
            l(
              "One step is one RTT and every flow has the same base RTT. Drops happen when the packets sent in a round exceed capacity + buffer, shared in proportion to load. Reno and CUBIC treat every loss as a triple duplicate ACK; timeouts, fast-recovery inflation, SACK, pacing, HyStart and CUBIC's TCP-friendly region are not modelled. Real stacks (Linux defaults to CUBIC; BBR is model-based rather than loss-based) behave differently in detail.",
              "一步代表一个 RTT，所有流的基础 RTT 相同。当一轮发送的包超过容量 + 缓冲时发生丢包，按负载比例分摊。Reno 与 CUBIC 把每次丢包都当作三个重复确认；未建模超时、快速恢复的窗口膨胀、SACK、发送节奏控制、HyStart 以及 CUBIC 的 TCP 友好区。真实协议栈（Linux 默认使用 CUBIC；BBR 基于模型而非丢包）在细节上会有所不同。",
            ),
          )}
        </Note>
      </div>
    </div>
  );
}
