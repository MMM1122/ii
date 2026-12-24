/**
 * Every learning activity that can carry a note, with its stable record id.
 * Ids are part of saved data: changing one would orphan the notes attached to it.
 */
import { TOPICS, TOPIC_BY_ID, type Topic } from "../content/curriculum";
import type { Question } from "../content/questions";
import { TRACKS, type ResearchQuestion, type Track } from "../content/research";
import { l, type L } from "../i18n/plain";
import type { Activity, SimRun, SourceModule } from "./types";

export const designActivity = (tp: Topic): Activity => ({ id: `design:${tp.id}`, module: "design", topicId: tp.id, topic: tp.title, question: tp.lesson.design, href: `/learn?topic=${tp.id}&mode=design` });
export const recallActivity = (tp: Topic): Activity => ({ id: `recall:${tp.id}`, module: "practice", topicId: tp.id, topic: tp.title, question: tp.lesson.recall.q, href: `/learn?topic=${tp.id}&mode=predict` });
export const researchActivity = (tr: Track, q: ResearchQuestion): Activity => ({ id: `open:${tr.id}.${q.id}`, module: "open-question", topicId: null, topic: tr.title, question: q.question, href: `/research?track=${tr.id}` });
export const practiceActivity = (q: Question): Activity => ({ id: `practice:${q.id}`, module: "practice", topicId: q.topic, topic: TOPIC_BY_ID[q.topic]?.title ?? l(q.topic, q.topic), question: q.prompt, href: `/practice?q=${encodeURIComponent(q.id)}` });

const lab = (key: string, module: SourceModule, topic: L, question: L, href: string): Activity => ({ id: `lab:${key}`, module, topicId: null, topic, question, href });

const LAB_LIST = [
  lab("playground", "simulation", l("Network Playground", "网络实验场"), l("What did your network do, and which change explains it?", "你的网络表现如何？哪个改动可以解释它？"), "/playground"),
  lab("journey", "simulation", l("Packet Journey", "数据包旅程"), l("What happens when you open a website?", "打开一个网站时会发生什么？"), "/journey"),
  lab("protocols", "simulation", l("Protocol Anatomy", "协议解剖"), l("What does each layer add to a message, and who reads it?", "每一层给消息添加了什么？由谁读取？"), "/protocols"),
  lab("math-routing", "math", l("Graph routing", "图路由"), l("Why does Dijkstra settle nodes in this order, and what changes when an edge does?", "Dijkstra 为什么按这个顺序确定节点？边改变时会发生什么？"), "/math-lab?lab=routing"),
  lab("math-congestion", "math", l("Network congestion", "网络拥塞"), l("How do arrival rate, service rate and buffer size shape delay and loss?", "到达速率、服务速率和缓冲区大小如何影响时延与丢包？"), "/math-lab?lab=congestion"),
  lab("math-loss", "math", l("Packet loss probability", "丢包概率"), l("How close is the observed loss to the expected loss, and why?", "观测丢包与期望丢包有多接近？为什么？"), "/math-lab?lab=loss"),
  lab("math-reliability", "math", l("TCP reliability", "TCP 可靠性"), l("How do sequence numbers, ACKs and timers turn a lossy channel into a reliable one?", "序列号、确认和定时器如何把有损信道变得可靠？"), "/math-lab?lab=reliability"),
  lab("math-tcp-cc", "math", l("TCP congestion control", "TCP 拥塞控制"), l("How do flows find a fair share of a link nobody measures for them?", "没有人替它们测量链路时，各条流如何找到公平的份额？"), "/math-lab?lab=tcp-cc"),
  lab("security-confidentiality", "security", l("Confidentiality", "机密性"), l("What can a passive observer on the network path learn from your traffic?", "网络路径上的被动观察者能从你的流量中得知什么？"), "/security-lab?exp=confidentiality"),
  lab("security-authentication", "security", l("Authentication and trust", "身份认证与信任"), l("Encryption hides what you say. How do you know who you are saying it to?", "加密隐藏了你说的内容。你怎么知道你在对谁说？"), "/security-lab?exp=authentication"),
  lab("security-firewall", "security", l("Firewall laboratory", "防火墙实验室"), l("Which connections should cross the boundary between an outside network and an internal one?", "哪些连接应该被允许穿越外部网络与内部网络之间的边界？"), "/security-lab?exp=firewall"),
  lab("security-availability", "security", l("Availability and resource exhaustion", "可用性与资源耗尽"), l("What happens when demand for a finite resource exceeds its capacity — and how do you protect it without hurting legitimate users?", "当对有限资源的需求超过其容量时会发生什么？如何在不伤害合法用户的情况下保护它？"), "/security-lab?exp=availability"),
  lab("security-anomaly", "security", l("Anomaly detection", "异常检测"), l("Can a simple threshold separate malicious traffic from unusual-but-harmless traffic?", "一个简单的阈值能把恶意流量和异常但无害的流量区分开吗？"), "/security-lab?exp=anomaly"),
  lab("advanced-capture", "simulation", l("Packet capture viewer", "抓包查看器"), l("What does a real capture reveal about who is talking and how?", "真实的抓包揭示了谁在通信、如何通信？"), "/advanced?lab=capture"),
  lab("advanced-crypto", "simulation", l("Cryptography", "密码学"), l("Which property does each building block give you, and which does it not?", "每种密码学构件提供什么性质？不提供什么性质？"), "/advanced?lab=crypto"),
  lab("advanced-privacy", "simulation", l("Metadata leakage", "元数据泄露"), l("How much can an observer infer from sizes alone, and what does hiding them cost?", "观察者仅凭大小能推断多少？隐藏它们要付出什么代价？"), "/advanced?lab=privacy"),
  lab("advanced-distributed", "simulation", l("Distributed consensus", "分布式共识"), l("How do servers agree on one history when messages are lost and leaders fail?", "当消息丢失、领导者失效时，服务器如何就同一历史达成一致？"), "/advanced?lab=distributed"),
  lab("advanced-agent", "simulation", l("AI agent security", "AI 智能体安全"), l("Which defences hold when some of what an agent reads is hostile?", "当智能体读到的部分内容怀有恶意时，哪些防御依然有效？"), "/advanced?lab=agent"),
];
export const LAB_ACTIVITY: Record<string, Activity> = Object.fromEntries(LAB_LIST.map((a) => [a.id.slice(4), a]));

