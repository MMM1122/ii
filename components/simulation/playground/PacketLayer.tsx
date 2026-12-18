"use client";
import { ViewportPortal } from "@xyflow/react";
import { useAnimationFrame, useForceRender } from "@/components/simulation/hooks";
import { NODE_H, NODE_W, useSimCtx } from "./context";

/** Draws packets in flow coordinates, re-rendering every animation frame. */
export function PacketLayer({ positions }: { positions: Map<string, { x: number; y: number }> }) {
  const { sim } = useSimCtx();
  const force = useForceRender();
  useAnimationFrame(force, true);
  const center = (id: string) => {
    const p = positions.get(id);
    return p ? { x: p.x + NODE_W / 2, y: p.y + NODE_H / 2 } : null;
  };
  const dots: React.ReactNode[] = [];
  for (const p of sim.packets.values()) {
    if (p.state === "transit" && p.transit) {
      const a = center(p.transit.from);
      const b = center(p.transit.to);
      if (!a || !b) continue;
      let f = sim.transitProgress(p);
      if (p.transit.lostAt !== null) f = Math.min(f, 0.5);
      const x = a.x + (b.x - a.x) * f;
      const y = a.y + (b.y - a.y) * f;
      const color = p.protocol === "UDP" ? "var(--amber)" : p.protocol === "ICMP" ? "var(--violet)" : "var(--cyan)";
      dots.push(
        <g key={p.id}>
          <circle cx={x} cy={y} r={9} fill={color} opacity={0.12} />
          <circle cx={x} cy={y} r={4.5} fill={color} />
          <text x={x} y={y - 9} textAnchor="middle" fontSize="9" fill="var(--muted)" fontFamily="var(--font-mono)">
            #{p.id}
          </text>
        </g>,
      );
    } else if (p.state === "dropped" && p.finishedAt !== null) {
      const age = sim.time - p.finishedAt;
      const a = center(p.transit ? p.transit.from : p.at);
      const b = p.transit ? center(p.transit.to) : null;
      if (!a) continue;
      const x = b ? (a.x + b.x) / 2 : a.x + NODE_W / 2 - 6;
      const y = b ? (a.y + b.y) / 2 : a.y - NODE_H / 2 + 4;
      const k = Math.min(1, age / sim.options.retainFinishedMs);
      dots.push(
        <g key={p.id} opacity={1 - k}>
          <circle cx={x} cy={y} r={5 + k * 10} fill="none" stroke="var(--red)" strokeWidth={1.2} />
          <path d={`M${x - 3},${y - 3} L${x + 3},${y + 3} M${x + 3},${y - 3} L${x - 3},${y + 3}`} stroke="var(--red)" strokeWidth={1.4} />
        </g>,
      );
    } else if (p.state === "delivered" && p.finishedAt !== null) {
      const age = sim.time - p.finishedAt;
      const a = center(p.at);
      if (!a) continue;
      const k = Math.min(1, age / sim.options.retainFinishedMs);
      dots.push(<circle key={p.id} cx={a.x} cy={a.y} r={10 + k * 22} fill="none" stroke="var(--teal)" strokeWidth={1.2} opacity={(1 - k) * 0.8} />);
    }
  }
  return (
    <ViewportPortal>
      <svg style={{ position: "absolute", left: 0, top: 0, overflow: "visible", pointerEvents: "none" }} width={1} height={1}>
        {dots}
      </svg>
    </ViewportPortal>
  );
}
