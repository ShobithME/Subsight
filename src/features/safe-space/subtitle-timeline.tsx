"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { SubtitleParagraph } from "@/types/subtitle";
import type { ValidationIssue, ValidationSeverity } from "@/types/validation";
import { formatMilliseconds } from "@/utils/timecode";
import { computeCueStats } from "@/utils/cue-stats";
import { cn } from "@/lib/utils";

export interface SubtitleTimelineProps {
  paragraphs: SubtitleParagraph[];
  selectedId: string | null;
  flaggedIds: ReadonlySet<string>;
  issuesBySubtitleId?: ReadonlyMap<string, ValidationIssue[]>;
  onSelect: (id: string) => void;
}

const ROW_HEIGHT = 36;
const OVERSCAN = 8;
const VIRTUALIZE_AFTER = 200;

function worstSeverity(issues: ValidationIssue[] | undefined): ValidationSeverity | null {
  if (!issues || issues.length === 0) return null;
  if (issues.some((issue) => issue.severity === "error")) return "error";
  if (issues.some((issue) => issue.severity === "warning")) return "warning";
  return "info";
}

function longestCueDuration(paragraphs: SubtitleParagraph[]): number {
  let longest = 1;
  for (const paragraph of paragraphs) {
    longest = Math.max(longest, paragraph.end.milliseconds - paragraph.begin.milliseconds);
  }
  return longest;
}

/**
 * The primary way to navigate cues inside Safe Space: a vertical
 * list of clickable blocks, each sized roughly by its own duration
 * relative to the longest cue in the document. Selecting a row
 * drives both the preview frame and the inspector panel — this
 * component owns no preview/inspector state itself, it only emits
 * `onSelect`.
 */
export function SubtitleTimeline({
  paragraphs,
  selectedId,
  flaggedIds,
  issuesBySubtitleId,
  onSelect,
}: SubtitleTimelineProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewportHeight, setViewportHeight] = useState(256);
  const [rowHeight, setRowHeight] = useState(ROW_HEIGHT);
  const maxDuration = longestCueDuration(paragraphs);
  const virtualize = paragraphs.length > VIRTUALIZE_AFTER;
  const startIndex = virtualize
    ? Math.max(0, Math.floor(scrollTop / rowHeight) - OVERSCAN)
    : 0;
  const visibleCount = virtualize
    ? Math.ceil(viewportHeight / rowHeight) + OVERSCAN * 2
    : paragraphs.length;
  const endIndex = Math.min(paragraphs.length, startIndex + visibleCount);
  const visibleParagraphs = paragraphs.slice(startIndex, endIndex);
  const topPad = virtualize ? startIndex * rowHeight : 0;
  const bottomPad = virtualize ? (paragraphs.length - endIndex) * rowHeight : 0;

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const measure = () => {
      setViewportHeight(container.clientHeight);
      const row = container.querySelector<HTMLElement>("[data-cue-id]");
      if (!row) return;
      const styles = window.getComputedStyle(container);
      const gap = Number.parseFloat(styles.rowGap || styles.gap || "0") || 0;
      setRowHeight(Math.max(ROW_HEIGHT, row.getBoundingClientRect().height + gap));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    return () => observer.disconnect();
  }, [paragraphs.length]);

  useEffect(() => {
    if (!selectedId || !containerRef.current) return;
    const index = paragraphs.findIndex((paragraph) => paragraph.id === selectedId);
    if (index < 0) return;

    if (virtualize) {
      const top = index * rowHeight;
      const view = containerRef.current;
      if (top < view.scrollTop || top + rowHeight > view.scrollTop + view.clientHeight) {
        view.scrollTop = top;
        setScrollTop(top);
      }
    }

    const node = containerRef.current.querySelector<HTMLElement>(
      `[data-cue-id="${CSS.escape(selectedId)}"]`,
    );
    node?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [paragraphs, rowHeight, selectedId, virtualize]);

  return (
    <div
      ref={containerRef}
      className="flex h-48 max-h-64 flex-col gap-1 overflow-y-auto rounded-lg border border-base-border bg-base-surface p-2 lg:h-auto lg:max-h-none lg:min-h-0 lg:flex-1"
      onKeyDown={(event) => {
        if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
        const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLElement>("[data-cue-id]"));
        const index = buttons.findIndex((button) => button === document.activeElement);
        if (index < 0) return;
        event.preventDefault();
        const next = buttons[index + (event.key === "ArrowDown" ? 1 : -1)];
        next?.focus();
        const nextId = next?.getAttribute("data-cue-id");
        if (nextId) onSelect(nextId);
      }}
      onScroll={(event) => {
        setScrollTop(event.currentTarget.scrollTop);
        setViewportHeight(event.currentTarget.clientHeight);
      }}
    >
      {topPad > 0 ? <div aria-hidden className="shrink-0" style={{ height: topPad }} /> : null}
      {visibleParagraphs.map((paragraph) => {
        const duration = paragraph.end.milliseconds - paragraph.begin.milliseconds;
        const widthPx = Math.max(6, (duration / maxDuration) * 100);
        const isSelected = paragraph.id === selectedId;
        const isFlagged = flaggedIds.has(paragraph.id);
        const issues = issuesBySubtitleId?.get(paragraph.id);
        const severity = worstSeverity(issues);
        const text = computeCueStats(paragraph).text || "(empty cue)";

        return (
          <button
            key={paragraph.id}
            data-cue-id={paragraph.id}
            onClick={() => onSelect(paragraph.id)}
            className={cn(
              "flex shrink-0 items-center gap-3 rounded-md px-2 py-1.5 text-left transition-colors",
              isSelected ? "bg-base-raised" : "hover:bg-base-raised/60",
              isFlagged && severity === "error" ? "ring-1 ring-severity-error/40" : null,
              isFlagged && severity === "warning" ? "ring-1 ring-signal/40" : null,
            )}
          >
            <span className="w-24 shrink-0 font-mono text-[11px] text-ink-faint">
              {formatMilliseconds(paragraph.begin.milliseconds)}
            </span>
            <span
              className={cn(
                "h-2 shrink-0 rounded-sm",
                severity === "error"
                  ? "bg-severity-error"
                  : isFlagged
                    ? "bg-signal"
                    : "bg-scope",
              )}
              style={{ width: `${widthPx}px` }}
              aria-hidden
            />
            <span className="min-w-0 flex-1 truncate text-sm text-ink">{text}</span>
            {isFlagged ? (
              <span
                className={cn(
                  "shrink-0 font-mono text-[10px] uppercase",
                  severity === "error" ? "text-severity-error" : "text-signal",
                )}
              >
                {issues?.length ?? 1} {severity === "error" ? "error" : "flag"}
                {(issues?.length ?? 1) === 1 ? "" : "s"}
              </span>
            ) : null}
          </button>
        );
      })}
      {bottomPad > 0 ? <div aria-hidden className="shrink-0" style={{ height: bottomPad }} /> : null}
    </div>
  );
}
