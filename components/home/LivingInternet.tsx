"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PacketSimulation, type SimPacket } from "@/lib/engine/packetSim";
import { applyLivingPreset, LIVING_FAILED_NODE, livingTopology, type LivingPreset } from "@/lib/content/topologies";
import type { Flow } from "@/lib/engine/packetSim";
import type { NetNode, Topology } from "@/lib/engine/graph";
import { createRng } from "@/lib/engine/random";
import { useAnimationFrame, useElementSize, useInView, usePalette, useReducedMotion, useTicker } from "@/components/simulation/hooks";
import { drawNodeShape, nodeColor, setupCanvas, withAlpha } from "@/components/visualization/canvasNet";
import { useT, l } from "@/lib/i18n";
import { Segmented, Slider, Stat, fmt } from "@/components/ui/primitives";
import { NODE_TYPE_LABEL, NODE_TYPE_ROLE } from "@/lib/content/labels";

/** Simulated milliseconds that pass per real second (slow motion so packets are visible). */
const TIME_SCALE = 220;
const SEED = 2026;

function buildFlows(topology: Topology, totalRate: number, seed: number): Flow[] {
  const rng = createRng(seed);
  const clients = topology.nodes.filter((n) => n.type === "client").map((n) => n.id);
  const servers = topology.nodes.filter((n) => n.type === "server").map((n) => n.id);
  const flows: Flow[] = [];
  // Requests client -> server, responses server -> client, and DNS lookups.
  for (const c of clients) {
    const s = servers[rng.int(0, servers.length - 1)];
    const s2 = servers[(servers.indexOf(s) + 1) % servers.length];
    flows.push({ id: `req-${c}-${s}`, src: c, dst: s, rate: totalRate * 0.12, protocol: "TCP", port: 443 });
    flows.push({ id: `res-${s}-${c}`, src: s, dst: c, rate: totalRate * 0.08, protocol: "TCP", port: 443 });
    flows.push({ id: `req-${c}-${s2}`, src: c, dst: s2, rate: totalRate * 0.03, protocol: "TCP", port: 443 });
    flows.push({ id: `dns-${c}`, src: c, dst: "d1", rate: totalRate * 0.02, protocol: "UDP", port: 53 });
  }
  return flows;
}

