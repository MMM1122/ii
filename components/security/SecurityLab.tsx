"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useT, l, type L } from "@/lib/i18n";
import { PageHeader, Tabs } from "@/components/ui/primitives";
import { useVisitLab } from "@/components/simulation/hooks";
import { ActivityNotes } from "@/components/notebook/ActivityNotes";
import { LAB_ACTIVITY } from "@/lib/notebook/activities";
import { useProgress } from "@/store/progress";
import { ConfidentialityExp } from "./ConfidentialityExp";
import { AuthenticationExp } from "./AuthenticationExp";
import { FirewallExp } from "./FirewallExp";
import { AvailabilityExp } from "./AvailabilityExp";
import { AnomalyExp } from "./AnomalyExp";

type ExpId = "confidentiality" | "authentication" | "firewall" | "availability" | "anomaly";
const EXPS: { value: ExpId; label: L }[] = [
  { value: "confidentiality", label: l("1 · Confidentiality", "1 · 机密性") },
  { value: "authentication", label: l("2 · Authentication", "2 · 身份认证") },
  { value: "firewall", label: l("3 · Firewall", "3 · 防火墙") },
  { value: "availability", label: l("4 · Availability", "4 · 可用性") },
  { value: "anomaly", label: l("5 · Anomaly detection", "5 · 异常检测") },
];

export function SecurityLab() {
  const { t } = useT();
  const params = useSearchParams();
  const router = useRouter();
  const experiments = useProgress((s) => s.experiments);
  const q = params.get("exp") as ExpId | null;
  const exp: ExpId = q && EXPS.some((x) => x.value === q) ? q : "confidentiality";
  useVisitLab(`security-${exp}`);
  return (
    <div>
      <PageHeader
        eyebrow={l("Adversarial systems", "对抗性系统")}
        title={l("What happens when a system can no longer assume that its environment is trustworthy?", "当系统不能再假设其环境可信时，会发生什么？")}
        lead={l(
          "Each experiment walks through Normal behavior → Threat model → Failure → Defense → Trade-off. Everything runs locally on fictional networks and synthetic data; nothing is sent to any external target.",
          "每个实验都遵循：正常行为 → 威胁模型 → 失效 → 防御 → 权衡。一切都在本地的虚构网络和合成数据上运行；不会向任何外部目标发送任何内容。",
        )}
      />
      <div className="mx-auto max-w-[1440px] px-5">
        <Tabs
          tabs={EXPS.map((e) => ({ ...e, badge: experiments[e.value] ? <span className="h-1.5 w-1.5 rounded-full bg-teal" aria-label={t(l("completed", "已完成"))} /> : undefined }))}
          value={exp}
          onChange={(v) => router.replace(`/security-lab?exp=${v}`, { scroll: false })}
        />
        <div className="pb-6 pt-3">
          <ActivityNotes key={exp} activity={LAB_ACTIVITY[`security-${exp}`]} className="mb-3" />
          {exp === "confidentiality" && <ConfidentialityExp />}
          {exp === "authentication" && <AuthenticationExp />}
          {exp === "firewall" && <FirewallExp />}
          {exp === "availability" && <AvailabilityExp />}
          {exp === "anomaly" && <AnomalyExp />}
        </div>
      </div>
    </div>
  );
}
