"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useT, l, type L } from "@/lib/i18n";
import { PageHeader, Tabs } from "@/components/ui/primitives";
import { useVisitLab } from "@/components/simulation/hooks";
import { ActivityNotes } from "@/components/notebook/ActivityNotes";
import { LAB_ACTIVITY } from "@/lib/notebook/activities";
import { CaptureViewer } from "./CaptureViewer";
import { CryptoLab } from "./CryptoLab";
import { PrivacyLab } from "./PrivacyLab";
import { DistributedLab } from "./DistributedLab";
import { AgentLab } from "./AgentLab";

type LabId = "capture" | "crypto" | "privacy" | "distributed" | "agent";
const LABS: { value: LabId; label: L }[] = [
  { value: "capture", label: l("Packet capture viewer", "抓包查看器") },
  { value: "crypto", label: l("Cryptography", "密码学") },
  { value: "privacy", label: l("Metadata leakage", "元数据泄露") },
  { value: "distributed", label: l("Distributed consensus", "分布式共识") },
  { value: "agent", label: l("AI agent security", "AI 智能体安全") },
];

export function AdvancedLabs() {
  useT();
  const params = useSearchParams();
  const router = useRouter();
  const q = params.get("lab") as LabId | null;
  const lab: LabId = q && LABS.some((x) => x.value === q) ? q : "capture";
  useVisitLab(`advanced-${lab}`);
  return (
    <div>
      <PageHeader
        eyebrow={l("Advanced labs", "进阶实验室")}
        title={l("Beyond the foundations", "超越基础")}
        lead={l(
          "Real capture files, cryptographic building blocks, metadata leakage, distributed agreement and agent trust boundaries. Everything still runs locally in your browser.",
          "真实的抓包文件、密码学基本构件、元数据泄露、分布式一致性与智能体信任边界。所有内容仍然只在你的浏览器本地运行。",
        )}
      />
      <div className="mx-auto max-w-[1440px] px-5">
        <Tabs tabs={LABS} value={lab} onChange={(v) => router.replace(`/advanced?lab=${v}`, { scroll: false })} />
        <div className="pb-6 pt-3">
          <ActivityNotes key={lab} activity={LAB_ACTIVITY[`advanced-${lab}`]} className="mb-3" />
          {lab === "capture" && <CaptureViewer />}
          {lab === "crypto" && <CryptoLab />}
          {lab === "privacy" && <PrivacyLab />}
          {lab === "distributed" && <DistributedLab />}
          {lab === "agent" && <AgentLab />}
        </div>
      </div>
    </div>
  );
}
