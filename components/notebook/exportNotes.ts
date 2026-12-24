"use client";
import { topicFromLink } from "@/lib/notebook/activities";
import { notebookToMarkdown, recordTitle, recordToMarkdown, type MarkdownItem } from "@/lib/notebook/markdown";
import { buildBackup, type Backup } from "@/lib/progress/backup";
import { download, toJson } from "@/lib/research/export";
import type { Lang } from "@/store/settings";
import { useSettings } from "@/store/settings";
import { useNotebook } from "@/store/notebook";

const today = () => new Date().toISOString().slice(0, 10);

/** Downloads one note, or several as one file, with their links and design history. */
export async function exportNotesMarkdown(items: MarkdownItem[], lang: Lang): Promise<void> {
  const store = useNotebook.getState();
  await Promise.all(items.filter((i) => i.record.rev > 0 && !store.versions[i.record.id]).map((i) => store.loadVersions(i.record.id)));
  const { records, versions } = useNotebook.getState();
  const all = Object.values(records).filter((r) => !r.deletedAt);
  const name = (to: string) => {
    const topic = topicFromLink(to);
    if (topic) return topic.title[lang];
    return records[to] && !records[to].deletedAt ? recordTitle(records[to], lang) : null;
  };
  const full = items.map((i): MarkdownItem => {
    const own = i.record.links.flatMap((x) => (name(x.to) ? [{ name: name(x.to)!, note: x.note }] : []));
    const back = all.filter((r) => !i.record.links.some((x) => x.to === r.id)).flatMap((r) => r.links.filter((x) => x.to === i.record.id).map((x) => ({ name: recordTitle(r, lang), note: x.note })));
    return { ...i, versions: versions[i.record.id], links: [...own, ...back] };
  });
  const text = full.length === 1 ? recordToMarkdown(full[0], lang, window.location.origin) : notebookToMarkdown(full, lang, window.location.origin);
  const slug = full.length === 1 ? recordTitle(full[0].record, lang).slice(0, 50).replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || "note" : "my-notebook";
  download(`${slug}-${today()}.md`, text, "text/markdown");
}

/**
 * Downloads one file with everything the site keeps in this browser. If the notes
 * cannot be read, `strict` stops instead of producing a backup without them.
 */
export async function downloadBackup(strict: boolean): Promise<{ notes: boolean }> {
  let notebook: Backup["notebook"];
  try {
    notebook = await useNotebook.getState().backup();
  } catch (e) {
    if (strict) throw e;
  }
  const backup = buildBackup((k) => window.localStorage.getItem(k), new Date(), notebook);
  download(`invisible-internet-backup-${today()}.json`, toJson(backup), "application/json");
  if (notebook) useSettings.getState().markBackup();
  return { notes: !!notebook };
}
