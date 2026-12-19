"use client";
import { useMemo, useState } from "react";
import { DEFAULT_RULES, evaluate, generateTraffic, type FirewallRule, type Protocol } from "@/lib/security/firewall";
import { useT, l } from "@/lib/i18n";
import { Button, Note, NumberInput, Panel, Slider, Stat } from "@/components/ui/primitives";
import { RuleEditor } from "@/components/simulation/RuleEditor";
import { SaveResult } from "@/components/simulation/SaveResult";
import { ExperimentFrame } from "./ExperimentFrame";

const OPEN_ALL: FirewallRule[] = [{ id: "o1", action: "allow", protocol: "ANY", port: null, note: "Allow everything" }];
const BAD_ORDER: FirewallRule[] = [
  { id: "b1", action: "allow", protocol: "TCP", port: null, note: "Allow all TCP (too broad)" },
  { id: "b2", action: "deny", protocol: "TCP", port: 22, note: "Deny SSH — never reached!" },
  { id: "b3", action: "deny", protocol: "TCP", port: 3389, note: "Deny RDP — never reached!" },
  { id: "b4", action: "allow", protocol: "UDP", port: 53, note: "DNS" },
];
const STRICT: FirewallRule[] = [
  { id: "s1", action: "allow", protocol: "TCP", port: 443, note: "HTTPS" },
  { id: "s2", action: "allow", protocol: "TCP", port: 80, note: "HTTP" },
  { id: "s3", action: "allow", protocol: "UDP", port: 53, note: "DNS" },
];

const RISKY_PORTS = new Set([22, 23, 3389, 5432]);

