"use client";
import { useEffect, useState } from "react";
import { usePalette } from "@/components/simulation/hooks";
import { Button } from "@/components/ui/primitives";
import { useT, l, type Text } from "@/lib/i18n";
import { diffContent, diffIsEmpty, type SketchDiff } from "@/lib/notebook/diff";
import { FIELD_META, versionName } from "@/lib/notebook/labels";
import { contentOf, hasContent, sameContent } from "@/lib/notebook/records";
import { emptySketch, sketchIsEmpty, type NotebookRecord, type NotebookVersion, type RecordContent } from "@/lib/notebook/types";
import { useNotebook } from "@/store/notebook";
import { SketchSvg } from "./SketchSvg";

const NONE: NotebookVersion[] = [];
const FIELD = "w-full rounded-md border border-line bg-bg px-2.5 py-1.5 text-[13px] text-fg outline-none placeholder:text-faint focus:border-cyan/60";

function SketchChanges({ diff }: { diff: SketchDiff }) {
  const { t } = useT();
  const rows: [Text, string][] = [
    [l("Added", "新增"), [...diff.added, ...diff.edgesAdded].join(", ")],
    [l("Removed", "删除"), [...diff.removed, ...diff.edgesRemoved].join(", ")],
    [l("Renamed", "重命名"), diff.renamed.map((r) => `${r.from} → ${r.to}`).join(", ")],
    [l("Moved", "移动"), diff.moved ? String(diff.moved) : ""],
    [l("Freehand strokes", "手绘笔画"), diff.strokesAdded || diff.strokesRemoved ? `+${diff.strokesAdded} −${diff.strokesRemoved}` : ""],
  ];
  return (
    <dl className="mt-1.5 space-y-0.5 text-[12.5px]">
      {rows.filter(([, v]) => v).map(([k, v], i) => (
        <div key={i} className="flex gap-2"><dt className="shrink-0 text-faint">{t(k)}</dt><dd className="text-fg">{v}</dd></div>
      ))}
    </dl>
  );
}

function Compare({ from, to, fromName, toName }: { from: RecordContent; to: RecordContent; fromName: string; toName: string }) {
  const { t } = useT();
  const colors = usePalette();
  const d = diffContent(from, to);
  if (diffIsEmpty(d)) return <p className="text-[12.5px] text-muted">{t(l("These two versions are identical.", "这两个版本完全相同。"))}</p>;
  const name = (f: (typeof d.texts)[number]["field"]) => t(f === "title" ? l("Title", "标题") : f === "body" ? l("Notes", "笔记") : FIELD_META[f].label);
  return (
    <div className="space-y-3">
      {d.texts.map((x) => (
        <div key={x.field}>
          <p className="text-[11px] uppercase tracking-wider text-faint">{name(x.field)}</p>
          <div className="mt-1 overflow-hidden rounded-md border border-line bg-bg text-[12.5px] leading-relaxed">
            {x.lines.map((ln, i) => (
              <div key={i} className={`flex gap-2 px-2 ${ln.kind === "add" ? "bg-teal/10" : ln.kind === "del" ? "bg-red/10" : ""}`}>
                <span aria-hidden="true" className={`w-3 shrink-0 select-none font-mono ${ln.kind === "add" ? "text-teal" : ln.kind === "del" ? "text-red" : "text-faint"}`}>{ln.kind === "add" ? "+" : ln.kind === "del" ? "−" : ""}</span>
                <span className={`min-w-0 whitespace-pre-wrap break-words ${ln.kind === "same" ? "text-muted" : "text-fg"}`}>
                  {ln.kind !== "same" && <span className="sr-only">{t(ln.kind === "add" ? l("Added: ", "新增：") : l("Removed: ", "删除："))}</span>}
                  {ln.text || " "}
                </span>
              </div>
            ))}
          </div>
        </div>
      ))}
      {d.sketch && (
        <div>
          <p className="text-[11px] uppercase tracking-wider text-faint">{t(l("Architecture sketch", "架构草图"))}</p>
          <div className="mt-1 grid gap-2 sm:grid-cols-2">
            {([[from, fromName], [to, toName]] as const).map(([c, label], i) => (
              <figure key={i} className="rounded-md border border-line p-1.5">
                <SketchSvg sketch={c.sketch ?? emptySketch()} colors={colors} label={label} className="h-32 w-full" />
                <figcaption className="mt-1 truncate text-[11px] text-faint">{label}{sketchIsEmpty(c.sketch) ? ` · ${t(l("empty", "空"))}` : ""}</figcaption>
              </figure>
            ))}
          </div>
          <SketchChanges diff={d.sketch} />
        </div>
      )}
      {(d.imagesAdded.length > 0 || d.imagesRemoved.length > 0) && (
        <p className="text-[12.5px] text-muted">
          {t(l("Images", "图片"))}: {[...d.imagesAdded.map((n) => `+ ${n}`), ...d.imagesRemoved.map((n) => `− ${n}`)].join(", ")}
        </p>
      )}
    </div>
  );
}

