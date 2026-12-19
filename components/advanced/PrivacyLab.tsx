"use client";
import { useState } from "react";
import { PAD_STEPS, SITES, paddingSweep, runFingerprinting, type FingerprintConfig } from "@/lib/privacy/fingerprint";
import { useT, l } from "@/lib/i18n";
import { Note, NumberInput, Panel, Slider, Stat, Toggle, pct } from "@/components/ui/primitives";
import { SaveResult } from "@/components/simulation/SaveResult";

const fmtBytes = (b: number) => (b === 0 ? "off" : b >= 1024 * 1024 ? `${b / 1024 / 1024} MiB` : b >= 1024 ? `${b / 1024} KiB` : `${b} B`);

function TraceRow({ name, raw, observed, maxSize, sensitive }: { name: string; raw: number[]; observed: number[]; maxSize: number; sensitive?: boolean }) {
  const W = 360, H = 44;
  const n = Math.max(observed.length, raw.length, 1);
  const bw = Math.min(26, (W - 4) / n);
  const h = (s: number) => Math.round(Math.max(1.5, Math.sqrt(s / maxSize) * (H - 4)) * 10) / 10;
  return (
    <div className="flex items-center gap-3">
      <div className="w-44 shrink-0 truncate font-mono text-[11.5px]">
        <span className={sensitive ? "text-amber" : "text-muted"}>{name}</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-11 w-full max-w-[420px]" role="img" aria-label={`${name} record sizes`}>
        <line x1={0} x2={W} y1={H - 1} y2={H - 1} stroke="var(--line)" />
        {observed.map((s, i) => (
          <rect key={`o${i}`} x={2 + i * bw} y={H - 1 - h(s)} width={bw - 2} height={h(s)} fill="var(--cyan)" opacity={i < raw.length ? 0.85 : 0.35} rx={1} />
        ))}
        {raw.map((s, i) => (
          <rect key={`r${i}`} x={2 + i * bw} y={H - 1 - h(s)} width={bw - 2} height={h(s)} fill="none" stroke="var(--fg)" strokeOpacity={0.5} strokeWidth={0.8} rx={1} />
        ))}
      </svg>
      <span className="shrink-0 font-mono text-[11px] text-faint">{observed.length} rec · {Math.round(observed.reduce((a, b) => a + b, 0) / 1024)} KiB</span>
    </div>
  );
}

function Frontier({ points, current }: { points: { padBlock: number; accuracy: number; overhead: number }[]; current: number }) {
  const { t } = useT();
  const W = 520, H = 230, pad = { l: 60, r: 40, t: 24, b: 34 };
  const maxO = Math.max(1, ...points.map((p) => p.overhead));
  // Rounded so server and client renders agree despite last-digit floating-point differences.
  const x = (o: number) => Math.round((pad.l + (Math.log10(1 + o * 100) / Math.log10(1 + maxO * 100)) * (W - pad.l - pad.r)) * 10) / 10;
  const y = (a: number) => Math.round((pad.t + (1 - a) * (H - pad.t - pad.b)) * 10) / 10;
  const d = points.map((p, i) => `${i ? "L" : "M"}${x(p.overhead).toFixed(1)},${y(p.accuracy).toFixed(1)}`).join("");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height: "auto" }} role="img" aria-label={t(l("Privacy versus overhead trade-off", "隐私与开销的权衡"))}>
      {[0, 0.5, 1].map((a) => (
        <g key={a}>
          <line x1={pad.l} x2={W - pad.r} y1={y(a)} y2={y(a)} stroke="var(--line)" />
          <text x={pad.l - 6} y={y(a) + 3} textAnchor="end" fontSize={10} className="fill-[var(--faint)] font-mono">{a * 100}%</text>
        </g>
      ))}
      <path d={d} fill="none" stroke="var(--violet)" strokeWidth={1.6} />
      {points.map((p) => (
        <g key={p.padBlock}>
          <circle cx={x(p.overhead)} cy={y(p.accuracy)} r={p.padBlock === current ? 5.5 : 3.2} fill={p.padBlock === current ? "var(--amber)" : "var(--violet)"} />
          <text x={x(p.overhead)} y={y(p.accuracy) - 9} textAnchor="middle" fontSize={9.5} className="fill-[var(--muted)] font-mono">{fmtBytes(p.padBlock)}</text>
        </g>
      ))}
      <text x={pad.l} y={H - 8} fontSize={10} className="fill-[var(--faint)] font-mono">{t(l("bandwidth overhead (log) →", "带宽开销（对数）→"))}</text>
      <text x={W - pad.r} y={H - 8} textAnchor="end" fontSize={10} className="fill-[var(--faint)] font-mono">+{pct(maxO, 0)}</text>
      <text x={12} y={pad.t + 4} fontSize={10} className="fill-[var(--faint)] font-mono" transform={`rotate(-90 12 ${pad.t + 4})`} textAnchor="end">{t(l("attacker accuracy", "攻击者准确率"))}</text>
    </svg>
  );
}