export function FirewallExp() {
  const { t } = useT();
  const [rules, setRules] = useState<FirewallRule[]>(DEFAULT_RULES);
  const [seed, setSeed] = useState(11);
  const [count, setCount] = useState(40);
  const [testProto, setTestProto] = useState<Protocol>("TCP");
  const [testPort, setTestPort] = useState(22);
  const traffic = useMemo(() => generateTraffic(seed, count), [seed, count]);
  const decisions = useMemo(() => traffic.map((c) => ({ c, d: evaluate(rules, c) })), [traffic, rules]);
  const allowed = decisions.filter((x) => x.d.action === "allow").length;
  const riskyAllowed = decisions.filter((x) => x.d.action === "allow" && x.c.dstPort !== null && RISKY_PORTS.has(x.c.dstPort)).length;
  const hits = useMemo(() => {
    const h: Record<string, number> = {};
    for (const x of decisions) h[x.d.ruleId ?? "default"] = (h[x.d.ruleId ?? "default"] ?? 0) + 1;
    return h;
  }, [decisions]);
  const test = evaluate(rules, { protocol: testProto, dstPort: testProto === "ICMP" ? null : testPort });

  return (
    <ExperimentFrame
      id="firewall"
      title={l("Experiment 3 — Firewall laboratory", "实验 3 —— 防火墙实验室")}
      question={l("Which connections should cross the boundary between an outside network and an internal one?", "哪些连接应该被允许穿越外部网络与内部网络之间的边界？")}
      phases={[
        { id: "normal", text: l("Outside clients reach the internal web server over HTTPS and look up names over DNS. With no filter, everything gets through.", "外部客户端通过 HTTPS 访问内部 Web 服务器，并通过 DNS 查询名字。没有过滤时，一切都能通过。"), apply: () => setRules(OPEN_ALL) },
        { id: "threat", text: l("Threat model: outside hosts probe for remote-administration and database ports (SSH 22, Telnet 23, RDP 3389, PostgreSQL 5432) that were never meant to be public.", "威胁模型：外部主机探测远程管理和数据库端口（SSH 22、Telnet 23、RDP 3389、PostgreSQL 5432），这些端口本不应公开。"), apply: () => setRules(OPEN_ALL) },
        { id: "failure", text: l("A rule list with a broad 'allow all TCP' above the specific denies lets SSH and RDP straight through: first match wins, so the deny rules are never reached.", "如果“允许所有 TCP”这条宽泛规则排在具体的拒绝规则之上，SSH 和 RDP 就会直接通过：首条匹配生效，拒绝规则永远不会被执行。"), apply: () => setRules(BAD_ORDER) },
        { id: "defense", text: l("Allow only what is needed (HTTPS, HTTP, DNS) and let the default rule deny everything else. Move rules up and down to see the order matter.", "只允许需要的流量（HTTPS、HTTP、DNS），由默认规则拒绝其余一切。上下移动规则，体会顺序的重要性。"), apply: () => setRules(STRICT) },
        { id: "tradeoff", text: l("Default deny also blocks legitimate traffic nobody listed — ping for troubleshooting, NTP for clocks. Every new service needs a rule change: security versus convenience and operational cost.", "默认拒绝也会阻止没人列出的合法流量——用于排障的 ping、用于校时的 NTP。每个新服务都需要修改规则：安全与便利及运维成本之间的权衡。"), apply: () => setRules(STRICT) },
      ]}
    >
      <div className="grid gap-4 xl:grid-cols-[420px_minmax(0,1fr)]">
        <div className="space-y-4">
          <Panel title={l("Rules (evaluated top to bottom)", "规则（自上而下评估）")} subtitle={l("First match wins · default deny", "首条匹配生效 · 默认拒绝")}>
            <RuleEditor rules={rules} onChange={setRules} highlight={hits} />
          </Panel>
          <Panel title={l("Test one connection", "测试单个连接")}>
            <div className="flex flex-wrap items-end gap-2">
              <label className="text-[12px] text-muted">
                {t(l("Protocol", "协议"))}
                <select value={testProto} onChange={(e) => setTestProto(e.target.value as Protocol)} className="mt-1 block rounded-md border border-line bg-bg px-2 py-1 text-[12.5px] text-fg">
                  <option>TCP</option>
                  <option>UDP</option>
                  <option>ICMP</option>
                </select>
              </label>
              <label className="text-[12px] text-muted">
                {t(l("Destination port", "目的端口"))}
                <input type="number" disabled={testProto === "ICMP"} value={testPort} min={0} max={65535} onChange={(e) => setTestPort(Math.max(0, Math.min(65535, Number(e.target.value) || 0)))} className="mt-1 block w-24 rounded-md border border-line bg-bg px-2 py-1 font-mono text-[12.5px] text-fg disabled:opacity-40" />
              </label>
              <div className={`rounded-md border px-3 py-1.5 font-mono text-[12.5px] ${test.action === "allow" ? "border-teal/50 text-teal" : "border-red/50 text-red"}`}>
                {test.action.toUpperCase()} · {test.ruleIndex >= 0 ? t(l(`rule ${test.ruleIndex + 1}`, `规则 ${test.ruleIndex + 1}`)) : t(l("default rule", "默认规则"))}
              </div>
            </div>
          </Panel>
        </div>
        <div className="space-y-4">
          <Panel
            title={l("Fictional traffic: 203.0.113.0/24 → 10.0.0.0/24", "虚构流量：203.0.113.0/24 → 10.0.0.0/24")}
            actions={<SaveResult build={() => ({ source: "firewall-lab", label: `${rules.length} rules, seed ${seed}`, params: { seed, connections: count, rules: rules.map((r) => `${r.action}:${r.protocol}:${r.port ?? "any"}`).join(" | ") }, metrics: { allowed, blocked: count - allowed, riskyAllowed } })} />}
          >
            <div className="mb-3 flex flex-wrap items-end gap-4">
              <div className="w-48"><Slider label={l("Connections", "连接数")} value={count} min={10} max={120} step={5} onChange={setCount} /></div>
              <NumberInput label={l("Seed", "种子")} value={seed} min={0} max={99999} onChange={(v) => setSeed(Math.round(v))} />
              <Button onClick={() => setSeed((s) => s + 1)}>{t(l("Generate new traffic", "生成新流量"))}</Button>
            </div>
            <div className="mb-3 grid grid-cols-3 gap-3">
              <Stat label={l("Allowed", "允许")} value={allowed} tone="teal" />
              <Stat label={l("Blocked", "阻止")} value={count - allowed} tone="red" />
              <Stat label={l("Risky ports allowed", "允许的高风险端口")} value={riskyAllowed} tone={riskyAllowed ? "red" : "muted"} hint={l("22, 23, 3389, 5432", "22、23、3389、5432")} />
            </div>
            <div className="scrollbar-thin max-h-[360px] overflow-y-auto rounded-md border border-line">
              <table className="w-full text-[12px]">
                <thead className="sticky top-0 bg-panel">
                  <tr className="text-left text-[10.5px] uppercase tracking-wider text-faint">
                    <th className="px-3 py-1.5 font-normal">{t(l("Source", "源"))}</th>
                    <th className="py-1.5 font-normal">{t(l("Destination", "目的地"))}</th>
                    <th className="py-1.5 font-normal">{t(l("Service", "服务"))}</th>
                    <th className="py-1.5 font-normal">{t(l("Matched", "匹配"))}</th>
                    <th className="py-1.5 pr-3 text-right font-normal">{t(l("Decision", "判决"))}</th>
                  </tr>
                </thead>
                <tbody className="font-mono">
                  {decisions.map(({ c, d }) => (
                    <tr key={c.id} className="border-t border-line/50">
                      <td className="px-3 py-1 text-muted">{c.srcIp}</td>
                      <td className="py-1 text-muted">{c.dstIp}</td>
                      <td className={`py-1 ${c.dstPort !== null && RISKY_PORTS.has(c.dstPort) ? "text-amber" : "text-fg"}`}>{c.protocol}{c.dstPort !== null ? `/${c.dstPort}` : ""} <span className="text-faint">{c.label}</span></td>
                      <td className="py-1 text-faint">{d.ruleIndex >= 0 ? `#${d.ruleIndex + 1}` : "default"}</td>
                      <td className={`py-1 pr-3 text-right ${d.action === "allow" ? "text-teal" : "text-red"}`}>{d.action.toUpperCase()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
          <Note>{t(l("This is a stateless packet filter on destination protocol and port only. Real firewalls also match source/destination addresses, track connection state so replies are allowed, and log decisions.", "这是一个仅基于目的协议和端口的无状态包过滤器。真实的防火墙还会匹配源/目的地址，跟踪连接状态以放行应答，并记录判决日志。"))}</Note>
        </div>
      </div>
    </ExperimentFrame>
  );
}
