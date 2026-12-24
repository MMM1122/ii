"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { TRACKS, TRACK_BY_ID, type Track } from "@/lib/content/research";
import { RESOURCE_BY_ID } from "@/lib/content/resources";
import { download, resultsToCsv, toJson } from "@/lib/research/export";
import { useResearch, type NotebookEntry } from "@/store/research";
import { useT, l } from "@/lib/i18n";
import { Button, Note, PageHeader, Panel, SourceTag, Tabs } from "@/components/ui/primitives";
import { useVisitLab } from "@/components/simulation/visit";
import { ActivityNotes } from "@/components/notebook/ActivityNotes";
import { researchActivity } from "@/lib/notebook/activities";

const ACCENT: Record<Track["color"], string> = {
  cyan: "text-cyan border-cyan/40",
  violet: "text-violet border-violet/40",
  amber: "text-amber border-amber/40",
};

const SOURCE_LABEL: Record<string, ReturnType<typeof l>> = {
  "congestion-lab": l("Congestion Lab", "拥塞实验"),
  "loss-lab": l("Packet Loss Lab", "丢包实验"),
  "reliability-lab": l("TCP Reliability Lab", "TCP 可靠性实验"),
  "tcp-cc-lab": l("TCP Congestion Control Lab", "TCP 拥塞控制实验"),
  "firewall-lab": l("Firewall Lab", "防火墙实验"),
  "availability-lab": l("Availability Lab", "可用性实验"),
  "anomaly-lab": l("Anomaly Detection Lab", "异常检测实验"),
  "privacy-lab": l("Metadata Leakage Lab", "元数据泄露实验"),
  "agent-lab": l("AI Agent Security Lab", "AI 智能体安全实验"),
};

function EntryCount({ n }: { n: number }) {
  if (!n) return null;
  return <span className="rounded-full border border-line px-1.5 font-mono text-[10.5px] text-muted">{n}</span>;
}

function Hypothesis({ track, q }: { track: Track; q: Track["questions"][number] }) {
  const { t } = useT();
  const key = `${track.id}.${q.id}`;
  const stored = useResearch((s) => s.hypotheses[key]);
  const setHypothesis = useResearch((s) => s.setHypothesis);
  const value = stored ?? t(q.hypothesis);
  return (
    <div className="rounded-lg border border-line bg-bg/40 p-3">
      <div className="flex items-start justify-between gap-2">
        <p className="text-[13.5px] font-medium leading-snug text-fg">{t(q.question)}</p>
        <SourceTag kind="open" />
      </div>
      <label htmlFor={`hyp-${key}`} className="mt-2 block text-[11px] uppercase tracking-wider text-faint">{t(l("Working hypothesis (editable)", "工作假设（可编辑）"))}</label>
      <textarea
        id={`hyp-${key}`}
        value={value}
        onChange={(e) => setHypothesis(key, e.target.value)}
        rows={2}
        className="mt-1 w-full resize-y rounded-md border border-line bg-bg px-2.5 py-1.5 text-[13px] leading-relaxed text-fg outline-none focus:border-cyan/60"
      />
      {stored !== undefined && (
        <button type="button" onClick={() => setHypothesis(key, t(q.hypothesis))} className="mt-1 text-[11px] text-muted hover:text-fg">
          {t(l("Restore suggested hypothesis", "恢复建议的假设"))}
        </button>
      )}
      <ActivityNotes activity={researchActivity(track, q)} className="mt-1.5" />
    </div>
  );
}

