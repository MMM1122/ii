"use client";
import Link from "next/link";
import { useT, l } from "@/lib/i18n";

export function Footer() {
  const { t } = useT();
  return (
    <footer className="border-t border-line">
      <div className="mx-auto flex max-w-[1440px] flex-col gap-3 px-5 py-6 text-[12px] text-faint md:flex-row md:items-center md:justify-between">
        <p>
          {t(
            l(
              "All simulations run locally in your browser on fictional networks. No requests are sent to external targets.",
              "所有模拟均在你的浏览器中本地运行，使用虚构网络，不会向任何外部目标发送请求。",
            ),
          )}
        </p>
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          <Link href="/notebook" className="hover:text-fg">{t(l("My Notebook", "我的笔记本"))}</Link>
          <Link href="/progress" className="hover:text-fg">{t(l("Your progress", "你的进度"))}</Link>
          <Link href="/glossary" className="hover:text-fg">{t(l("Glossary", "术语表"))}</Link>
          <Link href="/resources" className="hover:text-fg">{t(l("Resources", "学习资源"))}</Link>
          <Link href="/learn" className="hover:text-fg">{t(l("Roadmap", "学习路线"))}</Link>
          <span className="font-mono">{t(l("Educational MVP", "教学版 MVP"))}</span>
        </div>
      </div>
    </footer>
  );
}
