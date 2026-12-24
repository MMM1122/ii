"use client";
import "@xyflow/react/dist/style.css";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Background, BackgroundVariant, BaseEdge, ConnectionMode, Controls, Handle, Position, ReactFlow, ReactFlowProvider, useNodesState, useReactFlow, ViewportPortal,
  type Connection, type Edge, type EdgeChangeset, type EdgeProps, type Node, type NodeChangeset, type NodeProps,
} from "@xyflow/react";
import { usePalette, type Palette } from "@/components/simulation/hooks";
import { Button, Segmented } from "@/components/ui/primitives";
import { NodeIcon } from "@/components/visualization/NodeIcon";
import { NODE_TYPE_LABEL } from "@/lib/content/labels";
import { useT, l, type L } from "@/lib/i18n";
import { newId } from "@/lib/notebook/records";
import { addTopology, edgeLine, freeSpot, nodeSize, removeItems, simplify, strokePath, type EdgeLine } from "@/lib/notebook/sketch";
import { emptySketch, sketchIsEmpty, type Sketch, type SketchColor, type SketchEdge, type SketchNode, type SketchNodeKind } from "@/lib/notebook/types";
import { download } from "@/lib/research/export";
import { usePlayground } from "@/store/playground";
import { sketchToPng, sketchToSvg } from "./exportSketch";
import { EdgeShape, SKETCH_FONT } from "./SketchSvg";

const KIND_LABEL: Record<SketchNodeKind, L> = {
  ...NODE_TYPE_LABEL,
  database: l("Database", "数据库"),
  replica: l("Replica", "副本"),
  text: l("Annotation", "注释"),
};
const KINDS: Exclude<SketchNodeKind, "text">[] = ["client", "server", "database", "replica", "router", "switch", "firewall", "dns"];
const COLORS: { id: SketchColor; label: L }[] = [
  { id: "fg", label: l("Default ink", "默认墨色") },
  { id: "cyan", label: l("Cyan ink", "青色") },
  { id: "teal", label: l("Teal ink", "蓝绿色") },
  { id: "violet", label: l("Violet ink", "紫色") },
  { id: "amber", label: l("Amber ink", "琥珀色") },
  { id: "red", label: l("Red ink", "红色") },
];
type Tool = "select" | "draw" | "erase";
const TOOLS: { value: Tool; label: L }[] = [
  { value: "select", label: l("Move", "移动") },
  { value: "draw", label: l("Draw", "手绘") },
  { value: "erase", label: l("Erase", "擦除") },
];
const HISTORY_LIMIT = 100;
const EMPTY = emptySketch();

/* ---------- Undo and redo ---------- */

interface History {
  past: Sketch[];
  future: Sketch[];
  /** The sketch this history leads to. A sketch changed elsewhere (restored version, other tab) starts fresh. */
  at: Sketch;
  /** Edits with the same key, such as typing one label, are undone together. */
  key: string | null;
}

function useSketchHistory(value: Sketch, onChange: (s: Sketch) => void) {
  const [stored, setStored] = useState<History>({ past: [], future: [], at: value, key: null });
  const h: History = stored.at === value ? stored : { past: [], future: [], at: value, key: null };
  const go = (next: History) => {
    setStored(next);
    onChange(next.at);
  };
  return {
    commit: (at: Sketch, key: string | null = null) => {
      const merge = key !== null && key === h.key;
      go({ past: merge ? h.past : [...h.past, value].slice(-HISTORY_LIMIT), future: [], at, key });
    },
    undo: () => h.past.length && go({ past: h.past.slice(0, -1), future: [value, ...h.future], at: h.past[h.past.length - 1], key: null }),
    redo: () => h.future.length && go({ past: [...h.past, value], future: h.future.slice(1), at: h.future[0], key: null }),
    canUndo: h.past.length > 0,
    canRedo: h.future.length > 0,
  };
}

/* ---------- React Flow nodes and edges ---------- */

