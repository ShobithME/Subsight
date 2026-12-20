"use client";

import type { MouseEventHandler } from "react";
import { UserRound } from "lucide-react";
import { PORTFOLIO_URL } from "@/constants/portfolio";
import { cn } from "@/lib/utils";

export interface PortfolioLinkProps {
  className?: string;
  onClick?: MouseEventHandler<HTMLAnchorElement>;
}

/**
 * External portfolio link. Opens Shobith's portfolio in a new tab
 * so visitors can leave SubSight without losing the current page.
 */
export function PortfolioLink({ className, onClick }: PortfolioLinkProps) {
  return (
    <a
      href={PORTFOLIO_URL}
      target="_blank"
      rel="noopener noreferrer"
      onClick={onClick}
      className={cn(
        "inline-flex items-center justify-center gap-1.5 rounded-md border border-base-border bg-base-surface/60 px-3 py-2 text-xs font-medium text-ink backdrop-blur-sm transition-colors hover:border-signal/40 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal/60 focus-visible:ring-offset-2 focus-visible:ring-offset-base",
        className,
      )}
    >
      <UserRound className="h-3.5 w-3.5 text-signal" strokeWidth={1.75} aria-hidden />
      Portfolio
      <span className="sr-only"> (opens portfolio in a new tab)</span>
    </a>
  );
}
