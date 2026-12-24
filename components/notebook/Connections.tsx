"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useT, l } from "@/lib/i18n";
import { LINKABLE_TOPICS, topicFromLink, topicLinkId } from "@/lib/notebook/activities";
import { MODULE_COLOR, MODULE_LABEL } from "@/lib/notebook/labels";
import { recordTitle } from "@/lib/notebook/markdown";
import { isUsed, matches, searchText } from "@/lib/notebook/records";
import type { NotebookRecord } from "@/lib/notebook/types";
import { useNotebook } from "@/store/notebook";

const MAX_RESULTS = 8;

/** Links between notes, and from a note to any lesson. A link is shown on both sides. */
export function Connections({ record }: { record: NotebookRecord }) {
  const { t, lang } = useT();
  const records = useNotebook((s) => s.records);
  const edit = useNotebook((s) => s.edit);
  const [query, setQuery] = useState("");

  const backlinks = useMemo(
    () => Object.values(records).filter((r) => !r.deletedAt && r.id !== record.id && r.links.some((x) => x.to === record.id) && !record.links.some((x) => x.to === r.id)),
    [records, record],
  );
  const results = useMemo(() => {
    if (!query.trim()) return [];
    const taken = new Set([record.id, ...record.links.map((x) => x.to), ...backlinks.map((r) => r.id)]);
    const notes = Object.values(records)
      .filter((r) => !r.deletedAt && !taken.has(r.id) && isUsed(r) && matches(searchText(r), query))
      .map((r) => ({ id: r.id, name: recordTitle(r, lang), kind: t(MODULE_LABEL[r.module]), color: MODULE_COLOR[r.module] }));
    const lessons = LINKABLE_TOPICS.filter((x) => !taken.has(topicLinkId(x.id)) && matches(`${x.title.en} ${x.title.zh} ${x.term}`.toLowerCase(), query))
      .map((x) => ({ id: topicLinkId(x.id), name: t(x.title), kind: t(l("Lesson", "课程")), color: "var(--line-strong)" }));
    return [...notes, ...lessons].slice(0, MAX_RESULTS);
  }, [query, records, record, backlinks, lang, t]);

  const describe = (to: string) => {
    const topic = topicFromLink(to);
    if (topic) return { name: t(topic.title), kind: t(l("Lesson", "课程")), href: `/learn?topic=${topic.id}`, color: "var(--line-strong)" };
    const r = records[to];
    if (r && !r.deletedAt) return { name: recordTitle(r, lang), kind: t(MODULE_LABEL[r.module]), href: `/notebook?note=${encodeURIComponent(r.id)}`, color: MODULE_COLOR[r.module] };
    return { name: t(l("A note that is no longer here", "已不存在的笔记")), kind: "", href: null, color: "var(--line)" };
  };
  return (
    <div className="space-y-2">
      {(record.links.length > 0 || backlinks.length > 0) && (
        <ul className="space-y-1.5">
          {record.links.map((link) => {
            const d = describe(link.to);
            return (
              <li key={link.to} className="rounded-md border border-line bg-bg/40 px-2.5 py-1.5">
                <div className="flex items-center gap-2 text-[13px]">
                  <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: d.color }} />
                  {d.href ? <Link href={d.href} className="min-w-0 flex-1 truncate text-fg hover:text-cyan">{d.name}</Link> : <span className="min-w-0 flex-1 truncate text-faint">{d.name}</span>}
                  <span className="shrink-0 text-[11px] text-faint">{d.kind}</span>
                  <button type="button" onClick={() => edit(record, (r) => ({ links: r.links.filter((x) => x.to !== link.to) }))} aria-label={t(l(`Remove connection to ${d.name}`, `移除与${d.name}的关联`))} className="shrink-0 text-faint hover:text-red">✕</button>
                </div>
                <input
                  aria-label={t(l("How these are connected", "二者如何关联"))}
                  value={link.note}
                  onChange={(e) => edit(record, (r) => ({ links: r.links.map((x) => (x.to === link.to ? { ...x, note: e.target.value } : x)) }))}
                  placeholder={t(l("How are they connected? (optional)", "它们如何关联？（可选）"))}
                  className="mt-0.5 w-full bg-transparent pl-3.5 text-[12.5px] text-muted outline-none placeholder:text-faint focus:text-fg"
                />
              </li>
            );
          })}
          {backlinks.map((r) => (
            <li key={r.id} className="rounded-md border border-line bg-bg/40 px-2.5 py-1.5">
              <div className="flex items-center gap-2 text-[13px]">
                <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: MODULE_COLOR[r.module] }} />
                <Link href={`/notebook?note=${encodeURIComponent(r.id)}`} className="min-w-0 flex-1 truncate text-fg hover:text-cyan">{recordTitle(r, lang)}</Link>
                <span className="shrink-0 text-[11px] text-faint">{t(l("links here", "链接到此处"))}</span>
              </div>
              {r.links.find((x) => x.to === record.id)?.note && <p className="pl-3.5 text-[12.5px] text-muted">{r.links.find((x) => x.to === record.id)!.note}</p>}
            </li>
          ))}
        </ul>
      )}
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        aria-label={t(l("Find a note or lesson to connect", "查找要关联的笔记或课程"))}
        placeholder={t(l("Connect to another note or lesson…", "关联到其他笔记或课程…"))}
        className="w-full rounded-md border border-line bg-bg px-2.5 py-1.5 text-[13px] text-fg outline-none placeholder:text-faint focus:border-cyan/60"
      />
      {query.trim() && (
        <ul className="overflow-hidden rounded-md border border-line">
          {results.length === 0 && <li className="px-2.5 py-1.5 text-[12.5px] text-faint">{t(l("Nothing matches.", "没有匹配项。"))}</li>}
          {results.map((r) => (
            <li key={r.id}>
              <button type="button" onClick={() => { edit(record, (x) => ({ links: [...x.links, { to: r.id, note: "" }] })); setQuery(""); }} className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-[13px] text-fg hover:bg-panel-2">
                <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: r.color }} />
                <span className="min-w-0 flex-1 truncate">{r.name}</span>
                <span className="shrink-0 text-[11px] text-faint">{r.kind}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
