import Link from "next/link";

export function SiteHeader() {
  return (
    <header className="relative z-10 flex h-16 items-center justify-between px-6 md:px-10">
      <div className="flex items-center gap-2">
        <span className="h-2 w-2 rounded-full bg-signal" aria-hidden />
        <span className="font-display text-sm font-semibold tracking-wide text-ink">
          SubSight
        </span>
      </div>

      <Link
        href="/overview"
        className="rounded-md border border-base-border bg-base-surface/60 px-4 py-2 text-xs font-medium text-ink backdrop-blur-sm transition-colors hover:border-signal/40"
      >
        Open console →
      </Link>
    </header>
  );
}
