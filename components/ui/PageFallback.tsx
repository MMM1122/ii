/** Static skeleton shown while a client-rendered lab page reads its URL parameters. */
export function PageFallback() {
  return (
    <div className="mx-auto max-w-[1440px] px-5 py-10" role="status" aria-live="polite">
      <span className="sr-only">Loading…</span>
      <div className="h-3 w-40 animate-pulse rounded bg-panel-2" />
      <div className="mt-4 h-8 w-80 max-w-full animate-pulse rounded bg-panel-2" />
      <div className="mt-3 h-4 w-[36rem] max-w-full animate-pulse rounded bg-panel-2" />
      <div className="mt-8 flex gap-2">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-8 w-32 animate-pulse rounded-md bg-panel-2" />
        ))}
      </div>
      <div className="mt-6 grid gap-4 lg:grid-cols-[1fr_340px]">
        <div className="h-[420px] animate-pulse rounded-xl border border-line bg-panel" />
        <div className="h-[420px] animate-pulse rounded-xl border border-line bg-panel" />
      </div>
    </div>
  );
}
