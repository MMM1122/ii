"use client";
import { BaseEdge, EdgeLabelRenderer, type Edge, type EdgeProps } from "@xyflow/react";
import type { NetLink } from "@/lib/engine/graph";

export type NetFlowEdge = Edge<{ link: NetLink; sx: number; sy: number; tx: number; ty: number; onRoute: boolean }, "netlink">;

export function NetEdgeView({ id, data, selected }: EdgeProps<NetFlowEdge>) {
  if (!data) return null;
  const { sx, sy, tx, ty, link, onRoute } = data;
  const path = `M${sx},${sy} L${tx},${ty}`;
  const stroke = !link.up ? "var(--red)" : selected ? "var(--cyan)" : onRoute ? "var(--teal)" : "var(--line-strong)";
  return (
    <>
      <BaseEdge
        id={id}
        path={path}
        interactionWidth={16}
        style={{ stroke, strokeWidth: selected || onRoute ? 2 : 1.4, strokeDasharray: link.up ? undefined : "5 5", opacity: link.up ? 1 : 0.7 }}
      />
      <EdgeLabelRenderer>
        <div
          className={`nodrag nopan pointer-events-none absolute rounded border bg-bg px-1 font-mono text-[9.5px] ${!link.up ? "border-red/50 text-red" : selected ? "border-cyan text-cyan" : "border-line text-faint"}`}
          style={{ transform: `translate(-50%, -50%) translate(${(sx + tx) / 2}px, ${(sy + ty) / 2}px)` }}
        >
          {link.up ? `${link.latency}ms · c${link.cost}${link.loss > 0 ? ` · ${Math.round(link.loss * 100)}%` : ""}` : "down"}
        </div>
      </EdgeLabelRenderer>
    </>
  );
}
