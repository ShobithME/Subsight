"use client";

import { useMemo, useState } from "react";
import type { SubtitleParagraph } from "@/types/subtitle";
import type { ValidationIssue } from "@/types/validation";
import type { ManualReviewMap, ManualReviewStatus } from "@/types/manual-review";
import { reviewNote, reviewStatus, reviewStatusLabel, summarizeReviews } from "@/types/manual-review";
import { Button } from "@/components/ui/button";
import { SeverityBadge } from "@/components/subtitle/severity-badge";
import { computeCueStats } from "@/utils/cue-stats";
import { formatMilliseconds } from "@/utils/timecode";
import { cn } from "@/lib/utils";

type ReviewFilter = "all" | ManualReviewStatus;

export interface FlaggedCueReportProps {
  scopeLabel: string;
  paragraphs: SubtitleParagraph[];
  issuesBySubtitleId: ReadonlyMap<string, ValidationIssue[]>;
  selectedId: string | null;
  reviews: ManualReviewMap;
  onReview: (issueId: string, status: ManualReviewStatus, note?: string) => void;
  onCueSelect: (cueId: string) => void;
  onIssueSelect: (issue: ValidationIssue) => void;
}

const FILTERS: { id: ReviewFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "unreviewed", label: "Unreviewed" },
  { id: "confirmed", label: "Confirmed" },
  { id: "dismissed", label: "Dismissed" },
];

export function FlaggedCueReport({
  scopeLabel,
  paragraphs,
  issuesBySubtitleId,
  selectedId,
  reviews,
  onReview,
  onCueSelect,
  onIssueSelect,
}: FlaggedCueReportProps) {
  const [filter, setFilter] = useState<ReviewFilter>("all");
  const flagged = useMemo(
    () =>
      paragraphs
        .map((paragraph) => ({
          paragraph,
          issues: issuesBySubtitleId.get(paragraph.id) ?? [],
        }))
        .filter((item) => item.issues.length > 0),
    [paragraphs, issuesBySubtitleId],
  );
  const allIssueIds = useMemo(
    () => flagged.flatMap((item) => item.issues.map((issue) => issue.id)),
    [flagged],
  );
  const summary = useMemo(() => summarizeReviews(allIssueIds, reviews), [allIssueIds, reviews]);
  const visible = flagged
    .map((item) => ({
      ...item,
      issues: item.issues.filter((issue) => filter === "all" || reviewStatus(reviews, issue.id) === filter),
    }))
    .filter((item) => item.issues.length > 0);

  return (
    <section className="flex max-h-[min(42rem,70vh)] min-h-0 flex-col rounded-lg border border-base-border bg-base-surface lg:max-h-none lg:flex-1">
      <div className="border-b border-base-border p-3">
        <h2 className="font-display text-sm font-medium text-ink">QC report</h2>
        <p className="mt-1 text-xs text-ink-muted">
          {scopeLabel} · {flagged.length} flagged cue{flagged.length === 1 ? "" : "s"}
        </p>
        <p className="mt-1 text-xs text-ink-muted">
          {summary.reviewed} / {summary.total} reviewed · {summary.confirmed} confirmed · {summary.dismissed} dismissed
        </p>
        <div className="mt-2 flex flex-wrap gap-1" role="group" aria-label="Review filter">
          {FILTERS.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={filter === item.id}
              aria-label={`Show ${item.label.toLowerCase()} flagged cues`}
              onClick={() => setFilter(item.id)}
              className={cn(
                "rounded-md px-2 py-1 text-xs",
                filter === item.id ? "bg-base-raised text-ink" : "text-ink-muted hover:text-ink",
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {flagged.length === 0 ? (
          <p className="text-sm text-ink-muted">No flagged cues for the selected SOP.</p>
        ) : visible.length === 0 ? (
          <p className="text-sm text-ink-muted">No flagged cues match the current filter.</p>
        ) : (
          <div className="flex flex-col gap-3">
            {visible.map(({ paragraph, issues }) => {
              const text = computeCueStats(paragraph).text || "(empty cue)";
              const selected = paragraph.id === selectedId;
              return (
                <article
                  key={paragraph.id}
                  className={cn(
                    "rounded-md border p-2.5",
                    selected ? "border-signal/50 bg-base-raised" : "border-base-border",
                  )}
                >
                  <button
                    type="button"
                    className="w-full text-left"
                    onClick={() => onCueSelect(paragraph.id)}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[11px] text-ink-faint">{paragraph.id}</span>
                      <span className="font-mono text-[11px] text-scope-soft">
                        {formatMilliseconds(paragraph.begin.milliseconds)}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-ink">{text}</p>
                  </button>

                  <div className="mt-2 flex flex-col gap-2">
                    {issues.map((issue) => {
                      const status = reviewStatus(reviews, issue.id);
                      return (
                        <div key={issue.id} className="rounded-md border border-base-border p-2">
                          <button type="button" className="w-full text-left" onClick={() => onIssueSelect(issue)}>
                            <div className="flex flex-wrap items-center gap-2">
                              <SeverityBadge severity={issue.severity} />
                              <span className="font-mono text-[11px] text-ink-faint">{issue.errorCode}</span>
                              <span className="text-xs text-ink-muted">{reviewStatusLabel(status)}</span>
                            </div>
                            <p className="mt-1 text-xs text-ink">{issue.message}</p>
                          </button>
                          <div className="mt-2 flex flex-wrap gap-1">
                            <Button
                              variant={status === "confirmed" ? "primary" : "secondary"}
                              size="sm"
                              aria-pressed={status === "confirmed"}
                              onClick={() => onReview(issue.id, "confirmed")}
                            >
                              Confirmed
                            </Button>
                            <Button
                              variant={status === "dismissed" ? "primary" : "secondary"}
                              size="sm"
                              aria-pressed={status === "dismissed"}
                              onClick={() => onReview(issue.id, "dismissed")}
                            >
                              Dismissed
                            </Button>
                            <Button
                              variant={status === "unreviewed" ? "primary" : "ghost"}
                              size="sm"
                              aria-pressed={status === "unreviewed"}
                              onClick={() => onReview(issue.id, "unreviewed")}
                            >
                              Unreviewed
                            </Button>
                          </div>
                          <label className="mt-2 block text-xs text-ink-muted">
                            Tester note
                            <input
                              type="text"
                              value={reviewNote(reviews, issue.id)}
                              maxLength={180}
                              placeholder="Optional note"
                              className="mt-1 w-full rounded-md border border-base-border bg-base px-2 py-1.5 text-sm text-ink"
                              onChange={(event) => onReview(issue.id, status, event.target.value)}
                            />
                          </label>
                        </div>
                      );
                    })}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