/** Named, immutable snapshots of a design: save, compare, restore. */
export function VersionHistory({ record }: { record: NotebookRecord }) {
  const { t, lang } = useT();
  const versions = useNotebook((s) => s.versions[record.id]) ?? NONE;
  const loadVersions = useNotebook((s) => s.loadVersions);
  const snapshot = useNotebook((s) => s.snapshot);
  const restoreVersion = useNotebook((s) => s.restoreVersion);
  const [name, setName] = useState("");
  const [reason, setReason] = useState("");
  const [compare, setCompare] = useState<string | null>(null);
  const [against, setAgainst] = useState("current");
  const [message, setMessage] = useState<{ ok: boolean; text: Text } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    loadVersions(record.id).catch(() => setMessage({ ok: false, text: l("The versions could not be loaded.", "无法加载版本。") }));
  }, [record.id, loadVersions]);

  const when = (ms: number) => new Date(ms).toLocaleString(lang === "zh" ? "zh-CN" : "en-CA", { dateStyle: "medium", timeStyle: "short" });
  const unchanged = versions[0] && sameContent(versions[0].content, record);
  const label = (v: NotebookVersion) => t(versionName(v.name));
  const run = async (work: () => Promise<void>, done: Text) => {
    setBusy(true);
    try {
      await work();
      setMessage({ ok: true, text: done });
    } catch {
      setMessage({ ok: false, text: l("That did not work. Your current text has not been changed.", "操作未成功，当前内容没有被改动。") });
    }
    setBusy(false);
  };
  const base = versions.find((v) => v.id === compare);
  const other = versions.find((v) => v.id === against);

  return (
    <div className="space-y-3">
      <form
        className="space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          void run(async () => {
            await snapshot(record.id, name.trim(), reason.trim());
            setName("");
            setReason("");
          }, l("Version saved.", "版本已保存。"));
        }}
      >
        <input aria-label={t(l("Version name", "版本名称"))} value={name} onChange={(e) => setName(e.target.value)} placeholder={t(l("Name this version, e.g. “Single leader”", "为此版本命名，例如“单一领导者”"))} className={FIELD} />
        <textarea aria-label={t(l("Why the design changed", "设计为何改变"))} value={reason} onChange={(e) => setReason(e.target.value)} rows={2} placeholder={t(l("What changed, and why? (optional)", "改变了什么？为什么？（可选）"))} className={`${FIELD} resize-y`} />
        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" size="sm" variant="primary" disabled={busy || !name.trim() || !hasContent(record) || unchanged}>{t(l("Save version", "保存版本"))}</Button>
          {unchanged && <span className="text-[11.5px] text-faint">{t(l("Nothing has changed since the latest version.", "自最新版本以来没有变化。"))}</span>}
        </div>
      </form>
      {message && <p role="status" className={`text-[12px] ${message.ok ? "text-teal" : "text-red"}`}>{t(message.text)}</p>}
      {versions.length > 0 && (
        <ol className="space-y-2">
          {versions.map((v) => (
            <li key={v.id} className="rounded-md border border-line bg-bg/40 p-2.5">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                <span className={`text-[13px] ${v.kind === "named" ? "text-fg" : "text-muted"}`}>{label(v)}</span>
                <span className="font-mono text-[10.5px] text-faint">{when(v.createdAt)}</span>
              </div>
              {v.reason && <p className="mt-0.5 whitespace-pre-wrap text-[12.5px] leading-relaxed text-muted">{v.reason}</p>}
              <div className="mt-1.5 flex flex-wrap gap-2">
                <Button size="sm" variant="ghost" aria-expanded={compare === v.id} onClick={() => { setCompare(compare === v.id ? null : v.id); setAgainst("current"); }}>{compare === v.id ? t(l("Hide comparison", "收起比较")) : t(l("Compare", "比较"))}</Button>
                <Button size="sm" variant="ghost" disabled={busy || sameContent(v.content, record)} onClick={() => void run(() => restoreVersion(v), l("Version restored. The text you had before is kept as its own version.", "版本已恢复。之前的内容已另存为一个版本。"))}>{t(l("Restore", "恢复"))}</Button>
              </div>
              {base?.id === v.id && (
                <div className="mt-2 border-t border-line pt-2">
                  <label className="mb-2 flex items-center gap-2 text-[12px] text-muted">
                    {t(l("Compared with", "对比"))}
                    <select value={other ? against : "current"} onChange={(e) => setAgainst(e.target.value)} className="h-7 min-w-0 flex-1 rounded-md border border-line bg-bg px-1.5 text-[12px] text-fg">
                      <option value="current">{t(l("Current text", "当前内容"))}</option>
                      {versions.filter((x) => x.id !== v.id).map((x) => <option key={x.id} value={x.id}>{label(x)} · {when(x.createdAt)}</option>)}
                    </select>
                  </label>
                  {/* Always read from the older side to the newer one. */}
                  {other && other.createdAt < v.createdAt
                    ? <Compare from={other.content} to={v.content} fromName={label(other)} toName={label(v)} />
                    : <Compare from={v.content} to={other ? other.content : contentOf(record)} fromName={label(v)} toName={other ? label(other) : t(l("Current text", "当前内容"))} />}
                </div>
              )}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
