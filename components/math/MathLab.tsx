"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useT, l } from "@/lib/i18n";
import { PageHeader, Tabs } from "@/components/ui/primitives";
import { useVisitLab } from "@/components/simulation/hooks";
import { ActivityNotes } from "@/components/notebook/ActivityNotes";
import { LAB_ACTIVITY } from "@/lib/notebook/activities";
import { DijkstraLab } from "./DijkstraLab";
import { CongestionLab } from "./CongestionLab";
import { LossLab } from "./LossLab";
import { ReliabilityLab } from "./ReliabilityLab";
import { TcpCongestionLab } from "./TcpCongestionLab";

type LabId = "routing" | "congestion" | "loss" | "reliability" | "tcp-cc";
const LABS: { value: LabId; label: ReturnType<typeof l> }[] = [
  { value: "routing", label: l("A · Graph routing", "A · 图路由") },
  { value: "congestion", label: l("B · Congestion", "B · 拥塞") },
  { value: "loss", label: l("C · Packet loss", "C · 丢包") },
  { value: "reliability", label: l("D · TCP reliability", "D · TCP 可靠性") },
  { value: "tcp-cc", label: l("E · TCP congestion control", "E · TCP 拥塞控制") },
];

export function MathLab() {
  useT();
  const params = useSearchParams();
  const router = useRouter();
  const q = params.get("lab") as LabId | null;
  const lab: LabId = q && LABS.some((x) => x.value === q) ? q : "routing";
  useVisitLab(`math-${lab}`);
  return (
    <div>
      <PageHeader
        eyebrow={l("Mathematics of networks", "网络中的数学")}
        title={l("Algorithms you can touch", "可以亲手操作的算法")}
        lead={l(
          "Shortest paths, queues, probability and reliable transfer — each as an experiment with seeded randomness, so every run is reproducible.",
          "最短路径、队列、概率与可靠传输——每一个都是使用种子随机数的实验，因此每次运行都可复现。",
        )}
      />
      <div className="mx-auto max-w-[1440px] px-5">
        <Tabs tabs={LABS} value={lab} onChange={(v) => router.replace(`/math-lab?lab=${v}`, { scroll: false })} />
        <div className="pb-6 pt-3">
          <ActivityNotes key={lab} activity={LAB_ACTIVITY[`math-${lab}`]} className="mb-3" />
          {lab === "routing" && <DijkstraLab />}
          {lab === "congestion" && <CongestionLab />}
          {lab === "loss" && <LossLab />}
          {lab === "reliability" && <ReliabilityLab />}
          {lab === "tcp-cc" && <TcpCongestionLab />}
        </div>
      </div>
    </div>
  );
}
