import { X } from "lucide-react";
import type { SubtitleParagraph } from "@/types/subtitle";
import type { ValidationIssue } from "@/types/validation";
import { formatMilliseconds } from "@/utils/timecode";
import { computeCueStats } from "@/utils/cue-stats";
import { Badge } from "@/components/ui/badge";
import { SeverityBadge } from "@/components/subtitle/severity-badge";
import { Button } from "@/components/ui/button";

export interface CueInspectorProps {
  paragraph: SubtitleParagraph;
  issues: ValidationIssue[];
  onClose?: () => void;
  onIssueSelect?: (issue: ValidationIssue) => void;
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between border-b border-base-border py-2 last:border-0">
      <span className="text-xs text-ink-muted">{label}</span>
      <span className="font-mono text-xs text-ink">{value}</span>
    </div>
  );
}

/**
 * The single inspector implementation for "click a cue, see its
 * detail" — used by Subtitle Explorer's row click and Safe Space's
 * timeline click so the two features never maintain two versions
 * of the same fields.
 */
export function CueInspector({ paragraph, issues, onClose, onIssueSelect }: CueInspectorProps) {
  const stats = computeCueStats(paragraph);
  const hasIssues = issues.length > 0;

  return (
    <div className="flex h-full flex-col rounded-lg border border-base-border bg-base-surface">
      <div className="flex items-center justify-between border-b border-base-border px-4 py-3">
        <span className="font-display text-sm font-medium text-ink">Inspector</span>
        {onClose ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={onClose}
            className="h-7 w-7 p-0"
            aria-label="Close inspector"
          >
            <X className="h-3.5 w-3.5" />
          </Button>
        ) : null}
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-2">
        <Field label="Subtitle ID" value={paragraph.id} />
        <Field label="Begin" value={formatMilliseconds(paragraph.begin.milliseconds)} />
        <Field label="End" value={formatMilliseconds(paragraph.end.milliseconds)} />
        <Field label="Duration" value={`${(stats.durationMs / 1000).toFixed(2)}s`} />
        <Field label="Characters" value={String(stats.characterCount)} />
        <Field label="Words" value={String(stats.wordCount)} />
        <Field label="Region" value={paragraph.regionRef ?? "—"} />
        <Field
          label="Style"
          value={
            paragraph.styleRef ??
            paragraph.runs.find((run) => run.styleRef)?.styleRef ??
            "—"
          }
        />

        <div className="flex items-center justify-between py-2">
          <span className="text-xs text-ink-muted">Validation status</span>
          <Badge variant={hasIssues ? "error" : "info"}>
            {hasIssues ? "Flagged" : "Clean"}
          </Badge>
        </div>

        <div className="mt-3 space-y-1.5">
          <p className="text-xs text-ink-muted">Text</p>
          <p className="rounded-md border border-base-border bg-base-raised p-2.5 text-sm text-ink">
            {stats.text || "—"}
          </p>
        </div>

        {hasIssues ? (
          <div className="mt-3 space-y-2">
            <p className="text-xs text-ink-muted">Issues</p>
            {issues.map((issue) => (
              <button
                key={issue.id}
                type="button"
                className="w-full rounded-md border border-base-border p-2.5 text-left"
                onClick={() => onIssueSelect?.(issue)}
              >
                <div className="mb-1 flex items-center gap-2">
                  <SeverityBadge severity={issue.severity} />
                  <span className="font-mono text-[11px] text-ink-faint">{issue.errorCode}</span>
                </div>
                <p className="text-xs text-ink">{issue.message}</p>
              </button>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
