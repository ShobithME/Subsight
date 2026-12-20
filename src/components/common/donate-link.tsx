"use client";

import type { MouseEventHandler } from "react";
import { Heart } from "lucide-react";
import { DONATION_URL } from "@/constants/donation";
import { cn } from "@/lib/utils";

export interface DonateLinkProps {
  className?: string;
  /** Shorter label for tight chrome such as the console top bar. */
  compact?: boolean;
  onClick?: MouseEventHandler<HTMLAnchorElement>;
}

/**
 * External donation link. Opens the hosted Razorpay page in a new tab
 * so visitors can support SubSight without the app collecting payment data.
 */
export function DonateLink({ className, compact = false, onClick }: DonateLinkProps) {
  return (
    <a
      href={DONATION_URL}
      target="_blank"
      rel="noopener noreferrer"
      onClick={onClick}
      className={cn(
        "inline-flex items-center justify-center gap-1.5 rounded-md border border-base-border bg-base-surface/60 px-3 py-2 text-xs font-medium text-ink backdrop-blur-sm transition-colors hover:border-signal/40 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal/60 focus-visible:ring-offset-2 focus-visible:ring-offset-base",
        className,
      )}
    >
      <Heart className="h-3.5 w-3.5 text-signal" strokeWidth={1.75} aria-hidden />
      {compact ? (
        <>
          <span className="sm:hidden">Donate</span>
          <span className="hidden sm:inline">Support SubSight</span>
        </>
      ) : (
        "Support SubSight"
      )}
      <span className="sr-only"> (opens donation page in a new tab)</span>
    </a>
  );
}
