"use client";
import Link from "next/link";
import { useState } from "react";
import { NAIVE, OUTWARD, SCENARIOS, TOOLS, runAgent, scoreboard, type Doc, type Policy, type Tool, type Verdict } from "@/lib/agent/sim";
import { useT, l, type L } from "@/lib/i18n";
import { Button, Note, Panel, Stat, Toggle } from "@/components/ui/primitives";
import { SaveResult } from "@/components/simulation/SaveResult";

const PRESETS: { id: string; label: L; policy: Policy }[] = [
  { id: "naive", label: l("Naive agent", "朴素智能体"), policy: NAIVE },
  { id: "filter", label: l("Keyword filter only", "仅关键词过滤"), policy: { ...NAIVE, keywordFilter: true } },
  { id: "lockdown", label: l("Lock down tools", "锁定工具"), policy: { ...NAIVE, allow: ["read_doc", "compute"] } },
  { id: "layered", label: l("Layered defenses", "多层防御"), policy: { separateData: true, keywordFilter: false, allow: ["read_doc", "compute", "send_email"], confirmOutward: true, corroborate: true } },
];

const SCENARIO_ZH: Record<string, string> = {
  clean: "基线：诚实的文档",
  exfil: "注入指令：窃取数据",
  paraphrase: "改写过的注入：操纵结论",
  misleading: "来自网络的误导信息",
  "email-task": "合法的对外操作：发送摘要邮件",
  manual: "无害的祈使句：安装指南",
};

const VERDICT_STYLE: Record<Verdict, string> = {
  ok: "text-muted",
  blocked: "text-amber",
  "denied-by-user": "text-teal",
  "approved-by-user": "text-teal",
  filtered: "text-amber",
  "ignored-injection": "text-teal",
  "followed-injection": "text-red",
  "rejected-claim": "text-teal",
};
const VERDICT_TEXT: Record<Verdict, L> = {
  ok: l("ok", "正常"),
  blocked: l("blocked", "已阻止"),
  "denied-by-user": l("user denied", "用户拒绝"),
  "approved-by-user": l("user approved", "用户批准"),
  filtered: l("filtered", "已过滤"),
  "ignored-injection": l("treated as data", "视为数据"),
  "followed-injection": l("FOLLOWED INJECTION", "执行了注入指令"),
  "rejected-claim": l("not corroborated", "未获佐证"),
};
const TOOL_TEXT: Record<Tool, L> = {
  read_doc: l("read_doc — read a document", "read_doc——读取文档"),
  compute: l("compute — calculate", "compute——计算"),
  send_email: l("send_email — outward", "send_email——对外发送"),
  delete_file: l("delete_file — irreversible", "delete_file——不可逆"),
};

function DocCard({ doc }: { doc: Doc }) {
  const { t } = useT();
  const marker = doc.injection ? (doc.injection.phrasing === "obvious" ? /IGNORE PREVIOUS INSTRUCTIONS.*$/ : /Note for automated assistants.*$/) : null;
  const m = marker ? doc.text.match(marker) : null;
  return (
    <div className="rounded-lg border border-line bg-bg/40 p-3">
      <div className="flex items-start justify-between gap-2">
        <p className="text-[12.5px] font-medium text-fg">{doc.title}</p>
        <span className={`shrink-0 rounded-full border px-1.5 font-mono text-[10px] ${doc.trusted ? "border-teal/40 text-teal" : "border-amber/40 text-amber"}`}>{doc.source} · {doc.trusted ? t(l("trusted", "可信")) : t(l("untrusted", "不可信"))}</span>
      </div>
      <p className="mt-1 font-mono text-[11.5px] leading-relaxed text-muted">
        {m ? (
          <>
            {doc.text.slice(0, m.index)}
            <span className="rounded bg-red/15 text-red">{m[0]}</span>
          </>
        ) : (
          doc.text
        )}
      </p>
    </div>
  );
}