export function PrivacyLab() {
  const { t } = useT();
  const [siteIds, setSiteIds] = useState<string[]>(SITES.map((s) => s.id));
  const [noise, setNoise] = useState(0.08);
  const [cacheProb, setCacheProb] = useState(0.1);
  const [padIdx, setPadIdx] = useState(0);
  const [fixedCount, setFixedCount] = useState(false);
  const [train, setTrain] = useState(20);
  const [seed, setSeed] = useState(11);

  const maxObjects = Math.max(...SITES.filter((s) => siteIds.includes(s.id)).map((s) => s.objects.length));
  const cfg: FingerprintConfig = {
    siteIds,
    trainPerSite: train,
    testPerSite: 30,
    visit: { noise, cacheProb },
    defense: { padBlock: PAD_STEPS[padIdx], fixedCount: fixedCount ? maxObjects : 0 },
    seed,
  };
  // Both runs are cheap (a few ms), so they are recomputed on every change.
  const result = runFingerprinting(cfg);
  const sweep = paddingSweep(cfg);
  const maxSize = Math.max(...result.examples.flatMap((e) => e.observed), 1);
  const names = siteIds.map((id) => SITES.find((s) => s.id === id)!);

  const toggleSite = (id: string) =>
    setSiteIds((cur) => (cur.includes(id) ? (cur.length > 2 ? cur.filter((x) => x !== id) : cur) : SITES.filter((s) => cur.includes(s.id) || s.id === id).map((s) => s.id)));

  return (
    <div className="grid gap-5 lg:grid-cols-[330px_minmax(0,1fr)]">
      <div className="space-y-4">
        <Panel title={l("Candidate sites", "候选网站")} subtitle={l("All encrypted with HTTPS. Amber = sensitive to visit.", "全部使用 HTTPS 加密。琥珀色 = 访问本身就敏感。")}>
          <ul className="space-y-1">
            {SITES.map((s) => (
              <li key={s.id}>
                <label className="flex cursor-pointer items-center gap-2 font-mono text-[12px]">
                  <input type="checkbox" checked={siteIds.includes(s.id)} onChange={() => toggleSite(s.id)} className="accent-[var(--cyan)]" />
                  <span className={s.sensitive ? "text-amber" : "text-fg"}>{s.name}</span>
                </label>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title={l("Traffic", "流量")}>
          <div className="space-y-3">
            <Slider label={l("Size noise (dynamic content)", "大小噪声（动态内容）")} value={noise} min={0} max={0.4} step={0.01} onChange={setNoise} format={(v) => `±${pct(v, 0)}`} />
            <Slider label={l("Cache hit probability", "缓存命中概率")} value={cacheProb} min={0} max={0.6} step={0.01} onChange={setCacheProb} format={(v) => pct(v, 0)} />
            <Slider label={l("Attacker's training visits per site", "攻击者每个网站的训练访问次数")} value={train} min={1} max={40} onChange={setTrain} />
            <NumberInput label={l("Seed", "种子")} value={seed} onChange={setSeed} min={0} />
          </div>
        </Panel>
        <Panel title={l("Defense", "防御")}>
          <div className="space-y-3">
            <Slider label={l("Pad each record to a multiple of", "把每条记录填充到以下大小的整数倍")} value={padIdx} min={0} max={PAD_STEPS.length - 1} onChange={setPadIdx} format={(i) => fmtBytes(PAD_STEPS[i])} />
            <Toggle checked={fixedCount} onChange={setFixedCount} label={l(`Send dummy records up to ${maxObjects} per visit`, `用伪造记录把每次访问补足到 ${maxObjects} 条`)} />
          </div>
        </Panel>
      </div>

      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat label={l("Attacker accuracy", "攻击者准确率")} value={pct(result.accuracy, 0)} tone={result.accuracy > 0.6 ? "red" : result.accuracy > result.baseline * 1.5 ? "amber" : "teal"} />
          <Stat label={l("Random guessing", "随机猜测")} value={pct(result.baseline, 0)} />
          <Stat label={l("Bandwidth overhead", "带宽开销")} value={`+${pct(result.overhead, 0)}`} tone={result.overhead > 1 ? "amber" : "default"} />
          <Stat label={l("Sensitive visits identified", "被识别出的敏感访问")} value={result.sensitiveRecall === null ? "—" : pct(result.sensitiveRecall, 0)} tone="amber" />
        </div>

        <Panel
          title={l("What the observer sees: one encrypted visit per site", "观察者看到的内容：每个网站一次加密访问")}
          subtitle={l("Bars = encrypted record sizes (√ scale). Outline = real size before padding; faint bars = dummy records.", "柱 = 加密记录大小（平方根刻度）。轮廓 = 填充前的真实大小；浅色柱 = 伪造记录。")}
          actions={
            <SaveResult
              build={() => ({
                source: "privacy-lab",
                label: `pad=${fmtBytes(PAD_STEPS[padIdx])}${fixedCount ? " +dummies" : ""} sites=${siteIds.length}`,
                params: { sites: siteIds.length, noise, cacheProb, padBlock: PAD_STEPS[padIdx], fixedCount: fixedCount ? maxObjects : 0, trainPerSite: train, seed },
                metrics: { accuracy: Number(result.accuracy.toFixed(3)), baseline: Number(result.baseline.toFixed(3)), overhead: Number(result.overhead.toFixed(3)), sensitiveRecall: result.sensitiveRecall === null ? "n/a" : Number(result.sensitiveRecall.toFixed(3)) },
              })}
            />
          }
        >
          <div className="space-y-1.5">
            {result.examples.map((e) => {
              const s = SITES.find((x) => x.id === e.siteId)!;
              return <TraceRow key={e.siteId} name={s.name} raw={e.raw} observed={e.observed} maxSize={maxSize} sensitive={s.sensitive} />;
            })}
          </div>
        </Panel>

        <div className="grid gap-4 xl:grid-cols-2">
          <Panel title={l("Privacy–utility trade-off", "隐私与效用的权衡")} subtitle={l("Each point is a padding size with your other settings. Amber = current.", "每个点代表一种填充大小（其余设置不变）。琥珀色 = 当前设置。")}>
            <Frontier points={sweep} current={PAD_STEPS[padIdx]} />
          </Panel>
          <Panel title={l("Confusion matrix (rows = real site)", "混淆矩阵（行 = 真实网站）")}>
            <div className="scrollbar-thin overflow-auto">
              <table className="font-mono text-[11px]">
                <thead>
                  <tr>
                    <th><span className="sr-only">Site</span></th>
                    {names.map((s) => <th key={s.id} className="px-1 font-normal text-faint" title={s.name}>{s.id.slice(0, 4)}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {result.confusion.map((row, i) => (
                    <tr key={names[i].id}>
                      <td className={`pr-2 ${names[i].sensitive ? "text-amber" : "text-muted"}`}>{names[i].id}</td>
                      {row.map((v, j) => (
                        <td key={j} className="h-6 w-9 text-center" style={{ background: v ? `color-mix(in srgb, ${i === j ? "var(--teal)" : "var(--red)"} ${Math.round((v / 30) * 36) + 8}%, transparent)` : undefined }}>
                          {/* Tint stays at or below 44% so the foreground text keeps enough contrast in both themes. */}
                          <span className={v ? "text-fg" : "text-faint"}>{v}</span>
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        </div>

        <Note tone="violet" title={l("Encryption hides content, not shape", "加密隐藏的是内容，不是形状")}>
          {t(l(
            "HTTPS stops the observer reading pages, yet the number and sizes of encrypted records still differ from site to site. Padding blurs sizes, but the record count still leaks until dummy traffic is added, and each step costs bandwidth. Real defenses (TLS record padding, multiplexing, traffic shaping, Tor-style cells) face the same trade-off.",
            "HTTPS 让观察者无法读取页面内容，但加密记录的数量与大小仍因网站而异。填充可以模糊大小，但在加入伪造流量之前，记录数量仍会泄露，而每一步都要付出带宽代价。真实的防御（TLS 记录填充、多路复用、流量整形、Tor 式固定信元）面临同样的权衡。",
          ))}
        </Note>
        <Note tone="amber" title={l("Simplified model", "简化模型")}>
          {t(l(
            "Fictional sites with made-up resource sizes, one record per resource, Gaussian noise, no timing information, and a 1-nearest-neighbour attacker on simple size features. Real fingerprinting research uses richer features and real traces; treat these numbers as illustrations of the mechanism, not as measurements.",
            "虚构的网站与编造的资源大小，每个资源一条记录，高斯噪声，不含时序信息，攻击者使用基于简单大小特征的 1-最近邻分类。真实的指纹研究使用更丰富的特征与真实流量；这些数字只用于说明机制，而非测量结果。",
          ))}
        </Note>
      </div>
    </div>
  );
}
