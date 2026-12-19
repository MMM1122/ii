import type { NodeType } from "@/lib/engine/graph";
import type { Palette } from "@/components/simulation/hooks";

export function nodeColor(type: NodeType, p: Palette) {
  switch (type) {
    case "client":
      return p.cyan;
    case "server":
      return p.violet;
    case "router":
    case "switch":
      return p.teal;
    case "firewall":
      return p.red;
    case "dns":
      return p.amber;
  }
}

/** Draws a node glyph centred on (x, y). */
export function drawNodeShape(ctx: CanvasRenderingContext2D, type: NodeType, x: number, y: number, r: number, stroke: string, fill: string) {
  ctx.beginPath();
  switch (type) {
    case "client":
      ctx.arc(x, y, r * 0.8, 0, Math.PI * 2);
      break;
    case "server": {
      const s = r * 0.85;
      roundRect(ctx, x - s, y - s, s * 2, s * 2, 3);
      break;
    }
    case "router":
      ctx.arc(x, y, r, 0, Math.PI * 2);
      break;
    case "switch":
      roundRect(ctx, x - r, y - r * 0.6, r * 2, r * 1.2, 2);
      break;
    case "firewall":
      for (let i = 0; i < 6; i++) {
        const a = Math.PI / 6 + (i * Math.PI) / 3;
        const px = x + r * Math.cos(a);
        const py = y + r * Math.sin(a);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      break;
    case "dns":
      ctx.moveTo(x, y - r);
      ctx.lineTo(x + r, y);
      ctx.lineTo(x, y + r);
      ctx.lineTo(x - r, y);
      ctx.closePath();
      break;
  }
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1.4;
  ctx.stroke();
  if (type === "router") {
    ctx.beginPath();
    ctx.arc(x, y, r * 0.35, 0, Math.PI * 2);
    ctx.fillStyle = stroke;
    ctx.globalAlpha *= 0.8;
    ctx.fill();
    ctx.globalAlpha /= 0.8;
  }
}

export function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function withAlpha(color: string, alpha: number) {
  if (color.startsWith("#") && (color.length === 7 || color.length === 4)) {
    const hexs = color.length === 4 ? color.slice(1).split("").map((c) => c + c) : [color.slice(1, 3), color.slice(3, 5), color.slice(5, 7)];
    const [r, g, b] = hexs.map((h) => parseInt(h, 16));
    return `rgba(${r},${g},${b},${alpha})`;
  }
  return color;
}

/** Prepares a canvas for crisp drawing at the device pixel ratio. Returns the 2D context. */
export function setupCanvas(canvas: HTMLCanvasElement, width: number, height: number) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
  }
  const ctx = canvas.getContext("2d")!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return ctx;
}
