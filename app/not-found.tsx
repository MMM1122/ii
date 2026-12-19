import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-[720px] flex-col items-start px-5 py-24">
      <p className="font-mono text-[12px] uppercase tracking-[0.2em] text-red">404 · destination unreachable</p>
      <h1 className="mt-4 text-[32px] font-semibold tracking-tight text-fg">No route to this page</h1>
      <p className="mt-3 max-w-lg text-[14.5px] leading-relaxed text-muted">
        Every router on the path looked up this address and found no matching entry, so the request was dropped. The page may have moved, or the link may contain a typo.
      </p>
      <p className="mt-1 text-[13px] text-faint">找不到这个页面：路由表中没有匹配的条目。</p>
      <div className="mt-8 flex flex-wrap gap-2">
        <Link href="/" className="rounded-md bg-cyan px-4 py-2 text-[13px] font-medium text-bg hover:opacity-90">Back to the Living Internet</Link>
        <Link href="/learn" className="rounded-md border border-line-strong px-4 py-2 text-[13px] text-fg hover:border-cyan">Open the roadmap</Link>
      </div>
    </div>
  );
}
