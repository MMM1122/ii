"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Logo } from "./Logo";
import { useSettings } from "@/store/settings";
import { useT, l } from "@/lib/i18n";

export const NAV_ITEMS = [
  { href: "/learn", label: l("Learn", "学习") },
  { href: "/playground", label: l("Playground", "实验场") },
  { href: "/journey", label: l("Packet Journey", "数据包旅程") },
  { href: "/protocols", label: l("Protocols", "协议解剖") },
  { href: "/math-lab", label: l("Math Lab", "数学实验室") },
  { href: "/security-lab", label: l("Security Lab", "安全实验室") },
  { href: "/practice", label: l("Practice", "练习") },
  { href: "/advanced", label: l("Advanced", "进阶") },
  { href: "/research", label: l("Research", "研究笔记") },
];

export function Nav() {
  const pathname = usePathname();
  const { t, lang } = useT();
  const setLang = useSettings((s) => s.setLang);
  const theme = useSettings((s) => s.theme);
  const toggleTheme = useSettings((s) => s.toggleTheme);
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-bg/80 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-[1440px] items-center gap-3 px-5 xl:gap-6">
        <Link href="/" className="flex shrink-0 items-center gap-2.5 whitespace-nowrap text-[15px] font-medium tracking-tight text-fg" onClick={() => setOpen(false)}>
          <Logo />
          <span>The Invisible Internet</span>
        </Link>
        <nav className="hidden flex-1 items-center lg:flex xl:gap-1" aria-label="Main">
          {NAV_ITEMS.map((item) => {
            const active = pathname === item.href || pathname.startsWith(item.href + "/");
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`whitespace-nowrap rounded-md px-1.5 py-1.5 text-[13px] transition-colors xl:px-2.5 ${active ? "bg-panel-2 text-fg" : "text-muted hover:text-fg"}`}
              >
                {t(item.label)}
              </Link>
            );
          })}
        </nav>
        <div className="ml-auto flex shrink-0 items-center gap-1.5 whitespace-nowrap lg:ml-0">
          <Link
            href="/notebook"
            onClick={() => setOpen(false)}
            aria-label={t(l("My Notebook", "我的笔记本"))}
            title={t(l("My Notebook", "我的笔记本"))}
            aria-current={pathname === "/notebook" ? "page" : undefined}
            className={`rounded-md border p-1.5 hover:border-line-strong hover:text-fg ${pathname === "/notebook" ? "border-line-strong bg-panel-2 text-fg" : "border-line text-muted"}`}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7 3.5h11.5v17H7a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2ZM9 3.5v17M12.5 8h3M12.5 11.5h3M3.5 8H6M3.5 12H6M3.5 16H6" /></svg>
          </Link>
          <button
            type="button"
            onClick={() => setLang(lang === "en" ? "zh" : "en")}
            className="rounded-md border border-line px-2 py-1 font-mono text-[12px] text-muted hover:border-line-strong hover:text-fg"
            aria-label={lang === "en" ? "中文 · 切换到中文" : "EN · Switch to English"}
          >
            {lang === "en" ? "中文" : "EN"}
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            className="rounded-md border border-line p-1.5 text-muted hover:border-line-strong hover:text-fg"
            aria-label={t(l("Toggle theme", "切换主题"))}
          >
            {theme === "dark" ? (
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>
            ) : (
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" /></svg>
            )}
          </button>
          <button
            type="button"
            className="rounded-md border border-line p-1.5 text-muted lg:hidden"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            aria-label={t(l("Menu", "菜单"))}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
          </button>
        </div>
      </div>
      {open && (
        <nav className="border-t border-line px-5 py-3 lg:hidden" aria-label="Mobile">
          <div className="grid grid-cols-2 gap-1">
            {[{ href: "/", label: l("Living Internet", "活的互联网") }, ...NAV_ITEMS, { href: "/notebook", label: l("My Notebook", "我的笔记本") }, { href: "/resources", label: l("Resources", "学习资源") }].map((item) => (
              <Link key={item.href} href={item.href} onClick={() => setOpen(false)} className={`rounded-md px-2.5 py-2 text-sm ${pathname === item.href ? "bg-panel-2 text-fg" : "text-muted"}`}>
                {t(item.label)}
              </Link>
            ))}
          </div>
        </nav>
      )}
    </header>
  );
}
