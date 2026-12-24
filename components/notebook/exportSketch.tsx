"use client";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import type { Palette } from "@/components/simulation/hooks";
import { sketchBounds } from "@/lib/notebook/sketch";
import type { Sketch } from "@/lib/notebook/types";
import { SketchSvg } from "./SketchSvg";

/** Standalone SVG file content with colors baked in. */
export function sketchToSvg(sketch: Sketch, colors: Palette, label: string): string {
  const host = document.createElement("div");
  const root = createRoot(host);
  flushSync(() => root.render(<SketchSvg sketch={sketch} colors={colors} label={label} fixedSize />));
  const svg = new XMLSerializer().serializeToString(host.querySelector("svg")!);
  root.unmount();
  return svg;
}

const MAX_PIXELS = 4096;
export async function sketchToPng(sketch: Sketch, colors: Palette, label: string): Promise<Uint8Array> {
  const url = URL.createObjectURL(new Blob([sketchToSvg(sketch, colors, label)], { type: "image/svg+xml" }));
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("The sketch could not be drawn"));
      img.src = url;
    });
    const { w, h } = sketchBounds(sketch);
    const scale = Math.min(2, MAX_PIXELS / Math.max(w, h));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) throw new Error("The sketch could not be encoded");
    return new Uint8Array(await blob.arrayBuffer());
  } finally {
    URL.revokeObjectURL(url);
  }
}
