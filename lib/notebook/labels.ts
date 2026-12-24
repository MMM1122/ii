import { l, type L } from "../i18n/plain";
import type { FieldId, SourceModule } from "./types";

export const MODULE_ORDER: SourceModule[] = ["design", "open-question", "simulation", "math", "security", "research", "practice", "independent"];

export const MODULE_LABEL: Record<SourceModule, L> = {
  design: l("Design Challenges", "设计挑战"),
  "open-question": l("Open Questions", "开放问题"),
  simulation: l("Simulations", "模拟"),
  math: l("Math Lab", "数学实验室"),
  security: l("Security Lab", "安全实验室"),
  research: l("Research", "研究"),
  practice: l("Practice", "练习"),
  independent: l("Independent notes", "独立笔记"),
};

export const MODULE_COLOR: Record<SourceModule, string> = {
  design: "var(--cyan)",
  "open-question": "var(--amber)",
  simulation: "var(--teal)",
  math: "var(--violet)",
  security: "var(--red)",
  research: "var(--violet)",
  practice: "var(--teal)",
  independent: "var(--muted)",
};

/** Optional sections. The chip label is short; the prompt is the placeholder shown once a section is added. */
export const FIELD_META: Record<FieldId, { label: L; prompt: L }> = {
  intuition: { label: l("Initial solution and intuition", "初步方案与直觉"), prompt: l("What is your first answer, before you analyse it? Why does it feel right?", "在分析之前，你的第一个答案是什么？为什么觉得它是对的？") },
  assumptions: { label: l("Design assumptions", "设计假设"), prompt: l("What must be true about the network, the load or the users for this to work?", "网络、负载或用户必须满足什么条件，这个设计才能成立？") },
  requirements: { label: l("Requirements and constraints", "需求与约束"), prompt: l("What must the system do, and within which limits (latency, cost, trust, scale)?", "系统必须做到什么？受哪些限制（时延、成本、信任、规模）？") },
  architecture: { label: l("Architecture notes", "架构说明"), prompt: l("Which components exist, and which messages do they exchange? Use the sketchpad for the picture.", "有哪些组件？它们交换哪些消息？可用画板绘制图示。") },
  math: { label: l("Mathematical reasoning", "数学推理"), prompt: l("Bounds, rates, probabilities… e.g. window = bandwidth × RTT", "界限、速率、概率……例如：窗口 = 带宽 × RTT") },
  alternatives: { label: l("Alternative approaches", "替代方案"), prompt: l("What else could solve this, and what would have to change for it to win?", "还有哪些方法可以解决？在什么条件下它会更好？") },
  tradeoffs: { label: l("Trade-off analysis", "权衡分析"), prompt: l("What do you gain, what do you pay, and who pays it?", "你得到什么？付出什么？由谁承担代价？") },
  failures: { label: l("Failure scenarios and counterexamples", "失效场景与反例"), prompt: l("Find an input, a timing or an adversary that breaks the design.", "找出能让设计失效的输入、时序或对手。") },
  revised: { label: l("Revised design", "修订后的设计"), prompt: l("What would you build now, knowing how the first version fails?", "知道第一版如何失效之后，你现在会怎么设计？") },
  followups: { label: l("Follow-up research questions", "后续研究问题"), prompt: l("What would you need to measure or read to be more certain?", "要更有把握，你还需要测量或阅读什么？") },
};

/** Sections offered for each kind of record. Labs and practice stay free-form to keep them light. */
export const MODULE_FIELDS: Record<SourceModule, FieldId[]> = {
  design: ["intuition", "assumptions", "requirements", "architecture", "math", "alternatives", "tradeoffs", "failures", "revised", "followups"],
  "open-question": ["intuition", "assumptions", "math", "alternatives", "failures", "followups"],
  research: ["assumptions", "math", "failures", "followups"],
  independent: ["intuition", "assumptions", "requirements", "architecture", "math", "alternatives", "tradeoffs", "failures", "revised", "followups"],
  simulation: [],
  math: [],
  security: [],
  practice: [],
};

/** Records whose workspace includes the sketchpad and named versions. */
export const HAS_DESIGN_TOOLS: Record<SourceModule, boolean> = {
  design: true,
  "open-question": true,
  independent: true,
  research: false,
  simulation: false,
  math: false,
  security: false,
  practice: false,
};

/** Names of automatic versions are stored as codes so they can be shown in either language. */
const AUTO_VERSION: Record<string, L> = {
  "auto:other-tab": l("Replaced by an edit in another tab", "被另一个标签页的修改替换前"),
  "auto:before-restore": l("Before restoring an earlier version", "恢复旧版本之前"),
  "auto:before-backup": l("Before restoring a backup", "恢复备份之前"),
  "auto:from-backup": l("Older copy from a backup", "备份中的较旧副本"),
  "auto:recovered": l("Recovered after the page closed", "页面关闭后找回的内容"),
};
export const versionName = (name: string): L | string => AUTO_VERSION[name] ?? name;
