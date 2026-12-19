"use client";
import { useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { MODULES, TOPICS, TOPIC_BY_ID, type Topic } from "@/lib/content/curriculum";
import { useProgress, type TopicStatus } from "@/store/progress";
import { useT, l } from "@/lib/i18n";
import { PageHeader, SourceTag } from "@/components/ui/primitives";
import { LessonPanel } from "./LessonPanel";

const COL_W = 196;
const ROW_H = 58;
const CARD_W = 168;
const CARD_H = 42;

function computeDepths(): Record<string, number> {
  const depth: Record<string, number> = {};
  const visit = (id: string): number => {
    if (depth[id] !== undefined) return depth[id];
    const tpc = TOPIC_BY_ID[id];
    depth[id] = tpc.prereqs.length ? 1 + Math.max(...tpc.prereqs.map(visit)) : 0;
    return depth[id];
  };
  TOPICS.forEach((x) => visit(x.id));
  return depth;
}

const moduleOrder = (m: string) => MODULES.findIndex((x) => x.id === m);

export function Roadmap() {
  const { t } = useT();
  const params = useSearchParams();
  const router = useRouter();
  const topics = useProgress((s) => s.topics);
  const [selected, setSelected] = useState<string | null>(params.get("topic"));
  const [hover, setHover] = useState<string | null>(null);
  const [moduleFilter, setModuleFilter] = useState<string | null>(null);

  // Follow ?topic= changes (e.g. links from Practice) by adjusting state during render.
  const queryTopic = params.get("topic");
  const [lastQuery, setLastQuery] = useState(queryTopic);
  if (queryTopic !== lastQuery) {
    setLastQuery(queryTopic);
    if (queryTopic && TOPIC_BY_ID[queryTopic]) setSelected(queryTopic);
  }

  const layout = useMemo(() => {
    const depth = computeDepths();
    const cols: Topic[][] = [];
    for (const tpc of TOPICS) (cols[depth[tpc.id]] ??= []).push(tpc);
    cols.forEach((c) => c.sort((a, b) => moduleOrder(a.module) - moduleOrder(b.module)));
    const maxRows = Math.max(...cols.map((c) => c.length));
    const pos: Record<string, { x: number; y: number }> = {};
    cols.forEach((c, ci) => {
      const offset = ((maxRows - c.length) * ROW_H) / 2;
      c.forEach((tpc, ri) => (pos[tpc.id] = { x: ci * COL_W + 8, y: offset + ri * ROW_H + 8 }));
    });
    return { pos, width: cols.length * COL_W, height: maxRows * ROW_H + 16 };
  }, []);

  const focus = hover ?? selected;
  const related = useMemo(() => {
    if (!focus) return null;
    const pre = new Set<string>();
    const walk = (id: string) => TOPIC_BY_ID[id].prereqs.forEach((p) => { if (!pre.has(p)) { pre.add(p); walk(p); } });
    walk(focus);
    const post = new Set(TOPICS.filter((x) => x.prereqs.includes(focus)).map((x) => x.id));
    return { pre, post };
  }, [focus]);

  const counts = useMemo(() => {
    const c = { new: 0, learning: 0, mastered: 0 } as Record<TopicStatus, number>;
    TOPICS.forEach((x) => c[topics[x.id] ?? "new"]++);
    return c;
  }, [topics]);

  const select = (id: string | null) => {
    setSelected(id);
    router.replace(id ? `/learn?topic=${id}` : "/learn", { scroll: false });
  };

  return (
    <div>
      <PageHeader
        eyebrow={l("CPSC 317 learning roadmap", "CPSC 317 学习路线图")}
        title={l("A map of what to understand, and in what order", "要理解什么，以及按什么顺序")}
        lead={l(
          "Each node is a concept; each arrow is a prerequisite. Columns are ordered by depth, so everything a topic depends on sits to its left. Click a concept to open its lesson.",
          "每个节点是一个概念，每条箭头是一个先修关系。列按深度排列，所以一个主题依赖的内容都在它的左边。点击概念打开课程。",
        )}
      >
        <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 text-[12px] text-muted">
          <span className="flex items-center gap-2">
            <SourceTag kind="verified" />
            <a className="underline decoration-line-strong underline-offset-2 hover:text-fg" href="https://vancouver.calendar.ubc.ca/course-descriptions/courses/cpscv-317" target="_blank" rel="noreferrer">
              {t(l("Based on UBC's published CPSC 317 description", "依据 UBC 公开的 CPSC 317 课程描述"))}
            </a>
          </span>
          <span className="flex items-center gap-2">
            <SourceTag kind="derived" />
            {t(l("Ordering and lessons are this site's own provisional design — not the official lecture schedule.", "排序与课程内容是本站的临时设计——并非官方课程安排。"))}
          </span>
        </div>
      </PageHeader>

      <div className="mx-auto max-w-[1440px] px-5 py-6">
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setModuleFilter(null)}
            className={`rounded-full border px-3 py-1 text-[12px] ${moduleFilter === null ? "border-line-strong bg-panel-2 text-fg" : "border-line text-muted hover:text-fg"}`}
          >
            {t(l("All modules", "全部模块"))}
          </button>
          {MODULES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setModuleFilter(moduleFilter === m.id ? null : m.id)}
              className={`flex items-center gap-2 rounded-full border px-3 py-1 text-[12px] ${moduleFilter === m.id ? "border-line-strong bg-panel-2 text-fg" : "border-line text-muted hover:text-fg"}`}
            >
              <span className="h-1.5 w-1.5 rounded-full" style={{ background: m.color }} />
              {m.index}. {t(m.title)}
            </button>
          ))}
          <div className="ml-auto flex gap-4 font-mono text-[12px] text-muted">
            <span><span className="text-teal">{counts.mastered}</span> {t(l("mastered", "已掌握"))}</span>
            <span><span className="text-cyan">{counts.learning}</span> {t(l("learning", "学习中"))}</span>
            <span><span className="text-fg">{counts.new}</span> {t(l("not started", "未开始"))}</span>
          </div>
        </div>

        <div className={`grid gap-5 ${selected ? "xl:grid-cols-[minmax(0,1fr)_480px]" : ""}`}>
          <div className="scrollbar-thin overflow-x-auto rounded-xl border border-line bg-panel/60 grid-paper">
            <div className="relative" style={{ width: layout.width + 16, height: layout.height + 8 }}>
              <svg className="absolute inset-0" width={layout.width + 16} height={layout.height + 8} aria-hidden>
                <defs>
                  <marker id="arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto">
                    <path d="M0 0 8 4 0 8z" fill="var(--line-strong)" />
                  </marker>
                  <marker id="arrow-hi" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto">
                    <path d="M0 0 8 4 0 8z" fill="var(--cyan)" />
                  </marker>
                </defs>
                {TOPICS.flatMap((tpc) =>
                  tpc.prereqs.map((p) => {
                    const a = layout.pos[p];
                    const b = layout.pos[tpc.id];
                    const x1 = a.x + CARD_W;
                    const y1 = a.y + CARD_H / 2;
                    const x2 = b.x - 2;
                    const y2 = b.y + CARD_H / 2;
                    const mx = (x1 + x2) / 2;
                    const hi = focus && (tpc.id === focus || p === focus || (related?.pre.has(p) && (related.pre.has(tpc.id) || tpc.id === focus)));
                    const dim = moduleFilter && TOPIC_BY_ID[p].module !== moduleFilter && tpc.module !== moduleFilter;
                    return (
                      <path
                        key={`${p}-${tpc.id}`}
                        d={`M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}`}
                        fill="none"
                        stroke={hi ? "var(--cyan)" : "var(--line-strong)"}
                        strokeOpacity={dim ? 0.15 : hi ? 0.9 : focus ? 0.25 : 0.6}
                        strokeWidth={hi ? 1.4 : 1}
                        markerEnd={hi ? "url(#arrow-hi)" : "url(#arrow)"}
                      />
                    );
                  }),
                )}
              </svg>
              {TOPICS.map((tpc) => {
                const p = layout.pos[tpc.id];
                const mod = MODULES.find((m) => m.id === tpc.module)!;
                const status = topics[tpc.id] ?? "new";
                const isSel = selected === tpc.id;
                const dim = (moduleFilter && tpc.module !== moduleFilter) || (focus && focus !== tpc.id && !related?.pre.has(tpc.id) && !related?.post.has(tpc.id));
                return (
                  <button
                    key={tpc.id}
                    type="button"
                    onClick={() => select(isSel ? null : tpc.id)}
                    onMouseEnter={() => setHover(tpc.id)}
                    onMouseLeave={() => setHover(null)}
                    className={`absolute flex items-center gap-2 rounded-lg border px-2.5 text-left transition-all ${
                      isSel ? "border-cyan bg-panel-2" : "border-line bg-bg hover:border-line-strong"
                    } ${dim ? "opacity-35" : ""}`}
                    style={{ left: p.x, top: p.y, width: CARD_W, height: CARD_H }}
                  >
                    <span className="h-6 w-[2px] shrink-0 rounded-full" style={{ background: mod.color }} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[12.5px] leading-tight text-fg">{t(tpc.title)}</span>
                      <span className="block truncate font-mono text-[10px] text-faint">{tpc.term}</span>
                    </span>
                    <StatusDot status={status} />
                  </button>
                );
              })}
            </div>
          </div>

          {selected && TOPIC_BY_ID[selected] && <LessonPanel key={selected} topic={TOPIC_BY_ID[selected]} onClose={() => select(null)} onSelect={select} />}
        </div>

        {!selected && (
          <div className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {MODULES.map((m) => {
              const list = TOPICS.filter((x) => x.module === m.id);
              const done = list.filter((x) => topics[x.id] === "mastered").length;
              return (
                <div key={m.id} className="rounded-xl border border-line bg-panel p-4">
                  <div className="flex items-baseline justify-between">
                    <h2 className="text-[14px] font-medium">
                      <span className="mr-2 font-mono text-faint">{String(m.index).padStart(2, "0")}</span>
                      {t(m.title)}
                    </h2>
                    <span className="font-mono text-[11px] text-muted">{done}/{list.length}</span>
                  </div>
                  <div className="mt-2 h-[2px] w-full bg-line">
                    <div className="h-full transition-all" style={{ width: `${(done / list.length) * 100}%`, background: m.color }} />
                  </div>
                  <ul className="mt-3 space-y-1">
                    {list.map((x) => (
                      <li key={x.id}>
                        <button type="button" onClick={() => select(x.id)} className="flex w-full items-center justify-between rounded px-1 py-0.5 text-left text-[13px] text-muted hover:bg-panel-2 hover:text-fg">
                          {t(x.title)}
                          <StatusDot status={topics[x.id] ?? "new"} />
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

export function StatusDot({ status }: { status: TopicStatus }) {
  if (status === "mastered") return <span className="h-2 w-2 shrink-0 rounded-full bg-teal" aria-label="mastered" />;
  if (status === "learning") return <span className="h-2 w-2 shrink-0 rounded-full border border-cyan bg-cyan/30" aria-label="learning" />;
  return <span className="h-2 w-2 shrink-0 rounded-full border border-line-strong" aria-label="not started" />;
}
