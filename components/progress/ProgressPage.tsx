"use client";
import Link from "next/link";
import { useRef, useState } from "react";
import { MODULES, TOPICS } from "@/lib/content/curriculum";
import { MISSIONS, missionKey } from "@/lib/content/missions";
import { GUIDED_PATH } from "@/lib/content/path";
import { QUESTIONS } from "@/lib/content/questions";
import { parseBackup } from "@/lib/progress/backup";
import { RESTORE_ERRORS } from "@/components/notebook/BackupPanel";
import { downloadBackup } from "@/components/notebook/exportNotes";
import { isUsed } from "@/lib/notebook/records";
import { useNotebook } from "@/store/notebook";
import { useProgress } from "@/store/progress";
import { useResearch } from "@/store/research";
import { useT, l, type L } from "@/lib/i18n";
import { Button, Note, PageHeader, Panel, Stat } from "@/components/ui/primitives";

const LABS: { id: string; href: string; label: L }[] = [
  { id: "journey", href: "/journey", label: l("Packet Journey", "数据包旅程") },
  { id: "protocols", href: "/protocols", label: l("Protocol Anatomy", "协议解剖") },
  { id: "playground", href: "/playground", label: l("Network Playground", "网络实验场") },
  { id: "math-routing", href: "/math-lab?lab=routing", label: l("Dijkstra routing", "Dijkstra 路由") },
  { id: "math-congestion", href: "/math-lab?lab=congestion", label: l("Congestion", "拥塞") },
  { id: "math-loss", href: "/math-lab?lab=loss", label: l("Packet loss", "丢包") },
  { id: "math-reliability", href: "/math-lab?lab=reliability", label: l("TCP reliability", "TCP 可靠性") },
  { id: "math-tcp-cc", href: "/math-lab?lab=tcp-cc", label: l("TCP congestion control", "TCP 拥塞控制") },
  { id: "advanced-capture", href: "/advanced?lab=capture", label: l("Capture viewer", "抓包查看器") },
  { id: "advanced-crypto", href: "/advanced?lab=crypto", label: l("Cryptography", "密码学") },
  { id: "advanced-privacy", href: "/advanced?lab=privacy", label: l("Metadata leakage", "元数据泄露") },
  { id: "advanced-distributed", href: "/advanced?lab=distributed", label: l("Distributed consensus", "分布式共识") },
  { id: "advanced-agent", href: "/advanced?lab=agent", label: l("AI agent security", "AI 智能体安全") },
  { id: "research", href: "/research", label: l("Research Notebook", "研究笔记") },
];

const EXPERIMENTS: { id: string; label: L }[] = [
  { id: "confidentiality", label: l("Confidentiality", "机密性") },
  { id: "authentication", label: l("Authentication", "身份认证") },
  { id: "firewall", label: l("Firewall", "防火墙") },
  { id: "availability", label: l("Availability", "可用性") },
  { id: "anomaly", label: l("Anomaly detection", "异常检测") },
];