type FlowNode = Node<{ node: SketchNode }, "sketch">;
type FlowEdge = Edge<{ edge: SketchEdge; line: EdgeLine; colors: Palette }, "sketch">;
const SIDES = [Position.Top, Position.Right, Position.Bottom, Position.Left];

function SketchNodeView({ data, selected }: NodeProps<FlowNode>) {
  const { node } = data;
  const { w, h } = nodeSize(node);
  const isText = node.kind === "text";
  return (
    <div
      className={`group relative ${isText ? "rounded-md border border-dashed" : "rounded-[9px] border bg-bg"} ${selected ? "border-cyan shadow-[0_0_0_3px_color-mix(in_srgb,var(--cyan)_18%,transparent)]" : isText ? "border-transparent hover:border-line-strong" : "border-line-strong"}`}
      style={{ width: w, height: h, fontFamily: SKETCH_FONT }}
    >
      {SIDES.map((side) => (
        <Handle key={side} id={side} type="source" position={side} className={`!h-2.5 !w-2.5 transition-opacity group-hover:!opacity-100 ${selected ? "" : "!opacity-0 [@media(hover:none)]:!opacity-60"}`} />
      ))}
      {isText ? (
        <div className="whitespace-pre px-[7px] py-[5px] text-[12px] leading-[16px] text-fg">{node.label || " "}</div>
      ) : (
        <div className="flex h-full items-center gap-2 px-[10px]">
          <NodeIcon type={node.kind as Exclude<SketchNodeKind, "text">} size={18} />
          <span className="truncate text-[12px] text-fg">{node.label}</span>
        </div>
      )}
    </div>
  );
}

function SketchEdgeView({ id, data, selected }: EdgeProps<FlowEdge>) {
  if (!data) return null;
  const { line, edge, colors } = data;
  return (
    <>
      <BaseEdge id={id} path={`M${line.x1},${line.y1} L${line.x2},${line.y2}`} interactionWidth={18} style={{ stroke: "transparent" }} />
      <EdgeShape line={line} directed={edge.directed} label={edge.label} color={selected ? "var(--cyan)" : "var(--muted)"} colors={colors} />
    </>
  );
}
const nodeTypes = { sketch: SketchNodeView };
const edgeTypes = { sketch: SketchEdgeView };

/* ---------- Canvas ---------- */

function distanceToStroke(points: number[], x: number, y: number): number {
  let best = Math.hypot(points[0] - x, points[1] - y);
  for (let i = 0; i + 3 < points.length; i += 2) {
    const [ax, ay, bx, by] = points.slice(i, i + 4);
    const len2 = (bx - ax) ** 2 + (by - ay) ** 2;
    const k = len2 ? Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / len2)) : 0;
    best = Math.min(best, Math.hypot(ax + (bx - ax) * k - x, ay + (by - ay) * k - y));
  }
  return best;
}

interface CanvasProps {
  sketch: Sketch;
  history: ReturnType<typeof useSketchHistory>;
  expanded: boolean;
  onExpand: (v: boolean) => void;
}

