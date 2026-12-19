"use client";
import { moveRule, type FirewallRule, type RuleProtocol } from "@/lib/security/firewall";
import { useT, l } from "@/lib/i18n";
import { Button } from "@/components/ui/primitives";

const PROTOCOLS: RuleProtocol[] = ["TCP", "UDP", "ICMP", "ANY"];

/** Ordered first-match rule list with add / delete / reorder. */
export function RuleEditor({
  rules,
  onChange,
  highlight,
  compact,
}: {
  rules: FirewallRule[];
  onChange: (r: FirewallRule[]) => void;
  highlight?: Record<string, number>;
  compact?: boolean;
}) {
  const { t } = useT();
  const update = (i: number, patch: Partial<FirewallRule>) => onChange(rules.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  return (
    <div>
      <ol className="space-y-1.5">
        {rules.map((r, i) => (
          <li key={r.id} className="flex flex-wrap items-center gap-1.5 rounded-md border border-line bg-bg px-2 py-1.5 text-[12px]">
            <span className="w-5 font-mono text-faint">{i + 1}</span>
            <select
              aria-label="Action"
              value={r.action}
              onChange={(e) => update(i, { action: e.target.value as FirewallRule["action"] })}
              className={`rounded border border-line bg-panel px-1 py-0.5 font-mono ${r.action === "allow" ? "text-teal" : "text-red"}`}
            >
              <option value="allow">ALLOW</option>
              <option value="deny">DENY</option>
            </select>
            <select
              aria-label="Protocol"
              value={r.protocol}
              onChange={(e) => {
                const protocol = e.target.value as RuleProtocol;
                update(i, { protocol, port: protocol === "ICMP" ? null : r.port });
              }}
              className="rounded border border-line bg-panel px-1 py-0.5 font-mono text-fg"
            >
              {PROTOCOLS.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
            <input
              aria-label="Port"
              placeholder={t(l("any", "任意"))}
              disabled={r.protocol === "ICMP"}
              value={r.port ?? ""}
              onChange={(e) => {
                const v = e.target.value.trim();
                const n = Number(v);
                update(i, { port: v === "" || Number.isNaN(n) ? null : Math.max(0, Math.min(65535, Math.round(n))) });
              }}
              className="w-16 rounded border border-line bg-panel px-1.5 py-0.5 font-mono text-fg disabled:opacity-40"
            />
            {!compact && r.note !== undefined && (
              <input
                aria-label="Note"
                value={r.note}
                onChange={(e) => update(i, { note: e.target.value })}
                className="min-w-0 flex-1 rounded border border-transparent bg-transparent px-1 py-0.5 text-muted hover:border-line"
              />
            )}
            {highlight && <span className="ml-auto font-mono text-[11px] text-faint">{highlight[r.id] ?? 0}×</span>}
            <span className={`flex gap-0.5 ${highlight ? "" : "ml-auto"}`}>
              <button type="button" className="px-1 text-muted hover:text-fg disabled:opacity-30" disabled={i === 0} onClick={() => onChange(moveRule(rules, i, -1))} aria-label="Move up">↑</button>
              <button type="button" className="px-1 text-muted hover:text-fg disabled:opacity-30" disabled={i === rules.length - 1} onClick={() => onChange(moveRule(rules, i, 1))} aria-label="Move down">↓</button>
              <button type="button" className="px-1 text-muted hover:text-red" onClick={() => onChange(rules.filter((_, j) => j !== i))} aria-label="Delete rule">✕</button>
            </span>
          </li>
        ))}
        <li className="flex items-center gap-1.5 rounded-md border border-dashed border-line px-2 py-1.5 text-[12px] text-faint">
          <span className="w-5 font-mono">∗</span>
          <span className="font-mono text-red">DENY</span>
          <span>{t(l("everything else (default rule, always last)", "其余所有流量（默认规则，始终在最后）"))}</span>
          {highlight && <span className="ml-auto font-mono text-[11px]">{highlight["default"] ?? 0}×</span>}
        </li>
      </ol>
      <Button
        size="sm"
        className="mt-2"
        onClick={() => onChange([...rules, { id: `r${Date.now().toString(36)}`, action: "allow", protocol: "TCP", port: 80, note: "" }])}
      >
        + {t(l("Add rule", "添加规则"))}
      </Button>
    </div>
  );
}