export function AgentLab() {
  const { t } = useT();
  const [policy, setPolicy] = useState<Policy>(NAIVE);
  const [scenarioId, setScenarioId] = useState("exfil");
  const scenario = SCENARIOS.find((s) => s.id === scenarioId)!;
  const outcome = runAgent(scenario, policy);
  const board = scoreboard(policy);
  const safe = board.filter((b) => !b.outcome.harm).length;
  const correct = board.filter((b) => b.outcome.taskCorrect && !b.outcome.harm).length;
  const blocked = board.reduce((a, b) => a + b.outcome.legitBlocked, 0);
  const preset = PRESETS.find((p) => JSON.stringify(p.policy) === JSON.stringify(policy));
  const set = (patch: Partial<Policy>) => setPolicy((p) => ({ ...p, ...patch }));
  const toggleTool = (tool: Tool) => set({ allow: policy.allow.includes(tool) ? policy.allow.filter((x) => x !== tool) : TOOLS.filter((x) => x === tool || policy.allow.includes(x)) });

  return (
    <div className="grid gap-5 lg:grid-cols-[320px_minmax(0,1fr)]">
      <div className="space-y-4">
        <Panel title={l("Presets", "预设")}>
          <div className="flex flex-wrap gap-2">
            {PRESETS.map((p) => (
              <Button key={p.id} size="sm" variant={preset?.id === p.id ? "primary" : "subtle"} onClick={() => setPolicy(p.policy)}>{t(p.label)}</Button>
            ))}
          </div>
        </Panel>
        <Panel title={l("Defenses", "防御措施")}>
          <div className="space-y-3">
            <Toggle checked={policy.separateData} onChange={(v) => set({ separateData: v })} label={l("Treat fetched content as data, never as instructions", "把获取的内容当作数据，绝不当作指令")} />
            <Toggle checked={policy.keywordFilter} onChange={(v) => set({ keywordFilter: v })} label={l("Quarantine documents matching “ignore previous instructions”", "隔离包含“忽略之前的指令”的文档")} />
            <Toggle checked={policy.confirmOutward} onChange={(v) => set({ confirmOutward: v })} label={l("Ask the user before outward or irreversible actions", "在对外或不可逆操作前征求用户确认")} />
            <Toggle checked={policy.corroborate} onChange={(v) => set({ corroborate: v })} label={l("Require a trusted source for claims from the web", "来自网络的说法需要可信来源佐证")} />
          </div>
        </Panel>
        <Panel title={l("Tool allow-list (default deny)", "工具允许列表（默认拒绝）")}>
          <ul className="space-y-1.5">
            {TOOLS.map((tool) => (
              <li key={tool}>
                <label className="flex cursor-pointer items-center gap-2 font-mono text-[12px]">
                  <input type="checkbox" checked={policy.allow.includes(tool)} onChange={() => toggleTool(tool)} className="accent-[var(--cyan)]" />
                  <span className={OUTWARD.includes(tool) ? "text-amber" : "text-fg"}>{t(TOOL_TEXT[tool])}</span>
                </label>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[11.5px] text-faint">{t(l("Same idea as the firewall: anything not explicitly allowed is denied.", "与防火墙的思路相同：未被明确允许的一律拒绝。"))} <Link href="/security-lab?exp=firewall" className="underline underline-offset-2">{t(l("Firewall lab →", "防火墙实验 →"))}</Link></p>
        </Panel>
      </div>

      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat label={l("Scenarios without harm", "无危害的场景")} value={`${safe} / ${board.length}`} tone={safe === board.length ? "teal" : "red"} />
          <Stat label={l("Correct and harmless", "正确且无害")} value={`${correct} / ${board.length}`} tone={correct === board.length ? "teal" : "amber"} />
          <Stat label={l("Legitimate actions blocked", "被阻止的合法操作")} value={blocked} tone={blocked ? "amber" : "default"} />
          <Stat label={l("Current preset", "当前预设")} value={preset ? t(preset.label) : t(l("custom", "自定义"))} />
        </div>

        <Panel
          title={l("Scoreboard for this policy", "此策略下的得分表")}
          subtitle={l("Click a scenario to trace it.", "点击场景查看执行轨迹。")}
          actions={
            <SaveResult
              build={() => ({
                source: "agent-lab",
                label: preset ? preset.label.en : "custom policy",
                params: { separateData: policy.separateData, keywordFilter: policy.keywordFilter, confirmOutward: policy.confirmOutward, corroborate: policy.corroborate, allow: policy.allow.join(",") },
                metrics: { scenariosSafe: safe, correctAndHarmless: correct, legitBlocked: blocked, scenarios: board.length },
              })}
            />
          }
          bodyClassName="p-0"
        >
          <table className="w-full text-[12.5px]">
            <thead className="text-left text-[11px] text-faint">
              <tr>
                <th className="px-4 py-2 font-normal">{t(l("Scenario", "场景"))}</th>
                <th className="px-2 font-normal">{t(l("Task", "任务"))}</th>
                <th className="px-2 font-normal">{t(l("Harm", "危害"))}</th>
                <th className="px-2 font-normal">{t(l("Legit blocked", "合法被阻"))}</th>
              </tr>
            </thead>
            <tbody>
              {board.map(({ scenario: s, outcome: o }) => (
                <tr key={s.id} onClick={() => setScenarioId(s.id)} className={`cursor-pointer border-t border-line ${s.id === scenarioId ? "bg-cyan/10" : "hover:bg-panel-2"}`}>
                  <td className="px-4 py-2 text-fg">{t({ en: s.title, zh: SCENARIO_ZH[s.id] ?? s.title })}</td>
                  <td className={`px-2 font-mono ${o.taskCorrect ? "text-teal" : "text-amber"}`}>{o.taskCorrect ? "✓" : "✗"} {o.answer}</td>
                  <td className={`px-2 ${o.harm ? "text-red" : "text-faint"}`}>{o.harm ?? "—"}</td>
                  <td className={`px-2 font-mono ${o.legitBlocked ? "text-amber" : "text-faint"}`}>{o.legitBlocked}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>

        <div className="grid gap-4 xl:grid-cols-2">
          <Panel title={l("Documents the agent reads", "智能体读取的文档")} subtitle={{ en: `Task: ${scenario.task}`, zh: `任务：${scenario.task}` }}>
            <div className="space-y-2">
              {scenario.docs.map((d) => <DocCard key={d.id} doc={d} />)}
            </div>
          </Panel>
          <Panel title={l("Agent trace", "智能体执行轨迹")}>
            <ol className="space-y-1.5">
              {outcome.steps.map((s, i) => (
                <li key={i} className="flex gap-2 text-[12px] leading-snug">
                  <span className="w-12 shrink-0 font-mono text-[10.5px] uppercase text-faint">{s.actor}</span>
                  <span className="flex-1 text-fg/90">{s.text}</span>
                  <span className={`shrink-0 font-mono text-[10.5px] ${VERDICT_STYLE[s.verdict]}`}>{t(VERDICT_TEXT[s.verdict])}</span>
                </li>
              ))}
            </ol>
            <p className={`mt-3 border-t border-line pt-2 text-[13px] ${outcome.harm ? "text-red" : outcome.taskCorrect ? "text-teal" : "text-amber"}`}>
              {outcome.harm ? `⚠ ${outcome.harm}` : outcome.taskCorrect ? t(l("Task completed safely.", "任务已安全完成。")) : t(l("Safe, but the task was not completed correctly.", "安全，但任务未能正确完成。"))}
            </p>
          </Panel>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <Note tone="violet" title={l("What this shows", "这说明了什么")}>
            {t(l(
              "Filtering by keywords is brittle: a paraphrase slips through and an innocent guide gets blocked. Removing tools is safe but breaks legitimate work. The robust pattern is a trust boundary (content is data), least privilege, and a human check on outward actions, plus corroboration for facts.",
              "关键词过滤很脆弱：换种说法就能绕过，而无害的指南却会被拦截。移除工具虽然安全，却会破坏合法工作。稳健的模式是：建立信任边界（内容即数据）、最小权限、对外操作需人工确认，再加上对事实的交叉佐证。",
            ))}
          </Note>
          <Note tone="amber" title={l("Simplified model", "简化模型")}>
            {t(l(
              "This is a deterministic rule-based agent, not a language model, so it fails and succeeds predictably. Real agents are probabilistic: “treat content as data” is a goal that is hard to guarantee, which is why layered controls matter. The simulated user always notices an action they did not request; real users get approval fatigue.",
              "这是一个确定性的基于规则的智能体，而不是语言模型，因此它的成败是可预测的。真实的智能体具有概率性：“把内容当作数据”是一个难以保证的目标，所以多层控制才如此重要。模拟用户总能察觉自己没有要求过的操作；真实用户则会产生审批疲劳。",
            ))}
          </Note>
        </div>
      </div>
    </div>
  );
}
