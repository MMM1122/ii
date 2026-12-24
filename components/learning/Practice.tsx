"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CATEGORY_LABEL, QUESTIONS, type Category, type Question } from "@/lib/content/questions";
import { TOPIC_BY_ID } from "@/lib/content/curriculum";
import { useProgress } from "@/store/progress";
import { useT, l } from "@/lib/i18n";
import { ActivityNotes } from "@/components/notebook/ActivityNotes";
import { practiceActivity } from "@/lib/notebook/activities";
import { Button, PageHeader, Panel, SourceTag } from "@/components/ui/primitives";

type Filter = "all" | "unanswered" | "incorrect" | "predict";

function isCorrect(q: Question, answer: string) {
  if (q.kind === "mc") return Number(answer) === q.answer;
  const v = Number(answer.replace(",", "."));
  return Number.isFinite(v) && Math.abs(v - q.answer) <= q.tolerance + 1e-9;
}

function QuestionCard({ q, index }: { q: Question; index: number }) {
  const { t } = useT();
  const record = useProgress((s) => s.practice[q.id]);
  const recordAnswer = useProgress((s) => s.recordAnswer);
  const [answer, setAnswer] = useState("");
  const [submitted, setSubmitted] = useState<null | { answer: string; correct: boolean }>(null);

  const submit = () => {
    if (answer.trim() === "") return;
    const correct = isCorrect(q, answer);
    setSubmitted({ answer, correct });
    recordAnswer(q.id, answer, correct);
  };
  const topic = TOPIC_BY_ID[q.topic];
  const answerText = q.kind === "mc" ? t(q.options[q.answer]) : `${q.answer}${t(q.unit) ? ` ${t(q.unit)}` : ""}`;

  return (
    <article className="rounded-xl border border-line bg-panel">
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2.5 text-[11px]">
        <span className="font-mono text-faint">Q{String(index + 1).padStart(2, "0")}</span>
        <span className="rounded-full border border-line px-2 py-0.5 text-muted">{t(CATEGORY_LABEL[q.category])}</span>
        {q.predict && <span className="rounded-full border border-cyan/40 px-2 py-0.5 text-cyan">{t(l("Predict the simulation", "预测模拟结果"))}</span>}
        {record && !submitted && (
          <span className={`ml-auto font-mono ${record.correct ? "text-teal" : "text-red"}`}>
            {record.correct ? t(l("last attempt: correct", "上次：正确")) : t(l("last attempt: incorrect", "上次：错误"))} · {record.attempts}×
          </span>
        )}
      </div>
      <div className="p-4">
        <p className="text-[14.5px] leading-relaxed text-fg">{t(q.prompt)}</p>
        {!submitted ? (
          <form
            className="mt-3"
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
          >
            {q.kind === "mc" ? (
              <div className="space-y-1.5">
                {q.options.map((o, i) => (
                  <label key={i} className={`flex cursor-pointer items-start gap-2.5 rounded-md border px-3 py-2 text-[13px] transition-colors ${answer === String(i) ? "border-cyan bg-cyan/5 text-fg" : "border-line text-muted hover:border-line-strong"}`}>
                    <input type="radio" name={q.id} value={i} checked={answer === String(i)} onChange={() => setAnswer(String(i))} className="mt-0.5 accent-[var(--cyan)]" />
                    <span>{t(o)}</span>
                  </label>
                ))}
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <input
                  inputMode="decimal"
                  value={answer}
                  onChange={(e) => setAnswer(e.target.value)}
                  placeholder={t(l("Your prediction", "你的预测"))}
                  className="w-40 rounded-md border border-line bg-bg px-2.5 py-1.5 font-mono text-[13px] text-fg"
                />
                <span className="text-[12px] text-muted">{t(q.unit)}</span>
              </div>
            )}
            <Button type="submit" variant="primary" className="mt-3" disabled={answer.trim() === ""}>
              {t(l("Submit prediction", "提交预测"))}
            </Button>
          </form>
        ) : (
          <div className="mt-3 space-y-2.5">
            <div className={`rounded-md border px-3 py-2 text-[13px] ${submitted.correct ? "border-teal/50 bg-teal/5 text-teal" : "border-red/50 bg-red/5 text-red"}`}>
              {submitted.correct ? t(l("Correct.", "正确。")) : t(l("Not quite.", "不太对。"))}{" "}
              <span className="text-fg/90">
                {t(l("Correct answer", "正确答案"))}: <strong className="font-medium">{answerText}</strong>
              </span>
            </div>
            <div className="text-[13px] leading-relaxed text-fg/90">
              <span className="mr-1.5 text-[11px] font-medium uppercase tracking-wider text-cyan">{t(l("Explanation", "解析"))}</span>
              {t(q.explanation)}
            </div>
            {!submitted.correct && (
              <div className="text-[13px] leading-relaxed text-fg/90">
                <span className="mr-1.5 text-[11px] font-medium uppercase tracking-wider text-amber">{t(l("Underlying misconception", "潜在误解"))}</span>
                {t(q.misconception)}
              </div>
            )}
            <div className="flex flex-wrap gap-2 pt-1">
              {topic && (
                <Link href={`/learn?topic=${topic.id}`} className="rounded-md border border-line px-2.5 py-1 text-[12px] text-muted hover:border-cyan hover:text-fg">
                  {t(l("Related lesson", "相关课程"))}: {t(topic.title)} →
                </Link>
              )}
              <Link href={q.sim.href} className="rounded-md border border-line px-2.5 py-1 text-[12px] text-muted hover:border-cyan hover:text-fg">
                {t(l("Relevant simulation", "相关模拟"))}: {t(q.sim.label)} →
              </Link>
              <Button size="sm" variant="ghost" onClick={() => { setSubmitted(null); setAnswer(""); }}>
                {t(l("Try again", "再试一次"))}
              </Button>
            </div>
          </div>
        )}
        <ActivityNotes activity={practiceActivity(q)} className="mt-2" />
      </div>
    </article>
  );
}

