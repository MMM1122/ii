"use client";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { usePalette } from "@/components/simulation/hooks";
import { Button } from "@/components/ui/primitives";
import { useT, l, type Text } from "@/lib/i18n";
import { FIELD_META, HAS_DESIGN_TOOLS, MODULE_FIELDS } from "@/lib/notebook/labels";
import { newId, parseTags, wordCount } from "@/lib/notebook/records";
import { sketchIsEmpty, type Activity, type FieldId, type NotebookRecord, type SimRun } from "@/lib/notebook/types";
import { useNotebook } from "@/store/notebook";
import { useRunSource } from "@/store/runSource";
import { Connections } from "./Connections";
import { exportNotesMarkdown } from "./exportNotes";
import { AddImageButton, Thumb } from "./Images";
import { RunCard } from "./RunCard";
import { SaveStatus, StorageWarning } from "./SaveStatus";
import { SketchSvg } from "./SketchSvg";
import { VersionHistory } from "./VersionHistory";

const Sketchpad = dynamic(() => import("./Sketchpad"), {
  ssr: false,
  loading: () => <div className="h-[400px] rounded-lg border border-line bg-panel-2/40" />,
});

const TEXT = "field-sizing-content w-full resize-y rounded-md border border-line bg-bg px-2.5 py-2 text-[13.5px] leading-relaxed text-fg outline-none placeholder:text-faint focus:border-cyan/60 disabled:opacity-60";

function Section({ title, children, onClose }: { title: Text; children: React.ReactNode; onClose?: () => void }) {
  const { t } = useT();
  return (
    <section>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <h4 className="text-[11px] font-normal uppercase tracking-wider text-faint">{t(title)}</h4>
        {onClose && <button type="button" onClick={onClose} className="text-[11.5px] text-muted hover:text-fg">{t(l("Hide", "收起"))}</button>}
      </div>
      {children}
    </section>
  );
}

export function TagEditor({ tags, onChange, disabled }: { tags: string[]; onChange: (tags: string[]) => void; disabled?: boolean }) {
  const { t } = useT();
  const [draft, setDraft] = useState("");
  const add = () => {
    const next = [...new Set([...tags, ...parseTags(draft)])];
    if (next.length !== tags.length) onChange(next);
    setDraft("");
  };
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {tags.map((tag) => (
        <span key={tag} className="inline-flex items-center gap-1 rounded-full border border-line px-2 py-0.5 text-[11.5px] text-muted">
          #{tag}
          <button type="button" aria-label={t(l(`Remove tag ${tag}`, `移除标签 ${tag}`))} onClick={() => onChange(tags.filter((x) => x !== tag))} className="text-faint hover:text-red">✕</button>
        </span>
      ))}
      <input
        value={draft}
        disabled={disabled}
        aria-label={t(l("Add tags", "添加标签"))}
        placeholder={t(l("+ tag", "+ 标签"))}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={add}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === "Enter" || e.key === "," || e.key === "，") {
            e.preventDefault();
            add();
          } else if (e.key === "Backspace" && !draft && tags.length) onChange(tags.slice(0, -1));
        }}
        className="w-24 rounded-md bg-transparent px-1 py-0.5 text-[12px] text-fg outline-none placeholder:text-faint focus:bg-bg"
      />
    </div>
  );
}

