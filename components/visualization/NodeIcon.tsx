import type { NodeType } from "@/lib/engine/graph";

export const NODE_COLOR: Record<NodeType, string> = {
  client: "var(--cyan)",
  server: "var(--violet)",
  router: "var(--teal)",
  switch: "var(--teal)",
  firewall: "var(--red)",
  dns: "var(--amber)",
};

/** Small line icons for each node type, used in DOM-based views. */
export function NodeIcon({ type, size = 18, color }: { type: NodeType; size?: number; color?: string }) {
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
  }
}
