"use client";
import { useT, l } from "@/lib/i18n";
import { useNotebook } from "@/store/notebook";

/** Always says whether the note on screen is safely stored. */
export function SaveStatus({ id }: { id: string }) {
  const { t, lang } = useT();
  const status = useNotebook((s) => s.status);
  const save = useNotebook((s) => s.save[id]);
  const updatedAt = useNotebook((s) => ((s.records[id]?.rev ?? 0) > 0 ? s.records[id].updatedAt : 0));
  const flush = useNotebook((s) => s.flush);
  // A save made on this visit needs only the time; an older one needs its date.
  const time = (ms: number, today: boolean) => new Date(ms).toLocaleString(lang === "zh" ? "zh-CN" : "en-CA", today ? { timeStyle: "short" } : { dateStyle: "medium", timeStyle: "short" });
  const line = "inline-flex items-center gap-1.5 text-[11.5px]";
  const dot = (color: string) => <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full" style={{ background: color }} />;

  if (status === "loading") return <span className={`${line} text-faint`}>{t(l("Loading notes…", "正在加载笔记…"))}</span>;
  if (status !== "ready" || save?.state === "error") {
    return (
      <span role="status" className={`${line} text-red`}>
        {dot("var(--red)")}
        {t(l("Not saved", "未保存"))}
        {status === "ready" && <button type="button" className="underline underline-offset-2" onClick={() => void flush()}>{t(l("Try again", "重试"))}</button>}
      </span>
    );
  }
  if (save?.state === "pending" || save?.state === "saving") return <span className={`${line} text-muted`}>{dot("var(--amber)")}{t(l("Saving…", "正在保存…"))}</span>;
  if (updatedAt) return <span className={`${line} text-muted`}>{dot("var(--teal)")}{t(l("Saved in this browser", "已保存在本浏览器"))} · {time(save?.at ?? updatedAt, !!save)}</span>;
  return <span className={`${line} text-faint`}>{t(l("Saves automatically in this browser", "自动保存在本浏览器中"))}</span>;
}

/** Shown when the browser cannot store notes at all. */
export function StorageWarning() {
  const { t } = useT();
  const status = useNotebook((s) => s.status);
  if (status !== "unavailable" && status !== "newer") return null;
  return (
    <p role="alert" className="border-l-2 border-red/60 pl-2.5 text-[12.5px] leading-relaxed text-red">
      {status === "newer"
        ? t(l("Your notes were saved by a newer version of this site. Reload the page to use them; they have not been changed.", "你的笔记由本网站的更新版本保存。请刷新页面后使用；笔记没有被改动。"))
        : t(l("This browser is blocking local storage, for example in a private window. Anything you write here will be lost when you leave, so copy it somewhere safe.", "此浏览器阻止了本地存储（例如隐私窗口）。在此书写的内容会在离开后丢失，请另行保存。"))}
    </p>
  );
}
