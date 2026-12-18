"use client";
import { useMemo, useState } from "react";
import { confusion, generateRecords, type RecordKind } from "@/lib/security/anomaly";
import { useT, l, type L } from "@/lib/i18n";
import { Note, NumberInput, Panel, Slider, Stat, pct } from "@/components/ui/primitives";
import { SaveResult } from "@/components/simulation/SaveResult";
import { ExperimentFrame } from "./ExperimentFrame";

const KIND_LABEL: Record<RecordKind, L> = {
  normal: l("normal browsing", "正常浏览"),
  backup: l("nightly backup job", "夜间备份任务"),
  "flash-crowd": l("flash crowd (viral post)", "突发人潮（爆款帖子）"),
  flood: l("request flood", "请求洪泛"),
  scan: l("scanner", "扫描器"),
  "low-slow": l("low-and-slow attack", "低速慢速攻击"),
};

export function AnomalyExp() {
  const { t } = useT();
  const [seed, setSeed] = useState(4);
  const [threshold, setThreshold] = useState(110);
  const records = useMemo(() => generateRecords(seed, 400), [seed]);
  const c = confusion(records, threshold);
  const BIN = 10;
  const maxRpm = 340;
  const bins = useMemo(() => {
    const b = Array.from({ length: maxRpm / BIN }, () => ({ benign: 0, malicious: 0 }));
    for (const r of records) {
      const i = Math.min(b.length - 1, Math.floor(r.rpm / BIN));
      if (r.malicious) b[i].malicious++;
      else b[i].benign++;
    }
    return b;
  }, [records]);
  const maxBin = Math.max(...bins.map((x) => x.benign + x.malicious));
  const curve = useMemo(() => Array.from({ length: 34 }, (_, i) => ({ th: i * 10, ...confusion(records, i * 10) })), [records]);
  const fpKinds = useMemo(() => {
    const m: Partial<Record<RecordKind, number>> = {};
    records.filter((r) => r.rpm >= threshold && !r.malicious).forEach((r) => (m[r.kind] = (m[r.kind] ?? 0) + 1));
    return m;
  }, [records, threshold]);
  const fnKinds = useMemo(() => {
    const m: Partial<Record<RecordKind, number>> = {};
    records.filter((r) => r.rpm < threshold && r.malicious).forEach((r) => (m[r.kind] = (m[r.kind] ?? 0) + 1));
    return m;
  }, [records, threshold]);

  const W = 640;
  const H = 180;
  const bw = W / bins.length;

  return (
    <ExperimentFrame
      id="anomaly"
      title={l("Experiment 5 — Anomaly detection", "实验 5 —— 异常检测")}
      question={l("Can a simple threshold separate malicious traffic from unusual-but-harmless traffic?", "一个简单的阈值能把恶意流量和异常但无害的流量区分开吗？")}
      phases={[
        { id: "normal", text: l("Most sources send a few dozen requests per minute. A detector flags any source whose rate is at or above a threshold.", "大多数来源每分钟发送几十个请求。检测器标记任何速率达到或超过阈值的来源。"), apply: () => setThreshold(110) },
        { id: "threat", text: l("Threat model: floods and scanners produce high rates; a careful attacker stays low-and-slow to look normal. Labels are known here only because the data is synthetic.", "威胁模型：洪泛和扫描器产生高速率；谨慎的攻击者保持低速慢速以显得正常。这里之所以知道标签，只是因为数据是合成的。"), apply: () => setThreshold(110) },
        { id: "failure", text: l("Set the threshold too low and analysts drown in false positives from backups and flash crowds; too high and floods slip through. Try 50 and 250.", "阈值太低，分析人员会被备份任务和突发人潮造成的误报淹没；太高则洪泛会漏过。试试 50 和 250。"), apply: () => setThreshold(50) },
        { id: "defense", text: l("Choose a threshold that balances precision and recall for your costs — and add context (time of day, known jobs) instead of relying on one number.", "根据你的成本选择平衡精确率与召回率的阈值——并加入上下文（时间段、已知任务），而不是只依赖一个数字。"), apply: () => setThreshold(130) },
        { id: "tradeoff", text: l("Abnormal is not the same as malicious: the backup job is unusual and harmless, while the low-and-slow attacker is malicious and looks normal. No threshold gets both right.", "异常不等于恶意：备份任务不寻常但无害，而低速慢速攻击者是恶意的却看起来正常。没有任何阈值能同时正确处理两者。"), apply: () => setThreshold(130) },
      ]}
    >
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-4">
          <Panel title={l("Requests per minute, by source (synthetic)", "按来源统计的每分钟请求数（合成数据）")}>
            <svg viewBox={`0 0 ${W} ${H + 24}`} className="w-full">
              {bins.map((b, i) => {
                const hb = (b.benign / maxBin) * H;
                const hm = (b.malicious / maxBin) * H;
                return (
                  <g key={i}>
                    <rect x={i * bw + 1} y={H - hb} width={bw - 2} height={hb} fill="var(--teal)" opacity={0.75} />
                    <rect x={i * bw + 1} y={H - hb - hm} width={bw - 2} height={hm} fill="var(--red)" opacity={0.85} />
                  </g>
                );
              })}
              <rect x={(threshold / maxRpm) * W} y={0} width={W - (threshold / maxRpm) * W} height={H} fill="var(--amber)" opacity={0.06} />
              <line x1={(threshold / maxRpm) * W} x2={(threshold / maxRpm) * W} y1={0} y2={H} stroke="var(--amber)" strokeWidth={2} />
              <text x={(threshold / maxRpm) * W + 4} y={12} fontSize="10.5" fill="var(--amber)" fontFamily="var(--font-mono)">≥ {threshold} → flagged</text>
              {[0, 50, 100, 150, 200, 250, 300].map((v) => (
                <text key={v} x={(v / maxRpm) * W} y={H + 16} fontSize="10" fill="var(--faint)" fontFamily="var(--font-mono)">{v}</text>
              ))}
            </svg>
            <div className="mt-1 flex gap-4 text-[11px] text-muted">
              <span className="flex items-center gap-1.5"><i className="h-2 w-2 bg-teal/75" />{t(l("benign (ground truth)", "良性（真实标签）"))}</span>
              <span className="flex items-center gap-1.5"><i className="h-2 w-2 bg-red/85" />{t(l("malicious (ground truth)", "恶意（真实标签）"))}</span>
            </div>
            <div className="mt-3"><Slider label={l("Detection threshold (requests/min)", "检测阈值（请求/分钟）")} value={threshold} min={0} max={330} step={5} onChange={setThreshold} /></div>
          </Panel>
          <Panel title={l("Precision and recall across thresholds", "不同阈值下的精确率与召回率")}>
            <svg viewBox="0 0 640 150" className="w-full">
              {[0, 0.5, 1].map((v) => <line key={v} x1={30} x2={630} y1={10 + (1 - v) * 120} y2={10 + (1 - v) * 120} stroke="var(--line)" />)}
              {[0, 0.5, 1].map((v) => <text key={v} x={24} y={14 + (1 - v) * 120} textAnchor="end" fontSize="9.5" fill="var(--faint)">{v}</text>)}
              <polyline fill="none" stroke="var(--cyan)" strokeWidth={1.6} points={curve.filter((p) => Number.isFinite(p.precision)).map((p) => `${30 + (p.th / maxRpm) * 600},${10 + (1 - p.precision) * 120}`).join(" ")} />
              <polyline fill="none" stroke="var(--violet)" strokeWidth={1.6} points={curve.map((p) => `${30 + (p.th / maxRpm) * 600},${10 + (1 - p.recall) * 120}`).join(" ")} />
              <line x1={30 + (threshold / maxRpm) * 600} x2={30 + (threshold / maxRpm) * 600} y1={10} y2={130} stroke="var(--amber)" strokeDasharray="3 3" />
              <text x={630} y={146} textAnchor="end" fontSize="9.5" fill="var(--faint)">{t(l("threshold →", "阈值 →"))}</text>
            </svg>
            <div className="flex gap-4 text-[11px] text-muted">
              <span className="flex items-center gap-1.5"><i className="h-[2px] w-3 bg-cyan" />{t(l("precision", "精确率"))}</span>
              <span className="flex items-center gap-1.5"><i className="h-[2px] w-3 bg-violet" />{t(l("recall", "召回率"))}</span>
            </div>
          </Panel>
        </div>
        <div className="space-y-4">
          <Panel title={l("Confusion matrix", "混淆矩阵")} actions={<SaveResult build={() => ({ source: "anomaly-lab", label: `threshold=${threshold} seed=${seed}`, params: { threshold, seed, records: records.length }, metrics: { tp: c.tp, fp: c.fp, tn: c.tn, fn: c.fn, precision: Number.isFinite(c.precision) ? Number(c.precision.toFixed(4)) : "n/a", recall: Number(c.recall.toFixed(4)) } })} />}>
            <div className="grid grid-cols-[auto_1fr_1fr] gap-1 text-center text-[12px]">
              <span />
              <span className="pb-1 text-[10.5px] uppercase tracking-wider text-faint">{t(l("actually malicious", "实际恶意"))}</span>
              <span className="pb-1 text-[10.5px] uppercase tracking-wider text-faint">{t(l("actually benign", "实际良性"))}</span>
              <span className="flex items-center pr-2 text-[10.5px] uppercase tracking-wider text-faint">{t(l("flagged", "已标记"))}</span>
              <div className="rounded-md border border-teal/40 bg-teal/10 py-3"><div className="font-mono text-[20px] text-teal">{c.tp}</div><div className="text-[11px] text-muted">{t(l("true positives", "真阳性"))}</div></div>
              <div className="rounded-md border border-amber/40 bg-amber/10 py-3"><div className="font-mono text-[20px] text-amber">{c.fp}</div><div className="text-[11px] text-muted">{t(l("false positives", "假阳性"))}</div></div>
              <span className="flex items-center pr-2 text-[10.5px] uppercase tracking-wider text-faint">{t(l("not flagged", "未标记"))}</span>
              <div className="rounded-md border border-red/40 bg-red/10 py-3"><div className="font-mono text-[20px] text-red">{c.fn}</div><div className="text-[11px] text-muted">{t(l("false negatives", "假阴性"))}</div></div>
              <div className="rounded-md border border-line bg-panel-2/50 py-3"><div className="font-mono text-[20px] text-fg">{c.tn}</div><div className="text-[11px] text-muted">{t(l("true negatives", "真阴性"))}</div></div>
            </div>
            <div className="mt-4 grid grid-cols-3 gap-3">
              <Stat label={l("Precision", "精确率")} value={pct(c.precision)} tone="cyan" hint={l("TP / (TP + FP)", "TP / (TP + FP)")} />
              <Stat label={l("Recall", "召回率")} value={pct(c.recall)} tone="violet" hint={l("TP / (TP + FN)", "TP / (TP + FN)")} />
              <Stat label={l("False-positive rate", "假阳性率")} value={pct(c.falsePositiveRate)} tone="amber" />
            </div>
          </Panel>
          <Panel title={l("Who is misclassified?", "谁被误判了？")}>
            <div className="text-[12px]">
              <div className="mb-1 text-[11px] uppercase tracking-wider text-amber">{t(l("False positives (benign but flagged)", "假阳性（良性但被标记）"))}</div>
              {Object.keys(fpKinds).length === 0 ? <p className="text-faint">—</p> : Object.entries(fpKinds).map(([k, v]) => <div key={k} className="flex justify-between text-muted"><span>{t(KIND_LABEL[k as RecordKind])}</span><span className="font-mono">{v}</span></div>)}
              <div className="mb-1 mt-3 text-[11px] uppercase tracking-wider text-red">{t(l("False negatives (malicious, missed)", "假阴性（恶意但漏报）"))}</div>
              {Object.keys(fnKinds).length === 0 ? <p className="text-faint">—</p> : Object.entries(fnKinds).map(([k, v]) => <div key={k} className="flex justify-between text-muted"><span>{t(KIND_LABEL[k as RecordKind])}</span><span className="font-mono">{v}</span></div>)}
            </div>
            <div className="mt-3 border-t border-line pt-3"><NumberInput label={l("Dataset seed", "数据集种子")} value={seed} min={0} max={99999} onChange={(v) => setSeed(Math.round(v))} /></div>
          </Panel>
          <Note tone="violet">{t(l("Abnormal behaviour is not necessarily malicious, and malicious behaviour is not necessarily abnormal. A detector measures unusualness; deciding intent needs context and human judgement.", "异常行为不一定是恶意的，恶意行为也不一定异常。检测器衡量的是不寻常程度；判断意图需要上下文和人的判断。"))}</Note>
        </div>
      </div>
    </ExperimentFrame>
  );
}
