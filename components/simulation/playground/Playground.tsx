"use client";
import "@xyflow/react/dist/style.css";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Background, BackgroundVariant, ConnectionMode, Controls, ReactFlow, ReactFlowProvider, useNodesState, useReactFlow, type Connection, type EdgeChangeset, type NodeChangeset } from "@xyflow/react";
import { usePlayground } from "@/store/playground";
import { PacketSimulation, computeRoute } from "@/lib/engine/packetSim";
import { NODE_TYPES, type NodeType } from "@/lib/engine/graph";
import { playgroundScenarios } from "@/lib/content/topologies";
import { NODE_TYPE_LABEL } from "@/lib/content/labels";
import { useT, l } from "@/lib/i18n";
import { useAnimationFrame, useVisitLab } from "@/components/simulation/hooks";
import { SimControls } from "@/components/simulation/SimControls";
import { Button, NumberInput, Panel, Segmented, Slider, Stat, Toggle, fmt } from "@/components/ui/primitives";
import { NodeIcon } from "@/components/visualization/NodeIcon";
import { NODE_H, NODE_W, SimContext } from "./context";
import { NetNodeView, type NetFlowNode } from "./NetNodeView";
import { NetEdgeView, type NetFlowEdge } from "./NetEdgeView";
import { PacketLayer } from "./PacketLayer";
import { Inspector } from "./Inspector";
import { EventLog } from "./EventLog";
import { Missions } from "./Missions";
import { ActivityNotes } from "@/components/notebook/ActivityNotes";
import { LAB_ACTIVITY } from "@/lib/notebook/activities";
import { useProvideRun } from "@/store/runSource";
import type { Protocol } from "@/lib/security/firewall";

const nodeTypes = { net: NetNodeView };
const edgeTypes = { netlink: NetEdgeView };
/** Simulated milliseconds per real second at 1× speed. */
const BASE_SCALE = 100;

export type Selection = { kind: "node" | "link"; id: string } | null;

