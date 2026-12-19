"use client";

import type { RefObject } from "react";
import type { DocumentExtent, SubtitleParagraph, SubtitleRegion } from "@/types/subtitle";
import type { ValidationIssue, ValidationSeverity } from "@/types/validation";
import type { AspectRatioOption } from "@/constants/aspect-ratios";
import { regionToPercentRect } from "@/utils/geometry";
import { computeCueStats } from "@/utils/cue-stats";
import { cn } from "@/lib/utils";

export interface PreviewFrameProps {
  ratio: AspectRatioOption;
  regions: SubtitleRegion[];
  activeParagraph: SubtitleParagraph | null;
  activeParagraphs?: SubtitleParagraph[];
  extent?: DocumentExtent;
  titleSafeInsetPercent?: number;
  actionSafeInsetPercent?: number;
  issues?: ValidationIssue[];
  issuesBySubtitleId?: ReadonlyMap<string, ValidationIssue[]>;
  flaggedRegionSeverity?: ReadonlyMap<string, ValidationSeverity>;
  videoUrl?: string | null;
  videoRef?: RefObject<HTMLVideoElement | null>;
  showSafeAreas?: boolean;
}

const SEVERITY_RANK: Record<ValidationSeverity, number> = {
  info: 1,
  warning: 2,
  error: 3,
};

function worstSeverity(issues: ValidationIssue[]): ValidationSeverity | null {
  let worst: ValidationSeverity | null = null;
  for (const issue of issues) {
    if (!worst || SEVERITY_RANK[issue.severity] > SEVERITY_RANK[worst]) {
      worst = issue.severity;
    }
  }
  return worst;
}

function regionBorderClass(severity: ValidationSeverity | undefined, isActive: boolean): string {
  if (severity === "error") return isActive ? "border-severity-error" : "border-severity-error/70";
  if (severity === "warning") return isActive ? "border-signal" : "border-signal/70";
  if (severity === "info") return isActive ? "border-scope" : "border-scope/60";
  return isActive ? "border-ink-faint/70" : "border-ink-faint/40";
}

/**
 * Renders the frame at the selected aspect ratio with standard
 * title-safe and action-safe reference guides. The parent player
 * owns playback; this frame only paints the current cue overlay.
 */
export function PreviewFrame({
  ratio,
  regions,
  activeParagraph,
  activeParagraphs,
  extent,
  titleSafeInsetPercent = 10,
  actionSafeInsetPercent = 5,
  issues = [],
  issuesBySubtitleId,
  flaggedRegionSeverity,
  videoUrl,
  videoRef,
  showSafeAreas = true,
}: PreviewFrameProps) {
  const visibleParagraphs =
    activeParagraphs && activeParagraphs.length > 0
      ? activeParagraphs
      : activeParagraph
        ? [activeParagraph]
        : [];
  const region = regions.find((r) => r.id === activeParagraph?.regionRef);
  const overlayIssues =
    visibleParagraphs.length > 0
      ? visibleParagraphs.flatMap((paragraph) => issuesBySubtitleId?.get(paragraph.id) ?? [])
      : issues;

  return (
    <div className="flex w-full flex-col items-center gap-2">
      <div
        className="relative mx-auto max-w-full border border-base-border bg-black"
        style={{
          aspectRatio: ratio.ratio,
          height: "min(24vh, 200px)",
          width: "auto",
          maxWidth: "100%",
        }}
      >
        {videoUrl ? (
          <video
            ref={videoRef}
            src={videoUrl}
            preload="metadata"
            className="absolute inset-0 h-full w-full object-contain"
            playsInline
          />
        ) : null}
        {showSafeAreas ? (
          <>
            <div
              className="absolute border border-dashed border-signal/30"
              style={{ inset: `${titleSafeInsetPercent}%` }}
              aria-hidden
            />
            <div
              className="absolute border border-dashed border-scope/30"
              style={{ inset: `${actionSafeInsetPercent}%` }}
              aria-hidden
            />
          </>
        ) : null}

        {regions.map((candidate) => {
          const candidateRect = regionToPercentRect(
            candidate.origin,
            candidate.extent,
            extent,
          );
          if (!candidateRect) return null;
          const severity = flaggedRegionSeverity?.get(candidate.id);
          const isActive = candidate.id === region?.id;
          if (!severity && !isActive) return null;

          return (
            <div
              key={candidate.id}
              className={cn(
                "absolute border-2",
                severity ? "border-solid" : "border-dashed",
                regionBorderClass(severity, isActive),
                severity === "error" && isActive ? "bg-severity-error/10" : null,
                severity === "warning" && isActive ? "bg-signal/10" : null,
              )}
              style={{
                left: `${candidateRect.x}%`,
                top: `${candidateRect.y}%`,
                width: `${candidateRect.width}%`,
                height: `${candidateRect.height}%`,
              }}
              aria-hidden
            />
          );
        })}

        {visibleParagraphs.map((paragraph) => {
          const paragraphRegion = regions.find((candidate) => candidate.id === paragraph.regionRef);
          const rect = paragraphRegion
            ? regionToPercentRect(paragraphRegion.origin, paragraphRegion.extent, extent)
            : null;
          const lines = computeCueStats(paragraph).text.split("\n").filter(Boolean);
          const paragraphIssues = issuesBySubtitleId?.get(paragraph.id) ?? (paragraph.id === activeParagraph?.id ? issues : []);
          const severity = worstSeverity(paragraphIssues);

          return (
            <div
              key={paragraph.id}
              className="absolute flex flex-col items-center justify-center gap-1 px-4 text-center"
              style={
                rect
                  ? {
                      left: `${rect.x}%`,
                      top: `${rect.y}%`,
                      width: `${rect.width}%`,
                      height: `${rect.height}%`,
                    }
                  : { left: "10%", bottom: "8%", width: "80%" }
              }
            >
              {lines.length > 0 ? (
                lines.map((line, index) => (
                  <span
                    key={index}
                    className={cn(
                      "rounded px-2 py-0.5 text-xs font-medium text-white shadow-sm sm:text-sm md:text-base",
                      severity === "error"
                        ? "bg-severity-error/80 ring-2 ring-severity-error"
                        : severity === "warning"
                          ? "bg-signal/80 ring-2 ring-signal"
                          : "bg-black/70",
                    )}
                  >
                    {line}
                  </span>
                ))
              ) : (
                <span className="text-sm text-ink-faint">(empty cue)</span>
              )}
            </div>
          );
        })}
      </div>
      {overlayIssues.length > 0 ? (
        <div className="flex flex-wrap justify-center gap-1.5">
          {overlayIssues.slice(0, 4).map((issue) => (
            <span
              key={issue.id}
              className={cn(
                "rounded-full border px-2 py-0.5 font-mono text-[10px]",
                issue.severity === "error"
                  ? "border-severity-error/50 bg-severity-error/20 text-severity-error"
                  : issue.severity === "warning"
                    ? "border-signal/50 bg-signal/20 text-signal"
                    : "border-scope/50 bg-scope/20 text-scope",
              )}
            >
              {issue.errorCode}
            </span>
          ))}
        </div>
      ) : null}
      <span className="font-mono text-xs text-ink-faint">
        Preview frame — {ratio.label} ({ratio.ratio.toFixed(2)})
      </span>
    </div>
  );
}
