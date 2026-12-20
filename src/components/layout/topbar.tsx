import { DonateLink } from "@/components/common/donate-link";
import { PortfolioLink } from "@/components/common/portfolio-link";
import { LiveClock } from "@/components/common/live-clock";
import { MobileNav } from "@/components/layout/mobile-nav";
import { StudioSelector } from "@/components/layout/studio-selector";

export interface TopbarProps {
  title: string;
  description?: string;
}

export function Topbar({ title, description }: TopbarProps) {
  return (
    <header className="relative flex min-h-14 shrink-0 flex-col gap-2 border-b border-base-border px-4 py-2 md:h-14 md:flex-row md:items-center md:justify-between md:gap-3 md:px-6 md:py-0">
      <div className="flex min-w-0 items-center gap-2">
        <MobileNav />
        <div className="min-w-0">
          <h1 className="truncate font-display text-sm font-semibold text-ink">{title}</h1>
          {description ? (
            <p className="hidden truncate text-xs text-ink-muted sm:block">{description}</p>
          ) : null}
        </div>
      </div>
      <div className="flex w-full shrink-0 items-center justify-end gap-2 sm:gap-3 md:w-auto">
        <PortfolioLink className="h-8 px-2.5 py-0" />
        <DonateLink compact className="h-8 px-2.5 py-0" />
        <StudioSelector />
        <div className="hidden sm:block">
          <LiveClock />
        </div>
      </div>
    </header>
  );
}
