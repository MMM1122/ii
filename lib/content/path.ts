/**
 * A first guided tour through the site. Each stop is marked done from the
 * learner's saved local progress, so the path reflects what they actually did.
 */
import { l, type L } from "../i18n/plain";
import { missionKey } from "./missions";

export interface ProgressSnapshot {
  topics: Record<string, string>;
  labs: Record<string, number>;
  experiments: Record<string, boolean>;
  practice: Record<string, unknown>;
}

export interface PathStop {
  id: string;
  href: string;
  title: L;
  task: L;
  done: (p: ProgressSnapshot) => boolean;
}

export const DIJKSTRA_PREDICT_KEY = "math:dijkstra-predict";

export const GUIDED_PATH: PathStop[] = [
  {
    id: "journey",
    href: "/journey",
    title: l("Follow one page load", "跟随一次页面加载"),
    task: l("Step through DNS, TCP, TLS and HTTP for https://example.test.", "逐步查看 https://example.test 的 DNS、TCP、TLS 与 HTTP。"),
    done: (p) => !!p.labs.journey,
  },
  {
    id: "protocols",
    href: "/protocols",
    title: l("Open up a packet", "拆开一个数据包"),
    task: l("Wrap an HTTP message layer by layer and inspect every header.", "把 HTTP 消息逐层封装，并检查每个首部。"),
    done: (p) => !!p.labs.protocols,
  },
  {
    id: "playground",
    href: "/playground",
    title: l("Build and break a network", "搭建并破坏一个网络"),
    task: l("Complete the first two Playground missions: deliver packets, then force a detour.", "完成实验场的前两个任务：送达数据包，然后强制绕行。"),
    done: (p) => !!p.experiments[missionKey("first-delivery")] && !!p.experiments[missionKey("detour")],
  },
  {
    id: "dijkstra",
    href: "/math-lab?lab=routing",
    title: l("Route by hand", "手动计算路由"),
    task: l("Finish one run of the Dijkstra lab in Predict mode.", "在 Dijkstra 实验的预测模式中完成一次完整运行。"),
    done: (p) => !!p.experiments[DIJKSTRA_PREDICT_KEY],
  },
  {
    id: "congestion",
    href: "/math-lab?lab=congestion",
    title: l("Watch a queue overflow", "观察队列溢出"),
    task: l("Push arrivals past the service rate and watch delay and loss climb.", "让到达率超过服务率，观察时延与丢包上升。"),
    done: (p) => !!p.labs["math-congestion"],
  },
  {
    id: "confidentiality",
    href: "/security-lab?exp=confidentiality",
    title: l("See what an eavesdropper sees", "看看窃听者能看到什么"),
    task: l("Walk through all five phases of the Confidentiality experiment.", "走完机密性实验的全部五个阶段。"),
    done: (p) => !!p.experiments.confidentiality,
  },
  {
    id: "lessons",
    href: "/learn",
    title: l("Lock in the foundations", "打牢基础"),
    task: l("Mark three roadmap lessons as mastered after their active-recall check.", "在主动回忆检查后，把三节路线图课程标记为已掌握。"),
    done: (p) => Object.values(p.topics).filter((s) => s === "mastered").length >= 3,
  },
  {
    id: "practice",
    href: "/practice",
    title: l("Test your reasoning", "检验你的推理"),
    task: l("Answer ten practice questions. Mistakes go to your error log for review.", "回答十道练习题。错题会进入错题本以便复习。"),
    done: (p) => Object.keys(p.practice).length >= 10,
  },
];