export function Practice() {
  const { t, lang } = useT();
  const practice = useProgress((s) => s.practice);
  const errorLog = useProgress((s) => s.errorLog);
  const clearErrorLog = useProgress((s) => s.clearErrorLog);
  const [category, setCategory] = useState<Category | "all">("all");
  const [filter, setFilter] = useState<Filter>("all");
  // Lessons link here with ?topic=<id> to show only that topic's questions.
  const router = useRouter();
  const searchParams = useSearchParams();
  const topicParam = searchParams.get("topic");
  // Links from My Notebook show the one question a note belongs to.
  const onlyQuestion = QUESTIONS.find((q) => q.id === searchParams.get("q"))?.id ?? null;
  const topicFilter = topicParam && TOPIC_BY_ID[topicParam] ? topicParam : null;

  const list = useMemo(
    () =>
      QUESTIONS.map((q, i) => ({ q, i })).filter(({ q }) => {
        if (onlyQuestion) return q.id === onlyQuestion;
        if (topicFilter && q.topic !== topicFilter) return false;
        if (category !== "all" && q.category !== category) return false;
        if (filter === "unanswered") return !practice[q.id];
        if (filter === "incorrect") return practice[q.id] && !practice[q.id].correct;
        if (filter === "predict") return q.predict;
        return true;
      }),
    [category, filter, practice, topicFilter, onlyQuestion],
  );

  const answered = Object.keys(practice).length;
  const correct = Object.values(practice).filter((p) => p.correct).length;
  const weak = useMemo(() => {
    const counts = new Map<string, number>();
    for (const e of errorLog) {
      const q = QUESTIONS.find((x) => x.id === e.qid);
      if (q) counts.set(q.topic, (counts.get(q.topic) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
  }, [errorLog]);

  const filters: { value: Filter; label: ReturnType<typeof l> }[] = [
    { value: "all", label: l("All", "全部") },
    { value: "unanswered", label: l("Unanswered", "未作答") },
    { value: "incorrect", label: l("Review mistakes", "复习错题") },
    { value: "predict", label: l("Predict-the-simulation", "预测模拟") },
  ];

  return (
    <div>
      <PageHeader
        eyebrow={l("Knowledge & reasoning challenges", "知识与推理挑战")}
        title={l("Predict first. Then reveal.", "先预测，再揭晓。")}
        lead={l(
          `${QUESTIONS.length} original questions across seven kinds of reasoning. Answers appear only after you commit to a prediction; mistakes go to a local error log so you can review weak concepts.`,
          `${QUESTIONS.length} 道原创题目，涵盖七种推理类型。只有在你提交预测后才会显示答案；错题会记入本地错题本，方便复习薄弱概念。`,
        )}
      >
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <SourceTag kind="generated" />
          <span className="text-[12px] text-faint">{t(l("Original practice questions — not drawn from any course's exams, and not a statement about exam format.", "原创练习题——并非取自任何课程的考试，也不代表任何考试形式。"))}</span>
        </div>
      </PageHeader>
      <div className="mx-auto grid max-w-[1440px] gap-5 px-5 py-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <select value={category} onChange={(e) => setCategory(e.target.value as Category | "all")} className="h-8 rounded-md border border-line bg-panel px-2 text-[13px] text-fg" aria-label="Category">
              <option value="all">{t(l("All categories", "所有类别"))}</option>
              {(Object.keys(CATEGORY_LABEL) as Category[]).map((c) => (
                <option key={c} value={c}>
                  {t(CATEGORY_LABEL[c])} ({QUESTIONS.filter((q) => q.category === c).length})
                </option>
              ))}
            </select>
            <div className="flex flex-wrap gap-1">
              {filters.map((f) => (
                <button key={f.value} type="button" onClick={() => setFilter(f.value)} className={`rounded-full border px-3 py-1 text-[12px] ${filter === f.value ? "border-line-strong bg-panel-2 text-fg" : "border-line text-muted hover:text-fg"}`}>
                  {t(f.label)}
                </button>
              ))}
            </div>
            {topicFilter && (
              <button type="button" onClick={() => router.replace("/practice", { scroll: false })} className="inline-flex items-center gap-1.5 rounded-full border border-cyan/60 px-3 py-1 text-[12px] text-cyan hover:bg-cyan/10">
                {t(l("Topic", "主题"))}: {t(TOPIC_BY_ID[topicFilter].title)} <span aria-hidden="true">✕</span>
                <span className="sr-only">{t(l("(clear filter)", "（清除筛选）"))}</span>
              </button>
            )}
            {onlyQuestion && (
              <button type="button" onClick={() => router.replace("/practice", { scroll: false })} className="inline-flex items-center gap-1.5 rounded-full border border-cyan/60 px-3 py-1 text-[12px] text-cyan hover:bg-cyan/10">
                {t(l("One question", "单个题目"))} <span aria-hidden="true">✕</span>
                <span className="sr-only">{t(l("(show all questions)", "（显示全部题目）"))}</span>
              </button>
            )}
            <span className="ml-auto font-mono text-[12px] text-muted">{list.length} {t(l("shown", "道显示"))}</span>
          </div>
          <div className="space-y-4">
            {list.length === 0 && <p className="rounded-xl border border-line bg-panel p-6 text-[13px] text-muted">{t(l("Nothing here. Try another filter.", "这里没有题目。换个筛选条件试试。"))}</p>}
            {list.map(({ q, i }) => (
              <QuestionCard key={q.id} q={q} index={i} />
            ))}
          </div>
        </div>
        <div className="space-y-4 xl:sticky xl:top-20 xl:self-start">
          <Panel title={l("Your progress", "你的进度")}>
            <div className="flex items-end gap-6">
              <div>
                <div className="font-mono text-[26px] text-fg">{answered}<span className="text-[14px] text-faint">/{QUESTIONS.length}</span></div>
                <div className="text-[11px] uppercase tracking-wider text-faint">{t(l("attempted", "已尝试"))}</div>
              </div>
              <div>
                <div className="font-mono text-[26px] text-teal">{answered ? Math.round((correct / answered) * 100) : 0}%</div>
                <div className="text-[11px] uppercase tracking-wider text-faint">{t(l("latest attempts correct", "最近一次正确率"))}</div>
              </div>
            </div>
            <div className="mt-3 h-[3px] w-full bg-line">
              <div className="h-full bg-teal" style={{ width: `${(correct / QUESTIONS.length) * 100}%` }} />
            </div>
          </Panel>
          <Panel title={l("Weak concepts", "薄弱概念")} subtitle={l("From your error log", "来自你的错题本")}>
            {weak.length === 0 ? (
              <p className="text-[12.5px] text-muted">{t(l("No mistakes recorded yet.", "尚无错误记录。"))}</p>
            ) : (
              <ul className="space-y-1.5">
                {weak.map(([topicId, n]) => (
                  <li key={topicId} className="flex items-center justify-between text-[13px]">
                    <Link href={`/learn?topic=${topicId}`} className="text-muted hover:text-fg">{t(TOPIC_BY_ID[topicId]?.title ?? l(topicId, topicId))} →</Link>
                    <span className="font-mono text-[11.5px] text-red">{n}×</span>
                  </li>
                ))}
              </ul>
            )}
            {weak.length > 0 && (
              <Button size="sm" className="mt-3" onClick={() => setFilter("incorrect")}>
                {t(l("Review incorrect questions", "复习错题"))}
              </Button>
            )}
          </Panel>
          <Panel title={l("Error log", "错题本")} actions={errorLog.length > 0 ? <Button size="sm" variant="ghost" onClick={clearErrorLog}>{t(l("Clear", "清空"))}</Button> : undefined} bodyClassName="p-0">
            <ol className="scrollbar-thin max-h-[300px] overflow-y-auto px-4 py-2 text-[12px]">
              {errorLog.length === 0 && <li className="py-1 text-faint">{t(l("Empty. Incorrect answers will appear here.", "空。答错的题会出现在这里。"))}</li>}
              {errorLog.slice(0, 50).map((e, i) => {
                const q = QUESTIONS.find((x) => x.id === e.qid);
                if (!q) return null;
                const given = q.kind === "mc" ? t(q.options[Number(e.answer)] ?? l(e.answer, e.answer)) : e.answer;
                return (
                  <li key={`${e.qid}-${e.at}-${i}`} className="border-b border-line/60 py-1.5 last:border-0">
                    <div className="line-clamp-2 text-muted">{t(q.prompt)}</div>
                    <div className="mt-0.5 font-mono text-[11px] text-faint">
                      {t(l("you said", "你的答案"))}: <span className="text-red">{given}</span> · {new Date(e.at).toLocaleString(lang === "zh" ? "zh-CN" : "en-CA", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
                    </div>
                  </li>
                );
              })}
            </ol>
          </Panel>
        </div>
      </div>
    </div>
  );
}
