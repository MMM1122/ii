"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useProgress } from "@/store/progress";
import { DIJKSTRA_PREDICT_KEY } from "@/lib/content/path";
import { dijkstra, reconstructPath } from "@/lib/algorithms/dijkstra";
import { useT, l } from "@/lib/i18n";
import { useProvideRun } from "@/store/runSource";
import { Button, Note, NumberInput, Panel, Segmented, SourceTag } from "@/components/ui/primitives";

interface GNode { id: string; x: number; y: number }
interface GEdge { id: string; a: string; b: string; w: number }

const INITIAL_NODES: GNode[] = [
  { id: "A", x: 80, y: 200 },
  { id: "B", x: 240, y: 80 },
  { id: "C", x: 260, y: 230 },
  { id: "D", x: 460, y: 110 },
  { id: "E", x: 600, y: 240 },
  { id: "F", x: 420, y: 330 },
];
const INITIAL_EDGES: GEdge[] = [
  { id: "e1", a: "A", b: "B", w: 7 },
  { id: "e2", a: "A", b: "C", w: 9 },
  { id: "e3", a: "A", b: "F", w: 14 },
  { id: "e4", a: "B", b: "C", w: 10 },
  { id: "e5", a: "B", b: "D", w: 15 },
  { id: "e6", a: "C", b: "D", w: 11 },
  { id: "e7", a: "C", b: "F", w: 2 },
  { id: "e8", a: "D", b: "E", w: 6 },
  { id: "e9", a: "E", b: "F", w: 9 },
];

type Mode = "select" | "add-node" | "add-edge" | "delete";

