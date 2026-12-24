/** Markdown export. Plain text in, plain text out. */
import type { L } from "../i18n/plain";
import { l } from "../i18n/plain";
import { FIELD_META, MODULE_LABEL, versionName } from "./labels";
import { sketchToMermaid } from "./sketch";
import { FIELD_IDS, sketchIsEmpty, type NotebookRecord, type NotebookVersion, type SimRun } from "./types";

type Lang = "en" | "zh";
const pick = (x: L | string, lang: Lang) => (typeof x === "string" ? x : x[lang] || x.en);

export interface MarkdownItem {
  record: NotebookRecord;
  /** Text and run that live on the Research page. */
  sourceText?: string;
  sourceRun?: SimRun | null;
  versions?: NotebookVersion[];
  /** Resolved names of linked notes, including links pointing here. */
  links?: { name: string; note: string }[];
}

const cell = (v: unknown) => String(v).replace(/\|/g, "\\|").replace(/\n/g, " ");
/** A fence longer than any run of backticks inside. */
function fence(info: string, text: string) {
  const longest = Math.max(2, ...(text.match(/`+/g) ?? []).map((x) => x.length));
  const f = "`".repeat(longest + 1);
  return `${f}${info}\n${text}\n${f}`;
}
const date = (t: number, lang: Lang) => (t ? new Date(t).toISOString().replace("T", " ").slice(0, 16) + " UTC" : pick(l("not recorded", "未记录"), lang));

export function recordTitle(r: NotebookRecord, lang: Lang): string {
  return r.title.trim() || pick(r.question, lang) || r.body.trim().split("\n")[0]?.slice(0, 80) || pick(l("Untitled note", "未命名笔记"), lang);
}

function runTable(run: SimRun, lang: Lang): string {
  const rows = [...Object.entries(run.params).map(([k, v]) => [pick(l("parameter", "参数"), lang), k, v]), ...Object.entries(run.metrics).map(([k, v]) => [pick(l("result", "结果"), lang), k, v])];
  return [`**${cell(run.label)}** · ${date(run.at, lang)}`, "", `| ${pick(l("Kind", "类型"), lang)} | ${pick(l("Name", "名称"), lang)} | ${pick(l("Value", "值"), lang)} |`, "| --- | --- | --- |", ...rows.map((r) => `| ${r.map(cell).join(" | ")} |`)].join("\n");
}

export function recordToMarkdown(item: MarkdownItem, lang: Lang, origin = "", level = 1): string {
  const { record: r } = item;
  const T = (en: string, zh: string) => pick(l(en, zh), lang);
  const h = (n: number, text: string) => `${"#".repeat(Math.min(6, level + n))} ${text.replace(/\n/g, " ")}`;
  const out: string[] = [h(0, recordTitle(r, lang)), ""];
  const question = pick(r.question, lang);
  if (question && r.title.trim()) out.push(`> ${question}`, "");
  out.push(
    `- ${T("Source", "来源")}: ${pick(MODULE_LABEL[r.module], lang)}${r.module === "independent" ? "" : ` · ${pick(r.topic, lang)}`}`,
    `- ${T("Created", "创建")}: ${date(r.createdAt, lang)}`,
    `- ${T("Modified", "修改")}: ${date(r.updatedAt, lang)}`,
  );
  if (r.tags.length) out.push(`- ${T("Tags", "标签")}: ${r.tags.map((x) => `#${x.replace(/\s+/g, "-")}`).join(" ")}`);
  if (r.module !== "independent") out.push(`- ${T("Activity", "学习活动")}: ${origin}${r.href}`);
  out.push("");
  const section = (title: string, body: string) => out.push(h(1, title), "", body.trim(), "");
  if (item.sourceText?.trim()) section(r.module === "open-question" ? T("Working hypothesis", "工作假设") : T("Research entry", "研究条目"), item.sourceText);
  if (r.body.trim()) section(T("Notes", "笔记"), r.body);
  for (const f of FIELD_IDS) if (r.fields[f]?.trim()) section(pick(FIELD_META[f].label, lang), r.fields[f]!);
  if (!sketchIsEmpty(r.sketch)) {
    const strokes = r.sketch!.strokes.length;
    const parts = r.sketch!.nodes.length ? [fence("mermaid", sketchToMermaid(r.sketch!))] : [];
    if (strokes) parts.push(`_${T(`${strokes} freehand stroke(s) are not included. Export the sketch as SVG or PNG to keep them.`, `未包含 ${strokes} 笔手绘内容。可将草图导出为 SVG 或 PNG 以保留。`)}_`);
    section(T("Architecture sketch", "架构草图"), parts.join("\n\n"));
  }
  if (r.attachments.length) section(T("Images", "图片"), [...r.attachments.map((a) => `- ${a.name}`), "", `_${T("Images are kept in the JSON backup, not in Markdown.", "图片保存在 JSON 备份中，不包含在 Markdown 里。")}_`].join("\n"));
  const runs = [...(item.sourceRun ? [item.sourceRun] : []), ...r.runs.filter((x) => x.id !== item.sourceRun?.id)];
  if (runs.length) section(T("Simulation runs", "模拟运行"), runs.map((x) => runTable(x, lang)).join("\n\n"));
  if (item.links?.length) section(T("Connections", "关联"), item.links.map((x) => `- ${x.name}${x.note ? `: ${x.note}` : ""}`).join("\n"));
  if (item.versions?.length) section(T("Design history", "设计历史"), item.versions.map((v) => `- ${date(v.createdAt, lang)} · **${pick(versionName(v.name), lang)}**${v.reason ? `: ${v.reason.replace(/\n/g, " ")}` : ""}`).join("\n"));
  return out.join("\n").trimEnd() + "\n";
}

export function notebookToMarkdown(items: MarkdownItem[], lang: Lang, origin = "", now = new Date()): string {
  const head = [`# ${pick(l("My Notebook", "我的笔记本"), lang)}`, "", `The Invisible Internet · ${date(now.getTime(), lang)}`, ""];
  return [head.join("\n"), ...items.map((i) => recordToMarkdown(i, lang, origin, 2))].join("\n---\n\n");
}