function Check({ done, children }: { done: boolean; children: React.ReactNode }) {
  return (
    <li className="flex items-center gap-2 text-[13px]">
      <span aria-hidden="true" className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border text-[9px] ${done ? "border-teal bg-teal/10 text-teal" : "border-line-strong"}`}>{done ? "✓" : ""}</span>
      <span className={done ? "text-fg" : "text-muted"}>{children}</span>
    </li>
  );
}

export function ProgressPage() {
  const { t } = useT();
  const topics = useProgress((s) => s.topics);
  const labs = useProgress((s) => s.labs);
  const experiments = useProgress((s) => s.experiments);
  const practice = useProgress((s) => s.practice);
  const errorLog = useProgress((s) => s.errorLog);
  const resetProgress = useProgress((s) => s.resetAll);
  const notebookEntries = useResearch((s) => s.entries.length);
  const savedResults = useResearch((s) => s.results.length);
  const noteCount = useNotebook((s) => Object.values(s.records).filter((r) => !r.deletedAt && isUsed(r)).length);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const mastered = TOPICS.filter((tp) => topics[tp.id] === "mastered").length;
  const answered = Object.keys(practice).length;
  const correct = Object.values(practice).filter((p) => p.correct).length;
  const missionsDone = MISSIONS.filter((m) => experiments[missionKey(m.id)]).length;
  const pathDone = GUIDED_PATH.filter((s) => s.done({ topics, labs, experiments, practice })).length;

  const exportBackup = async () => {
    const { notes } = await downloadBackup(false);
    if (!notes) setMessage({ ok: false, text: t(l("Backup downloaded, but My Notebook could not be read, so its notes are not in the file.", "备份已下载，但无法读取“我的笔记本”，文件中不包含其中的笔记。")) });
    else setMessage({ ok: true, text: t(l("Backup downloaded. Keep the file to restore your progress later or on another browser.", "备份已下载。保留该文件，以后或在其他浏览器中可以恢复进度。")) });
  };

  const importBackup = async (file: File) => {
    const result = parseBackup(await file.text());
    if (!result.ok) {
      const known = RESTORE_ERRORS[result.error];
      setMessage({ ok: false, text: known ? t(known) : t(l(`The backup has an unreadable section (${result.error.replace("bad-entry:", "")}).`, `备份中有无法读取的部分（${result.error.replace("bad-entry:", "")}）。`)) });
      return;
    }
    if (result.notebook) {
      try {
        await useNotebook.getState().restoreBackup(result.notebook);
      } catch {
        setMessage({ ok: false, text: t(l("The notes in this backup could not be saved, so nothing was restored.", "无法保存该备份中的笔记，未恢复任何内容。")) });
        return;
      }
    }
    for (const [key, value] of result.entries) window.localStorage.setItem(key, value);
    // Reload so every store rehydrates from the restored data.
    window.location.reload();
  };

  return (
    <div>
      <PageHeader
        eyebrow={l("Your progress", "你的进度")}
        title={l("What you have explored", "你已经探索过的内容")}
        lead={l("Everything here is stored only in this browser. Nothing is sent to a server, so download a backup if you want to keep it or move it to another device.", "这里的一切只保存在本浏览器中，不会发送到任何服务器。如果想保留进度或迁移到其他设备，请下载备份。")}
      />
      <div className="mx-auto grid max-w-[1440px] gap-5 px-5 py-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-5">
          <Panel>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
              <Stat label={l("Guided path", "引导路径")} value={`${pathDone}/${GUIDED_PATH.length}`} tone="teal" />
              <Stat label={l("Lessons mastered", "已掌握课程")} value={`${mastered}/${TOPICS.length}`} />
              <Stat label={l("Missions", "任务")} value={`${missionsDone}/${MISSIONS.length}`} />
              <Stat label={l("Experiments", "安全实验")} value={`${EXPERIMENTS.filter((e) => experiments[e.id]).length}/${EXPERIMENTS.length}`} />
              <Stat label={l("Questions answered", "已答题目")} value={`${answered}/${QUESTIONS.length}`} />
              <Stat label={l("Accuracy", "正确率")} value={answered ? `${Math.round((correct / answered) * 100)}%` : "–"} hint={l("latest attempt per question", "按每题最近一次作答")} />
            </div>
          </Panel>

          <Panel title={l("Roadmap by module", "按模块查看路线图")}>
            <ul className="space-y-3">
              {MODULES.map((m) => {
                const list = TOPICS.filter((tp) => tp.module === m.id);
                const done = list.filter((tp) => topics[tp.id] === "mastered").length;
                const learning = list.filter((tp) => topics[tp.id] === "learning").length;
                return (
                  <li key={m.id}>
                    <div className="flex items-baseline justify-between gap-2 text-[13px]">
                      <Link href={`/learn?topic=${list[0]?.id ?? ""}`} className="text-fg hover:text-cyan">{m.index}. {t(m.title)}</Link>
                      <span className="font-mono text-[12px] text-muted">{done}/{list.length} {t(l("mastered", "已掌握"))}{learning ? ` · ${learning} ${t(l("learning", "学习中"))}` : ""}</span>
                    </div>
                    <div className="mt-1.5 flex h-1.5 overflow-hidden rounded-full bg-panel-2" aria-hidden="true">
                      <div className="h-full" style={{ width: `${(done / list.length) * 100}%`, background: m.color }} />
                      <div className="h-full opacity-35" style={{ width: `${(learning / list.length) * 100}%`, background: m.color }} />
                    </div>
                  </li>
                );
              })}
            </ul>
          </Panel>

          <div className="grid gap-5 md:grid-cols-2">
            <Panel title={l("Labs visited", "已访问的实验")}>
              <ul className="space-y-1.5">
                {LABS.map((lab) => (
                  <Check key={lab.id} done={!!labs[lab.id]}>
                    <Link href={lab.href} className="hover:text-cyan">{t(lab.label)}</Link>
                  </Check>
                ))}
              </ul>
            </Panel>
            <div className="space-y-5">
              <Panel title={l("Playground missions", "实验场任务")}>
                <ul className="space-y-1.5">
                  {MISSIONS.map((m) => (
                    <Check key={m.id} done={!!experiments[missionKey(m.id)]}>{t(m.title)}</Check>
                  ))}
                </ul>
              </Panel>
              <Panel title={l("Security experiments", "安全实验")} subtitle={l("Completed when you have seen all five phases.", "看完全部五个阶段即视为完成。")}>
                <ul className="space-y-1.5">
                  {EXPERIMENTS.map((e) => (
                    <Check key={e.id} done={!!experiments[e.id]}>
                      <Link href={`/security-lab?exp=${e.id}`} className="hover:text-cyan">{t(e.label)}</Link>
                    </Check>
                  ))}
                </ul>
              </Panel>
            </div>
          </div>
        </div>

        <div className="space-y-5 lg:sticky lg:top-20 lg:self-start">
          <Panel title={l("Backup and restore", "备份与恢复")}>
            <p className="text-[13px] leading-relaxed text-muted">
              {t(l(`The backup includes lesson progress, answers and the error log (${errorLog.length} entries), your research page (${notebookEntries} entries, ${savedResults} saved results), My Notebook (${noteCount} notes, with their history and images), your Playground network and settings.`, `备份包括课程进度、作答记录与错题本（${errorLog.length} 条）、研究页面（${notebookEntries} 条笔记，${savedResults} 条保存的结果）、“我的笔记本”（${noteCount} 条笔记及其历史与图片）、实验场网络和设置。`))}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button variant="primary" onClick={() => void exportBackup()}>{t(l("Download backup", "下载备份"))}</Button>
              <Button onClick={() => fileRef.current?.click()}>{t(l("Restore from file…", "从文件恢复…"))}</Button>
              <input
                ref={fileRef}
                type="file"
                accept="application/json,.json"
                className="sr-only"
                tabIndex={-1}
                aria-label={t(l("Backup file", "备份文件"))}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void importBackup(f);
                  e.target.value = "";
                }}
              />
            </div>
            {message && (
              <p aria-live="polite" className={`mt-3 border-l-2 pl-2.5 text-[12.5px] leading-relaxed ${message.ok ? "border-teal/60 text-teal" : "border-red/60 text-red"}`}>{message.text}</p>
            )}
            <p className="mt-3 text-[11.5px] text-faint">{t(l("Restoring replaces your progress, research page and settings with the file's contents. Notes in My Notebook are merged, never replaced.", "恢复会用文件内容替换你的进度、研究页面和设置。“我的笔记本”中的笔记只会合并，不会被替换。"))}</p>
          </Panel>
          <Panel title={l("Start over", "重新开始")}>
            <p className="text-[13px] leading-relaxed text-muted">{t(l("Clears lessons, lab visits, missions, experiments, answers and the error log. Your notes, research page and Playground network are kept.", "清除课程、实验访问记录、任务、安全实验、作答记录和错题本。你的笔记、研究页面和实验场网络会保留。"))}</p>
            {confirmReset ? (
              <div className="mt-3 flex flex-wrap gap-2">
                <Button variant="danger" onClick={() => { resetProgress(); setConfirmReset(false); setMessage({ ok: true, text: t(l("Progress cleared.", "进度已清除。")) }); }}>{t(l("Yes, clear my progress", "是的，清除进度"))}</Button>
                <Button onClick={() => setConfirmReset(false)}>{t(l("Cancel", "取消"))}</Button>
              </div>
            ) : (
              <Button className="mt-3" onClick={() => setConfirmReset(true)}>{t(l("Clear progress…", "清除进度…"))}</Button>
            )}
          </Panel>
          <Note tone="cyan">{t(l("Download a backup before clearing if you might want this progress back.", "如果之后可能还想要这些进度，请在清除前先下载备份。"))}</Note>
        </div>
      </div>
    </div>
  );
}
