/**
 * Security Policy Engine: an ordered, first-match packet filter with an
 * implicit default-deny rule at the end.
 *
 * Rule evaluation:
 *   1. Rules are checked top to bottom.
 *   2. The first rule whose protocol AND port both match decides the action.
 *   3. If no rule matches, the packet is denied (default deny).
 */
import { createRng } from "../engine/random";

export type Protocol = "TCP" | "UDP" | "ICMP";
export type RuleProtocol = Protocol | "ANY";
export type Action = "allow" | "deny";

export interface FirewallRule {
  id: string;
  action: Action;
  protocol: RuleProtocol;
  /** Destination port, or null for any port. ICMP has no ports. */
  port: number | null;
  note?: string;
}

export interface Connection {
  id: string;
  srcIp: string;
  dstIp: string;
  protocol: Protocol;
  dstPort: number | null;
  label: string;
}

export interface Decision {
  action: Action;
  /** Index of the matching rule, or -1 when the default rule applied. */
  ruleIndex: number;
  ruleId: string | null;
}

export function ruleMatches(rule: FirewallRule, c: Pick<Connection, "protocol" | "dstPort">): boolean {
  if (rule.protocol !== "ANY" && rule.protocol !== c.protocol) return false;
  if (rule.port !== null && rule.port !== c.dstPort) return false;
  return true;
}

export function evaluate(rules: FirewallRule[], c: Pick<Connection, "protocol" | "dstPort">): Decision {
  for (let i = 0; i < rules.length; i++) {
    if (ruleMatches(rules[i], c)) return { action: rules[i].action, ruleIndex: i, ruleId: rules[i].id };
  }
  return { action: "deny", ruleIndex: -1, ruleId: null };
}

export function moveRule(rules: FirewallRule[], index: number, delta: -1 | 1): FirewallRule[] {
  const j = index + delta;
  if (j < 0 || j >= rules.length) return rules;
  const copy = [...rules];
  [copy[index], copy[j]] = [copy[j], copy[index]];
  return copy;
}

/** Services in the fictional traffic generator (destination side). */
export const SERVICES: { protocol: Protocol; port: number | null; label: string; weight: number }[] = [
  { protocol: "TCP", port: 443, label: "HTTPS", weight: 30 },
  { protocol: "TCP", port: 80, label: "HTTP", weight: 14 },
  { protocol: "UDP", port: 53, label: "DNS", weight: 14 },
  { protocol: "TCP", port: 22, label: "SSH", weight: 8 },
  { protocol: "TCP", port: 25, label: "SMTP", weight: 5 },
  { protocol: "TCP", port: 3389, label: "RDP", weight: 6 },
  { protocol: "TCP", port: 5432, label: "PostgreSQL", weight: 5 },
  { protocol: "UDP", port: 123, label: "NTP", weight: 6 },
  { protocol: "ICMP", port: null, label: "Ping", weight: 8 },
  { protocol: "TCP", port: 23, label: "Telnet", weight: 4 },
];

/** Generate fictional connections from an "outside" documentation range to an internal range. */
export function generateTraffic(seed: number, count: number): Connection[] {
  const rng = createRng(seed);
  const total = SERVICES.reduce((s, x) => s + x.weight, 0);
  const out: Connection[] = [];
  for (let i = 0; i < count; i++) {
    let r = rng.next() * total;
    let svc = SERVICES[0];
    for (const s of SERVICES) {
      r -= s.weight;
      if (r <= 0) {
        svc = s;
        break;
      }
    }
    out.push({
      id: `c${i}`,
      srcIp: `203.0.113.${rng.int(2, 254)}`,
      dstIp: `10.0.0.${rng.int(2, 40)}`,
      protocol: svc.protocol,
      dstPort: svc.port,
      label: svc.label,
    });
  }
  return out;
}

export const DEFAULT_RULES: FirewallRule[] = [
  { id: "r1", action: "allow", protocol: "TCP", port: 443, note: "Public website (HTTPS)" },
  { id: "r2", action: "allow", protocol: "UDP", port: 53, note: "DNS" },
  { id: "r3", action: "deny", protocol: "TCP", port: 22, note: "No SSH from outside" },
  { id: "r4", action: "allow", protocol: "TCP", port: 80, note: "HTTP (redirects to HTTPS)" },
];