function Canvas({ sketch, history, expanded, onExpand }: CanvasProps) {
  const { t } = useT();
  const flow = useReactFlow();
  const colors = usePalette();
  const { commit } = history;
  const box = useRef<HTMLDivElement | null>(null);
  const [tool, setTool] = useState<Tool>("select");
  const [ink, setInk] = useState<SketchColor>("cyan");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [stroke, setStroke] = useState<number[] | null>(null);
  const [erased, setErased] = useState<Set<string> | null>(null);
  const [exportError, setExportError] = useState(false);
  const playground = usePlayground((s) => s.topology);

  // Positions live in React Flow while dragging and are written back when the drag ends.
  const [rfNodes, setRfNodes] = useNodesState<FlowNode>([]);
  useEffect(() => {
    setRfNodes(() =>
      sketch.nodes.map((node) => {
        const { w, h } = nodeSize(node);
        return { id: node.id, type: "sketch" as const, position: { x: node.x, y: node.y }, data: { node }, width: w, height: h, measured: { width: w, height: h } };
      }),
    );
  }, [sketch.nodes, setRfNodes]);

  const rfEdges = useMemo<FlowEdge[]>(() => {
    const at = new Map(rfNodes.map((n) => [n.id, { ...n.data.node, x: n.position.x, y: n.position.y }]));
    return sketch.edges.flatMap((edge) => {
      const line = edgeLine(edge, at, sketch.edges);
      return line ? [{ id: edge.id, source: edge.from, target: edge.to, type: "sketch" as const, selected: selected.has(edge.id), data: { edge, line, colors } }] : [];
    });
  }, [rfNodes, sketch.edges, selected, colors]);

  const shownNodes = useMemo(() => rfNodes.map((n) => (!!n.selected === selected.has(n.id) ? n : { ...n, selected: selected.has(n.id) })), [rfNodes, selected]);

  const applySelection = useCallback((changes: { id: string; selected: boolean }[]) => {
    if (!changes.length) return;
    setSelected((prev) => {
      const next = new Set(prev);
      for (const c of changes) if (c.selected) next.add(c.id);
      else next.delete(c.id);
      return next;
    });
  }, []);
  const onNodesChange = useCallback((changes: NodeChangeset<FlowNode>) => {
    applySelection(changes.getByType("select"));
    setRfNodes((nds) => changes.applyTo(nds));
  }, [applySelection, setRfNodes]);
  const onEdgesChange = useCallback((changes: EdgeChangeset<FlowEdge>) => applySelection(changes.getByType("select")), [applySelection]);

  const remove = (ids: Set<string>) => {
    commit(removeItems(sketch, ids));
    setSelected(new Set());
    // The focused item is gone; keep focus here so Ctrl+Z still works.
    box.current?.focus({ preventScroll: true });
  };
  const onConnect = (c: Connection) => connect(c.source, c.target);
  const connect = (from: string | null, to: string | null) => {
    if (!from || !to || from === to) return;
    const edge: SketchEdge = { id: newId("e"), from, to, directed: true, label: "" };
    commit({ ...sketch, edges: [...sketch.edges, edge] });
    setSelected(new Set([edge.id]));
  };
  const addNode = (kind: SketchNodeKind) => {
    const r = box.current!.getBoundingClientRect();
    const c = flow.screenToFlowPosition({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
    const n = sketch.nodes.filter((x) => x.kind === kind).length + 1;
    const label = kind === "text" ? t(l("Annotation", "注释")) : `${t(KIND_LABEL[kind])} ${n}`;
    const node: SketchNode = { id: newId("n"), kind, label, ...freeSpot(sketch.nodes, nodeSize({ kind, label }), c) };
    commit({ ...sketch, nodes: [...sketch.nodes, node] });
    setTool("select");
    setSelected(new Set([node.id]));
  };

  /* Freehand layer */
  const point = (e: React.PointerEvent) => flow.screenToFlowPosition({ x: e.clientX, y: e.clientY });
  const eraseAt = (e: React.PointerEvent, already: Set<string>) => {
    const p = point(e);
    const reach = 9 / flow.getZoom();
    const hit = sketch.strokes.filter((s) => !already.has(s.id) && distanceToStroke(s.points, p.x, p.y) <= reach);
    setErased(hit.length ? new Set([...already, ...hit.map((s) => s.id)]) : already);
  };
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    if (tool === "draw") {
      const p = point(e);
      setStroke([p.x, p.y]);
    } else eraseAt(e, new Set());
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (stroke) {
      const p = point(e);
      setStroke([...stroke, p.x, p.y]);
    } else if (erased) eraseAt(e, erased);
  };
  const onPointerUp = () => {
    if (stroke) commit({ ...sketch, strokes: [...sketch.strokes, { id: newId("s"), points: simplify(stroke), color: ink }] });
    if (erased?.size) commit(removeItems(sketch, erased));
    setStroke(null);
    setErased(null);
  };

  const only = selected.size === 1 ? [...selected][0] : null;
  const node = sketch.nodes.find((n) => n.id === only);
  const edge = sketch.edges.find((e) => e.id === only);
  const patchNode = (label: string) => commit({ ...sketch, nodes: sketch.nodes.map((n) => (n.id === only ? { ...n, label } : n)) }, `label:${only}`);
  const patchEdge = (patch: Partial<SketchEdge>, key: string | null = null) => commit({ ...sketch, edges: sketch.edges.map((e) => (e.id === only ? { ...e, ...patch } : e)) }, key);

  const exportAs = async (kind: "svg" | "png") => {
    const name = `architecture-sketch-${new Date().toISOString().slice(0, 10)}`;
    const label = t(l("Architecture sketch", "架构草图"));
    try {
      if (kind === "svg") download(`${name}.svg`, sketchToSvg(sketch, colors, label), "image/svg+xml");
      else download(`${name}.png`, await sketchToPng(sketch, colors, label), "image/png");
      setExportError(false);
    } catch {
      setExportError(true);
    }
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!(e.ctrlKey || e.metaKey) || (e.target as HTMLElement).matches("input, textarea, select")) return;
    const k = e.key.toLowerCase();
    if (k === "z" || k === "y") {
      e.preventDefault();
      if (k === "y" || e.shiftKey) history.redo();
      else history.undo();
    }
  };

  const empty = sketchIsEmpty(sketch);
  const field = "h-7 min-w-0 flex-1 rounded-md border border-line bg-bg px-2 text-[12.5px] text-fg outline-none focus:border-cyan/60";
  return (
    <div className={`flex flex-col overflow-hidden rounded-lg border border-line bg-panel ${expanded ? "h-full" : ""}`} onKeyDown={onKeyDown}>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 border-b border-line px-2 py-1.5">
        <div className="flex flex-wrap items-center gap-0.5" role="group" aria-label={t(l("Add to sketch", "添加到草图"))}>
          {KINDS.map((k) => (
            <button key={k} type="button" onClick={() => addNode(k)} title={t(KIND_LABEL[k])} aria-label={t(l(`Add ${KIND_LABEL[k].en}`, `添加${KIND_LABEL[k].zh}`))} className="flex h-7 items-center gap-1.5 rounded-md px-1.5 text-[11.5px] text-muted hover:bg-panel-2 hover:text-fg">
              <NodeIcon type={k} size={16} />
              {expanded && t(KIND_LABEL[k])}
            </button>
          ))}
          <button type="button" onClick={() => addNode("text")} title={t(KIND_LABEL.text)} aria-label={t(l("Add annotation", "添加注释"))} className="flex h-7 items-center gap-1.5 rounded-md px-1.5 text-[13px] text-muted hover:bg-panel-2 hover:text-fg">
            <span aria-hidden="true" className="px-0.5 font-serif">T</span>
            {expanded && <span className="text-[11.5px]">{t(KIND_LABEL.text)}</span>}
          </button>
        </div>
        <Segmented size="sm" value={tool} onChange={setTool} options={TOOLS} ariaLabel={t(l("Sketch tool", "画板工具"))} />
        {tool === "draw" && (
          <div className="flex items-center gap-1" role="radiogroup" aria-label={t(l("Ink color", "墨水颜色"))}>
            {COLORS.map((c) => (
              <button key={c.id} type="button" role="radio" aria-checked={ink === c.id} aria-label={t(c.label)} title={t(c.label)} onClick={() => setInk(c.id)} className={`h-5 w-5 rounded-full border-2 ${ink === c.id ? "border-fg" : "border-transparent"}`}>
                <span className="block h-full w-full rounded-full border border-panel" style={{ background: `var(--${c.id})` }} />
              </button>
            ))}
          </div>
        )}
        <div className="ml-auto flex items-center gap-1">
          <Button size="sm" variant="ghost" onClick={history.undo} disabled={!history.canUndo}>{t(l("Undo", "撤销"))}</Button>
          <Button size="sm" variant="ghost" onClick={history.redo} disabled={!history.canRedo}>{t(l("Redo", "重做"))}</Button>
          <Button size="sm" onClick={() => onExpand(!expanded)}>{expanded ? t(l("Close full view", "退出全屏")) : t(l("Full view", "全屏"))}</Button>
        </div>
      </div>

      <div ref={box} tabIndex={-1} className={`relative outline-none ${expanded ? "min-h-0 flex-1" : "h-[320px]"}`}>
        <ReactFlow<FlowNode, FlowEdge>
          nodes={shownNodes}
          edges={rfEdges}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          onDelete={({ nodes, edges }) => remove(new Set([...nodes.map((n) => n.id), ...edges.map((x) => x.id)]))}
          onNodeDragStop={(_, __, moved) => {
            const at = new Map(moved.map((n) => [n.id, n.position]));
            const nodes = sketch.nodes.map((n) => {
              const p = at.get(n.id);
              return p && (Math.round(p.x) !== n.x || Math.round(p.y) !== n.y) ? { ...n, x: Math.round(p.x), y: Math.round(p.y) } : n;
            });
            if (nodes.some((n, i) => n !== sketch.nodes[i])) commit({ ...sketch, nodes });
          }}
          connectionMode={ConnectionMode.Loose}
          connectionRadius={36}
          deleteKeyCode={["Delete", "Backspace"]}
          zoomOnScroll={expanded}
          preventScrolling={expanded}
          fitView
          fitViewOptions={{ padding: 0.2, maxZoom: 1 }}
          minZoom={0.2}
          maxZoom={2}
          proOptions={{ hideAttribution: false }}
        >
          <Background variant={BackgroundVariant.Dots} gap={24} size={1} color="var(--line-strong)" />
          <Controls showInteractive={false} position="bottom-left" />
          <ViewportPortal>
            <svg style={{ position: "absolute", left: 0, top: 0, overflow: "visible", pointerEvents: "none" }} width={1} height={1}>
              {sketch.strokes.map((s) => (
                <path key={s.id} d={strokePath(s.points)} fill="none" stroke={`var(--${s.color})`} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" opacity={erased?.has(s.id) ? 0.2 : 1} />
              ))}
              {stroke && <path d={strokePath(stroke)} fill="none" stroke={`var(--${ink})`} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />}
            </svg>
          </ViewportPortal>
          {tool !== "select" && (
            <div data-testid="ink-layer" className={`absolute inset-0 z-[4] touch-none ${tool === "draw" ? "cursor-crosshair" : "cursor-cell"}`} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp} />
          )}
        </ReactFlow>
        {empty && !stroke && (
          <p className="pointer-events-none absolute inset-x-6 top-1/2 -translate-y-1/2 text-center text-[12.5px] text-muted">
            {t(l("Add a node above, or choose Draw and sketch freely.", "从上方添加节点，或选择“手绘”自由绘制。"))}
          </p>
        )}
      </div>

      <div className="flex min-h-[42px] flex-wrap items-center gap-2 border-t border-line px-2 py-1.5 text-[12px]">
        {node ? (
          <>
            {node.kind === "text" ? (
              <textarea rows={Math.min(4, node.label.split("\n").length)} aria-label={t(l("Annotation text", "注释文字"))} value={node.label} onChange={(e) => patchNode(e.target.value)} className={`${field} h-auto resize-none py-1`} />
            ) : (
              <input aria-label={t(l("Node label", "节点标签"))} value={node.label} onChange={(e) => patchNode(e.target.value)} className={field} />
            )}
            {sketch.nodes.length > 1 && (
              <select aria-label={t(l("Connect to", "连接到"))} value="" onChange={(e) => connect(node.id, e.target.value)} className="h-7 max-w-[130px] rounded-md border border-line bg-bg px-1.5 text-[12px] text-fg">
                <option value="">{t(l("Connect to…", "连接到…"))}</option>
                {sketch.nodes.filter((n) => n.id !== node.id).map((n) => <option key={n.id} value={n.id}>{n.label.split("\n")[0] || t(KIND_LABEL[n.kind])}</option>)}
              </select>
            )}
            <Button size="sm" variant="danger" onClick={() => remove(new Set([node.id]))}>{t(l("Delete", "删除"))}</Button>
          </>
        ) : edge ? (
          <>
            <input aria-label={t(l("Connection label", "连接标签"))} placeholder={t(l("Label this connection", "为连接添加标签"))} value={edge.label} onChange={(e) => patchEdge({ label: e.target.value }, `label:${edge.id}`)} className={`${field} placeholder:text-faint`} />
            <Segmented size="sm" value={edge.directed ? "directed" : "undirected"} onChange={(v) => patchEdge({ directed: v === "directed" })} options={[{ value: "directed", label: l("Directed →", "有向 →") }, { value: "undirected", label: l("Undirected —", "无向 —") }]} ariaLabel={t(l("Direction", "方向"))} />
            <Button size="sm" onClick={() => patchEdge({ from: edge.to, to: edge.from })} disabled={!edge.directed}>{t(l("Reverse", "反向"))}</Button>
            <Button size="sm" variant="danger" onClick={() => remove(new Set([edge.id]))}>{t(l("Delete", "删除"))}</Button>
          </>
        ) : selected.size > 1 ? (
          <>
            <span className="flex-1 text-muted">{t(l(`${selected.size} items selected`, `已选中 ${selected.size} 项`))}</span>
            <Button size="sm" variant="danger" onClick={() => remove(selected)}>{t(l("Delete", "删除"))}</Button>
          </>
        ) : (
          <>
            <span className="min-w-[140px] flex-1 text-faint">{t(l("Drag from a node's edge to connect it. Select anything to label it.", "从节点边缘拖动即可连接，选中任意元素可编辑标签。"))}</span>
            {playground.nodes.length > 0 && <Button size="sm" variant="ghost" onClick={() => { commit(addTopology(sketch, playground, newId)); requestAnimationFrame(() => void flow.fitView({ padding: 0.2, maxZoom: 1 })); }}>{t(l("Insert Playground network", "插入实验场网络"))}</Button>}
            <Button size="sm" disabled={empty} onClick={() => void exportAs("svg")}>SVG</Button>
            <Button size="sm" disabled={empty} onClick={() => void exportAs("png")}>PNG</Button>
          </>
        )}
        {exportError && <span role="status" className="w-full text-red">{t(l("The sketch could not be exported.", "草图导出失败。"))}</span>}
      </div>
    </div>
  );
}