function EntryItem({ entry }: { entry: NotebookEntry }) {
  const { t, lang } = useT();
  const updateEntry = useResearch((s) => s.updateEntry);
  const deleteEntry = useResearch((s) => s.deleteEntry);
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(entry.title);
  const [body, setBody] = useState(entry.body);
  const date = new Date(entry.updatedAt).toLocaleString(lang === "zh" ? "zh-CN" : "en-CA", { dateStyle: "medium", timeStyle: "short" });
  return (
    <li className="rounded-lg border border-line bg-bg/40 p-3">
      {editing ? (
        <div className="space-y-2">
          <input aria-label={t(l("Entry title", "条目标题"))} value={title} onChange={(e) => setTitle(e.target.value)} className="w-full rounded-md border border-line bg-bg px-2.5 py-1.5 text-[13px] text-fg outline-none focus:border-cyan/60" />
          <textarea aria-label={t(l("Entry notes", "条目内容"))} value={body} onChange={(e) => setBody(e.target.value)} rows={4} className="w-full resize-y rounded-md border border-line bg-bg px-2.5 py-1.5 text-[13px] text-fg outline-none focus:border-cyan/60" />
          <div className="flex gap-2">
            <Button size="sm" variant="primary" disabled={!title.trim()} onClick={() => { updateEntry(entry.id, { title: title.trim(), body }); setEditing(false); }}>
              {t(l("Save", "保存"))}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => { setTitle(entry.title); setBody(entry.body); setEditing(false); }}>
              {t(l("Cancel", "取消"))}
            </Button>
          </div>
        </div>
      ) : (
        <>
          <div className="flex items-start justify-between gap-2">
            <h4 className="text-[13.5px] font-medium text-fg">{entry.title}</h4>
            <span className="shrink-0 font-mono text-[10.5px] text-faint">{date}</span>
          </div>
          {entry.body && <p className="mt-1 whitespace-pre-wrap text-[13px] leading-relaxed text-muted">{entry.body}</p>}
          <div className="mt-2 flex gap-2">
            <Button size="sm" variant="ghost" onClick={() => setEditing(true)}>{t(l("Edit", "编辑"))}</Button>
            <Button size="sm" variant="danger" onClick={() => deleteEntry(entry.id)}>{t(l("Delete", "删除"))}</Button>
          </div>
        </>
      )}
    </li>
  );
}