function PlaygroundInner() {
  const { t } = useT();
  useVisitLab("playground");
  const store = usePlayground();
  const { topology, rules, seed, source, destination, protocol, port, count } = store;
  const scenarios = useMemo(() => playgroundScenarios(), []);
  const scenario = scenarios.find((s) => s.id === store.scenarioId);
  const flow = useReactFlow();

  const [sim] = useState(() => new PacketSimulation(topology, { seed, rules, maxLog: 500 }));

  const [running, setRunning] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [tick, setTick] = useState(0);
  const [selection, setSelection] = useState<Selection>(null);
  const [flowOn, setFlowOn] = useState(false);
  const [flowRate, setFlowRate] = useState(20);
  const bump = useCallback(() => setTick((n) => n + 1), []);

  // Keep the engine in sync with edits.
  const [syncedTopology, setSyncedTopology] = useState(topology);
  if (syncedTopology !== topology) {
    setSyncedTopology(topology);
    sim.setTopology(topology);
  }
  useEffect(() => {
    sim.setRules(rules);
  }, [sim, rules]);

  // Scenario changes reset the simulation clock.
  const lastScenario = useRef(store.scenarioId);
  useEffect(() => {
    if (store.scenarioId !== lastScenario.current && store.scenarioId !== "custom") {
      sim.clearFlows();
      setFlowOn(false);
      sim.reset(seed);
      setSelection(null);
      setRunning(false);
      requestAnimationFrame(() => flow.fitView({ padding: 0.2, duration: 300, maxZoom: 1.05 }));
    }
    lastScenario.current = store.scenarioId;
  }, [store.scenarioId, sim, seed, flow]);

  // Continuous flow
  useEffect(() => {
    sim.removeFlow("user-flow");
    if (flowOn && source && destination && source !== destination) {
      sim.addFlow({ id: "user-flow", src: source, dst: destination, rate: flowRate, protocol, port: protocol === "ICMP" ? null : port });
    }
  }, [sim, flowOn, flowRate, source, destination, protocol, port]);

  // React Flow node state (positions live here during drags).
  const [rfNodes, setRfNodes] = useNodesState<NetFlowNode>([]);
  useEffect(() => {
    setRfNodes((prev) => {
      const prevMap = new Map(prev.map((n) => [n.id, n]));
      return topology.nodes.map((n) => {
        const p = prevMap.get(n.id);
        return {
          id: n.id,
          type: "net" as const,
          position: { x: n.x, y: n.y },
          data: { node: n },
          width: NODE_W,
          height: NODE_H,
          selected: p?.selected ?? false,
          measured: p?.measured,
        };
      });
    });
  }, [topology, setRfNodes]);

  const positions = useMemo(() => new Map(rfNodes.map((n) => [n.id, n.position])), [rfNodes]);
  const route = useMemo(() => (source && destination ? computeRoute(topology, source, destination) : null), [topology, source, destination]);
  const routeEdges = useMemo(() => {
    const s = new Set<string>();
    if (route?.reachable) for (let i = 0; i < route.path.length - 1; i++) s.add([route.path[i], route.path[i + 1]].sort().join("|"));
    return s;
  }, [route]);

  const rfEdges: NetFlowEdge[] = useMemo(
    () =>
      topology.links
        .filter((lk) => positions.has(lk.source) && positions.has(lk.target))
        .map((lk) => {
          const a = positions.get(lk.source)!;
          const b = positions.get(lk.target)!;
          return {
            id: lk.id,
            source: lk.source,
            target: lk.target,
            type: "netlink" as const,
            selected: selection?.kind === "link" && selection.id === lk.id,
            data: { link: lk, sx: a.x + NODE_W / 2, sy: a.y + NODE_H / 2, tx: b.x + NODE_W / 2, ty: b.y + NODE_H / 2, onRoute: routeEdges.has([lk.source, lk.target].sort().join("|")) },
          };
        }),
    [topology.links, positions, selection, routeEdges],
  );

  const onNodesChange = useCallback(
    (changes: NodeChangeset<NetFlowNode>) => {
      const removed = changes.getByType("remove").map((c) => c.id);
      if (removed.length) {
        usePlayground.getState().removeNodes(removed);
        setSelection(null);
      }
      for (const c of changes.getByType("select")) if (c.selected) setSelection({ kind: "node", id: c.id });
      setRfNodes((nds) => changes.applyTo(nds));
    },
    [setRfNodes, setSelection],
  );

  const onEdgesChange = useCallback(
    (changes: EdgeChangeset<NetFlowEdge>) => {
      const removed = changes.getByType("remove").map((c) => c.id);
      if (removed.length) {
        usePlayground.getState().removeLinks(removed);
        setSelection(null);
      }
      for (const c of changes.getByType("select")) if (c.selected) setSelection({ kind: "link", id: c.id });
    },
    [setSelection],
  );

  const onConnect = useCallback((c: Connection) => {
    if (c.source && c.target) usePlayground.getState().connect(c.source, c.target);
  }, []);

  useAnimationFrame((dt) => {
    sim.advanceTo(sim.time + dt * BASE_SCALE * speed);
  }, running);
  // HUD refresh while running
  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(bump, 120);
    return () => window.clearInterval(id);
  }, [running, bump]);

  const addNode = (type: NodeType) => {
    const vp = flow.getViewport();
    const el = document.querySelector(".react-flow");
    const w = el?.clientWidth ?? 800;
    const h = el?.clientHeight ?? 500;
    // Deterministic scatter so new nodes don't stack exactly on top of each other.
    const k = topology.nodes.length;
    const x = (w / 2 - vp.x) / vp.zoom - NODE_W / 2 + ((k * 37) % 81) - 40;
    const y = (h / 2 - vp.y) / vp.zoom - NODE_H / 2 + ((k * 53) % 81) - 40;
    const id = store.addNode(type, Math.round(x), Math.round(y));
    setSelection({ kind: "node", id });
  };

  const send = () => {
    if (!source || !destination || source === destination) return;
    sim.sendPackets(source, destination, count, { protocol, port: protocol === "ICMP" ? null : port });
    if (!running) sim.step();
    bump();
  };

  const reset = () => {
    sim.reset(seed);
    if (flowOn && source && destination) sim.addFlow({ id: "user-flow", src: source, dst: destination, rate: flowRate, protocol, port });
    setRunning(false);
    bump();
  };

  const step = () => {
    sim.step();
    bump();
  };

  useProvideRun(() => {
    const name = (id: string | null) => topology.nodes.find((x) => x.id === id)?.name ?? "none";
    return {
      source: "playground",
      label: `${scenario ? scenario.name.en : "Custom network"}: ${name(source)} → ${name(destination)}`,
      params: { scenario: store.scenarioId, nodes: topology.nodes.length, links: topology.links.length, linksDown: topology.links.filter((x) => !x.up).length, protocol, ...(protocol === "ICMP" ? {} : { port }), seed, flow: flowOn ? `${flowRate}/s` : "off" },
      metrics: { timeMs: Number(sim.time.toFixed(1)), generated: sim.totals.generated, delivered: sim.totals.delivered, dropped: sim.totals.dropped, avgDelayMs: Number.isFinite(sim.averageDelay()) ? Number(sim.averageDelay().toFixed(1)) : "n/a", route: route?.reachable ? route.path.map(name).join(" → ") : "none" },
    };
  });

  const nodeOptions = topology.nodes.map((n) => ({ id: n.id, name: n.name }));
  const lossRate = sim.totals.generated ? sim.totals.dropped / sim.totals.generated : 0;

  return (
    <SimContext.Provider value={{ sim, tick, source, destination }}>
      <div className="mx-auto max-w-[1600px] px-4 py-4">
        {/* Top bar */}
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <div>
            <h1 className="text-[20px] font-semibold tracking-tight">{t(l("Network Playground", "网络实验场"))}</h1>
            <p className="text-[12px] text-muted">{t(l("A deterministic, event-driven packet simulator. Edit the network, then run, pause or step it.", "一个确定性的事件驱动数据包模拟器。编辑网络，然后运行、暂停或单步执行。"))}</p>
          </div>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <label className="text-[12px] text-muted" htmlFor="scenario">{t(l("Scenario", "场景"))}</label>
            <select
              id="scenario"
              value={store.scenarioId}
              onChange={(e) => e.target.value !== "custom" && store.loadScenario(e.target.value)}
              className="h-8 rounded-md border border-line bg-panel px-2 text-[13px] text-fg"
            >
              {scenarios.map((s, i) => (
                <option key={s.id} value={s.id}>
                  {i + 1}. {t(s.name)}
                </option>
              ))}
              {store.scenarioId === "custom" && <option value="custom">{t(l("Custom (edited)", "自定义（已编辑）"))}</option>}
            </select>
            <Button size="md" onClick={() => store.loadScenario(store.scenarioId === "custom" ? scenarios[0].id : store.scenarioId)}>
              {t(l("Reload scenario", "重新载入场景"))}
            </Button>
          </div>
        </div>
        {scenario && (
          <p className="mb-3 rounded-lg border border-line bg-panel px-3 py-2 text-[12.5px] text-muted">
            <span className="text-fg">{t(scenario.description)}</span> {t(scenario.hint)}
          </p>
        )}

        <ActivityNotes activity={LAB_ACTIVITY.playground} className="mb-2" />
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="flex min-w-0 flex-col gap-3">
            {/* Canvas */}
            <div className="relative h-[540px] overflow-hidden rounded-xl border border-line bg-panel/40">
              <div className="absolute left-3 top-3 z-10 flex flex-wrap gap-1 rounded-lg border border-line bg-bg/85 p-1 backdrop-blur">
                {NODE_TYPES.map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => addNode(type)}
                    className="flex items-center gap-1.5 rounded-md px-2 py-1 text-[11.5px] text-muted hover:bg-panel-2 hover:text-fg"
                    title={t(l("Add node", "添加节点"))}
                  >
                    <NodeIcon type={type} size={14} />+ {t(NODE_TYPE_LABEL[type])}
                  </button>
                ))}
              </div>
              <ReactFlow<NetFlowNode, NetFlowEdge>
                nodes={rfNodes}
                edges={rfEdges}
                nodeTypes={nodeTypes}
                edgeTypes={edgeTypes}
                onNodesChange={onNodesChange}
                onEdgesChange={onEdgesChange}
                onConnect={onConnect}
                onNodeDragStop={(_, __, nodes) => store.moveNodes(nodes.map((n) => ({ id: n.id, x: Math.round(n.position.x), y: Math.round(n.position.y) })))}
                onPaneClick={() => setSelection(null)}
                connectionMode={ConnectionMode.Loose}
                deleteKeyCode={["Delete", "Backspace"]}
                fitView
                fitViewOptions={{ padding: 0.2, maxZoom: 1.05 }}
                minZoom={0.3}
                maxZoom={2}
                proOptions={{ hideAttribution: false }}
              >
                <Background variant={BackgroundVariant.Dots} gap={24} size={1} color="var(--line-strong)" />
                <Controls showInteractive={false} position="bottom-left" />
                <PacketLayer positions={positions} />
              </ReactFlow>
              <div className="pointer-events-none absolute bottom-3 right-3 z-10 rounded-md border border-line bg-bg/85 px-2 py-1 font-mono text-[11px] text-muted backdrop-blur">
                t = {sim.time.toFixed(1)} ms · {sim.pendingEvents} {t(l("pending events", "个待处理事件"))}
              </div>
            </div>

            {/* Controls row */}
            <div className="grid gap-3 xl:grid-cols-[1.2fr_1fr]">
              <Panel title={l("Send traffic", "发送流量")}>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <label className="text-[12px] text-muted">
                    {t(l("Source", "源"))}
                    <select value={source ?? ""} onChange={(e) => store.setEndpoints({ source: e.target.value || null })} className="mt-1 w-full rounded-md border border-line bg-bg px-2 py-1 text-[12.5px] text-fg">
                      <option value="">—</option>
                      {nodeOptions.map((n) => (
                        <option key={n.id} value={n.id}>{n.name}</option>
                      ))}
                    </select>
                  </label>
                  <label className="text-[12px] text-muted">
                    {t(l("Destination", "目的地"))}
                    <select value={destination ?? ""} onChange={(e) => store.setEndpoints({ destination: e.target.value || null })} className="mt-1 w-full rounded-md border border-line bg-bg px-2 py-1 text-[12.5px] text-fg">
                      <option value="">—</option>
                      {nodeOptions.map((n) => (
                        <option key={n.id} value={n.id}>{n.name}</option>
                      ))}
                    </select>
                  </label>
                  <label className="text-[12px] text-muted">
                    {t(l("Protocol", "协议"))}
                    <select value={protocol} onChange={(e) => store.setTraffic({ protocol: e.target.value as Protocol })} className="mt-1 w-full rounded-md border border-line bg-bg px-2 py-1 text-[12.5px] text-fg">
                      <option>TCP</option>
                      <option>UDP</option>
                      <option>ICMP</option>
                    </select>
                  </label>
                  <label className="text-[12px] text-muted">
                    {t(l("Dest. port", "目的端口"))}
                    <input
                      type="number"
                      min={0}
                      max={65535}
                      disabled={protocol === "ICMP"}
                      value={port}
                      onChange={(e) => store.setTraffic({ port: Math.max(0, Math.min(65535, Number(e.target.value) || 0)) })}
                      className="mt-1 w-full rounded-md border border-line bg-bg px-2 py-1 font-mono text-[12.5px] text-fg disabled:opacity-40"
                    />
                  </label>
                </div>
                <div className="mt-3 flex flex-wrap items-end gap-3">
                  <div className="w-40">
                    <Slider label={l("Packets", "数据包数量")} value={count} min={1} max={60} onChange={(v) => store.setTraffic({ count: v })} />
                  </div>
                  <Button variant="primary" onClick={send} disabled={!source || !destination || source === destination}>
                    {t(l(`Send ${count} packet${count > 1 ? "s" : ""}`, `发送 ${count} 个数据包`))}
                  </Button>
                  <div className="flex items-center gap-3">
                    <Toggle checked={flowOn} onChange={setFlowOn} label={l("Continuous flow", "持续流量")} />
                    {flowOn && (
                      <div className="w-32">
                        <Slider label={l("Rate", "速率")} value={flowRate} min={1} max={100} onChange={setFlowRate} format={(v) => `${v}/s`} />
                      </div>
                    )}
                  </div>
                </div>
                <div className="mt-3 rounded-md border border-line bg-bg px-3 py-2 font-mono text-[12px]">
                  {!source || !destination ? (
                    <span className="text-faint">{t(l("Select a source and destination.", "请选择源和目的地。"))}</span>
                  ) : route?.reachable ? (
                    <span className="text-teal">
                      {t(l("Current route", "当前路由"))}: {route.path.map((id) => sim.node(id)?.name ?? id).join(" → ")} <span className="text-faint">({t(l("cost", "代价"))} {route.cost})</span>
                    </span>
                  ) : (
                    <span className="text-red">{t(l("No route: destination unreachable with the links that are up.", "无路由：在当前可用链路下目的地不可达。"))}</span>
                  )}
                </div>
              </Panel>
              <Panel title={l("Simulation", "模拟")}>
                <SimControls running={running} onToggle={() => setRunning((r) => !r)} onStep={step} onReset={reset} speed={speed} onSpeed={setSpeed} disabledStep={sim.pendingEvents === 0} />
                <div className="mt-3 flex items-center gap-3">
                  <NumberInput label={l("Random seed", "随机种子")} value={seed} min={0} max={999999} onChange={(v) => store.setSeed(Math.round(v))} />
                  <span className="text-[11px] text-faint">{t(l("Applied on reset", "重置时生效"))}</span>
                </div>
                <div className="mt-3 grid grid-cols-4 gap-2 border-t border-line pt-3">
                  <Stat label={l("Generated", "生成")} value={sim.totals.generated} />
                  <Stat label={l("Delivered", "送达")} value={sim.totals.delivered} tone="teal" />
                  <Stat label={l("Dropped", "丢弃")} value={sim.totals.dropped} tone={sim.totals.dropped ? "red" : "muted"} />
                  <Stat label={l("Avg delay", "平均时延")} value={`${fmt(sim.averageDelay(), 1)}`} hint={l("ms", "毫秒")} />
                </div>
                <div className="mt-2 text-[11px] text-faint">
                  {t(l("Loss", "丢包率"))} {(lossRate * 100).toFixed(1)}% · {t(l("1× speed = 100 ms of simulated time per second", "1× 速度 = 每秒 100 毫秒模拟时间"))}
                </div>
              </Panel>
            </div>
          </div>

          {/* Right column */}
          <div className="flex min-w-0 flex-col gap-3">
            <Missions />
            <Inspector selection={selection} onClear={() => setSelection(null)} />
            <EventLog />
          </div>
        </div>
        <p className="mt-3 text-[11.5px] text-faint">
          {t(
            l(
              "Model: each node is a single FIFO queue with finite buffer; forwarding is hop by hop on least-cost paths (Dijkstra over link cost); end hosts never relay traffic; links add transmission (1500 B ÷ bandwidth) and propagation (latency) delay and may lose packets. Switches are simplified as forwarding nodes.",
              "模型：每个节点是一个有限缓冲的 FIFO 队列；沿最低代价路径逐跳转发（基于链路代价的 Dijkstra）；终端主机不转发流量；链路会增加传输时延（1500 字节 ÷ 带宽）和传播时延，并可能丢包。交换机被简化为转发节点。",
            ),
          )}
        </p>
      </div>
    </SimContext.Provider>
  );
}

export function Playground() {
  return (
    <ReactFlowProvider>
      <PlaygroundInner />
    </ReactFlowProvider>
  );
}

export { Segmented };
