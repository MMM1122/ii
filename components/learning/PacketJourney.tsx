"use client";
import { useMemo, useRef, useState } from "react";
import { LANES, STAGES, type JourneyMessage, type JourneyStage, type Lane } from "@/lib/content/journey";
import { CHECKPOINTS } from "@/lib/content/journeyCheckpoints";
import { useT, l, type L } from "@/lib/i18n";
import { ActivityNotes } from "@/components/notebook/ActivityNotes";
import { LAB_ACTIVITY } from "@/lib/notebook/activities";
import { Button, Note, PageHeader, Panel, SourceTag, Toggle } from "@/components/ui/primitives";
import { useAnimationFrame, useVisitLab } from "@/components/simulation/hooks";

const LANE_X: Record<Lane, number> = { browser: 140, resolver: 450, server: 760 };
const ROW = 46;
const TOP = 70;

interface Row {
  stage: number;
  kind: "msg" | "local" | "label";
  msg?: JourneyMessage;
  local?: { lane: Lane; text: L };
  /** Index of this unit within its stage's animation. */
  unit: number;
}

function stageUnits(s: JourneyStage, dnsCached: boolean) {
  if (s.id === "dns" && dnsCached) return { local: { lane: "browser" as Lane, text: l("Cache hit: example.test → 198.51.100.10 (TTL 212 s left). No DNS traffic.", "缓存命中：example.test → 198.51.100.10（TTL 剩余 212 秒），无需 DNS 流量。") }, messages: [] as JourneyMessage[] };
  return { local: s.local, messages: s.messages };
}

