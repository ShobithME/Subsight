"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { DonateLink } from "@/components/common/donate-link";
import { PortfolioLink } from "@/components/common/portfolio-link";
import { NAV_ITEMS } from "@/constants/navigation";
import { cn } from "@/lib/utils";

export function Sidebar() {
  const pathname = usePathname();

  return (
    <aside className="hidden w-60 shrink-0 border-r border-base-border bg-base-surface md:flex md:flex-col">
      <Link
        href="/"
        className="flex h-14 items-center gap-2 border-b border-base-border px-5 transition-colors hover:bg-base-raised"
      >
        <span className="h-2 w-2 rounded-full bg-signal" aria-hidden />
        <span className="font-display text-sm font-semibold tracking-wide text-ink">
          SubSight
        </span>
      </Link>

      <nav className="flex flex-1 flex-col gap-1 p-3">
        {NAV_ITEMS.map((item) => {
          const isActive =
            item.href === "/" ? pathname === "/" : pathname?.startsWith(item.href);
          const Icon = item.icon;

          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
                isActive
                  ? "bg-base-raised text-ink"
                  : "text-ink-muted hover:bg-base-raised hover:text-ink",
              )}
            >
              <Icon className="h-4 w-4" strokeWidth={1.75} />
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="flex flex-col gap-2 border-t border-base-border p-3">
        <PortfolioLink className="w-full" />
        <DonateLink className="w-full" />
      </div>
    </aside>
  );
}