/** Architecture canvas. It opens inline and can take over the screen without leaving the page. */
export default function Sketchpad({ sketch, onChange }: { sketch: Sketch | null; onChange: (s: Sketch) => void }) {
  const { t } = useT();
  const [expanded, setExpanded] = useState(false);
  const value = sketch ?? EMPTY;
  // Kept here so undo still works after switching to or from the full view.
  const history = useSketchHistory(value, onChange);
  const canvas = (
    <ReactFlowProvider>
      <Canvas sketch={value} history={history} expanded={expanded} onExpand={setExpanded} />
    </ReactFlowProvider>
  );
  if (!expanded) return canvas;
  return (
    <>
      <p className="rounded-lg border border-dashed border-line px-3 py-6 text-center text-[12.5px] text-muted">{t(l("The sketch is open in full view.", "草图已在全屏中打开。"))}</p>
      {createPortal(
        // Opened from the ref so the dialog has its size before React Flow measures the canvas.
        <dialog ref={(d) => { if (d && !d.open) d.showModal(); }} onClose={() => setExpanded(false)} aria-label={t(l("Architecture sketch", "架构草图"))} className="m-auto h-[92vh] max-h-none w-[94vw] max-w-none rounded-xl bg-transparent p-0 text-fg backdrop:bg-black/60">
          {canvas}
        </dialog>,
        document.body,
      )}
    </>
  );
}
