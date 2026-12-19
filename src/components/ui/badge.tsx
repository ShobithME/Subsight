import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium font-mono",
  {
    variants: {
      variant: {
        neutral: "bg-base-raised text-ink-muted border border-base-border",
        error: "bg-severity-error/10 text-severity-error border border-severity-error/30",
        warning:
          "bg-severity-warning/10 text-severity-warning border border-severity-warning/30",
        info: "bg-severity-info/10 text-severity-info border border-severity-info/30",
        signal: "bg-signal/10 text-signal border border-signal/30",
      },
    },
    defaultVariants: {
      variant: "neutral",
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
