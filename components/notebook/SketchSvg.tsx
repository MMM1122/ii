import { NodeIcon } from "@/components/visualization/NodeIcon";
import type { Palette } from "@/components/simulation/hooks";
import { edgeLine, fitLabel, nodeSize, sketchBounds, strokePath, type EdgeLine } from "@/lib/notebook/sketch";
import type { Sketch, SketchColor, SketchNode, SketchNodeKind } from "@/lib/notebook/types";

export const SKETCH_FONT = "ui-sans-serif, system-ui, 'PingFang SC', 'Noto Sans SC', sans-serif";
export const strokeColor = (c: SketchColor, p: Palette) => p[c];
const KIND_COLOR: Record<Exclude<SketchNodeKind, "text">, keyof Palette> = {
  client: "cyan", server: "violet", database: "violet", replica: "cyan", router: "teal", switch: "teal", firewall: "red", dns: "amber",
};

/** A connection line with an optional arrowhead and label. Shared by the canvas and exported images. */
export function EdgeShape({ line, directed, label, color, colors }: { line: EdgeLine; directed: boolean; label: string; color: string; colors: Palette }) {
  const angle = Math.round((Math.atan2(line.y2 - line.y1, line.x2 - line.x1) * 180) / Math.PI);
  return (
    <>
      <path d={`M${line.x1},${line.y1} L${line.x2},${line.y2}`} fill="none" stroke={color} strokeWidth={1.5} />
      {directed && <path d="M0,0 L-9,-4.5 L-9,4.5 Z" transform={`translate(${line.x2} ${line.y2}) rotate(${angle})`} fill={color} />}
      {label && (
        <text x={line.mx} y={line.my - 5} textAnchor="middle" fontSize={11} fontFamily={SKETCH_FONT} fill={colors.muted} stroke={colors.panel} strokeWidth={4} style={{ paintOrder: "stroke" }}>
          {label}
        </text>
      )}
    </>
  );
}

function NodeShape({ node, colors }: { node: SketchNode; colors: Palette }) {
  const { w, h } = nodeSize(node);
  if (node.kind === "text") {
    return (
      <text x={node.x + 8} y={node.y + 18} fontSize={12} fontFamily={SKETCH_FONT} fill={colors.fg}>
        {node.label.split("\n").map((t, i) => (
          <tspan key={i} x={node.x + 8} dy={i ? 16 : 0}>{t || " "}</tspan>
        ))}
      </text>
    );
  }
  return (
    <g transform={`translate(${node.x} ${node.y})`}>
      <rect x={0.5} y={0.5} width={w - 1} height={h - 1} rx={9} fill={colors.bg} stroke={colors.lineStrong} />
      <g transform="translate(11 12)"><NodeIcon type={node.kind} size={18} color={colors[KIND_COLOR[node.kind]]} /></g>
      <text x={37} y={25} fontSize={12} fontFamily={SKETCH_FONT} fill={colors.fg}>{fitLabel(node.label, w - 47)}</text>
    </g>
  );
}

/** Static drawing of a sketch, used for previews, version comparison and export. */
export function SketchSvg({ sketch, colors, label, className, fixedSize = false }: { sketch: Sketch; colors: Palette; label: string; className?: string; fixedSize?: boolean }) {
  const b = sketchBounds(sketch);
  const nodes = new Map(sketch.nodes.map((n) => [n.id, n]));
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox={`${b.x} ${b.y} ${b.w} ${b.h}`} role="img" aria-label={label} className={className} {...(fixedSize ? { width: b.w, height: b.h } : {})}>
      <rect x={b.x} y={b.y} width={b.w} height={b.h} fill={colors.panel} />
      {sketch.edges.map((e) => {
        const line = edgeLine(e, nodes, sketch.edges);
        return line && <EdgeShape key={e.id} line={line} directed={e.directed} label={e.label} color={colors.muted} colors={colors} />;
      })}
      {sketch.nodes.map((n) => <NodeShape key={n.id} node={n} colors={colors} />)}
      {sketch.strokes.map((s) => <path key={s.id} d={strokePath(s.points)} fill="none" stroke={strokeColor(s.color, colors)} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />)}
    </svg>
  );
}
