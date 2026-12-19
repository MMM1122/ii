"use client";
import { useEffect, useMemo, useState } from "react";
import { geometricPmf, runLossExperiment, summarizeLoss } from "@/lib/engine/reliability";
import { useT, l } from "@/lib/i18n";
import { Button, Note, NumberInput, Panel, Slider, Stat, fmt, pct } from "@/components/ui/primitives";
import { LineChart } from "@/components/visualization/LineChart";
import { SaveResult } from "@/components/simulation/SaveResult";

export function LossLab() {
  const { t } = useT();
  const [p, setP] = useState(0.2);
  const [n, setN] = useState(400);
  const [seed, setSeed] = useState(7);
  const [shown, setShown] = useState(0);
  const [running, setRunning] = useState(false);
  const exp = useMemo(() => runLossExperiment(p, n, seed), [p, n, seed]);
  const s = summarizeLoss(exp, shown);

  const [ran, setRan] = useState(exp);
  if (ran !== exp) {
    setRan(exp);
    setShown(0);
    setRunning(false);
  }

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setShown((k) => {
        const nk = Math.min(n, k + Math.max(1, Math.round(n / 120)));
        if (nk >= n) setRunning(false);
        return nk;
      });
    }, 30);
    return () => window.clearInterval(id);
  }, [running, n]);

  const convergence = useMemo(() => {
    const out: number[] = [];
    let lost = 0;
    const stepEvery = Math.max(1, Math.floor(n / 150));
    for (let i = 0; i < shown; i++) {
      if (exp.firstLost[i]) lost++;
      if (i % stepEvery === 0) out.push((lost / (i + 1)) * 100);
    }
    return out;
  }, [exp, shown, n]);

  const hist = useMemo(() => {
    const maxK = 6;
    const counts = new Array(maxK).fill(0);
    for (let i = 0; i < shown; i++) counts[Math.min(maxK, exp.attempts[i]) - 1]++;
    return counts.map((c, i) => ({ k: i + 1, observed: shown ? c / shown : 0, expected: i === maxK - 1 ? Math.pow(p, maxK - 1) : geometricPmf(p, i + 1) }));
  }, [exp, shown, p]);

  const dots = Math.min(shown, 400);

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
      <div className="space-y-4">
        <Panel title={l("Lab C — Probability of packet loss", "实验 C —— 丢包概率")} subtitle={l("Each dot is one packet's first transmission", "每个点代表一个包的首次传输")}>
          <div className="flex flex-wrap gap-[3px]" role="group" aria-label="Transmission outcomes">
            {Array.from({ length: Math.min(n, 400) }, (_, i) => (
              <span
                key={i}
                className="h-2.5 w-2.5 rounded-[2px]"
                style={{ background: i >= dots ? "var(--line)" : exp.firstLost[i] ? "var(--red)" : "var(--teal)", opacity: i >= dots ? 0.6 : 1 }}
                title={i < dots ? `#${i + 1}: ${exp.attempts[i]} attempt(s)` : undefined}
              />
            ))}
          </div>
          {n > 400 && <p className="mt-2 text-[11px] text-faint">{t(l(`Showing the first 400 of ${n} packets; statistics use all of them.`, `显示 ${n} 个包中的前 400 个；统计使用全部数据。`))}</p>}
          <div className="mt-3 flex flex-wrap gap-2 border-t border-line pt-3">
            <Button variant="primary" onClick={() => { if (shown >= n) setShown(0); setRunning((r) => !r); }}>
              {running ? t(l("Pause", "暂停")) : shown >= n ? t(l("Run again", "再次运行")) : t(l("Run transmissions", "运行传输"))}
            </Button>
            <Button onClick={() => setShown((k) => Math.min(n, k + 1))} disabled={running || shown >= n}>{t(l("Send one", "发送一个"))}</Button>
            <Button onClick={() => { setRunning(false); setShown(n); }}>{t(l("Run all", "全部运行"))}</Button>
            <Button onClick={() => { setRunning(false); setShown(0); }}>{t(l("Reset", "重置"))}</Button>
          </div>
        </Panel>
        <div className="grid gap-4 md:grid-cols-2">
          <Panel title={l("Empirical vs theoretical loss rate", "经验与理论丢包率")}>
            <LineChart series={[{ label: l("observed loss rate (%)", "观测丢包率（%）"), color: "var(--red)", data: convergence }]} yMax={Math.min(100, Math.max(10, p * 200))} markers={[{ y: p * 100, color: "var(--amber)", label: l("theory p", "理论值 p") }]} />
            <p className="mt-1 text-[11.5px] text-faint">{t(l("The law of large numbers: the observed rate wanders early, then settles near p.", "大数定律：观测值起初波动，随后稳定在 p 附近。"))}</p>
          </Panel>
          <Panel title={l("Attempts needed per packet", "每个包所需的尝试次数")}>
            <div className="space-y-1.5">
              {hist.map((h) => (
                <div key={h.k} className="grid grid-cols-[36px_1fr_88px] items-center gap-2 text-[11.5px]">
                  <span className="font-mono text-muted">{h.k === hist.length ? `≥${h.k}` : h.k}</span>
                  <div className="relative h-3.5 rounded-sm bg-line/60">
                    <div className="absolute inset-y-0 left-0 rounded-sm bg-cyan/70" style={{ width: `${h.observed * 100}%` }} />
                    <div className="absolute inset-y-0 w-[2px] bg-amber" style={{ left: `${h.expected * 100}%` }} />
                  </div>
                  <span className="text-right font-mono text-faint">{pct(h.observed, 1)} / {pct(h.expected, 1)}</span>
                </div>
              ))}
            </div>
            <p className="mt-2 text-[11.5px] text-faint">{t(l("Bars: observed. Amber line: geometric model P(k) = p^(k−1)(1−p).", "柱：观测值。琥珀色线：几何分布模型 P(k) = p^(k−1)(1−p)。"))}</p>
          </Panel>
        </div>
      </div>
      <div className="space-y-4">
        <Panel title={l("Parameters", "参数")}>
          <div className="space-y-3">
            <Slider label={l("Loss probability p", "丢包概率 p")} value={p} min={0} max={0.8} step={0.01} onChange={setP} format={(v) => v.toFixed(2)} />
            <Slider label={l("Packets n", "包数 n")} value={n} min={10} max={2000} step={10} onChange={setN} />
            <NumberInput label={l("Random seed", "随机种子")} value={seed} min={0} max={999999} onChange={(v) => setSeed(Math.round(v))} />
          </div>
        </Panel>
        <Panel title={l("Results", "结果")} actions={<SaveResult build={() => ({ source: "loss-lab", label: `p=${p} n=${shown}`, params: { p, n: shown, seed }, metrics: { observedLoss: s.observedLoss, expectedLoss: Number(s.expectedLoss.toFixed(2)), retransmissions: s.retransmissions, expectedRetransmissions: Number(s.expectedRetransmissions.toFixed(2)) } })} />}>
          <div className="grid grid-cols-2 gap-3">
            <Stat label={l("Packets sent", "已发送包")} value={s.packets} />
            <Stat label={l("Delivered first try", "首次即送达")} value={s.successesFirstTry} tone="teal" />
            <Stat label={l("Expected loss  p·n", "期望丢失 p·n")} value={fmt(s.expectedLoss, 1)} tone="amber" />
            <Stat label={l("Observed loss", "观测丢失")} value={s.observedLoss} tone="red" />
            <Stat label={l("Expected retransmissions", "期望重传次数")} value={fmt(s.expectedRetransmissions, 1)} tone="amber" />
            <Stat label={l("Observed retransmissions", "观测重传次数")} value={s.retransmissions} />
            <Stat label={l("Mean attempts", "平均尝试次数")} value={fmt(s.meanAttempts, 3)} />
            <Stat label={l("Theory 1/(1−p)", "理论 1/(1−p)")} value={fmt(s.expectedAttempts, 3)} />
          </div>
        </Panel>
        <Note title={l("Reliability model used here", "此处使用的可靠性模型")}>
          {t(
            l(
              "Retransmit until delivered: every attempt is lost independently with probability p, and ACKs are never lost. The number of attempts per packet is geometric, so the expected number of retransmissions per packet is p/(1−p). Real losses are often bursty and correlated, which this model ignores.",
              "重传直到送达：每次尝试以概率 p 独立丢失，且确认从不丢失。每个包的尝试次数服从几何分布，因此每个包的期望重传次数为 p/(1−p)。真实的丢包往往是突发且相关的，本模型忽略了这一点。",
            ),
          )}
        </Note>
      </div>
    </div>
  );
}