export function DijkstraLab() {
  const { t } = useT();
  const [nodes, setNodes] = useState<GNode[]>(INITIAL_NODES);
  const [edges, setEdges] = useState<GEdge[]>(INITIAL_EDGES);
  const [source, setSource] = useState("A");
  const [target, setTarget] = useState("E");
  const [mode, setMode] = useState<Mode>("select");
  const [pending, setPending] = useState<string | null>(null);
  const [selEdge, setSelEdge] = useState<string | null>(null);
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  // Predict mode: the learner names the next node to settle before it is revealed.
  const [predict, setPredict] = useState(false);
  const [score, setScore] = useState({ right: 0, wrong: 0 });
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const dragging = useRef<string | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const result = useMemo(
    () => dijkstra(nodes.map((n) => n.id), edges.map((e) => ({ from: e.a, to: e.b, weight: e.w })), source),
    [nodes, edges, source],
  );
  const steps = result.steps;
  const cur = steps[Math.min(step, steps.length - 1)];
  const done = step >= steps.length - 1;
  const nextNode = !done ? steps[step + 1].current : null;
  const completeExperiment = useProgress((s) => s.completeExperiment);
  const predictFinished = predict && done && score.right > 0;
  useEffect(() => {
    if (predictFinished) completeExperiment(DIJKSTRA_PREDICT_KEY);
  }, [predictFinished, completeExperiment]);

  // Any graph edit restarts the trace.
  const [traced, setTraced] = useState({ n: nodes.length, edges, source });
  if (traced.n !== nodes.length || traced.edges !== edges || traced.source !== source) {
    setTraced({ n: nodes.length, edges, source });
    setStep(0);
    setPlaying(false);
    setFeedback(null);
  }

  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      setStep((s) => {
        if (s >= steps.length - 1) {
          setPlaying(false);
          return s;
        }
        return s + 1;
      });
    }, 900);
    return () => window.clearInterval(id);
  }, [playing, steps.length]);

  const path = cur ? reconstructPath(cur.prev, source, target, cur.dist) : null;
  const finalPath = done ? reconstructPath(result.prev, source, target, result.dist) : null;
  useProvideRun(() => ({
    source: "routing-lab",
    label: finalPath?.reachable ? `${finalPath.path.join(" → ")} (cost ${finalPath.cost})` : `${source} → ${target}`,
    params: { source, target, nodes: nodes.length, edges: edges.map((e) => `${e.a}-${e.b}:${e.w}`).join(" ") },
    metrics: { step, settled: cur?.visited.length ?? 0, result: finalPath ? (finalPath.reachable ? "reached" : "unreachable") : "in progress", ...(finalPath?.reachable ? { cost: finalPath.cost } : {}) },
  }));

  const pathEdges = new Set<string>();
  const p = finalPath ?? (path && cur.visited.includes(target) ? path : null);
  if (p?.reachable) for (let i = 0; i < p.path.length - 1; i++) pathEdges.add([p.path[i], p.path[i + 1]].sort().join("|"));
  const relaxed = new Set(cur?.relaxations.map((r) => [r.from, r.to].sort().join("|")) ?? []);

  const svgPoint = (e: React.PointerEvent | React.MouseEvent) => {
    const svg = svgRef.current!;
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const r = pt.matrixTransform(svg.getScreenCTM()!.inverse());
    return { x: Math.max(20, Math.min(680, r.x)), y: Math.max(20, Math.min(400, r.y)) };
  };

  const nextId = () => {
    const used = new Set(nodes.map((n) => n.id));
    for (const c of "ABCDEFGHIJKLMNOPQRSTUVWXYZ") if (!used.has(c)) return c;
    return `N${nodes.length}`;
  };

  const onBackground = (e: React.MouseEvent) => {
    if (mode === "add-node" && nodes.length < 26) {
      const { x, y } = svgPoint(e);
      setNodes((ns) => [...ns, { id: nextId(), x, y }]);
    }
    setPending(null);
    setSelEdge(null);
  };

  const guess = (id: string) => {
    if (done || !nextNode) return;
    const fmt = (d: number) => (Number.isFinite(d) ? String(d) : "∞");
    // Distances the learner should have worked out: the ones after the current step's relaxations.
    const d = cur.dist;
    if (id === nextNode) {
      setScore((sc) => ({ ...sc, right: sc.right + 1 }));
      setFeedback({ ok: true, text: t(l(`Correct: ${id} has the smallest tentative distance (${fmt(d[id])}) on the frontier, so it is settled next.`, `正确：${id} 在边界中暂定距离最小（${fmt(d[id])}），因此下一个被确定。`)) });
      setStep((st) => st + 1);
    } else if (cur.visited.includes(id)) {
      setScore((sc) => ({ ...sc, wrong: sc.wrong + 1 }));
      setFeedback({ ok: false, text: t(l(`${id} is already settled; its distance is final. Pick from the frontier (amber).`, `${id} 已被确定，距离已是最终值。请从边界（琥珀色）中选择。`)) });
    } else if (!cur.frontier.includes(id)) {
      setScore((sc) => ({ ...sc, wrong: sc.wrong + 1 }));
      setFeedback({ ok: false, text: t(l(`${id} is not on the frontier yet: no settled node has an edge to it, so its distance is still ∞.`, `${id} 还不在边界中：没有已确定的节点与它相连，其距离仍为 ∞。`)) });
    } else {
      setScore((sc) => ({ ...sc, wrong: sc.wrong + 1 }));
      setFeedback({ ok: false, text: t(l(`Not quite. ${id}'s tentative distance is ${fmt(d[id])}, but another frontier node is closer to ${source}. Dijkstra always settles the smallest tentative distance, not the nearest neighbour.`, `不完全对。${id} 的暂定距离是 ${fmt(d[id])}，但边界中还有离 ${source} 更近的节点。Dijkstra 总是确定暂定距离最小的节点，而不是最近的邻居。`)) });
    }
  };

  const onNodeClick = (id: string) => {
    if (predict && mode === "select") {
      guess(id);
      return;
    }
    if (mode === "add-edge") {
      if (!pending) setPending(id);
      else {
        if (pending !== id && !edges.some((e) => (e.a === pending && e.b === id) || (e.a === id && e.b === pending))) {
          setEdges((es) => [...es, { id: `e${Date.now()}`, a: pending, b: id, w: 5 }]);
        }
        setPending(null);
      }
    } else if (mode === "delete") {
      if (nodes.length <= 2) return;
      setNodes((ns) => ns.filter((n) => n.id !== id));
      setEdges((es) => es.filter((e) => e.a !== id && e.b !== id));
      if (source === id) setSource(nodes.find((n) => n.id !== id)!.id);
      if (target === id) setTarget(nodes.find((n) => n.id !== id && n.id !== source)!.id);
    }
  };

  const onEdgeClick = (id: string, ev: React.MouseEvent) => {
    ev.stopPropagation();
    if (mode === "delete") setEdges((es) => es.filter((e) => e.id !== id));
    else setSelEdge(id);
  };

  const pos = (id: string) => nodes.find((n) => n.id === id)!;
  const stateOf = (id: string) => (cur?.current === id ? "current" : cur?.visited.includes(id) ? "visited" : cur?.frontier.includes(id) ? "frontier" : "unvisited");
  const fmtD = (d: number) => (Number.isFinite(d) ? String(d) : "∞");
  // In predict mode, tentative distances stay hidden until a node is settled.
  const showDist = (id: string) => !predict || done || cur.visited.includes(id) || id === source;
  const se = edges.find((e) => e.id === selEdge);

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
      <div className="space-y-4">
        <Panel
          title={l("Lab A — Graph routing with Dijkstra", "实验 A —— 用 Dijkstra 进行图路由")}
          subtitle={l("Edit the graph, then step through the algorithm", "编辑图，然后逐步执行算法")}
          actions={<SourceTag kind="verified" />}
          bodyClassName="p-0"
        >
          <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2.5">
            <Segmented
              size="sm"
              value={mode}
              onChange={(m) => { setMode(m); setPending(null); }}
              options={[
                { value: "select", label: l("Select / drag", "选择 / 拖动") },
                { value: "add-node", label: l("Add node", "添加节点") },
                { value: "add-edge", label: l("Add edge", "添加边") },
                { value: "delete", label: l("Delete", "删除") },
              ]}
            />
            <label className="ml-auto flex items-center gap-1.5 text-[12px] text-muted">
              {t(l("Source", "源"))}
              <select value={source} onChange={(e) => setSource(e.target.value)} className="rounded border border-line bg-bg px-1.5 py-0.5 font-mono text-fg">
                {nodes.map((n) => <option key={n.id}>{n.id}</option>)}
              </select>
            </label>
            <label className="flex items-center gap-1.5 text-[12px] text-muted">
              {t(l("Destination", "目的地"))}
              <select value={target} onChange={(e) => setTarget(e.target.value)} className="rounded border border-line bg-bg px-1.5 py-0.5 font-mono text-fg">
                {nodes.map((n) => <option key={n.id}>{n.id}</option>)}
              </select>
            </label>
          </div>
          <div className="grid-paper">
            <svg
              ref={svgRef}
              viewBox="0 0 700 420"
              className={`w-full touch-none select-none ${mode === "add-node" ? "cursor-copy" : ""}`}
              onClick={onBackground}
              onPointerMove={(e) => {
                if (!dragging.current) return;
                const { x, y } = svgPoint(e);
                setNodes((ns) => ns.map((n) => (n.id === dragging.current ? { ...n, x, y } : n)));
              }}
              onPointerUp={() => (dragging.current = null)}
              onPointerLeave={() => (dragging.current = null)}
            >
              {edges.map((e) => {
                const a = pos(e.a);
                const b = pos(e.b);
                const key = [e.a, e.b].sort().join("|");
                const onPath = pathEdges.has(key);
                const isRelax = relaxed.has(key);
                const mx = (a.x + b.x) / 2;
                const my = (a.y + b.y) / 2;
                return (
                  <g key={e.id} onClick={(ev) => onEdgeClick(e.id, ev)} className="cursor-pointer">
                    <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="transparent" strokeWidth={16} />
                    <line
                      x1={a.x}
                      y1={a.y}
                      x2={b.x}
                      y2={b.y}
                      stroke={onPath ? "var(--teal)" : isRelax ? "var(--amber)" : selEdge === e.id ? "var(--cyan)" : "var(--line-strong)"}
                      strokeWidth={onPath ? 3 : isRelax || selEdge === e.id ? 2 : 1.3}
                    />
                    <rect x={mx - 12} y={my - 9} width={24} height={18} rx={4} fill="var(--bg)" stroke={selEdge === e.id ? "var(--cyan)" : "var(--line)"} />
                    <text x={mx} y={my + 4} textAnchor="middle" fontSize="11" fill="var(--fg)" fontFamily="var(--font-mono)">{e.w}</text>
                  </g>
                );
              })}
              {nodes.map((n) => {
                const st = stateOf(n.id);
                const stroke = st === "current" ? "var(--cyan)" : st === "visited" ? "var(--teal)" : st === "frontier" ? "var(--amber)" : "var(--line-strong)";
                const d = cur?.dist[n.id] ?? Infinity;
                return (
                  <g
                    key={n.id}
                    className={mode === "select" ? "cursor-grab" : "cursor-pointer"}
                    onPointerDown={(e) => {
                      if (mode === "select") {
                        e.stopPropagation();
                        dragging.current = n.id;
                        (e.target as Element).setPointerCapture?.(e.pointerId);
                      }
                    }}
                    onClick={(e) => { e.stopPropagation(); onNodeClick(n.id); }}
                  >
                    {st === "current" && <circle cx={n.x} cy={n.y} r={27} fill="none" stroke="var(--cyan)" strokeOpacity={0.35} strokeWidth={6} />}
                    <circle cx={n.x} cy={n.y} r={20} fill="var(--panel)" stroke={pending === n.id ? "var(--violet)" : stroke} strokeWidth={st === "unvisited" ? 1.4 : 2.2} />
                    <text x={n.x} y={n.y + 4.5} textAnchor="middle" fontSize="14" fontWeight={600} fill="var(--fg)">{n.id}</text>
                    <text x={n.x} y={n.y - 27} textAnchor="middle" fontSize="11" fill={Number.isFinite(d) && showDist(n.id) ? "var(--cyan)" : "var(--faint)"} fontFamily="var(--font-mono)">
                      {showDist(n.id) ? fmtD(d) : "?"}
                    </text>
                    {(n.id === source || n.id === target) && (
                      <text x={n.x} y={n.y + 36} textAnchor="middle" fontSize="9.5" fill={n.id === source ? "var(--cyan)" : "var(--violet)"} fontFamily="var(--font-mono)">
                        {n.id === source ? "SRC" : "DST"}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>
          <div className="flex flex-wrap items-center gap-2 border-t border-line px-4 py-2.5">
            <Segmented
              size="sm"
              value={predict ? "predict" : "watch"}
              onChange={(v) => { setPredict(v === "predict"); setPlaying(false); setFeedback(null); setScore({ right: 0, wrong: 0 }); if (v === "predict") { setStep(0); setMode("select"); } }}
              options={[
                { value: "watch", label: l("Watch", "观看") },
                { value: "predict", label: l("Predict", "预测") },
              ]}
              ariaLabel={t(l("Lab mode", "实验模式"))}
            />
            <Button onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0}>← {t(l("Back", "后退"))}</Button>
            <Button variant={predict ? "subtle" : "primary"} onClick={() => { setStep((s) => Math.min(steps.length - 1, s + 1)); setFeedback(null); }} disabled={done}>{predict ? t(l("Reveal", "揭晓")) : t(l("Step", "单步"))} →</Button>
            {!predict && <Button onClick={() => setPlaying((p) => !p)} disabled={done && !playing}>{playing ? t(l("Pause", "暂停")) : t(l("Auto run", "自动运行"))}</Button>}
            {!predict && <Button onClick={() => setStep(steps.length - 1)}>{t(l("Run to end", "运行到结束"))}</Button>}
            <Button onClick={() => { setStep(0); setPlaying(false); }}>{t(l("Reset", "重置"))}</Button>
            <Button variant="ghost" onClick={() => { setNodes(INITIAL_NODES); setEdges(INITIAL_EDGES); setSource("A"); setTarget("E"); }}>{t(l("Restore example graph", "恢复示例图"))}</Button>
            <span className="ml-auto font-mono text-[11.5px] text-muted">
              {t(l("Step", "步骤"))} {step}/{steps.length - 1}
            </span>
          </div>
          <div className="flex flex-wrap gap-4 border-t border-line px-4 py-2 text-[11px] text-muted">
            <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full border-2 border-cyan" />{t(l("current", "当前"))}</span>
            <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full border-2 border-amber" />{t(l("frontier", "边界"))}</span>
            <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full border-2 border-teal" />{t(l("settled", "已确定"))}</span>
            <span className="flex items-center gap-1.5"><i className="h-[2px] w-4 bg-amber" />{t(l("edges relaxed this step", "本步松弛的边"))}</span>
            <span className="flex items-center gap-1.5"><i className="h-[3px] w-4 bg-teal" />{t(l("selected path", "选中的路径"))}</span>
          </div>
        </Panel>
        <Note tone="amber" title={l("Shortest paths vs real Internet routing", "最短路径与真实互联网路由")}>
          {t(
            l(
              "Link-state protocols such as OSPF run Dijkstra inside one network. Between networks, BGP chooses routes by policy — business relationships, local preference, and path attributes — so the route your packets take is often not the mathematically shortest one.",
              "OSPF 等链路状态协议在单个网络内运行 Dijkstra。在网络之间，BGP 根据策略选择路由——商业关系、本地优先级和路径属性——所以数据包走的路由往往不是数学上最短的那条。",
            ),
          )}
        </Note>
      </div>

      <div className="space-y-4">
        {predict && (
          <Panel title={l("Predict the next node", "预测下一个节点")} actions={<span className="font-mono text-[12px] text-muted">✓ {score.right} · ✗ {score.wrong}</span>}>
            {done ? (
              <p className="text-[13px] leading-relaxed text-fg">
                {t(l(`Finished. You named ${score.right} settled node${score.right === 1 ? "" : "s"} correctly with ${score.wrong} wrong guess${score.wrong === 1 ? "" : "es"}.`, `完成。你正确预测了 ${score.right} 个被确定的节点，猜错 ${score.wrong} 次。`))}
              </p>
            ) : (
              <p className="text-[13px] leading-relaxed text-muted">
                {t(l("Click the node Dijkstra will settle next. Work out the tentative distances yourself: they are hidden (?) until a node is settled.", "点击 Dijkstra 下一个将要确定的节点。请自己算出暂定距离：在节点被确定之前，它们是隐藏的（?）。"))}
              </p>
            )}
            {feedback && (
              <p aria-live="polite" className={`mt-2 border-l-2 pl-2.5 text-[12.5px] leading-relaxed ${feedback.ok ? "border-teal/60 text-teal" : "border-amber/60 text-muted"}`}>{feedback.text}</p>
            )}
          </Panel>
        )}
        {!predict && (
        <Panel title={l("Step explanation", "步骤说明")}>
          <p className="text-[13px] leading-relaxed text-muted">
            {step === 0
              ? t(l(`Initialise: dist(${source}) = 0, every other distance = ∞. The frontier holds only ${source}.`, `初始化：dist(${source}) = 0，其余距离 = ∞。边界中只有 ${source}。`))
              : t(
                  l(
                    `Remove ${cur.current} (smallest tentative distance, ${fmtD(cur.dist[cur.current!])}) from the frontier and settle it. Relax its edges: ${cur.relaxations.map((r) => `${r.to}: ${fmtD(r.oldDist)} → ${fmtD(r.newDist)}${r.improved ? " ✓" : " (no change)"}`).join("; ") || "none"}.`,
                    `从边界中取出 ${cur.current}（暂定距离最小，${fmtD(cur.dist[cur.current!])}）并确定它。松弛其边：${cur.relaxations.map((r) => `${r.to}：${fmtD(r.oldDist)} → ${fmtD(r.newDist)}${r.improved ? " ✓" : "（不变）"}`).join("；") || "无"}。`,
                  ),
                )}
          </p>
          <div className="mt-3 text-[12px] text-muted">
            {t(l("Frontier", "边界"))}: <span className="font-mono text-amber">{cur.frontier.length ? cur.frontier.map((f) => `${f}(${fmtD(cur.dist[f])})`).join(", ") : "∅"}</span>
          </div>
        </Panel>
        )}
        <Panel title={l("Distance & predecessor table", "距离与前驱表")} bodyClassName="p-0">
          <table className="w-full text-[12.5px]">
            <thead>
              <tr className="text-left text-[10.5px] uppercase tracking-wider text-faint">
                <th className="px-4 py-2 font-normal">{t(l("Node", "节点"))}</th>
                <th className="py-2 font-normal">{t(l("Distance", "距离"))}</th>
                <th className="py-2 font-normal">{t(l("Predecessor", "前驱"))}</th>
                <th className="py-2 pr-4 font-normal">{t(l("State", "状态"))}</th>
              </tr>
            </thead>
            <tbody>
              {nodes.map((n) => {
                const st = stateOf(n.id);
                const changed = cur.relaxations.some((r) => r.to === n.id && r.improved);
                return (
                  <tr key={n.id} className={`border-t border-line/60 ${changed && !predict ? "bg-amber/5" : ""}`}>
                    <td className="px-4 py-1.5 font-mono font-semibold">{n.id}</td>
                    <td className={`py-1.5 font-mono ${changed && !predict ? "text-amber" : "text-fg"}`}>{showDist(n.id) ? fmtD(cur.dist[n.id]) : "?"}</td>
                    <td className="py-1.5 font-mono text-muted">{showDist(n.id) ? (cur.prev[n.id] ?? "—") : "?"}</td>
                    <td className={`py-1.5 pr-4 text-[11.5px] ${st === "visited" ? "text-teal" : st === "frontier" ? "text-amber" : st === "current" ? "text-cyan" : "text-faint"}`}>
                      {t(st === "visited" ? l("settled", "已确定") : st === "frontier" ? l("frontier", "边界") : st === "current" ? l("current", "当前") : l("unvisited", "未访问"))}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Panel>
        <Panel title={l("Result", "结果")}>
          {done ? (
            finalPath?.reachable ? (
              <div>
                <div className="font-mono text-[15px] text-teal">{finalPath.path.join(" → ")}</div>
                <div className="mt-1 text-[12.5px] text-muted">
                  {t(l("Total path cost", "路径总代价"))}: <span className="font-mono text-fg">{finalPath.cost}</span>
                </div>
              </div>
            ) : (
              <div className="text-[13px] text-red">{t(l(`${target} is unreachable from ${source}: the graph is disconnected, so its distance stays ∞.`, `从 ${source} 无法到达 ${target}：图不连通，因此其距离保持 ∞。`))}</div>
            )
          ) : (
            <p className="text-[12.5px] text-muted">{t(l("Keep stepping. A node's distance is final once it is settled.", "继续单步执行。节点一旦被确定，其距离就是最终值。"))}</p>
          )}
          {se && (
            <div className="mt-3 border-t border-line pt-3">
              <div className="mb-1.5 text-[12px] text-muted">{t(l("Selected edge", "选中的边"))} {se.a}–{se.b}</div>
              <NumberInput label={l("Weight", "权重")} value={se.w} min={0} max={99} onChange={(v) => setEdges((es) => es.map((e) => (e.id === se.id ? { ...e, w: Math.round(v) } : e)))} />
              <Button size="sm" variant="danger" className="mt-2" onClick={() => { setEdges((es) => es.filter((e) => e.id !== se.id)); setSelEdge(null); }}>
                {t(l("Remove this connection", "删除这条连接"))}
              </Button>
            </div>
          )}
          <p className="mt-3 text-[11.5px] text-faint">
            {t(l("Tip: in Select mode, click an edge to change its weight or remove it — the trace recomputes immediately.", "提示：在选择模式下，点击一条边可修改权重或删除它——轨迹会立即重新计算。"))}
          </p>
        </Panel>
      </div>
    </div>
  );
}
