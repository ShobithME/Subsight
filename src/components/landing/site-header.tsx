import Link from "next/link";
import { DonateLink } from "@/components/common/donate-link";
import { PortfolioLink } from "@/components/common/portfolio-link";

export function SiteHeader() {
  return (
    <header className="relative z-10 flex min-h-16 flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 md:px-10">
      <div className="flex items-center gap-2">
        <span className="h-2 w-2 rounded-full bg-signal" aria-hidden />
        <span className="font-display text-sm font-semibold tracking-wide text-ink">
          SubSight
        </span>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2">
        <PortfolioLink />
        <DonateLink compact />
        <Link
          href="/overview"
          className="rounded-md border border-base-border bg-base-surface/60 px-4 py-2 text-xs font-medium text-ink backdrop-blur-sm transition-colors hover:border-signal/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal/60 focus-visible:ring-offset-2 focus-visible:ring-offset-base"
        >
          Open console →
        </Link>
      </div>
    </header>
  );
}
