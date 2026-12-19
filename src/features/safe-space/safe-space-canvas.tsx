"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useDocumentStore } from "@/store/document-store";
import { ASPECT_RATIOS } from "@/constants/aspect-ratios";
import { profileById } from "@/constants/profiles";
import { detectDisplayAspect, safeAreaInsetsFor } from "@/constants/qc-rules";
import { VideoInfoPanel } from "@/features/safe-space/video-info-panel";
import { ManualQcPlayer, type SeekRequest } from "@/features/safe-space/manual-qc-player";
import { FlaggedCueReport } from "@/features/safe-space/flagged-cue-report";
import { SubtitleTimeline } from "@/features/safe-space/subtitle-timeline";
import { CueInspector } from "@/components/subtitle/cue-inspector";
import { EmptyState } from "@/components/common/empty-state";
import { Button } from "@/components/ui/button";
import { ScanEye } from "lucide-react";
import { flattenReportIssues } from "@/services/validation-service";
import type { ValidationIssue, ValidationSeverity } from "@/types/validation";
import { bbcFindingsToIssues } from "@/validators/bbc/run";
import { effectiveFrameRate } from "@/utils/timecode";

const SEVERITY_RANK: Record<ValidationSeverity, number> = {
  info: 1,
  warning: 2,
  error: 3,
};

