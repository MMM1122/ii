"use client";
import { useEffect, useRef, useState } from "react";
import { Button, Panel } from "@/components/ui/primitives";
import { useT, l, type Text } from "@/lib/i18n";
import { mergeResearch } from "@/lib/notebook/backup";
import { parseBackup } from "@/lib/progress/backup";
import { useNotebook } from "@/store/notebook";
import { useResearch } from "@/store/research";
import { useSettings } from "@/store/settings";
import { downloadBackup } from "./exportNotes";

export const RESTORE_ERRORS: Record<string, Text> = {
  "not-json": l("That file is not valid JSON.", "该文件不是有效的 JSON。"),
  "not-backup": l("That file is not a backup from this site.", "该文件不是本网站的备份。"),
  empty: l("The backup contains no data for this site.", "该备份不包含本网站的数据。"),
  "bad-notebook": l("The notes in this file are damaged, so nothing was restored.", "该文件中的笔记已损坏，未恢复任何内容。"),
  "newer-notebook": l("This backup was made by a newer version of the site. Reload the page and try again.", "该备份由网站的更新版本创建。请刷新页面后重试。"),
};

/** Whether the browser has promised not to clear this site's data on its own. */
function useStorageProtection() {
  const [state, setState] = useState<"unknown" | "protected" | "normal" | "refused">("unknown");
  useEffect(() => {
    navigator.storage?.persisted?.().then((p) => setState(p ? "protected" : "normal"), () => {});
  }, []);
  return { state, ask: () => navigator.storage.persist().then((p) => setState(p ? "protected" : "refused"), () => setState("refused")) };
}

export function BackupPanel() {
  const { t, lang } = useT();
  const ready = useNotebook((s) => s.status === "ready");
  const newer = useNotebook((s) => s.newerRecords);
  const lastBackupAt = useSettings((s) => s.lastBackupAt);
  const file = useRef<HTMLInputElement | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: Text } | null>(null);
  const [busy, setBusy] = useState(false);
  const storage = useStorageProtection();

  const save = async () => {
    setBusy(true);
    try {
      await downloadBackup(true);
      setMessage({ ok: true, text: l("Backup downloaded. Keep the file somewhere outside this browser.", "备份已下载。请将文件保存在浏览器之外的地方。") });
    } catch {
      setMessage({ ok: false, text: l("The backup could not be made. Your notes are unchanged.", "无法创建备份，笔记没有改动。") });
    }
    setBusy(false);
  };
  const restore = async (f: File) => {
    setBusy(true);
    try {
      const parsed = parseBackup(await f.text());
      if (!parsed.ok) {
        setMessage({ ok: false, text: RESTORE_ERRORS[parsed.error] ?? l("The backup has a section that cannot be read.", "备份中有无法读取的部分。") });
      } else {
        const r = await useNotebook.getState().restoreBackup(parsed.notebook ?? { records: [], versions: [], blobs: [] });
        const research = parsed.entries.find(([k]) => k === "ii-research");
        if (research) useResearch.setState((s) => mergeResearch(s, (JSON.parse(research[1]) as { state: unknown }).state));
        setMessage({ ok: true, text: l(`Restored: ${r.added} added, ${r.updated} updated, ${r.kept} already up to date. Research entries were merged too.`, `恢复完成：新增 ${r.added} 条，更新 ${r.updated} 条，${r.kept} 条无需更新。研究条目也已合并。`) });
      }
    } catch {
      setMessage({ ok: false, text: l("The restore did not finish. Your existing notes are unchanged.", "恢复未完成，现有笔记没有改动。") });
    }
    setBusy(false);
  };

  return (
    <Panel title={l("Keep your notes safe", "保护你的笔记")}>
      <p className="text-[13px] leading-relaxed text-muted">
        {t(l(
          "Notes are stored only in this browser on this device. They are never sent to a server, so they do not follow you to another browser, and clearing site data deletes them. Download a backup regularly.",
          "笔记只保存在这台设备的这个浏览器中，不会发送到任何服务器。因此换用其他浏览器时看不到它们，清除网站数据会将其删除。请定期下载备份。",
        ))}
      </p>
      <p className="mt-2 text-[12px] text-faint">
        {t(l("Last backup", "上次备份"))}: {lastBackupAt ? new Date(lastBackupAt).toLocaleString(lang === "zh" ? "zh-CN" : "en-CA", { dateStyle: "medium", timeStyle: "short" }) : t(l("none yet", "尚无"))}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button variant="primary" disabled={!ready || busy} onClick={() => void save()}>{t(l("Download backup", "下载备份"))}</Button>
        <Button disabled={!ready || busy} onClick={() => file.current?.click()}>{t(l("Restore from file…", "从文件恢复…"))}</Button>
        <input ref={file} type="file" accept="application/json,.json" className="sr-only" tabIndex={-1} aria-label={t(l("Backup file", "备份文件"))}
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) void restore(f);
          }}
        />
      </div>
      {message && <p role="status" className={`mt-3 border-l-2 pl-2.5 text-[12.5px] leading-relaxed ${message.ok ? "border-teal/60 text-teal" : "border-red/60 text-red"}`}>{t(message.text)}</p>}
      <p className="mt-3 text-[11.5px] leading-relaxed text-faint">
        {t(l("The file also holds your progress and settings. Restoring here only adds notes: if a note differs, the newer text wins and the other is kept in its history.", "备份文件还包含学习进度和设置。在此恢复只会添加笔记：若内容不同，以较新的为准，另一份会保留在历史中。"))}
      </p>
      {newer > 0 && <p className="mt-2 text-[12px] text-amber">{t(l(`${newer} notes were saved by a newer version of the site. Reload the page to see them.`, `有 ${newer} 条笔记由网站的更新版本保存。请刷新页面查看。`))}</p>}
      {storage.state !== "unknown" && (
        <div className="mt-3 border-t border-line pt-3 text-[12px] leading-relaxed text-muted">
          {storage.state === "protected" ? (
            t(l("This browser has agreed not to clear your notes when disk space runs low.", "此浏览器已同意在磁盘空间不足时不清除你的笔记。"))
          ) : (
            <>
              <p>{storage.state === "refused" ? t(l("The browser declined for now. Backups are the safest protection.", "浏览器暂时拒绝了请求。备份是最可靠的保护。")) : t(l("When disk space runs low, a browser may clear stored data.", "磁盘空间不足时，浏览器可能会清除已存储的数据。"))}</p>
              {storage.state === "normal" && <Button size="sm" className="mt-2" onClick={() => void storage.ask()}>{t(l("Ask this browser to keep them", "请求浏览器保留笔记"))}</Button>}
            </>
          )}
        </div>
      )}
    </Panel>
  );
}
