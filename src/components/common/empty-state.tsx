import type { LucideIcon } from "lucide-react";

export interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
}

/** Consistent empty-state treatment used across feature pages. */
export function EmptyState({ icon: Icon, title, description }: EmptyStateProps) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-base-border p-12 text-center">
      <Icon className="h-8 w-8 text-ink-faint" strokeWidth={1.5} />
      <div className="space-y-1">
        <p className="font-display text-sm font-medium text-ink">{title}</p>
        <p className="max-w-sm text-sm text-ink-muted">{description}</p>
      </div>
    </div>
  );
}
