"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { GLOSSARY, searchGlossary } from "@/lib/content/glossary";
import { TOPIC_BY_ID } from "@/lib/content/curriculum";
import { useT, l } from "@/lib/i18n";
import { PageHeader, SourceTag } from "@/components/ui/primitives";

/** Searchable bilingual glossary. Both names are always shown so English technical vocabulary stays visible. */
export function Glossary() {
  const { t } = useT();
  const [query, setQuery] = useState("");
  const results = useMemo(() => searchGlossary(query), [query]);
  const groups = useMemo(() => {
    const m = new Map<string, typeof results>();
    for (const e of results) {
      const k = /[a-z]/i.test(e.term[0]) ? e.term[0].toUpperCase() : "#";
      m.set(k, [...(m.get(k) ?? []), e]);
    }
    return [...m.entries()];
  }, [results]);

  return (
    <div>
      <PageHeader
        eyebrow={l("Glossary · 术语表", "术语表 · Glossary")}
        title={l("Terms in English and Chinese", "中英文对照术语")}
        lead={l(`${GLOSSARY.length} terms used across the lessons and labs. Search in either language; every entry keeps the English term so your technical vocabulary stays consistent.`, `课程与实验中使用的 ${GLOSSARY.length} 个术语。可用任一语言搜索；每个条目都保留英文术语，让你的技术词汇保持一致。`)}
      >
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <SourceTag kind="derived" />
        </div>
      </PageHeader>
      <div className="mx-auto max-w-[1100px] px-5 py-6">
        <div className="sticky top-14 z-10 -mx-5 mb-5 border-b border-line bg-bg/90 px-5 py-3 backdrop-blur">
          <label className="flex items-center gap-3">
            <span className="sr-only">{t(l("Search the glossary", "搜索术语表"))}</span>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t(l("Search, e.g. TTL, 拥塞, handshake…", "搜索，例如 TTL、拥塞、handshake……"))}
              className="h-9 w-full max-w-md rounded-md border border-line bg-panel px-3 text-[13.5px] text-fg outline-none placeholder:text-faint focus:border-cyan/60"
            />
            <span className="font-mono text-[12px] text-muted" aria-live="polite">{results.length} {t(l("terms", "个术语"))}</span>
          </label>
        </div>
        {results.length === 0 && <p className="text-[13px] text-muted">{t(l("No matching terms.", "没有匹配的术语。"))}</p>}
        <div className="space-y-8">
          {groups.map(([letter, entries]) => (
            <section key={letter} aria-labelledby={`g-${letter}`}>
              <h2 id={`g-${letter}`} className="mb-2 font-mono text-[13px] text-cyan">{letter}</h2>
              <dl className="divide-y divide-line rounded-xl border border-line bg-panel">
                {entries.map((e) => {
                  const topic = e.topic ? TOPIC_BY_ID[e.topic] : undefined;
                  return (
                    <div key={e.id} id={e.id} className="grid gap-1 px-4 py-3 md:grid-cols-[220px_1fr] md:gap-4">
                      <dt>
                        <div className="font-mono text-[13.5px] font-medium text-fg">{e.term}</div>
                        <div className="text-[12px] text-muted">{e.en === e.term ? "" : `${e.en} · `}{e.zh}</div>
                      </dt>
                      <dd className="text-[13px] leading-relaxed text-muted">
                        {t(e.definition)}
                        <span className="mt-1 flex flex-wrap gap-3 text-[12px]">
                          {topic && <Link href={`/learn?topic=${topic.id}`} className="text-cyan hover:underline">{t(l("Lesson", "课程"))}: {t(topic.title)} →</Link>}
                          {e.href && <Link href={e.href} className="text-muted hover:text-fg">{t(l("Try it", "动手试试"))} →</Link>}
                        </span>
                      </dd>
                    </div>
                  );
                })}
              </dl>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