export function PacketJourney() {
  const { t } = useT();
  useVisitLab("journey");
  const [stage, setStage] = useState(0);
  const [progress, setProgress] = useState(0);
  const [autoplay, setAutoplay] = useState(false);
  const [animating, setAnimating] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [dnsCached, setDnsCached] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const hold = useRef(0);
  // Predict mode: before each stage is revealed, the learner predicts what happens next.
  const [predict, setPredict] = useState(false);
  const [pending, setPending] = useState<number | null>(null);
  const [answers, setAnswers] = useState<Record<string, number>>({});

  const rows = useMemo(() => {
    const out: Row[] = [];
    STAGES.forEach((s, si) => {
      out.push({ stage: si, kind: "label", unit: -1 });
      const u = stageUnits(s, dnsCached);
      let unit = 0;
      // Server-side processing happens before the response; browser-side actions happen first or last.
      const localFirst = u.local && (s.id !== "arrive");
      if (u.local && localFirst) out.push({ stage: si, kind: "local", local: u.local, unit: unit++ });
      u.messages.forEach((m) => out.push({ stage: si, kind: "msg", msg: m, unit: unit++ }));
      if (u.local && !localFirst) out.push({ stage: si, kind: "local", local: u.local, unit: unit++ });
    });
    return out;
  }, [dnsCached]);

  const unitsIn = (si: number) => rows.filter((r) => r.stage === si && r.kind !== "label").length;
  const currentUnits = unitsIn(stage);
  const stageDone = progress >= currentUnits;

  useAnimationFrame((dt) => {
    if (!stageDone) {
      setProgress((p) => Math.min(currentUnits, p + dt * 0.9 * speed));
    } else if (autoplay) {
      // Pause briefly on a finished stage before auto-advancing.
      hold.current += dt * speed;
      if (hold.current > 1.1) {
        hold.current = 0;
        if (stage < STAGES.length - 1) {
          setStage((s) => s + 1);
          setProgress(0);
          setSelectedId(null);
        } else setAutoplay(false);
      }
    } else setAnimating(false);
  }, animating || autoplay);

  const go = (next: number) => {
    const n = Math.max(0, Math.min(STAGES.length - 1, next));
    setStage(n);
    setProgress(0);
    setSelectedId(null);
    setAnimating(true);
    hold.current = 0;
  };

  const next = () => {
    if (!stageDone) setProgress(currentUnits);
    else if (predict && stage + 1 < STAGES.length && CHECKPOINTS[STAGES[stage + 1].id] && answers[STAGES[stage + 1].id] === undefined) setPending(stage + 1);
    else go(stage + 1);
  };
  const checkpointId = pending !== null ? STAGES[pending].id : null;
  const checkpoint = checkpointId ? CHECKPOINTS[checkpointId] : null;
  const chosen = checkpointId ? answers[checkpointId] : undefined;
  const answeredIds = Object.keys(answers);
  const correctCount = answeredIds.filter((id) => answers[id] === CHECKPOINTS[id]?.answer).length;
  const prev = () => {
    if (progress > 0 && !stageDone) setProgress(0);
    go(stage - 1);
    setProgress(unitsIn(Math.max(0, stage - 1)));
    setAnimating(false);
  };
  const reset = () => {
    setAutoplay(false);
    setPending(null);
    setAnswers({});
    go(0);
  };

  const s = STAGES[stage];
  const visibleRows = rows.filter((r) => r.stage <= stage);
  const height = TOP + visibleRows.length * ROW + 30;
  const currentMsgs = rows.filter((r) => r.stage === stage && r.kind === "msg" && r.unit < Math.ceil(progress));
  const allShown = rows.filter((r) => r.kind === "msg" && (r.stage < stage || (r.stage === stage && r.unit < Math.ceil(progress))));
  const selected = allShown.find((r) => r.msg!.id === selectedId)?.msg ?? currentMsgs[currentMsgs.length - 1]?.msg ?? null;

  return (
    <div>
      <PageHeader
        eyebrow={l("Packet journey", "数据包旅程")}
        title={l("What happens when you open a website?", "打开一个网站时会发生什么？")}
        lead={l(
          "Follow a single page load of https://example.test/ through DNS, TCP, TLS and HTTP. Click any packet to inspect its headers.",
          "跟随 https://example.test/ 的一次页面加载，经过 DNS、TCP、TLS 和 HTTP。点击任意数据包查看其首部。",
        )}
      />
      <div className="mx-auto max-w-[1440px] px-5 py-6">
        <ActivityNotes activity={LAB_ACTIVITY.journey} className="mb-3" />
        {/* Timeline */}
        <div className="rounded-xl border border-line bg-panel p-4">
          <ol className="grid grid-cols-7 gap-1">
            {STAGES.map((st, i) => {
              const state = i < stage ? "done" : i === stage ? "current" : "todo";
              return (
                <li key={st.id}>
                  <button type="button" onClick={() => go(i)} className="group w-full text-left">
                    <div className={`h-[3px] rounded-full ${state === "done" ? "bg-teal" : state === "current" ? "bg-line-strong" : "bg-line"}`}>
                      {state === "current" && <div className="h-full rounded-full bg-cyan" style={{ width: `${currentUnits ? (progress / currentUnits) * 100 : 100}%` }} />}
                    </div>
                    <div className={`mt-2 font-mono text-[10px] ${state === "todo" ? "text-faint" : "text-muted"}`}>{String(i + 1).padStart(2, "0")}</div>
                    <div className={`text-[12px] leading-tight ${state === "current" ? "text-fg" : state === "done" ? "text-muted" : "text-faint"} group-hover:text-fg`}>
                      <span className="hidden md:inline">{t(st.title)}</span>
                      <span className="md:hidden">{t(st.short)}</span>
                    </div>
                  </button>
                </li>
              );
            })}
          </ol>
          <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-line pt-3">
            <Button onClick={prev} disabled={stage === 0}>← {t(l("Previous step", "上一步"))}</Button>
            <Button variant="primary" onClick={next} disabled={stage === STAGES.length - 1 && stageDone}>
              {t(l("Next step", "下一步"))} →
            </Button>
            <Button onClick={() => { setAutoplay((a) => !a); setAnimating(true); }} disabled={predict}>{autoplay ? t(l("Pause", "暂停")) : t(l("Auto play", "自动播放"))}</Button>
            <Button onClick={reset}>{t(l("Reset", "重置"))}</Button>
            <div className="ml-2 flex items-center gap-1">
              <span className="text-[11px] text-faint">{t(l("Speed", "速度"))}</span>
              {[0.5, 1, 2].map((v) => (
                <button key={v} type="button" onClick={() => setSpeed(v)} className={`rounded px-1.5 py-0.5 font-mono text-[11px] ${speed === v ? "bg-panel-2 text-cyan" : "text-muted hover:text-fg"}`}>
                  {v}×
                </button>
              ))}
            </div>
            <div className="ml-auto flex flex-wrap items-center gap-4">
              <Toggle checked={predict} onChange={(v) => { setPredict(v); setAutoplay(false); setPending(null); setAnswers({}); }} label={l("Predict each step", "逐步预测")} />
              <Toggle checked={dnsCached} onChange={(v) => { setDnsCached(v); go(stage); }} label={l("DNS answer already cached", "DNS 结果已缓存")} />
            </div>
          </div>
          {predict && (
            <div className="mt-3 border-t border-line pt-3" aria-live="polite">
              {checkpoint && pending !== null ? (
                <div>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="text-[11px] uppercase tracking-wider text-amber">{t(l(`Predict before step ${pending + 1}`, `第 ${pending + 1} 步之前先预测`))}</p>
                    <SourceTag kind="generated" />
                  </div>
                  <p className="mt-1 text-[14px] text-fg">{t(checkpoint.question)}</p>
                  <div className="mt-2 grid gap-1.5 md:grid-cols-2">
                    {checkpoint.options.map((o, i) => {
                      const isAnswer = i === checkpoint.answer;
                      const tone = chosen === undefined ? "border-line text-fg hover:border-cyan" : isAnswer ? "border-teal/60 bg-teal/5 text-fg" : chosen === i ? "border-red/60 text-muted" : "border-line text-faint";
                      return (
                        <button key={i} type="button" disabled={chosen !== undefined} onClick={() => setAnswers((a) => ({ ...a, [checkpointId!]: i }))} className={`rounded-md border px-3 py-2 text-left text-[13px] ${tone}`}>
                          {t(o)}
                        </button>
                      );
                    })}
                  </div>
                  {chosen !== undefined && (
                    <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
                      <p className={`max-w-3xl border-l-2 pl-2.5 text-[13px] leading-relaxed ${chosen === checkpoint.answer ? "border-teal/60 text-teal" : "border-amber/60 text-muted"}`}>
                        {chosen === checkpoint.answer ? t(l("Correct. ", "正确。")) : t(l("Not quite. ", "不完全对。"))}
                        {t(checkpoint.explain)}
                      </p>
                      <Button variant="primary" onClick={() => { const n = pending; setPending(null); go(n); }}>{t(l("Show the step", "查看这一步"))} →</Button>
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-[12.5px] text-muted">
                  {t(l("Press Next step: before each stage is shown, you will predict what has to happen.", "点击下一步：每个阶段显示之前，你需要先预测接下来必须发生什么。"))}
                  {answeredIds.length > 0 && <span className="ml-2 font-mono text-fg">{t(l("Predictions", "预测"))}: {correctCount}/{answeredIds.length}</span>}
                </p>
              )}
            </div>
          )}
        </div>

        <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
          {/* Sequence diagram */}
          <div className="overflow-x-auto rounded-xl border border-line bg-panel/50 grid-paper" role="region" aria-label={t(l("Sequence diagram", "时序图"))} tabIndex={0}>
            <svg viewBox={`0 0 900 ${height}`} className="min-w-[680px]" style={{ width: "100%", height: "auto" }} role="group" aria-label={t(l("Sequence diagram", "时序图"))}>
              <defs>
                <marker id="jarrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
                  <path d="M0 0 8 4 0 8z" fill="var(--muted)" />
                </marker>
              </defs>
              {LANES.map((ln) => (
                <g key={ln.id}>
                  <text x={LANE_X[ln.id]} y={26} textAnchor="middle" fontSize="13" fill="var(--fg)">{t(ln.name)}</text>
                  <text x={LANE_X[ln.id]} y={44} textAnchor="middle" fontSize="10.5" fill="var(--faint)" fontFamily="var(--font-mono)">{ln.addr}</text>
                  <line x1={LANE_X[ln.id]} x2={LANE_X[ln.id]} y1={TOP - 14} y2={height - 10} stroke="var(--line-strong)" strokeDasharray="2 4" />
                </g>
              ))}
              {visibleRows.map((r, i) => {
                const y = TOP + i * ROW + ROW / 2;
                const current = r.stage === stage;
                const frac = current ? Math.max(0, Math.min(1, progress - r.unit)) : 1;
                if (r.kind === "label") {
                  return (
                    <g key={`label-${r.stage}`}>
                      <line x1={20} x2={880} y1={y + 6} y2={y + 6} stroke="var(--line)" />
                      <text x={20} y={y} fontSize="10.5" fill={current ? "var(--cyan)" : "var(--faint)"} fontFamily="var(--font-mono)">
                        {String(r.stage + 1).padStart(2, "0")} · {t(STAGES[r.stage].title).toUpperCase()}
                      </text>
                    </g>
                  );
                }
                if (frac <= 0) return null;
                if (r.kind === "local") {
                  const x = LANE_X[r.local!.lane];
                  const left = r.local!.lane === "server";
                  return (
                    <g key={`local-${r.stage}`} opacity={frac}>
                      <circle cx={x} cy={y} r={5} fill="var(--bg)" stroke="var(--amber)" strokeWidth={1.4} />
                      <text x={left ? x - 12 : x + 12} y={y + 4} textAnchor={left ? "end" : "start"} fontSize="11.5" fill="var(--amber)">{t(r.local!.text)}</text>
                    </g>
                  );
                }
                const m = r.msg!;
                const x1 = LANE_X[m.from];
                const x2 = LANE_X[m.to];
                const xe = x1 + (x2 - x1) * frac;
                const isSel = selected?.id === m.id;
                const color = m.encrypted ? "var(--violet)" : m.protocol.startsWith("DNS") ? "var(--amber)" : "var(--cyan)";
                return (
                  <g key={m.id} className="cursor-pointer" role="button" tabIndex={0} aria-label={m.label} aria-pressed={isSel} onClick={() => setSelectedId(m.id)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setSelectedId(m.id); } }} opacity={current ? 1 : 0.6}>
                    <line x1={x1} x2={x2} y1={y} y2={y} stroke="transparent" strokeWidth={18} />
                    <line x1={x1} x2={xe} y1={y} y2={y} stroke={isSel ? color : "var(--muted)"} strokeWidth={isSel ? 1.8 : 1.2} markerEnd={frac >= 1 ? "url(#jarrow)" : undefined} />
                    {frac < 1 && <circle cx={xe} cy={y} r={5} fill={color} />}
                    {frac >= 1 && <circle cx={(x1 + x2) / 2} cy={y} r={isSel ? 5 : 3.5} fill={color} />}
                    <text x={(x1 + x2) / 2} y={y - 8} textAnchor="middle" fontSize="11" fill={isSel ? "var(--fg)" : "var(--muted)"} fontFamily="var(--font-mono)">
                      {m.encrypted ? "🔒 " : ""}{m.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Inspector */}
          <Panel className="self-start xl:sticky xl:top-20" title={l("Packet inspector", "数据包检查器")} subtitle={l("Click a packet in the diagram", "点击图中的数据包")}>
            {!selected ? (
              <p className="text-[12.5px] text-muted">{t(l("No packet yet in this stage. Press Next step or Auto play.", "此阶段还没有数据包。点击“下一步”或“自动播放”。"))}</p>
            ) : (
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-mono text-[13px] text-fg">{selected.label}</div>
                    <div className="mt-0.5 text-[11.5px] text-muted">
                      {t(LANES.find((x) => x.id === selected.from)!.name)} → {t(LANES.find((x) => x.id === selected.to)!.name)}
                    </div>
                  </div>
                  <span className={`rounded-full border px-2 py-0.5 font-mono text-[10px] ${selected.encrypted ? "border-violet/50 text-violet" : "border-line text-muted"}`}>
                    {selected.encrypted ? t(l("encrypted payload", "载荷已加密")) : t(l("plaintext headers", "明文首部"))}
                  </span>
                </div>
                <div className="mt-1 font-mono text-[11px] text-faint">
                  {selected.protocol} · ≈{selected.bytes} {t(l("bytes (illustrative)", "字节（示意）"))}
                </div>
                <div className="mt-3 space-y-3">
                  {selected.layers.map((layer) => (
                    <div key={layer.name} className="rounded-lg border border-line">
                      <div className="border-b border-line bg-panel-2/50 px-3 py-1.5 font-mono text-[11px] text-cyan">{layer.name}</div>
                      <dl className="px-3 py-2">
                        {layer.fields.map((f) => (
                          <div key={f.k} className="grid grid-cols-[120px_1fr] gap-2 py-0.5 text-[12px]">
                            <dt className="text-faint">{f.k}</dt>
                            <dd className="break-words font-mono text-fg">
                              {f.v}
                              {f.note && <div className="mt-0.5 font-sans text-[11px] text-muted">{t(f.note)}</div>}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </Panel>
        </div>

        {/* Stage explanation */}
        <section className="mt-5 rounded-xl border border-line bg-panel">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
            <h2 className="text-[15px] font-medium">
              <span className="mr-2 font-mono text-faint">{String(stage + 1).padStart(2, "0")}</span>
              {t(s.title)}
            </h2>
            <SourceTag kind="derived" />
          </div>
          <div className="grid gap-px bg-line md:grid-cols-2 xl:grid-cols-3">
            {(
              [
                [l("What is happening?", "发生了什么？"), s.what, "var(--cyan)"],
                [l("Who is communicating?", "谁在通信？"), s.who, "var(--teal)"],
                [l("What information is transmitted?", "传输了什么信息？"), s.info, "var(--violet)"],
                [l("Why is this mechanism necessary?", "为什么需要这个机制？"), s.why, "var(--cyan)"],
                [l("What could fail?", "可能出现什么故障？"), s.fail, "var(--red)"],
                [l("Relevant security property", "相关的安全属性"), s.security, "var(--amber)"],
              ] as [L, L, string][]
            ).map(([q, a, c]) => (
              <div key={q.en} className="bg-panel p-4">
                <div className="mb-1 text-[11px] font-medium uppercase tracking-wider" style={{ color: c }}>{t(q)}</div>
                <p className="text-[13.5px] leading-relaxed text-fg/90">{t(a)}</p>
              </div>
            ))}
          </div>
        </section>

        <div className="mt-5">
          <Note tone="amber" title={l("Simplified teaching model", "简化的教学模型")}>
            {t(
              l(
                "This shows one idealised page load: HTTP/1.1 over TLS 1.3 over TCP, one resolver, relative sequence numbers and illustrative sizes. Real browsers may use cached DNS and TLS sessions, reuse existing connections, send requests with 0-RTT data, prefer HTTP/2 or HTTP/3 over QUIC (UDP), and fetch many resources in parallel.",
                "这里展示的是一次理想化的页面加载：基于 TCP 的 TLS 1.3 之上的 HTTP/1.1、一个解析器、相对序号和示意性的大小。真实浏览器可能使用缓存的 DNS 和 TLS 会话、复用已有连接、通过 0-RTT 发送请求、优先使用 HTTP/2 或基于 QUIC（UDP）的 HTTP/3，并并行获取多个资源。",
              ),
            )}
          </Note>
        </div>
      </div>
    </div>
  );
}
