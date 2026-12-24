"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Button, PageHeader } from "@/components/ui/primitives";
import { useT, l, type L } from "@/lib/i18n";
import { deriveItems, noteHref, type DerivedItem } from "@/lib/notebook/activities";
import { MODULE_COLOR, MODULE_LABEL, MODULE_ORDER } from "@/lib/notebook/labels";
import { recordTitle } from "@/lib/notebook/markdown";
import { createRecord, independentActivity, isUsed, matches, searchText } from "@/lib/notebook/records";
import type { NotebookRecord, SourceModule } from "@/lib/notebook/types";
import { useNotebook } from "@/store/notebook";
import { useResearch } from "@/store/research";
import { BackupPanel } from "./BackupPanel";
import { exportNotesMarkdown } from "./exportNotes";
import { BookmarkButton, NoteWorkspace } from "./NoteWorkspace";
import { RunCard } from "./RunCard";
import { StorageWarning } from "./SaveStatus";

/** A row of the notebook: a stored note, something from the Research page, or both merged. */
interface Item {
  id: string;
  record: NotebookRecord;
  derived: DerivedItem | null;
  seed: Partial<NotebookRecord> | undefined;
  createdAt: number;
  updatedAt: number;
  haystack: string;
}
type Sort = "updated" | "created" | "topic";

function toItem(record: NotebookRecord | undefined, derived: DerivedItem | null): Item {
  const r = record ?? { ...createRecord(derived!.activity, derived!.createdAt), runs: derived!.run ? [derived!.run] : [] };
  const extra = derived ? [derived.title, derived.text, derived.run ? searchText({ ...r, runs: [derived.run] }) : ""].join("\n") : "";
  return {
    id: r.id,
    record: r,
    derived,
    // The first note on a saved run keeps its own copy of the run.
    seed: derived?.run ? { runs: [derived.run] } : undefined,
    createdAt: derived?.createdAt || r.createdAt,
    updatedAt: Math.max(derived?.updatedAt ?? 0, record?.updatedAt ?? 0),
    haystack: searchText(r, extra),
  };
}

const CHIP = "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[12px]";
const SELECT = "h-8 max-w-[200px] rounded-md border border-line bg-panel px-2 text-[13px] text-fg";

