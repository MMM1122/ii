"use client";
import { useEffect, useRef, useState, useSyncExternalStore, type RefObject } from "react";
import { useSettings } from "@/store/settings";

/**
 * Runs `callback(dtSeconds)` every animation frame while `active` is true.
 * The loop is cancelled on unmount or when `active` becomes false.
 */
export function useAnimationFrame(callback: (dt: number) => void, active: boolean) {
  const cb = useRef(callback);
  useEffect(() => {
    cb.current = callback;
  }, [callback]);
  useEffect(() => {
    if (!active) return;
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      cb.current(dt);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [active]);
}

/** Forces a re-render at most `fps` times per second while active, for HUD panels driven by mutable engines. */
export function useTicker(active: boolean, fps = 8) {
  const [, setN] = useState(0);
  useEffect(() => {
    if (!active) return;
    const id = window.setInterval(() => setN((n) => n + 1), 1000 / fps);
    return () => window.clearInterval(id);
  }, [active, fps]);
}

export function useForceRender() {
  const [, setN] = useState(0);
  return () => setN((n) => n + 1);
}

export interface Palette {
  bg: string;
  bg2: string;
  panel: string;
  line: string;
  lineStrong: string;
  fg: string;
  muted: string;
  faint: string;
  cyan: string;
  teal: string;
  violet: string;
  amber: string;
  red: string;
}

const FALLBACK: Palette = {
  bg: "#080D16",
  bg2: "#101925",
  panel: "#0c1420",
  line: "#1e2b3c",
  lineStrong: "#2b3d53",
  fg: "#e4ecf5",
  muted: "#8a9bb0",
  faint: "#5a6b80",
  cyan: "#55DCEB",
  teal: "#24C6A7",
  violet: "#A18BFA",
  amber: "#F5BA68",
  red: "#E36B73",
};

/** Reads the theme's CSS variables so canvas drawings follow dark/light mode. */
export function usePalette(): Palette {
  const theme = useSettings((s) => s.theme);
  const [p, setP] = useState<Palette>(FALLBACK);
  useEffect(() => {
    // Wait a frame so the data-theme attribute has been applied.
    const id = requestAnimationFrame(() => {
      const cs = getComputedStyle(document.documentElement);
      const v = (name: string) => cs.getPropertyValue(name).trim() || undefined;
      setP({
        bg: v("--bg") ?? FALLBACK.bg,
        bg2: v("--bg2") ?? FALLBACK.bg2,
        panel: v("--panel") ?? FALLBACK.panel,
        line: v("--line") ?? FALLBACK.line,
        lineStrong: v("--line-strong") ?? FALLBACK.lineStrong,
        fg: v("--fg") ?? FALLBACK.fg,
        muted: v("--muted") ?? FALLBACK.muted,
        faint: v("--faint") ?? FALLBACK.faint,
        cyan: v("--cyan") ?? FALLBACK.cyan,
        teal: v("--teal") ?? FALLBACK.teal,
        violet: v("--violet") ?? FALLBACK.violet,
        amber: v("--amber") ?? FALLBACK.amber,
        red: v("--red") ?? FALLBACK.red,
      });
    });
    return () => cancelAnimationFrame(id);
  }, [theme]);
  return p;
}

/** Tracks an element's size with ResizeObserver. */
export function useElementSize<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const r = entries[0].contentRect;
      setSize({ width: Math.round(r.width), height: Math.round(r.height) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, size] as const;
}

/** Marks a lab as visited in local progress when mounted. */
export { useVisitLab } from "./visit";

function subscribeReducedMotion(cb: () => void) {
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

/** True when the visitor asked the OS for reduced motion. Always false during SSR. */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    () => false,
  );
}

/** True while the referenced element intersects the viewport, so off-screen animations can stop. */
export function useInView<T extends Element>(ref: RefObject<T | null>): boolean {
  const [inView, setInView] = useState(true);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((entries) => setInView(entries[0].isIntersecting), { threshold: 0 });
    io.observe(el);
    return () => io.disconnect();
  }, [ref]);
  return inView;
}
