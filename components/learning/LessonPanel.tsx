"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { MODULES, TOPIC_BY_ID, TOPICS, type Topic } from "@/lib/content/curriculum";
import { QUESTIONS } from "@/lib/content/questions";
import { TOPIC_REFERENCES } from "@/lib/content/references";
import { useProgress, type TopicStatus } from "@/store/progress";
import { useT, l, type L } from "@/lib/i18n";
import { Segmented, SourceTag, Button } from "@/components/ui/primitives";
import { ActivityNotes } from "@/components/notebook/ActivityNotes";
import { designActivity, recallActivity } from "@/lib/notebook/activities";
import { isUsed } from "@/lib/notebook/records";
import { useNotebook } from "@/store/notebook";

const GENERAL_MISCONCEPTION = /^(Assuming|Believing|Thinking|Treating|Equating|Confusing|Expecting|Relying|Mixing up|Judging|Lumping|Using)\b/;

type Mode = "understand" | "observe" | "predict" | "experiment" | "design";

const MODES: { value: Mode; label: L }[] = [
  { value: "understand", label: l("Understand", "理解") },
  { value: "observe", label: l("Observe", "观察") },
  { value: "predict", label: l("Predict", "预测") },
  { value: "experiment", label: l("Experiment", "实验") },
  { value: "design", label: l("Design", "设计") },
];

function Step({ n, title, children, tag }: { n: number; title: L; children: React.ReactNode; tag?: React.ReactNode }) {
  const { t } = useT();
  return (
    <div className="grid grid-cols-[28px_1fr] gap-x-3">
      <div className="flex flex-col items-center">
        <span className="flex h-6 w-6 items-center justify-center rounded-full border border-line-strong font-mono text-[11px] text-muted">{n}</span>
        <span className="mt-1 w-px flex-1 bg-line" />
      </div>
      <div className="pb-5">
        <div className="flex items-center gap-2">
          <h3 className="text-[12px] font-medium uppercase tracking-wider text-faint">{t(title)}</h3>
          {tag}
        </div>
        <div className="mt-1 text-[14px] leading-relaxed text-fg/90">{children}</div>
      </div>
    </div>
  );
}