export function BookmarkButton({ activity, seed }: { activity: Activity; seed?: Partial<NotebookRecord> }) {
  const { t } = useT();
  const on = useNotebook((s) => !!s.records[activity.id]?.bookmarked);
  const ready = useNotebook((s) => s.status === "ready");
  const edit = useNotebook((s) => s.edit);
  return (
    <button type="button" disabled={!ready} aria-pressed={on} onClick={() => edit(activity, { bookmarked: !on }, seed)} aria-label={t(l("Bookmark", "收藏"))} title={t(l("Bookmark", "收藏"))} className={`rounded p-1 ${on ? "text-amber" : "text-faint hover:text-fg"}`}>
      <svg width="14" height="14" viewBox="0 0 24 24" fill={on ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true"><path d="M6 4h12v16l-6-4.5L6 20z" /></svg>
    </button>
  );
}

type Tool = "sketch" | "links" | "versions";

/**
 * The writing surface for one note. The blank text area comes first, and every
 * other section is optional and appears only when asked for or already filled.
 */
export function NoteWorkspace({ activity, seed, sourceRun, inNotebook = false, autoFocus = false }: { activity: Activity; seed?: Partial<NotebookRecord>; sourceRun?: SimRun | null; inNotebook?: boolean; autoFocus?: boolean }) {
  const { t, lang } = useT();
  const colors = usePalette();
  const status = useNotebook((s) => s.status);
  const record = useNotebook((s) => s.records[activity.id]);
  const versionCount = useNotebook((s) => s.versions[activity.id]?.length ?? 0);
  const editNote = useNotebook((s) => s.edit);
  const loadVersions = useNotebook((s) => s.loadVersions);
  const readRun = useRunSource((s) => s.read);
  const uid = useId();
  const main = useRef<HTMLTextAreaElement | null>(null);
  const [added, setAdded] = useState<FieldId[]>([]);
  const [open, setOpen] = useState<Tool | null>(null);
  const [confirmTrash, setConfirmTrash] = useState(false);
  const [exportFailed, setExportFailed] = useState(false);

  const edit = (change: Parameters<typeof editNote>[1]) => editNote(activity, change, seed);
  const disabled = status === "loading" || status === "newer";
  const design = HAS_DESIGN_TOOLS[activity.module];
  const exists = (record?.rev ?? 0) > 0;
  // Asked once the note exists, so the History button can show how many versions there are.
  useEffect(() => {
    if (design && exists) loadVersions(activity.id).catch(() => {});
  }, [design, exists, activity.id, loadVersions]);
  useEffect(() => {
    if (autoFocus && !disabled) main.current?.focus({ preventScroll: true });
  }, [autoFocus, disabled]);

  if (record?.deletedAt) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-dashed border-line px-3 py-2.5 text-[12.5px] text-muted">
        <span>{t(l("This note is in the trash. Nothing in it has been lost.", "此笔记在回收站中，内容没有丢失。"))}</span>
        <Button size="sm" onClick={() => edit({ deletedAt: null })}>{t(l("Restore note", "恢复笔记"))}</Button>
      </div>
    );
  }

  const offered = MODULE_FIELDS[activity.module];
  const shown = offered.filter((f) => record?.fields[f]?.trim() || added.includes(f));
  const missing = offered.filter((f) => !shown.includes(f));
  const runs = (record?.runs ?? []).filter((r) => r.id !== sourceRun?.id);
  const words = record ? wordCount(record) : 0;
  const when = (ms: number) => new Date(ms).toLocaleDateString(lang === "zh" ? "zh-CN" : "en-CA", { dateStyle: "medium" });
  const toggle = (x: Tool) => setOpen((o) => (o === x ? null : x));
  const count = (n: number) => (n ? <span className="font-mono text-[10.5px] text-faint">{n}</span> : null);
  const placeholder = design && activity.module !== "independent"
    ? l("Start anywhere: a hunch, a half-formed design, a question…", "从任何地方开始：一个直觉、一个未成形的设计、一个问题……")
    : l("Write down what you noticed, or what still puzzles you…", "记下你注意到的内容，或仍然困惑的地方……");

  return (
    <div className="space-y-3.5">
      <StorageWarning />
      {activity.module === "independent" && (
        <input value={record?.title ?? ""} disabled={disabled} onChange={(e) => edit({ title: e.target.value })} aria-label={t(l("Note title", "笔记标题"))} placeholder={t(l("Title (optional)", "标题（可选）"))} className="w-full rounded-md border border-line bg-bg px-2.5 py-1.5 text-[14px] font-medium text-fg outline-none placeholder:font-normal placeholder:text-faint focus:border-cyan/60" />
      )}
      <textarea ref={main} rows={4} disabled={disabled} value={record?.body ?? ""} onChange={(e) => edit({ body: e.target.value })} aria-label={t(design ? l("Design notes", "设计笔记") : l("Notes", "笔记"))} placeholder={t(placeholder)} className={`${TEXT} max-h-[60vh] min-h-24`} />

      {shown.map((f) => (
        <div key={f}>
          <label htmlFor={`${uid}-${f}`} className="mb-1 block text-[11px] uppercase tracking-wider text-faint">{t(FIELD_META[f].label)}</label>
          <textarea id={`${uid}-${f}`} rows={2} disabled={disabled} value={record?.fields[f] ?? ""}
            onChange={(e) => {
              const text = e.target.value;
              // Keep the section on screen while it is being emptied.
              setAdded((a) => (a.includes(f) ? a : [...a, f]));
              edit((r) => ({ fields: { ...r.fields, [f]: text } }));
            }}
            placeholder={t(FIELD_META[f].prompt)} className={`${TEXT} max-h-[60vh] ${f === "math" ? "font-mono text-[12.5px]" : ""}`} />
        </div>
      ))}
      {missing.length > 0 && (
        <div>
          <p className="mb-1.5 text-[11.5px] text-faint">{t(l("Add a section if it helps:", "需要时可添加小节："))}</p>
          <div className="flex flex-wrap gap-1.5">
            {missing.map((f) => (
              <button key={f} type="button" disabled={disabled} onClick={() => { setAdded((a) => [...a, f]); requestAnimationFrame(() => document.getElementById(`${uid}-${f}`)?.focus()); }} className="rounded-full border border-line px-2.5 py-0.5 text-[12px] text-muted hover:border-cyan hover:text-fg">
                + {t(FIELD_META[f].label)}
              </button>
            ))}
          </div>
        </div>
      )}

      {design && open === "sketch" && (
        <Section title={l("Architecture sketch", "架构草图")} onClose={() => setOpen(null)}>
          <Sketchpad sketch={record?.sketch ?? null} onChange={(sketch) => edit({ sketch })} />
        </Section>
      )}
      {record?.sketch && open !== "sketch" && !sketchIsEmpty(record.sketch) && (
        <button type="button" onClick={() => setOpen("sketch")} className="block w-full overflow-hidden rounded-lg border border-line hover:border-line-strong" aria-label={t(l("Edit architecture sketch", "编辑架构草图"))}>
          <SketchSvg sketch={record.sketch} colors={colors} label={t(l("Architecture sketch", "架构草图"))} className="max-h-56 w-full" />
        </button>
      )}
      {!!record?.attachments.length && (
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {record.attachments.map((a) => <Thumb key={a.id} image={a} onRemove={() => void useNotebook.getState().removeImage(record.id, a.id)} />)}
        </ul>
      )}
      {runs.length > 0 && (
        <Section title={l("Recorded runs", "记录的运行")}>
          <div className="space-y-2">
            {runs.map((r) => (
              <RunCard key={r.id} run={r} actions={<button type="button" className="hover:text-red" onClick={() => edit((x) => ({ runs: x.runs.filter((y) => y.id !== r.id) }))}>{t(l("Remove", "移除"))}</button>} />
            ))}
          </div>
        </Section>
      )}
      {open === "links" && record && (
        <Section title={l("Connections", "关联")} onClose={() => setOpen(null)}><Connections record={record} /></Section>
      )}
      {open === "versions" && record && (
        <Section title={l("Design history", "设计历史")} onClose={() => setOpen(null)}><VersionHistory record={record} /></Section>
      )}

      <div className="flex flex-wrap items-center gap-1.5">
        {readRun && !inNotebook && (
          <Button size="sm" disabled={disabled} onClick={() => edit((r) => ({ runs: [{ ...readRun(), id: newId("run"), at: Date.now() }, ...r.runs] }))}>{t(l("Record current run", "记录当前运行"))}</Button>
        )}
        {design && <Button size="sm" disabled={disabled} aria-expanded={open === "sketch"} onClick={() => toggle("sketch")}>{t(l("Sketch", "画板"))}</Button>}
        <AddImageButton activity={activity} />
        {design && <Button size="sm" disabled={!record} aria-expanded={open === "versions"} onClick={() => toggle("versions")}>{t(l("History", "历史"))} {count(versionCount)}</Button>}
        <Button size="sm" disabled={!record} aria-expanded={open === "links"} onClick={() => toggle("links")}>{t(l("Connect", "关联"))} {count(record?.links.length ?? 0)}</Button>
        <span className="ml-auto"><BookmarkButton activity={activity} seed={seed} /></span>
      </div>
      <TagEditor tags={record?.tags ?? []} disabled={disabled} onChange={(tags) => edit({ tags })} />

      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 border-t border-line pt-2.5">
        <SaveStatus id={activity.id} />
        {record && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-faint">
            {words > 0 && <span>{t(l(`${words} words`, `${words} 字`))}</span>}
            <span>{t(l("Started", "创建于"))} {when(record.createdAt)}</span>
            <button type="button" className="text-muted hover:text-fg" onClick={() => exportNotesMarkdown([{ record, sourceRun }], lang).then(() => setExportFailed(false), () => setExportFailed(true))}>{t(l("Export Markdown", "导出 Markdown"))}</button>
            {!inNotebook && <Link href={`/notebook?note=${encodeURIComponent(record.id)}`} className="text-muted hover:text-fg">{t(l("Open in My Notebook", "在我的笔记本中打开"))} →</Link>}
            {inNotebook && (confirmTrash ? (
              <span className="flex gap-2">
                <button type="button" className="text-red hover:underline" onClick={() => edit({ deletedAt: Date.now() })}>{t(l("Move to trash", "移到回收站"))}</button>
                <button type="button" className="hover:text-fg" onClick={() => setConfirmTrash(false)}>{t(l("Keep", "保留"))}</button>
              </span>
            ) : (
              <button type="button" className="text-muted hover:text-red" onClick={() => setConfirmTrash(true)}>{t(l("Delete…", "删除…"))}</button>
            ))}
          </div>
        )}
      </div>
      {exportFailed && <p role="status" className="text-[12px] text-red">{t(l("The export failed. Your note is unchanged.", "导出失败，笔记没有改动。"))}</p>}
    </div>
  );
}
