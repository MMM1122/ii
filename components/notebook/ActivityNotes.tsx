"use client";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useId, useRef, useState } from "react";
import { useT, l } from "@/lib/i18n";
import { hasContent, isUsed, wordCount } from "@/lib/notebook/records";
import type { Activity } from "@/lib/notebook/types";
import { useNotebook } from "@/store/notebook";
import { NoteWorkspace } from "./NoteWorkspace";
import { SaveStatus } from "./SaveStatus";

interface Props {
  activity: Activity;
  /** "journal" is the full-width design journal; "note" is a small button that expands in place. */
  variant?: "journal" | "note";
  className?: string;
  defaultOpen?: boolean;
}

function Panel({ activity, variant = "note", className = "", defaultOpen = false, requested }: Props & { requested: boolean }) {
  const { t } = useT();
  const id = useId();
  const root = useRef<HTMLDivElement | null>(null);
  const record = useNotebook((s) => s.records[activity.id]);
  const [open, setOpen] = useState(requested || defaultOpen);
  const [touched, setTouched] = useState(false);
  // Follow a link that asks for this note while the page is already open.
  const [lastRequest, setLastRequest] = useState(requested);
  if (requested !== lastRequest) {
    setLastRequest(requested);
    if (requested) setOpen(true);
  }
  useEffect(() => {
    if (requested) root.current?.scrollIntoView({ block: "center" });
  }, [requested]);

  const used = !!record && !record.deletedAt && isUsed(record);
  const words = record && used && hasContent(record) ? wordCount(record) : 0;
  const toggle = () => {
    setTouched(true);
    setOpen((o) => !o);
  };
  const chevron = <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true" className={`shrink-0 transition-transform ${open ? "rotate-90" : ""}`}><path d="M3 1.5 6.8 5 3 8.5" fill="none" stroke="currentColor" strokeWidth="1.4" /></svg>;
  const preview = record && used ? (record.body.trim() || Object.values(record.fields).find((v) => v?.trim()) || "").split("\n")[0] : "";

  if (variant === "journal") {
    return (
      <div ref={root} className={`rounded-lg border ${open ? "border-line-strong" : "border-line"} bg-panel-2/30 ${className}`}>
        <button type="button" onClick={toggle} aria-expanded={open} aria-controls={id} className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left text-muted hover:text-fg">
          {chevron}
          <span className="shrink-0 text-[13px] font-medium text-fg">{t(l("My Design Journal", "我的设计日志"))}</span>
          <span className="min-w-0 flex-1 truncate text-[12px] text-faint">{!open && preview}</span>
          {open ? <SaveStatus id={activity.id} /> : words > 0 && <span className="shrink-0 font-mono text-[11px] text-faint">{t(l(`${words} words`, `${words} 字`))}</span>}
        </button>
        {open && <div id={id} className="border-t border-line p-3"><NoteWorkspace activity={activity} autoFocus={touched} /></div>}
      </div>
    );
  }
  return (
    <div ref={root} className={className}>
      <button type="button" onClick={toggle} aria-expanded={open} aria-controls={id} className="inline-flex items-center gap-1.5 rounded-md py-1 text-[12px] text-muted hover:text-fg">
        {chevron}
        {t(l("My notes", "我的笔记"))}
        {used && <span className="h-1.5 w-1.5 rounded-full bg-cyan" role="img" aria-label={t(l("has notes", "已有笔记"))} />}
      </button>
      {open && <div id={id} className="mt-1.5 max-w-4xl rounded-lg border border-line-strong bg-panel-2/30 p-3"><NoteWorkspace activity={activity} autoFocus={touched} /></div>}
    </div>
  );
}

function FromUrl(props: Props) {
  return <Panel {...props} requested={useSearchParams().get("notes") === props.activity.id} />;
}

/** Expandable note beside a learning activity. Opens by itself when a link from My Notebook asks for it. */
export function ActivityNotes(props: Props) {
  // Reading the URL needs a Suspense boundary, so the rest of the page can still be prerendered.
  return (
    <Suspense fallback={<Panel {...props} requested={false} />}>
      <FromUrl {...props} />
    </Suspense>
  );
}