export function NotebookPage() {
  const { t, lang } = useT();
  const router = useRouter();
  const wanted = useSearchParams().get("note");
  const status = useNotebook((s) => s.status);
  const records = useNotebook((s) => s.records);
  const edit = useNotebook((s) => s.edit);
  const purge = useNotebook((s) => s.purge);
  const hypotheses = useResearch((s) => s.hypotheses);
  const entries = useResearch((s) => s.entries);
  const results = useResearch((s) => s.results);

  const [query, setQuery] = useState("");
  const [module, setModule] = useState<SourceModule | null>(null);
  const [topic, setTopic] = useState("");
  const [tag, setTag] = useState("");
  const [marked, setMarked] = useState(false);
  const [sort, setSort] = useState<Sort>("updated");
  const [openId, setOpenId] = useState<string | null>(wanted);
  const [fresh, setFresh] = useState<NotebookRecord | null>(null);
  const [purging, setPurging] = useState<string | null>(null);
  const [notice, setNotice] = useState<L | null>(null);

  // Links between notes change ?note= while this page is open.
  const [lastWanted, setLastWanted] = useState(wanted);
  if (wanted !== lastWanted) {
    setLastWanted(wanted);
    if (wanted) setOpenId(wanted);
  }
  const loaded = status !== "loading";
  useEffect(() => {
    if (wanted && loaded) document.getElementById(`note-${wanted}`)?.scrollIntoView({ block: "start" });
  }, [wanted, loaded]);

  const items = useMemo(() => {
    const derived = new Map(deriveItems({ hypotheses, entries, results }).map((d) => [d.activity.id, d]));
    const out: Item[] = [];
    for (const r of Object.values(records)) if (!r.deletedAt && (isUsed(r) || r.id === fresh?.id)) out.push(toItem(r, derived.get(r.id) ?? null));
    const seen = new Set(out.map((i) => i.id));
    for (const d of derived.values()) if (!seen.has(d.activity.id)) out.push(toItem(undefined, d));
    // A new note is listed before anything has been written in it.
    if (fresh && !records[fresh.id]) out.push(toItem(fresh, null));
    return out;
  }, [records, hypotheses, entries, results, fresh]);

  const trash = useMemo(() => Object.values(records).filter((r) => r.deletedAt).sort((a, b) => b.deletedAt! - a.deletedAt!), [records]);
  const tags = useMemo(() => [...new Set(items.flatMap((i) => i.record.tags))].sort((a, b) => a.localeCompare(b)), [items]);
  const topics = useMemo(() => {
    const m = new Map<string, L>();
    for (const i of items) if (i.record.module !== "independent") m.set(i.record.topic.en, i.record.topic);
    return [...m.values()].sort((a, b) => t(a).localeCompare(t(b)));
  }, [items, t]);
  const counts = useMemo(() => {
    const c: Partial<Record<SourceModule, number>> = {};
    for (const i of items) c[i.record.module] = (c[i.record.module] ?? 0) + 1;
    return c;
  }, [items]);

  // Keep an open note in place while its modified date changes with every keystroke.
  const [held, setHeld] = useState<{ id: string; updatedAt: number } | null>(null);
  const opened = openId !== null && held?.id !== openId ? items.find((i) => i.id === openId) : undefined;
  if (opened) setHeld({ id: opened.id, updatedAt: opened.updatedAt });

  const shown = useMemo(() => {
    const edited = (i: Item) => (held?.id === i.id && openId === i.id ? held.updatedAt : i.updatedAt);
    const list = items.filter((i) =>
      i.id === fresh?.id ||
      ((!module || i.record.module === module) && (!topic || i.record.topic.en === topic) && (!tag || i.record.tags.includes(tag)) && (!marked || i.record.bookmarked) && matches(i.haystack, query)));
    const by: Record<Sort, (a: Item, b: Item) => number> = {
      updated: (a, b) => edited(b) - edited(a),
      created: (a, b) => b.createdAt - a.createdAt,
      topic: (a, b) => t(a.record.topic).localeCompare(t(b.record.topic)) || edited(b) - edited(a),
    };
    return list.sort((a, b) => Number(b.id === fresh?.id) - Number(a.id === fresh?.id) || by[sort](a, b));
  }, [items, module, topic, tag, marked, query, sort, fresh, held, openId, t]);

  const filtered = !!(module || topic || tag || marked || query.trim());
  const clear = () => {
    setModule(null);
    setTopic("");
    setTag("");
    setMarked(false);
    setQuery("");
  };
  const toggle = (id: string) => {
    const next = openId === id ? null : id;
    setOpenId(next);
    setHeld(null);
    if (wanted) router.replace("/notebook", { scroll: false });
  };
  const create = () => {
    const r = createRecord(independentActivity());
    setFresh(r);
    setOpenId(r.id);
    window.scrollTo({ top: 0 });
  };
  const date = (ms: number) => (ms ? new Date(ms).toLocaleDateString(lang === "zh" ? "zh-CN" : "en-CA", { dateStyle: "medium" }) : t(l("date not recorded", "未记录日期")));
  const exportShown = () =>
    exportNotesMarkdown(shown.filter((i) => isUsed(i.record) || i.derived).map((i) => ({ record: { ...i.record, createdAt: i.createdAt, updatedAt: i.updatedAt, title: i.record.title || i.derived?.title || "" }, sourceText: i.derived?.text, sourceRun: i.derived?.run })), lang)
      .then(() => setNotice(null), () => setNotice(l("The export failed. Your notes are unchanged.", "导出失败，笔记没有改动。")));

  return (
    <div>
      <PageHeader
        eyebrow={l("My Notebook", "我的笔记本")}
        title={l("Everything you have thought through", "你思考过的一切")}
        lead={l("Your design journals, open questions, lab notes and saved runs in one place, each linked to the activity it came from.", "你的设计日志、开放问题、实验笔记和保存的运行都汇集于此，并各自链接到其来源的学习活动。")}
      />
      <div className="mx-auto grid max-w-[1440px] gap-6 px-5 py-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0">
          <StorageWarning />
          <div className="flex flex-wrap items-center gap-2">
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} aria-label={t(l("Search notes", "搜索笔记"))} placeholder={t(l("Search text, tags, topics, sketch labels…", "搜索正文、标签、主题、草图标签……"))} className="h-8 min-w-[200px] flex-1 rounded-md border border-line bg-panel px-2.5 text-[13px] text-fg outline-none placeholder:text-faint focus:border-cyan/60" />
            <Button variant="primary" disabled={status !== "ready"} onClick={create}>{t(l("New note", "新建笔记"))}</Button>
            <Button disabled={shown.length === 0} onClick={() => void exportShown()}>{filtered ? t(l(`Export ${shown.length} shown (Markdown)`, `导出当前 ${shown.length} 条 (Markdown)`)) : t(l("Export all (Markdown)", "导出全部 (Markdown)"))}</Button>
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label={t(l("Filter by source", "按来源筛选"))}>
            <button type="button" aria-pressed={!module} onClick={() => setModule(null)} className={`${CHIP} ${!module ? "border-line-strong bg-panel-2 text-fg" : "border-line text-muted hover:text-fg"}`}>{t(l("All sources", "全部来源"))}</button>
            {MODULE_ORDER.map((m) => (
              <button key={m} type="button" aria-pressed={module === m} onClick={() => setModule(module === m ? null : m)} className={`${CHIP} ${module === m ? "border-line-strong bg-panel-2 text-fg" : "border-line text-muted hover:text-fg"}`}>
                <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full" style={{ background: MODULE_COLOR[m] }} />
                {t(MODULE_LABEL[m])}
                <span className="font-mono text-[10.5px] text-faint">{counts[m] ?? 0}</span>
              </button>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <select value={topic} onChange={(e) => setTopic(e.target.value)} aria-label={t(l("Topic", "主题"))} className={SELECT}>
              <option value="">{t(l("All topics", "全部主题"))}</option>
              {topics.map((x) => <option key={x.en} value={x.en}>{t(x)}</option>)}
            </select>
            <select value={tag} onChange={(e) => setTag(e.target.value)} disabled={!tags.length} aria-label={t(l("Tag", "标签"))} className={`${SELECT} disabled:opacity-50`}>
              <option value="">{tags.length ? t(l("All tags", "全部标签")) : t(l("No tags yet", "尚无标签"))}</option>
              {tags.map((x) => <option key={x} value={x}>#{x}</option>)}
            </select>
            <button type="button" aria-pressed={marked} onClick={() => setMarked((v) => !v)} className={`${CHIP} ${marked ? "border-amber/60 text-amber" : "border-line text-muted hover:text-fg"}`}>{t(l("Bookmarked", "已收藏"))}</button>
            <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label={t(l("Sort by", "排序方式"))} className={SELECT}>
              <option value="updated">{t(l("Recently modified", "最近修改"))}</option>
              <option value="created">{t(l("Recently created", "最近创建"))}</option>
              <option value="topic">{t(l("Topic A–Z", "按主题排序"))}</option>
            </select>
            {filtered && <Button size="sm" variant="ghost" onClick={clear}>{t(l("Clear filters", "清除筛选"))}</Button>}
            <span role="status" className="ml-auto font-mono text-[12px] text-muted">{shown.length} {t(l("shown", "条显示"))}</span>
          </div>
          {notice && <p role="status" className="mt-2 text-[12.5px] text-red">{t(notice)}</p>}

          <ul className="mt-5 border-t border-line">
            {shown.map((i) => {
              const r = i.record;
              const open = openId === i.id;
              const title = r.title.trim() || i.derived?.title || recordTitle(r, lang);
              const snippet = (i.derived?.text || r.body || Object.values(r.fields).find((v) => v?.trim()) || "").trim();
              return (
                <li key={i.id} id={`note-${i.id}`} className="scroll-mt-20 border-b border-line">
                  <div className="flex items-start gap-2 py-3">
                    <button type="button" onClick={() => toggle(i.id)} aria-expanded={open} className="group min-w-0 flex-1 text-left">
                      <span className="flex flex-wrap items-center gap-x-2 text-[11.5px] text-faint">
                        <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full" style={{ background: MODULE_COLOR[r.module] }} />
                        <span>{t(MODULE_LABEL[r.module])}</span>
                        {r.module !== "independent" && <span>· {t(r.topic)}</span>}
                        <span className="font-mono text-[10.5px]">· {date(i.updatedAt)}</span>
                      </span>
                      <span className="mt-0.5 block text-[14.5px] leading-snug text-fg group-hover:text-cyan">{title}</span>
                      {!open && snippet && snippet !== title && <span className="mt-0.5 line-clamp-2 text-[13px] leading-relaxed text-muted">{snippet}</span>}
                      {!open && r.tags.length > 0 && <span className="mt-1 block text-[11.5px] text-faint">{r.tags.map((x) => `#${x}`).join("  ")}</span>}
                    </button>
                    <BookmarkButton activity={r} seed={i.seed} />
                  </div>
                  {open && (
                    <div className="max-w-4xl space-y-3 pb-5">
                      {r.module !== "independent" && (
                        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1.5 border-l-2 border-line-strong pl-3">
                          <p className="min-w-0 flex-1 text-[13px] leading-relaxed text-muted">{title !== t(r.question) && t(r.question)} <span className="block text-[11.5px] text-faint">{t(l("Created", "创建于"))} {date(i.createdAt)}</span></p>
                          <Link href={r.href === "/research" || r.id.startsWith("research:") || r.id.startsWith("run:") ? r.href : noteHref(r)} className="shrink-0 text-[12.5px] text-cyan hover:underline">{t(l("Go to the activity", "前往学习活动"))} →</Link>
                        </div>
                      )}
                      {i.derived?.text && (
                        <div>
                          <p className="text-[11px] uppercase tracking-wider text-faint">{r.module === "open-question" ? t(l("Your working hypothesis", "你的工作假设")) : t(l("Research entry", "研究条目"))}</p>
                          <p className="mt-1 whitespace-pre-wrap text-[13.5px] leading-relaxed text-fg">{i.derived.text}</p>
                          <p className="mt-1 text-[11.5px] text-faint">{t(l("Written on the Research page. Edit it there.", "写于“研究笔记”页面，请在该页面编辑。"))}</p>
                        </div>
                      )}
                      {i.derived?.run && <RunCard run={i.derived.run} />}
                      <NoteWorkspace key={i.id} activity={r} seed={i.seed} sourceRun={i.derived?.run} inNotebook autoFocus={i.id === fresh?.id} />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          {loaded && shown.length === 0 && (
            <div className="py-10 text-[13.5px] leading-relaxed text-muted">
              {filtered ? (
                <p>{t(l("Nothing matches these filters.", "没有符合筛选条件的内容。"))}</p>
              ) : (
                <>
                  <p>{t(l("Your notebook is empty. Notes you write anywhere on the site will appear here.", "笔记本还是空的。你在网站任何地方写下的笔记都会出现在这里。"))}</p>
                  <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
                    <Link className="text-cyan hover:underline" href="/learn?topic=distributed-systems&mode=design&notes=design%3Adistributed-systems">{t(l("Try a design challenge", "尝试一个设计挑战"))} →</Link>
                    <Link className="text-cyan hover:underline" href="/research">{t(l("Pick an open question", "选择一个开放问题"))} →</Link>
                  </p>
                </>
              )}
            </div>
          )}
          {trash.length > 0 && (
            <details className="mt-6">
              <summary className="cursor-pointer text-[12.5px] text-muted hover:text-fg">{t(l(`Trash (${trash.length})`, `回收站（${trash.length}）`))}</summary>
              <ul className="mt-2 space-y-1.5">
                {trash.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-center gap-2 rounded-md border border-line px-3 py-2 text-[13px]">
                    <span className="min-w-0 flex-1 truncate text-muted">{recordTitle(r, lang)}</span>
                    <Button size="sm" onClick={() => edit(r, { deletedAt: null })}>{t(l("Restore", "恢复"))}</Button>
                    {purging === r.id ? (
                      <>
                        <Button size="sm" variant="danger" onClick={() => { setPurging(null); purge(r.id).then(() => setNotice(null), () => setNotice(l("The note could not be deleted.", "无法删除该笔记。"))); }}>{t(l("Delete forever, with its history", "永久删除（含历史）"))}</Button>
                        <Button size="sm" variant="ghost" onClick={() => setPurging(null)}>{t(l("Cancel", "取消"))}</Button>
                      </>
                    ) : (
                      <Button size="sm" variant="ghost" onClick={() => setPurging(r.id)}>{t(l("Delete forever…", "永久删除…"))}</Button>
                    )}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
        <div className="space-y-5 xl:sticky xl:top-20 xl:self-start">
          <BackupPanel />
        </div>
      </div>
    </div>
  );
}