export function LivingInternet() {
  const { t, lang } = useT();
  const palette = usePalette();
  const base = useMemo(() => livingTopology(), []);
  const [preset, setPreset] = useState<LivingPreset>("normal");
  const [rate, setRate] = useState(90);
  // Respect prefers-reduced-motion: start paused until the visitor presses Resume.
  const reducedMotion = useReducedMotion();
  const [userRunning, setUserRunning] = useState<boolean | null>(null);
  const running = userRunning ?? !reducedMotion;
  const [selected, setSelected] = useState<string | null>(null);
  const [sim] = useState(() => {
    const topo = applyLivingPreset(base, "normal");
    const s = new PacketSimulation(topo, { seed: SEED, retainFinishedMs: 400 });
    buildFlows(topo, 90, SEED).forEach((f) => s.addFlow(f));
    return s;
  });
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [wrapRef, size] = useElementSize<HTMLDivElement>();
  const activity = useRef(new Map<string, number>());
  const lastCounts = useRef(new Map<string, number>());
  // Stop drawing and HUD refreshes while the hero is scrolled out of view.
  const visible = useInView(wrapRef);
  useTicker(visible, 6);

  // Apply preset / rate changes to the running simulation.
  useEffect(() => {
    const topo = applyLivingPreset(base, preset);
    sim.setTopology(topo);
    sim.clearFlows();
    const effective = preset === "congestion" ? rate * 1.6 : rate;
    buildFlows(topo, effective, SEED).forEach((f) => sim.addFlow(f));
  }, [sim, base, preset, rate]);

  // Layout: map normalized coordinates into the drawing area.
  const layout = useCallback(
    (node: NetNode) => {
      const wide = size.width >= 1024;
      const x0 = wide ? size.width * 0.4 : 24;
      const x1 = size.width - (wide ? 56 : 24);
      const y0 = wide ? 90 : 300;
      const y1 = size.height - (wide ? 200 : 170);
      return { x: x0 + node.x * (x1 - x0), y: y0 + node.y * (y1 - y0) };
    },
    [size.width, size.height],
  );

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !sim || size.width === 0) return;
    const ctx = setupCanvas(canvas, size.width, size.height);
    const p = palette;
    ctx.clearRect(0, 0, size.width, size.height);
    const pos = new Map(sim.topology.nodes.map((n) => [n.id, layout(n)]));

    // Activity: exponential moving average of packets handled.
    for (const n of sim.topology.nodes) {
      const st = sim.nodes.get(n.id)!;
      const count = st.received + st.generated;
      const prev = lastCounts.current.get(n.id) ?? count;
      lastCounts.current.set(n.id, count);
      const a = activity.current.get(n.id) ?? 0;
      activity.current.set(n.id, a * 0.94 + (count - prev) * 0.6);
    }

    // Links
    for (const lk of sim.topology.links) {
      const a = pos.get(lk.source)!;
      const b = pos.get(lk.target)!;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      if (!lk.up) {
        ctx.setLineDash([3, 5]);
        ctx.strokeStyle = withAlpha(p.red, 0.35);
      } else {
        ctx.setLineDash([]);
        const sel = selected && (lk.source === selected || lk.target === selected);
        ctx.strokeStyle = sel ? withAlpha(p.cyan, 0.55) : withAlpha(p.lineStrong, 0.9);
      }
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // Packets in transit
    const colorFor = (pk: SimPacket) => (pk.port === 53 ? p.amber : pk.flowId?.startsWith("res") ? p.violet : p.cyan);
    for (const pk of sim.packets.values()) {
      if (pk.state === "transit" && pk.transit) {
        const a = pos.get(pk.transit.from);
        const b = pos.get(pk.transit.to);
        if (!a || !b) continue;
        let f = sim.transitProgress(pk);
        if (pk.transit.lostAt !== null) f = Math.min(f, 0.5);
        const x = a.x + (b.x - a.x) * f;
        const y = a.y + (b.y - a.y) * f;
        const c = colorFor(pk);
        // short trail
        const tf = Math.max(0, f - 0.08);
        ctx.beginPath();
        ctx.moveTo(a.x + (b.x - a.x) * tf, a.y + (b.y - a.y) * tf);
        ctx.lineTo(x, y);
        ctx.strokeStyle = withAlpha(c, 0.35);
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x, y, 2.6, 0, Math.PI * 2);
        ctx.fillStyle = c;
        ctx.fill();
      } else if (pk.state === "dropped" && pk.finishedAt !== null) {
        const age = sim.time - pk.finishedAt;
        const at = pk.transit ? pos.get(pk.transit.from) : pos.get(pk.at);
        const to = pk.transit ? pos.get(pk.transit.to) : null;
        if (!at) continue;
        const x = to ? (at.x + to.x) / 2 : at.x;
        const y = to ? (at.y + to.y) / 2 : at.y;
        const alpha = Math.max(0, 1 - age / 400);
        ctx.beginPath();
        ctx.arc(x, y, 3 + (age / 400) * 8, 0, Math.PI * 2);
        ctx.strokeStyle = withAlpha(p.red, alpha * 0.8);
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }

    // Nodes
    for (const n of sim.topology.nodes) {
      const { x, y } = pos.get(n.id)!;
      const failed = preset === "failure" && n.id === LIVING_FAILED_NODE;
      const c = failed ? p.red : nodeColor(n.type, p);
      const q = sim.queueLength(n.id);
      const act = Math.min(1, (activity.current.get(n.id) ?? 0) / 3);
      const r = n.type === "router" ? 7 : 6;
      // activity halo
      if (act > 0.02 && !failed) {
        ctx.beginPath();
        ctx.arc(x, y, r + 4 + act * 10, 0, Math.PI * 2);
        ctx.fillStyle = withAlpha(c, 0.06 + act * 0.1);
        ctx.fill();
      }
      // queue ring
      if (q > 0) {
        const frac = Math.min(1, q / (n.queueCapacity + 1));
        ctx.beginPath();
        ctx.arc(x, y, r + 4, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
        ctx.strokeStyle = frac > 0.75 ? p.red : p.amber;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      if (selected === n.id) {
        ctx.beginPath();
        ctx.arc(x, y, r + 9, 0, Math.PI * 2);
        ctx.strokeStyle = withAlpha(p.fg, 0.7);
        ctx.lineWidth = 1;
        ctx.setLineDash([2, 3]);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      drawNodeShape(ctx, n.type, x, y, r, c, p.bg);
      if (failed) {
        ctx.beginPath();
        ctx.moveTo(x - 4, y - 4);
        ctx.lineTo(x + 4, y + 4);
        ctx.moveTo(x + 4, y - 4);
        ctx.lineTo(x - 4, y + 4);
        ctx.strokeStyle = p.red;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
      if (n.type !== "router" || selected === n.id) {
        ctx.font = "10.5px var(--font-geist-mono), ui-monospace, monospace";
        ctx.fillStyle = withAlpha(p.muted, 0.9);
        ctx.textAlign = "center";
        ctx.fillText(n.name, x, y + r + 14);
      }
    }
  }, [sim, layout, palette, preset, selected, size.width, size.height]);

  useAnimationFrame((dt) => {
    if (running) sim.advanceTo(sim.time + dt * TIME_SCALE);
    draw();
  }, visible);

  useEffect(() => {
    draw();
  }, [draw]);

  const onClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    let best: string | null = null;
    let bestD = 18;
    for (const n of sim.topology.nodes) {
      const { x, y } = layout(n);
      const d = Math.hypot(mx - x, my - y);
      if (d < bestD) {
        bestD = d;
        best = n.id;
      }
    }
    setSelected(best);
  };
  // Keyboard access: arrow keys cycle through nodes, Escape clears the selection.
  const onKeyDown = (e: React.KeyboardEvent<HTMLCanvasElement>) => {
    const ids = sim.topology.nodes.map((n) => n.id);
    if (!ids.length) return;
    const i = selected ? ids.indexOf(selected) : -1;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") {
      e.preventDefault();
      setSelected(ids[(i + 1) % ids.length]);
    } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
      e.preventDefault();
      setSelected(ids[(i - 1 + ids.length) % ids.length]);
    } else if (e.key === "Escape") {
      setSelected(null);
    } else if (e.key === " ") {
      e.preventDefault();
      setUserRunning(!running);
    }
  };
  const sel = selected ? sim.node(selected) : null;
  const selStats = selected ? sim.nodes.get(selected) : null;
  const inFlight = [...sim.packets.values()].filter((p) => p.state === "transit").length;
  const lossRate = sim.totals.generated ? sim.totals.dropped / sim.totals.generated : 0;

  return (
    <section ref={wrapRef} className="relative h-[calc(100vh-56px)] min-h-[640px] w-full overflow-hidden">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_70%_45%,var(--glow),transparent_60%)]" />
      <canvas
        ref={canvasRef}
        onClick={onClick}
        onKeyDown={onKeyDown}
        tabIndex={0}
        className="absolute inset-0 cursor-crosshair outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-cyan/60"
        role="application"
        aria-roledescription={t(l("network simulation", "网络模拟"))}
        aria-label={t(l("Live simulated network. Click a node, or use the arrow keys, to inspect it. Space pauses.", "实时模拟网络。点击节点或使用方向键查看节点状态，空格键暂停。"))}
      />
      <p className="sr-only" aria-live="polite">{sel ? `${sel.name}, ${t(NODE_TYPE_LABEL[sel.type])}, ${sel.address}` : ""}</p>

      {/* Intro */}
      <div className="pointer-events-none absolute left-0 top-0 z-10 w-full px-6 pt-10 lg:w-[40%] lg:pl-[max(1.5rem,calc((100vw-1440px)/2+1.25rem))] lg:pt-[12vh]">
        <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-cyan">{t(l("Interactive networking & security laboratory", "交互式网络与安全实验室"))}</p>
        <h1 className="mt-4 text-[34px] font-semibold leading-[1.05] tracking-tight text-fg md:text-[52px]">The Invisible Internet</h1>
        <p className="mt-3 text-[15px] text-muted md:text-[17px]">
          {t(l("See the invisible. Understand the system. Question its trust.", "看见不可见之物。理解系统。质疑它的信任。"))}
        </p>
        <p className="mt-6 max-w-md border-l border-line-strong pl-4 text-[14px] leading-relaxed text-muted">
          {t(
            l(
              "The Internet is not a single machine. It is a distributed system built from local rules, shared protocols, and negotiated trust.",
              "互联网不是一台机器。它是一个由本地规则、共享协议和协商信任构建而成的分布式系统。",
            ),
          )}
        </p>
        <div className="pointer-events-auto mt-7 flex flex-wrap gap-2">
          <Link href="/learn" className="rounded-md bg-cyan px-4 py-2 text-[13px] font-medium text-bg hover:opacity-90">
            {t(l("Learn the Internet", "学习互联网"))}
          </Link>
          <Link href="/playground" className="rounded-md border border-line-strong bg-bg/60 px-4 py-2 text-[13px] text-fg backdrop-blur hover:border-cyan">
            {t(l("Enter the Playground", "进入实验场"))}
          </Link>
          <Link href="/security-lab" className="rounded-md border border-line-strong bg-bg/60 px-4 py-2 text-[13px] text-fg backdrop-blur hover:border-violet">
            {t(l("Explore Cybersecurity", "探索网络安全"))}
          </Link>
        </div>
        <p className="mt-5 hidden max-w-md text-[12px] leading-relaxed text-faint lg:block">
          {t(
            l(
              "Every particle is a simulated packet: generated by a host, queued and forwarded hop by hop along a shortest-cost path, and either delivered or dropped.",
              "每个粒子都是一个模拟数据包：由主机生成，沿最低代价路径逐跳排队和转发，最终被送达或丢弃。",
            ),
          )}
        </p>
      </div>

      {/* Controls */}
      <div className="absolute bottom-4 left-4 right-4 z-10 rounded-xl border border-line bg-bg/80 p-3 backdrop-blur-md md:left-auto md:w-[560px] lg:right-[max(1rem,calc((100vw-1440px)/2+1rem))]">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setUserRunning(!running)}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line bg-panel-2 px-3 text-[12.5px] text-fg hover:border-line-strong"
          >
            {running ? t(l("Pause", "暂停")) : t(l("Resume", "继续"))}
          </button>
          <Segmented
            size="sm"
            ariaLabel="Traffic preset"
            value={preset}
            onChange={(v) => setPreset(v)}
            options={[
              { value: "normal", label: l("Normal traffic", "正常流量") },
              { value: "congestion", label: l("Congestion", "拥塞") },
              { value: "failure", label: l("Node failure", "节点故障") },
            ]}
          />
          <div className="min-w-[150px] flex-1">
            <Slider label={l("Packet generation rate", "数据包生成速率")} value={rate} min={10} max={200} step={5} onChange={setRate} format={(v) => `${v}/s`} />
          </div>
        </div>
        <div className="mt-3 grid grid-cols-4 gap-3 border-t border-line pt-3">
          <Stat label={l("Delivered", "已送达")} value={sim.totals.delivered} tone="teal" />
          <Stat label={l("Dropped", "已丢弃")} value={sim.totals.dropped} tone={sim.totals.dropped ? "red" : "muted"} />
          <Stat label={l("Loss rate", "丢包率")} value={`${(lossRate * 100).toFixed(1)}%`} />
          <Stat label={l("Avg delay", "平均时延")} value={`${fmt(sim.averageDelay(), 0)} ms`} />
        </div>
        <p className="mt-2 text-[11px] text-faint">
          {t(l(`In flight: ${inFlight} · simulated time ${(sim.time / 1000).toFixed(1)} s · slowed ${Math.round(1000 / TIME_SCALE)}× · seed ${SEED}`, `传输中：${inFlight} · 模拟时间 ${(sim.time / 1000).toFixed(1)} 秒 · 放慢 ${Math.round(1000 / TIME_SCALE)} 倍 · 种子 ${SEED}`))}
        </p>
      </div>

      {/* Inspector */}
      {sel && selStats && (
        <div className="absolute right-4 top-4 z-20 w-[290px] rounded-xl border border-line bg-bg/90 p-4 backdrop-blur-md lg:right-[max(1rem,calc((100vw-1440px)/2+1rem))]">
          <div className="flex items-start justify-between">
            <div>
              <div className="font-mono text-[10px] uppercase tracking-wider text-faint">{t(NODE_TYPE_LABEL[sel.type])}</div>
              <div className="text-[15px] font-medium text-fg">{sel.name}</div>
              <div className="font-mono text-[12px] text-muted">{sel.address}</div>
            </div>
            <button type="button" onClick={() => setSelected(null)} className="text-muted hover:text-fg" aria-label="Close">
              ×
            </button>
          </div>
          <p className="mt-2 text-[12px] leading-relaxed text-muted">{t(NODE_TYPE_ROLE[sel.type])}</p>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <Stat label={l("Queue", "队列")} value={`${sim.queueLength(sel.id)} / ${sel.queueCapacity + 1}`} tone={sim.queueLength(sel.id) > sel.queueCapacity * 0.75 ? "red" : "default"} />
            <Stat label={l("Service rate", "处理速率")} value={`${sel.serviceRate}/s`} />
            <Stat label={l("Incoming", "接收")} value={selStats.received + selStats.generated} />
            <Stat label={l("Outgoing", "发送")} value={selStats.sent} />
            <Stat label={l("Delivered here", "在此送达")} value={selStats.delivered} tone="teal" />
            <Stat label={l("Dropped here", "在此丢弃")} value={selStats.dropped} tone={selStats.dropped ? "red" : "muted"} />
          </div>
          {preset === "failure" && sel.id === LIVING_FAILED_NODE && (
            <p className="mt-3 text-[12px] text-red">{t(l("This router has failed. Its neighbours route around it.", "该路由器已故障，其邻居正在绕过它进行路由。"))}</p>
          )}
          {sel.type === "router" && (
            <div className="mt-3 border-t border-line pt-3">
              <div className="mb-1 text-[11px] uppercase tracking-wider text-faint">{t(l("Forwarding table (excerpt)", "转发表（节选）"))}</div>
              <table className="w-full font-mono text-[11px]">
                <tbody>
                  {sim.topology.nodes
                    .filter((n) => n.type === "server" || n.type === "dns")
                    .map((n) => {
                      const hop = sim.nextHop(sel.id, n.id);
                      return (
                        <tr key={n.id} className="text-muted">
                          <td className="py-0.5">{n.address}</td>
                          <td className="py-0.5 text-right">{hop ? `→ ${sim.node(hop)?.name}` : lang === "zh" ? "不可达" : "unreachable"}</td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Legend */}
      <div className="absolute bottom-4 left-6 z-10 hidden gap-4 text-[11px] text-faint lg:flex lg:left-[max(1.5rem,calc((100vw-1440px)/2+1.25rem))]">
        <span className="flex items-center gap-1.5"><i className="inline-block h-1.5 w-1.5 rounded-full bg-cyan" />{t(l("request", "请求"))}</span>
        <span className="flex items-center gap-1.5"><i className="inline-block h-1.5 w-1.5 rounded-full bg-violet" />{t(l("response", "响应"))}</span>
        <span className="flex items-center gap-1.5"><i className="inline-block h-1.5 w-1.5 rounded-full bg-amber" />{t(l("DNS", "DNS"))}</span>
        <span className="flex items-center gap-1.5"><i className="inline-block h-2 w-2 rounded-full border border-red" />{t(l("drop", "丢弃"))}</span>
        <span className="flex items-center gap-1.5"><i className="inline-block h-2 w-2 rounded-full border-2 border-amber" />{t(l("queue", "队列"))}</span>
      </div>
    </section>
  );
}