export function ResearchNotebook() {
  const { t, lang } = useT();
  useVisitLab("research");
  // Links from My Notebook name the track that holds the note.
  const wantedTrack = useSearchParams().get("track");
  const [trackId, setTrackId] = useState<Track["id"]>(TRACKS.find((tr) => tr.id === wantedTrack)?.id ?? "ai-sec");
  const [scope, setScope] = useState<"track" | "all">("track");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const track = TRACK_BY_ID[trackId];

  const hypotheses = useResearch((s) => s.hypotheses);
  const variablesMap = useResearch((s) => s.variables);
  const setVariables = useResearch((s) => s.setVariables);
  const allEntries = useResearch((s) => s.entries);
  const allResults = useResearch((s) => s.results);
  const addEntry = useResearch((s) => s.addEntry);
  const deleteResult = useResearch((s) => s.deleteResult);

  const entries = allEntries.filter((e) => e.track === track.id);
  const results = scope === "all" ? allResults : allResults.filter((r) => track.sources.includes(r.source));
  const variables = variablesMap[track.id] ?? track.variables;

  const stamp = new Date().toISOString().slice(0, 10);
  const exportTrackJson = () => {
    const data = {
      exportedAt: new Date().toISOString(),
      note: "Research questions and hypotheses are open conjectures, not established findings. Results come from fictional local simulations.",
      track: { id: track.id, title: track.title.en },
      hypotheses: track.questions.map((q) => ({
        question: q.question.en,
        hypothesis: hypotheses[`${track.id}.${q.id}`] ?? t(q.hypothesis),
      })),
      variables: variables.split("\n").map((v) => v.trim()).filter(Boolean),
      entries,
      results,
    };
    download(`invisible-internet-${track.id}-${stamp}.json`, toJson(data), "application/json");
  };

  return (
    <div>
      <PageHeader
        eyebrow={l("Research Notebook", "研究笔记")}
        title={l("Questions worth investigating", "值得探究的问题")}
        lead={l(
          "A personal space for exploratory research. Each track lists open questions with editable working hypotheses, the variables you could manipulate, your notes, and results you saved from the labs. Everything stays in this browser.",
          "一个用于探索性研究的个人空间。每个方向列出开放问题与可编辑的工作假设、可操纵的变量、你的笔记，以及从实验中保存的结果。所有内容只保存在本浏览器中。",
        )}
      />
      <div className="mx-auto max-w-[1440px] px-5 py-8">
        <Note tone="amber" title={l("Hypotheses, not findings", "是假设，不是结论")}>
          {t(
            l(
              "The questions and suggested hypotheses below are prompts for investigation. They are not established results, and the simulations on this site are simplified, fictional models; a real study would need real data, controls and peer review.",
              "下列问题与建议假设只是研究的起点，并非既定结论。本站的模拟是简化的虚构模型；真正的研究需要真实数据、对照与同行评审。",
            ),
          )}
        </Note>

        <div className="mt-6">
          <Tabs
            value={trackId}
            onChange={setTrackId}
            tabs={TRACKS.map((tr) => ({ value: tr.id, label: tr.title, badge: <EntryCount n={allEntries.filter((e) => e.track === tr.id).length} /> }))}
          />
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
          <div className="space-y-6">
            <Panel title={track.title} subtitle={track.summary}>
              <div className="flex flex-wrap gap-2">
                {track.themes.map((th) => (
                  <span key={th.en} className={`rounded-full border px-2.5 py-0.5 text-[12px] ${ACCENT[track.color]}`}>{t(th)}</span>
                ))}
              </div>
            </Panel>

            <Panel title={l("Research questions", "研究问题")} subtitle={l("Edit each hypothesis as your thinking changes. Edits are saved automatically.", "随着思考推进修改每个假设，修改会自动保存。")}>
              <div className="space-y-3">
                {track.questions.map((q) => (
                  <Hypothesis key={`${track.id}.${q.id}`} track={track} q={q} />
                ))}
              </div>
            </Panel>

            <Panel title={l("Experimental variables", "实验变量")} subtitle={l("One variable per line: what you would change, hold fixed, or measure.", "每行一个变量：你要改变、固定或测量的量。")}>
              <textarea
                aria-label={t(l("Experimental variables", "实验变量"))}
                value={variables}
                onChange={(e) => setVariables(track.id, e.target.value)}
                rows={6}
                className="w-full resize-y rounded-md border border-line bg-bg px-2.5 py-2 font-mono text-[12.5px] leading-relaxed text-fg outline-none focus:border-cyan/60"
              />
              <div className="mt-3">
                <p className="text-[11px] uppercase tracking-wider text-faint">{t(l("Labs to experiment with", "可用于实验的实验室"))}</p>
                <ul className="mt-1.5 flex flex-wrap gap-2">
                  {track.labs.map((lab) => (
                    <li key={lab.href}>
                      <Link href={lab.href} className="inline-flex rounded-md border border-line px-2.5 py-1 text-[12.5px] text-fg hover:border-cyan/50 hover:text-cyan">
                        {t(lab.label)} →
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            </Panel>

            <Panel title={l("Relevant learning resources", "相关学习资源")} actions={<Link href="/resources" className="text-[12px] text-muted hover:text-fg">{t(l("All resources", "全部资源"))} →</Link>}>
              <ul className="space-y-2">
                {track.resources.map((id) => {
                  const r = RESOURCE_BY_ID[id];
                  return (
                    <li key={id}>
                      <a href={r.url} target="_blank" rel="noopener noreferrer" className="group block rounded-lg border border-line p-3 hover:border-line-strong">
                        <span className="text-[13.5px] font-medium text-fg group-hover:text-cyan">{r.title} ↗</span>
                        <span className="block text-[12px] text-faint">{r.org}</span>
                        <span className="mt-1 block text-[12.5px] text-muted">{t(r.use)}</span>
                      </a>
                    </li>
                  );
                })}
              </ul>
            </Panel>
          </div>

          <div className="space-y-6">
            <Panel title={l("Notebook entries", "笔记条目")} actions={<Button size="sm" onClick={exportTrackJson}>{t(l("Export track (JSON)", "导出方向 (JSON)"))}</Button>}>
              <form
                className="space-y-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!title.trim()) return;
                  addEntry(track.id, title.trim(), body);
                  setTitle("");
                  setBody("");
                }}
              >
                <input
                  aria-label={t(l("Entry title", "条目标题"))}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={t(l("Entry title, e.g. “Threshold 2.5 with flash crowds”", "条目标题，例如“阈值 2.5 与突发访问”"))}
                  className="w-full rounded-md border border-line bg-bg px-2.5 py-1.5 text-[13px] text-fg outline-none placeholder:text-faint focus:border-cyan/60"
                />
                <textarea
                  aria-label={t(l("Entry notes", "条目内容"))}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  rows={3}
                  placeholder={t(l("What did you change, what did you observe, what would you try next?", "你改变了什么？观察到什么？下一步打算尝试什么？"))}
                  className="w-full resize-y rounded-md border border-line bg-bg px-2.5 py-1.5 text-[13px] text-fg outline-none placeholder:text-faint focus:border-cyan/60"
                />
                <Button type="submit" size="sm" variant="primary" disabled={!title.trim()}>{t(l("Add entry", "添加条目"))}</Button>
              </form>
              {entries.length === 0 ? (
                <p className="mt-4 text-[12.5px] text-faint">{t(l("No entries for this track yet.", "此方向还没有条目。"))}</p>
              ) : (
                <ul className="mt-4 space-y-2">
                  {entries.map((e) => (
                    <EntryItem key={e.id} entry={e} />
                  ))}
                </ul>
              )}
            </Panel>

            <Panel
              title={l("Saved experiment results", "已保存的实验结果")}
              subtitle={l("Use “Save result to notebook” inside a lab to record its parameters and metrics here.", "在实验中点击“保存结果到笔记”，即可在此记录其参数与指标。")}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex rounded-md border border-line p-0.5 text-[12px]">
                  {(["track", "all"] as const).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setScope(s)}
                      className={`rounded px-2.5 py-1 ${scope === s ? "bg-panel-2 text-fg" : "text-muted hover:text-fg"}`}
                    >
                      {s === "track" ? t(l("Linked to this track", "与本方向相关")) : t(l("All results", "全部结果"))}
                    </button>
                  ))}
                </div>
                <div className="flex gap-2">
                  <Button size="sm" disabled={results.length === 0} onClick={() => download(`invisible-internet-results-${stamp}.csv`, resultsToCsv(results), "text/csv")}>CSV</Button>
                  <Button size="sm" disabled={results.length === 0} onClick={() => download(`invisible-internet-results-${stamp}.json`, toJson(results), "application/json")}>JSON</Button>
                </div>
              </div>
              {results.length === 0 ? (
                <p className="mt-4 text-[12.5px] text-faint">
                  {scope === "track" && track.sources.length === 0
                    ? t(l("No lab exports results for this track directly yet. Switch to “All results”, or record observations as notebook entries.", "目前还没有实验直接为此方向导出结果。可切换到“全部结果”，或把观察记录为笔记条目。"))
                    : t(l("No saved results yet.", "还没有保存的结果。"))}
                </p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {results.map((r) => (
                    <li key={r.id} className="rounded-lg border border-line bg-bg/40 p-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-[12px] text-muted">{t(SOURCE_LABEL[r.source] ?? r.source)}</p>
                          <p className="font-mono text-[12.5px] text-fg">{r.label}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[10.5px] text-faint">{new Date(r.at).toLocaleString(lang === "zh" ? "zh-CN" : "en-CA", { dateStyle: "short", timeStyle: "short" })}</span>
                          <button type="button" onClick={() => deleteResult(r.id)} className="text-[11px] text-red hover:underline" aria-label="delete result">
                            {t(l("Remove", "移除"))}
                          </button>
                        </div>
                      </div>
                      <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-0.5 font-mono text-[11.5px] sm:grid-cols-3">
                        {Object.entries(r.metrics).map(([k, v]) => (
                          <div key={k} className="flex justify-between gap-2">
                            <dt className="text-faint">{k}</dt>
                            <dd className="text-fg">{String(v)}</dd>
                          </div>
                        ))}
                      </dl>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </div>
        </div>
      </div>
    </div>
  );
}
