import type { NodeType } from "@/lib/engine/graph";

/** Playground node types plus the extra components used in design sketches. */
export type GlyphType = NodeType | "database" | "replica";

export const NODE_COLOR: Record<GlyphType, string> = {
  client: "var(--cyan)",
  server: "var(--violet)",
  router: "var(--teal)",
  switch: "var(--teal)",
  firewall: "var(--red)",
  dns: "var(--amber)",
  database: "var(--violet)",
  replica: "var(--cyan)",
};

/** Small line icons for each node type, used in DOM-based views. */
export function NodeIcon({ type, size = 18, color }: { type: GlyphType; size?: number; color?: string }) {
  const c = color ?? NODE_COLOR[type];
  const common = { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: c, strokeWidth: 1.5, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  switch (type) {
    case "client":
      return (
        <svg {...common} aria-hidden>
          <rect x="4" y="5" width="16" height="11" rx="1.5" />
          <path d="M2.5 19h19" />
        </svg>
      );
    case "server":
      return (
        <svg {...common} aria-hidden>
          <rect x="5" y="3.5" width="14" height="7" rx="1.2" />
          <rect x="5" y="13.5" width="14" height="7" rx="1.2" />
          <path d="M8 7h.01M8 17h.01" />
        </svg>
      );
    case "router":
      return (
        <svg {...common} aria-hidden>
          <circle cx="12" cy="12" r="8" />
          <path d="M12 6v4M12 14v4M6 12h4M14 12h4" />
        </svg>
      );
    case "switch":
      return (
        <svg {...common} aria-hidden>
          <rect x="3.5" y="7" width="17" height="10" rx="1.5" />
          <path d="M7 10.5h7l-2-2M17 13.5h-7l2 2" />
        </svg>
      );
    case "firewall":
      return (
        <svg {...common} aria-hidden>
          <path d="M12 3 19 6v5.5c0 4.2-2.9 7.6-7 9.5-4.1-1.9-7-5.3-7-9.5V6z" />
          <path d="M9 12h6" />
        </svg>
      );
    case "dns":
      return (
        <svg {...common} aria-hidden>
          <path d="M12 3 21 12 12 21 3 12z" />
          <path d="M9.5 12h5" />
        </svg>
      );
    case "database":
      return (
        <svg {...common} aria-hidden>
          <ellipse cx="12" cy="6" rx="7" ry="2.8" />
          <path d="M5 6v12c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8V6M5 12c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8" />
        </svg>
      );
    case "replica":
      return (
        <svg {...common} aria-hidden>
          <ellipse cx="10" cy="6" rx="6" ry="2.4" />
          <path d="M4 6v8c0 1.3 2.7 2.4 6 2.4s6-1.1 6-2.4V6" />
          <path d="M8 19.6c1 .3 2.3.5 3.6.5 3.7 0 6.6-1.2 6.6-2.7V9" strokeDasharray="2 2.4" />
        </svg>
      );
  }
}