/** Which lab produced a saved result. */
const RUN_LAB: Record<string, string> = {
  "congestion-lab": "math-congestion",
  "loss-lab": "math-loss",
  "reliability-lab": "math-reliability",
  "tcp-cc-lab": "math-tcp-cc",
  "routing-lab": "math-routing",
  "firewall-lab": "security-firewall",
  "availability-lab": "security-availability",
  "anomaly-lab": "security-anomaly",
  "privacy-lab": "advanced-privacy",
  "agent-lab": "advanced-agent",
  "raft-lab": "advanced-distributed",
  playground: "playground",
};
export function runActivity(run: SimRun): Activity {
  const from = LAB_ACTIVITY[RUN_LAB[run.source] ?? ""];
  return { id: `run:${run.id}`, module: "simulation", topicId: null, topic: from?.topic ?? l(run.source, run.source), question: l(`Saved run: ${run.label}`, `保存的运行：${run.label}`), href: from?.href ?? "/research" };
}

/** Text and results that already live on the Research page, shown in My Notebook without copying them. */
export interface DerivedItem {
  activity: Activity;
  createdAt: number;
  updatedAt: number;
  title: string;
  text: string;
  run: SimRun | null;
}
export interface ResearchSource {
  hypotheses: Record<string, string>;
  entries: { id: string; track: string; title: string; body: string; createdAt: number; updatedAt: number }[];
  results: SimRun[];
}
export function deriveItems(research: ResearchSource): DerivedItem[] {
  const items: DerivedItem[] = [];
  for (const tr of TRACKS) {
    for (const q of tr.questions) {
      const h = research.hypotheses[`${tr.id}.${q.id}`];
      // The suggested hypothesis is the site's text, not the learner's.
      if (h === undefined || !h.trim() || h === q.hypothesis.en || h === q.hypothesis.zh) continue;
      items.push({ activity: researchActivity(tr, q), createdAt: 0, updatedAt: 0, title: "", text: h, run: null });
    }
  }
  for (const e of research.entries) {
    const tr = TRACKS.find((x) => x.id === e.track);
    items.push({
      activity: { id: `research:${e.id}`, module: "research", topicId: null, topic: tr?.title ?? l(e.track, e.track), question: l(e.title, e.title), href: `/research?track=${e.track}` },
      createdAt: e.createdAt, updatedAt: e.updatedAt, title: e.title, text: e.body, run: null,
    });
  }
  for (const r of research.results) items.push({ activity: runActivity(r), createdAt: r.at, updatedAt: r.at, title: "", text: "", run: r });
  return items;
}

/** Lessons can be linked to even before they have a note. */
export const topicLinkId = (id: string) => `topic:${id}`;
export function topicFromLink(to: string): Topic | null {
  return to.startsWith("topic:") ? (TOPIC_BY_ID[to.slice(6)] ?? null) : null;
}
export const LINKABLE_TOPICS = TOPICS;

/** Link to an activity that also opens its note there. */
export function noteHref(a: Pick<Activity, "id" | "href">): string {
  if (a.href.startsWith("/notebook")) return `/notebook?note=${encodeURIComponent(a.id)}`;
  return `${a.href}${a.href.includes("?") ? "&" : "?"}notes=${encodeURIComponent(a.id)}`;
}