export function LessonPanel({ topic, onClose, onSelect }: { topic: Topic; onClose: () => void; onSelect: (id: string) => void }) {
  const { t } = useT();
  const status = useProgress((s) => s.topics[topic.id] ?? "new");
  const setTopic = useProgress((s) => s.setTopic);
  // Links from My Notebook name the mode that holds the note.
  const wantedMode = useSearchParams().get("mode");
  const [mode, setMode] = useState<Mode>(MODES.find((m) => m.value === wantedMode)?.value ?? "understand");
  const [journalOpen, setJournalOpen] = useState(false);
  const design = designActivity(topic);
  const hasDesign = useNotebook((s) => {
    const r = s.records[design.id];
    return !!r && !r.deletedAt && isUsed(r);
  });
  const [prediction, setPrediction] = useState("");
  const [revealed, setRevealed] = useState(false);
  const mod = MODULES.find((m) => m.id === topic.module)!;
  const L = topic.lesson;
  const unlocks = TOPICS.filter((x) => x.prereqs.includes(topic.id));
  const topicQuestions = QUESTIONS.filter((q) => q.topic === topic.id);
  // Show only misconceptions that read on their own (general beliefs, not answer-specific slips).
  const misconceptions = topicQuestions
    .map((q) => q.misconception)
    .filter((m) => GENERAL_MISCONCEPTION.test(m.en) && !/the issue/i.test(m.en))
    .slice(0, 3);
  const refs = TOPIC_REFERENCES[topic.id] ?? [];

  // Opening a lesson marks it as "learning" the first time.
  useEffect(() => {
    if (status === "new") setTopic(topic.id, "learning");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [topic.id]);

  const statusOptions: { value: TopicStatus; label: L }[] = [
    { value: "new", label: l("Not started", "未开始") },
    { value: "learning", label: l("Learning", "学习中") },
    { value: "mastered", label: l("Mastered", "已掌握") },
  ];

  const recall = (
    <Step n={8} title={l("Active recall", "主动回忆")} tag={<SourceTag kind="generated" />}>
      <p>{t(L.recall.q)}</p>
      {!revealed ? (
        <form
          className="mt-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (prediction.trim()) setRevealed(true);
          }}
        >
          <textarea
            value={prediction}
            onChange={(e) => setPrediction(e.target.value)}
            rows={2}
            placeholder={t(l("Write your prediction first…", "先写下你的预测……"))}
            className="w-full rounded-md border border-line bg-bg px-2.5 py-2 text-[13px] text-fg placeholder:text-faint"
          />
          <Button type="submit" variant="primary" size="sm" disabled={!prediction.trim()} className="mt-2">
            {t(l("Submit prediction & reveal", "提交预测并揭晓"))}
          </Button>
        </form>
      ) : (
        <div className="mt-2 space-y-2">
          <div className="rounded-md border border-line bg-bg px-3 py-2 text-[13px] text-muted">
            <span className="text-faint">{t(l("Your prediction: ", "你的预测："))}</span>
            {prediction}
          </div>
          <div className="rounded-md border border-teal/40 bg-teal/5 px-3 py-2 text-[13px]">{t(L.recall.a)}</div>
          <div className="flex gap-2">
            <Button size="sm" onClick={() => setTopic(topic.id, "mastered")}>{t(l("I had it — mark mastered", "我答对了——标记为已掌握"))}</Button>
            <Button size="sm" variant="ghost" onClick={() => { setRevealed(false); setPrediction(""); }}>{t(l("Try again later", "稍后再试"))}</Button>
          </div>
        </div>
      )}
      <ActivityNotes activity={recallActivity(topic)} className="mt-1.5" />
    </Step>
  );

  const simLink = (
    <Link href={L.sim.href} className="mt-2 inline-flex items-center gap-1.5 rounded-md border border-cyan/50 px-3 py-1.5 text-[13px] text-cyan hover:bg-cyan/10">
      {t(l("Open", "打开"))} {t(L.sim.label)} →
    </Link>
  );

  return (
    <aside className="rounded-xl border border-line bg-panel xl:sticky xl:top-20 xl:max-h-[calc(100vh-6rem)] xl:overflow-y-auto scrollbar-thin">
      <div className="border-b border-line p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 font-mono text-[11px] text-faint">
              <span className="h-1.5 w-1.5 rounded-full" style={{ background: mod.color }} />
              {t(l("Module", "模块"))} {mod.index} · {t(mod.title)}
            </div>
            <h2 className="mt-1 text-[22px] font-semibold tracking-tight">{t(topic.title)}</h2>
            <div className="font-mono text-[12px] text-muted">{topic.term}</div>
          </div>
          <button type="button" onClick={onClose} className="rounded p-1 text-muted hover:text-fg" aria-label="Close lesson">
            ✕
          </button>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <Segmented size="sm" value={status} onChange={(v) => setTopic(topic.id, v)} options={statusOptions} ariaLabel="Progress" />
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => { setJournalOpen(true); setMode("design"); }} className="inline-flex items-center gap-1.5 rounded-md px-1.5 py-0.5 text-[12px] text-muted hover:text-fg">
              {t(l("My design", "我的设计"))}
              {hasDesign && <span className="h-1.5 w-1.5 rounded-full bg-cyan" role="img" aria-label={t(l("has notes", "已有笔记"))} />}
            </button>
            <SourceTag kind="derived" />
          </div>
        </div>
      </div>
      <div className="border-b border-line px-4 py-2.5">
        <Segmented value={mode} onChange={(m) => { setJournalOpen(false); setMode(m); }} options={MODES} ariaLabel="Learning mode" />
      </div>
      <div className="p-4">
        {mode === "understand" && (
          <>
            <Step n={1} title={l("Motivation — why was this invented?", "动机——为什么发明它？")}>{t(L.motivation)}</Step>
            <Step n={2} title={l("Prerequisites", "先修知识")}>
              {topic.prereqs.length === 0 ? (
                <span className="text-muted">{t(l("None — a good starting point.", "无——一个好的起点。"))}</span>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {topic.prereqs.map((p) => (
                    <button key={p} type="button" onClick={() => onSelect(p)} className="rounded-full border border-line px-2.5 py-0.5 text-[12px] text-muted hover:border-cyan hover:text-fg">
                      {t(TOPIC_BY_ID[p].title)}
                    </button>
                  ))}
                </div>
              )}
            </Step>
            <Step n={3} title={l("Mental model", "心智模型")}>{t(L.mentalModel)}</Step>
            <Step n={4} title={l("Mechanism", "机制")}>{t(L.mechanism)}</Step>
            <Step n={5} title={l("Simulation", "模拟")}>
              <p className="text-muted">{t(L.observe)}</p>
              {simLink}
            </Step>
            <Step n={6} title={l("Failure — when assumptions break", "失效——当假设被打破")}>{t(L.failure)}</Step>
            <Step n={7} title={l("Trade-off", "权衡")}>{t(L.tradeoff)}</Step>
            {recall}
          </>
        )}
        {mode === "observe" && (
          <>
            <Step n={3} title={l("Mental model", "心智模型")}>{t(L.mentalModel)}</Step>
            <Step n={5} title={l("What to watch", "观察要点")}>
              <p>{t(L.observe)}</p>
              {simLink}
            </Step>
          </>
        )}
        {mode === "predict" && recall}
        {mode === "experiment" && (
          <>
            <Step n={5} title={l("Run the simulation", "运行模拟")}>
              <p>{t(L.observe)}</p>
              {simLink}
            </Step>
            <Step n={6} title={l("Break an assumption", "打破一个假设")}>
              <p>{t(L.failure)}</p>
              <p className="mt-1 text-[13px] text-muted">{t(l("Change one variable at a time, keep the seed fixed, and record what changed.", "每次只改变一个变量，保持随机种子不变，并记录变化。"))}</p>
            </Step>
          </>
        )}
        {mode === "design" && (
          <>
            <Step n={7} title={l("Trade-off", "权衡")}>{t(L.tradeoff)}</Step>
            <Step n={8} title={l("Design challenge", "设计挑战")} tag={<SourceTag kind="open" />}>
              {t(L.design)}
            </Step>
            <ActivityNotes key={`design-${journalOpen}`} activity={design} variant="journal" defaultOpen={journalOpen} />
          </>
        )}
        {(mode === "understand" || mode === "predict") && topicQuestions.length > 0 && (
          <div className="mt-2 border-t border-line pt-3">
            {misconceptions.length > 0 && (
              <>
                <div className="mb-1.5 flex items-center gap-2">
                  <h3 className="text-[11px] font-normal uppercase tracking-wider text-faint">{t(l("Common misconceptions", "常见误解"))}</h3>
                  <SourceTag kind="derived" />
                </div>
                <ul className="space-y-1.5">
                  {misconceptions.map((m) => (
                    <li key={m.en} className="border-l-2 border-amber/50 pl-2.5 text-[13px] leading-relaxed text-muted">{t(m)}</li>
                  ))}
                </ul>
              </>
            )}
            <Link href={`/practice?topic=${topic.id}`} className="mt-2.5 inline-flex items-center gap-1.5 rounded-md border border-line px-3 py-1.5 text-[13px] text-fg hover:border-cyan hover:text-cyan">
              {t(l(`Practise this topic (${topicQuestions.length} question${topicQuestions.length === 1 ? "" : "s"})`, `练习本主题（${topicQuestions.length} 道题）`))} →
            </Link>
          </div>
        )}
        {mode === "understand" && refs.length > 0 && (
          <div className="mt-3 border-t border-line pt-3">
            <div className="mb-1.5 flex items-center gap-2">
              <h3 className="text-[11px] font-normal uppercase tracking-wider text-faint">{t(l("Primary standards", "原始标准"))}</h3>
              <SourceTag kind="verified" />
            </div>
            <ul className="space-y-2">
              {refs.map((r) => (
                <li key={r.href} className="text-[13px] leading-snug">
                  <a href={r.href} target="_blank" rel="noopener noreferrer" className="text-fg underline decoration-line-strong underline-offset-2 hover:text-cyan hover:decoration-cyan">{r.label}</a>
                  <span className="block text-[12px] text-muted">{t(r.note)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {unlocks.length > 0 && (
          <div className="mt-3 border-t border-line pt-3">
            <div className="mb-1.5 text-[11px] uppercase tracking-wider text-faint">{t(l("This unlocks", "解锁后续"))}</div>
            <div className="flex flex-wrap gap-1.5">
              {unlocks.map((u) => (
                <button key={u.id} type="button" onClick={() => onSelect(u.id)} className="rounded-full border border-line px-2.5 py-0.5 text-[12px] text-muted hover:border-cyan hover:text-fg">
                  {t(u.title)} →
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