export function SafeSpaceCanvas() {
  const document = useDocumentStore((state) => state.document);
  const validationReport = useDocumentStore((state) => state.validationReport);
  const bbcReport = useDocumentStore((state) => state.bbcReport);
  const activeProfileId = useDocumentStore((state) => state.activeProfileId);
  const studioSelection = useDocumentStore((state) => state.studioSelection);
  const manualReviews = useDocumentStore((state) => state.manualReviews);
  const setManualReview = useDocumentStore((state) => state.setManualReview);
  const profile = profileById(activeProfileId);
  const safeAreaInsets = document
    ? safeAreaInsetsFor(
        profile.rules,
        detectDisplayAspect(document.metadata.extent, document.metadata.displayAspectRatio),
      )
    : {
        titleSafeInsetPercent: profile.rules.titleSafeInsetPercent,
        actionSafeInsetPercent: profile.rules.actionSafeInsetPercent,
      };

  const [ratioId, setRatioId] = useState(ASPECT_RATIOS[2]!.id); // 16:9 default
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [videoFileName, setVideoFileName] = useState<string | null>(null);
  const [videoFileSize, setVideoFileSize] = useState<number | null>(null);
  const [videoNotice, setVideoNotice] = useState<string | null>(null);
  const [seekRequest, setSeekRequest] = useState<SeekRequest | null>(null);

  useEffect(() => {
    return () => {
      if (videoUrl) URL.revokeObjectURL(videoUrl);
    };
  }, [videoUrl]);

  function handleVideoSelected(file: File) {
    setVideoUrl((current) => {
      if (current) URL.revokeObjectURL(current);
      return URL.createObjectURL(file);
    });
    setVideoFileName(file.name);
    setVideoFileSize(file.size);
    const looksLikeVideo =
      file.type.startsWith("video/") || /\.(mp4|webm|mov|mkv|m4v|avi)$/i.test(file.name);
    if (!looksLikeVideo) {
      setVideoNotice(
        "This file may not be a playable video. SubSight still keeps it local and streams it with an object URL.",
      );
    } else if (file.size >= 2 * 1024 * 1024 * 1024) {
      setVideoNotice(
        "This review file is large. Playback stays local and streamed; the browser may take longer to seek.",
      );
    } else {
      setVideoNotice(null);
    }
  }

  function handleVideoCleared() {
    setVideoUrl((current) => {
      if (current) URL.revokeObjectURL(current);
      return null;
    });
    setVideoFileName(null);
    setVideoFileSize(null);
    setVideoNotice(null);
  }

  const activeRatio = ASPECT_RATIOS.find((r) => r.id === ratioId) ?? ASPECT_RATIOS[2]!;

  const issuesBySubtitleId = useMemo(() => {
    const map = new Map<string, ReturnType<typeof flattenReportIssues>>();
    const issues =
      studioSelection === "bbc-validator"
        ? bbcReport
          ? bbcFindingsToIssues(bbcReport)
          : []
        : [
            ...(validationReport ? flattenReportIssues(validationReport) : []),
            ...(activeProfileId === "bbc" && bbcReport ? bbcFindingsToIssues(bbcReport) : []),
          ];
    for (const issue of issues) {
      if (!issue.subtitleId) continue;
      const existing = map.get(issue.subtitleId) ?? [];
      existing.push(issue);
      map.set(issue.subtitleId, existing);
    }
    return map;
  }, [validationReport, bbcReport, activeProfileId, studioSelection]);

  const flaggedIds = useMemo(
    () => new Set(Array.from(issuesBySubtitleId.keys())),
    [issuesBySubtitleId],
  );

  const flaggedRegionSeverity = useMemo(() => {
    const map = new Map<string, ValidationSeverity>();
    if (!document) return map;
    for (const paragraph of document.paragraphs) {
      const issues = issuesBySubtitleId.get(paragraph.id);
      if (!issues || !paragraph.regionRef) continue;
      for (const issue of issues) {
        const current = map.get(paragraph.regionRef);
        if (!current || SEVERITY_RANK[issue.severity] > SEVERITY_RANK[current]) {
          map.set(paragraph.regionRef, issue.severity);
        }
      }
    }
    return map;
  }, [document, issuesBySubtitleId]);

  useEffect(() => {
    if (!document || selectedId) return;
    const firstFlagged = document.paragraphs.find((paragraph) => flaggedIds.has(paragraph.id));
    if (firstFlagged) setSelectedId(firstFlagged.id);
  }, [document, flaggedIds, selectedId]);

  if (!document) {
    return (
      <div className="flex flex-1 flex-col p-6">
        <EmptyState
          icon={ScanEye}
          title="No document loaded"
          description="Upload a TTML file, or try the sample scan from the landing page, to preview subtitle placement."
        />
        <div className="mt-4 flex justify-center">
          <Button asChild size="sm">
            <Link href="/validation">Go to Validation</Link>
          </Button>
        </div>
      </div>
    );
  }

  const activeParagraph =
    document.paragraphs.find((p) => p.id === selectedId) ?? document.paragraphs[0] ?? null;
  const effectiveSelectedId = activeParagraph?.id ?? null;
  const activeIssues = activeParagraph
    ? (issuesBySubtitleId.get(activeParagraph.id) ?? [])
    : [];
  const frameRate =
    effectiveFrameRate(document.metadata.frameRate, document.metadata.frameRateMultiplier) ?? 25;
  const scopeLabel =
    studioSelection === "bbc-validator" ? "BBC TTML Validator" : `${profile.name} SOP`;

  function seekToCue(cueId: string) {
    const paragraph = document?.paragraphs.find((item) => item.id === cueId);
    if (!paragraph) return;
    setSelectedId(cueId);
    setSeekRequest({ timeMs: paragraph.begin.milliseconds, nonce: Date.now(), play: true });
  }

  function seekToIssue(issue: ValidationIssue) {
    if (issue.subtitleId) seekToCue(issue.subtitleId);
  }

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <VideoInfoPanel
        document={document}
        activeRatio={activeRatio}
        onRatioChange={setRatioId}
        videoFileName={videoFileName}
        videoFileSize={videoFileSize}
        videoNotice={videoNotice}
        onVideoSelected={handleVideoSelected}
        onVideoCleared={handleVideoCleared}
      />

      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-auto p-3 lg:flex-row lg:overflow-hidden lg:p-4">
        <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 lg:overflow-hidden">
          <div className="flex w-full shrink-0 items-center justify-center rounded-lg border border-base-border bg-base-surface p-2 sm:p-3">
            <ManualQcPlayer
              ratio={activeRatio}
              regions={document.regions}
              paragraphs={document.paragraphs}
              extent={document.metadata.extent}
              frameRate={frameRate}
              titleSafeInsetPercent={safeAreaInsets.titleSafeInsetPercent}
              actionSafeInsetPercent={safeAreaInsets.actionSafeInsetPercent}
              issuesBySubtitleId={issuesBySubtitleId}
              flaggedRegionSeverity={flaggedRegionSeverity}
              videoUrl={videoUrl}
              selectedId={effectiveSelectedId}
              seekRequest={seekRequest}
              onActiveCueChange={(cueId) => {
                if (cueId) setSelectedId(cueId);
              }}
              onSelectCue={seekToCue}
            />
          </div>

          <SubtitleTimeline
            paragraphs={document.paragraphs}
            selectedId={effectiveSelectedId}
            flaggedIds={flaggedIds}
            issuesBySubtitleId={issuesBySubtitleId}
            onSelect={seekToCue}
          />
        </div>

        <div className="flex w-full shrink-0 flex-col gap-4 lg:min-h-0 lg:w-[min(26rem,36%)] lg:overflow-hidden">
          <FlaggedCueReport
            scopeLabel={scopeLabel}
            paragraphs={document.paragraphs}
            issuesBySubtitleId={issuesBySubtitleId}
            selectedId={effectiveSelectedId}
            reviews={manualReviews}
            onReview={setManualReview}
            onCueSelect={seekToCue}
            onIssueSelect={seekToIssue}
          />
          {activeParagraph ? (
            <div className="min-h-0 lg:max-h-[38%] lg:overflow-hidden">
              <CueInspector
                paragraph={activeParagraph}
                issues={activeIssues}
                onIssueSelect={seekToIssue}
              />
            </div>
          ) : (
            <EmptyState
              icon={ScanEye}
              title="No cues"
              description="This document has no paragraph elements to inspect."
            />
          )}
        </div>
      </div>
    </div>
  );
}
