"use client";
import Link from "next/link";
import { useT, l } from "@/lib/i18n";
import { useProgress } from "@/store/progress";
import { TOPICS } from "@/lib/content/curriculum";

const SECTIONS = [
  { href: "/learn", title: l("Learning Roadmap", "学习路线图"), body: l("A prerequisite graph across six modules, each lesson built from motivation to active recall.", "覆盖六个模块的先修关系图，每节课从动机到主动回忆。"), color: "var(--cyan)" },
  { href: "/playground", title: l("Network Playground", "网络实验场"), body: l("Build topologies, tune links, and step a deterministic packet simulator event by event.", "搭建拓扑、调节链路，逐事件运行确定性的数据包模拟器。"), color: "var(--teal)" },
  { href: "/journey", title: l("Packet Journey", "数据包旅程"), body: l("What actually happens when you open https://example.test — DNS, TCP, TLS, HTTP.", "当你打开 https://example.test 时到底发生了什么：DNS、TCP、TLS、HTTP。"), color: "var(--cyan)" },
  { href: "/protocols", title: l("Protocol Anatomy", "协议解剖"), body: l("Encapsulate a message into a real frame and inspect every header, checksum included.", "把一条消息封装成真实的帧，检查每个首部，包括校验和。"), color: "var(--violet)" },
  { href: "/math-lab", title: l("Mathematics of Networks", "网络中的数学"), body: l("Dijkstra, queueing, probability of loss and reliable transfer as live experiments.", "把 Dijkstra、排队论、丢包概率和可靠传输变成实时实验。"), color: "var(--amber)" },
  { href: "/security-lab", title: l("Adversarial Systems", "对抗性系统"), body: l("Normal behaviour → threat model → failure → defense → trade-off, in five fictional labs.", "正常行为 → 威胁模型 → 失效 → 防御 → 权衡，五个虚构实验。"), color: "var(--red)" },
  { href: "/practice", title: l("Reasoning Challenges", "推理挑战"), body: l("Predict first, then reveal. Mistakes go to a local error log for review.", "先预测，再揭晓。错题会记录在本地错题本中以便复习。"), color: "var(--teal)" },
  { href: "/advanced", title: l("Advanced Labs", "进阶实验室"), body: l("Open real .pcap files locally, then explore cryptography, metadata leakage, consensus and agent trust.", "在本地打开真实的 .pcap 文件，再探索密码学、元数据泄露、共识与智能体信任。"), color: "var(--amber)" },
  { href: "/research", title: l("Research Notebook", "研究笔记"), body: l("Hypotheses, variables and notes for three exploratory research tracks. Export as JSON or CSV.", "三个探索性研究方向的假设、变量与笔记，可导出为 JSON 或 CSV。"), color: "var(--violet)" },
];

export function HomeSections() {
  const { t } = useT();
  const topics = useProgress((s) => s.topics);
  const labs = useProgress((s) => s.labs);
  const mastered = Object.values(topics).filter((v) => v === "mastered").length;
  const learning = Object.values(topics).filter((v) => v === "learning").length;

  return (
    <section className="border-t border-line">
      <div className="mx-auto max-w-[1440px] px-5 py-16">
        <div className="mb-10 flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-faint">{t(l("Method", "方法"))}</p>
            <h2 className="mt-2 max-w-2xl text-2xl font-semibold tracking-tight md:text-3xl">
              {t(l("Understand systems by observing their behavior, manipulating their mechanisms, and investigating their failures.", "通过观察系统行为、操纵其机制、调查其失效来理解系统。"))}
            </h2>
          </div>
          <div className="flex gap-6 font-mono text-[12px] text-muted">
            <span>
              <span className="text-teal">{mastered}</span>/{TOPICS.length} {t(l("mastered", "已掌握"))}
            </span>
            <span>
              <span className="text-cyan">{learning}</span> {t(l("in progress", "学习中"))}
            </span>
            <span>
              <span className="text-violet">{Object.keys(labs).length}</span> {t(l("labs visited", "个实验已访问"))}
            </span>
          </div>
        </div>
        <div className="grid gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-2 lg:grid-cols-3">
          {SECTIONS.map((s) => (
            <Link key={s.href} href={s.href} className="group bg-bg p-5 transition-colors hover:bg-panel">
              <div className="mb-4 h-px w-8 transition-all group-hover:w-14" style={{ background: s.color }} />
              <h3 className="text-[15px] font-medium text-fg">{t(s.title)}</h3>
              <p className="mt-2 text-[13px] leading-relaxed text-muted">{t(s.body)}</p>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
