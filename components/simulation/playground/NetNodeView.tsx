"use client";
import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import type { NetNode } from "@/lib/engine/graph";
import { NodeIcon, NODE_COLOR } from "@/components/visualization/NodeIcon";
import { NODE_H, NODE_W, useSimCtx } from "./context";

export type NetFlowNode = Node<{ node: NetNode }, "net">;

export function NetNodeView({ id, data, selected }: NodeProps<NetFlowNode>) {
  const { sim, source, destination } = useSimCtx();
  const n = data.node;
  const st = sim.nodes.get(id);
  const q = sim.queueLength(id);
  const cap = n.queueCapacity + 1;
  const frac = Math.min(1, q / cap);
  const color = NODE_COLOR[n.type];
  return (
    <div
      className={`relative rounded-[10px] border bg-panel px-2.5 py-1.5 transition-colors ${selected ? "border-cyan shadow-[0_0_0_3px_color-mix(in_srgb,var(--cyan)_18%,transparent)]" : "border-line-strong"}`}
      style={{ width: NODE_W, height: NODE_H }}
    >
      <Handle type="source" position={Position.Right} className="!h-2 !w-2" />
      <Handle type="target" position={Position.Left} className="!h-2 !w-2" />
      {(id === source || id === destination) && (
        <span
          className={`absolute -top-2 left-2 rounded px-1 font-mono text-[9px] font-semibold ${id === source ? "bg-cyan text-bg" : "bg-violet text-bg"}`}
        >
          {id === source ? "SRC" : "DST"}
        </span>
      )}
      <div className="flex items-center gap-2">
        <NodeIcon type={n.type} size={18} />
        <div className="min-w-0">
          <div className="truncate text-[12px] leading-tight text-fg">{n.name}</div>
          <div className="truncate font-mono text-[10px] text-faint">{n.address}</div>
        </div>
      </div>
      <div className="mt-1.5 flex items-center gap-1.5">
        <div className="h-[3px] flex-1 overflow-hidden rounded bg-line">
          <div className="h-full rounded transition-all" style={{ width: `${frac * 100}%`, background: frac > 0.75 ? "var(--red)" : frac > 0 ? "var(--amber)" : color }} />
        </div>
        <span className="font-mono text-[9.5px] text-faint">
          q{q} ↓{st ? st.received + st.generated : 0} ↑{st?.sent ?? 0}
          {st && st.dropped > 0 && <span className="text-red"> ✕{st.dropped}</span>}
        </span>
      </div>
    </div>
  );
}
