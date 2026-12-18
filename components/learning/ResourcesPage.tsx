"use client";
import { RESOURCES, type Resource } from "@/lib/content/resources";
import { useT, l } from "@/lib/i18n";
import { Note, PageHeader, SourceTag } from "@/components/ui/primitives";

const KIND_LABEL: Record<Resource["kind"], ReturnType<typeof l>> = {
  course: l("Course", "课程"),
  book: l("Textbook", "教材"),
  lab: l("Lab", "实验"),
  tool: l("Tool", "工具"),
  practice: l("Practice platform", "练习平台"),
};

export function ResourcesPage() {
  const { t } = useT();
  return (
    <div>
      <PageHeader
        eyebrow={l("Learning Resources", "学习资源")}
        title={l("Where to go next", "下一步去哪里")}
        lead={l(
          "Official sources and well-known learning platforms. This site links to them rather than reproducing their material.",
          "官方来源与知名学习平台。本站只提供链接，不复制其内容。",
        )}
      />
      <div className="mx-auto max-w-[1440px] px-5 py-8">
        <ul className="grid gap-4 md:grid-cols-2">
          {RESOURCES.map((r) => (
            <li key={r.id}>
              <a href={r.url} target="_blank" rel="noopener noreferrer" className="group flex h-full flex-col rounded-xl border border-line bg-panel p-5 transition-colors hover:border-line-strong">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] uppercase tracking-wider text-faint">{t(KIND_LABEL[r.kind])}</span>
                  {r.id === "ubc-317" && <SourceTag kind="verified" />}
                </div>
                <h2 className="mt-2 text-[16px] font-medium text-fg group-hover:text-cyan">{r.title} ↗</h2>
                <p className="text-[12.5px] text-muted">{r.org}</p>
                <p className="mt-3 text-[13.5px] leading-relaxed text-fg/90">{t(r.focus)}</p>
                <p className="mt-2 text-[13px] leading-relaxed text-muted">{t(r.use)}</p>
                <p className="mt-auto pt-3 font-mono text-[11px] text-faint">{new URL(r.url).host}</p>
              </a>
            </li>
          ))}
        </ul>
        <div className="mt-8">
          <Note tone="amber" title={l("Practise only where you are authorised", "只在获得授权的环境中练习")}>
            {t(
              l(
                "Security practice belongs in environments built for it, such as the platforms above or your own isolated lab. Every security experiment on this site runs locally against fictional systems and sends no requests anywhere.",
                "安全练习应当在专门搭建的环境中进行，例如上述平台或你自己的隔离实验环境。本站的所有安全实验都在本地针对虚构系统运行，不会向任何地方发送请求。",
              ),
            )}
          </Note>
        </div>
      </div>
    </div>
  );
}
