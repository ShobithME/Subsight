"use client";

import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { useDocumentStore } from "@/store/document-store";
import { UploadDropzone } from "@/features/upload/upload-dropzone";
import { CueRow } from "@/components/subtitle/cue-row";
import { CueInspector } from "@/components/subtitle/cue-inspector";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/common/empty-state";
import { ListVideo } from "lucide-react";
import { flattenReportIssues } from "@/services/validation-service";
import { bbcFindingsToIssues } from "@/validators/bbc/run";

const ROW_HEIGHT = 49;
const OVERSCAN = 12;
const VIRTUALIZE_AFTER = 200;

export function ExplorerPanel() {
  const document = useDocumentStore((state) => state.document);
  const validationReport = useDocumentStore((state) => state.validationReport);
  const bbcReport = useDocumentStore((state) => state.bbcReport);
  const activeProfileId = useDocumentStore((state) => state.activeProfileId);
  const error = useDocumentStore((state) => state.error);
  const isLoading = useDocumentStore((state) => state.isLoading);
  const loadFile = useDocumentStore((state) => state.loadFile);
  const reset = useDocumentStore((state) => state.reset);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewportHeight, setViewportHeight] = useState(640);
  const [rowHeight, setRowHeight] = useState(ROW_HEIGHT);
  const scrollerRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    setRowHeight(ROW_HEIGHT);
  }, [document?.paragraphs.length]);

  useLayoutEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;

    const measure = () => {
      setViewportHeight(scroller.clientHeight);
      let tallest = ROW_HEIGHT;
      for (const row of scroller.querySelectorAll<HTMLTableRowElement>("tbody tr[data-cue-row]")) {
        tallest = Math.max(tallest, row.getBoundingClientRect().height);
      }
      setRowHeight((current) => Math.max(current, tallest));
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(scroller);
    return () => observer.disconnect();
  }, [document?.paragraphs.length, selectedId, scrollTop]);

  const issuesBySubtitleId = useMemo(() => {
    const map = new Map<string, ReturnType<typeof flattenReportIssues>>();
    const issues = [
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
  }, [validationReport, bbcReport, activeProfileId]);

  if (!document) {
    return (
      <div className="flex flex-1 flex-col gap-4 p-6">
        <UploadDropzone onFileSelected={loadFile} isLoading={isLoading} />
        {error ? <p className="text-center text-sm text-severity-error">{error}</p> : null}
      </div>
    );
  }

  if (document.paragraphs.length === 0) {
    return (
      <div className="flex flex-1 flex-col p-6">
        <EmptyState
          icon={ListVideo}
          title="No cues found"
          description="This document parsed successfully but contains no paragraph elements."
        />
      </div>
    );
  }

  const selectedParagraph = document.paragraphs.find((p) => p.id === selectedId) ?? null;
  const virtualize = document.paragraphs.length > VIRTUALIZE_AFTER;
  const startIndex = virtualize
    ? Math.max(0, Math.floor(scrollTop / rowHeight) - OVERSCAN)
    : 0;
  const visibleCount = virtualize
    ? Math.ceil(viewportHeight / rowHeight) + OVERSCAN * 2
    : document.paragraphs.length;
  const endIndex = Math.min(document.paragraphs.length, startIndex + visibleCount);
  const visibleParagraphs = document.paragraphs.slice(startIndex, endIndex);
  const topPad = virtualize ? startIndex * rowHeight : 0;
  const bottomPad = virtualize ? (document.paragraphs.length - endIndex) * rowHeight : 0;

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-4 overflow-hidden p-4 sm:p-6 lg:flex-row">
      <div className="flex min-w-0 flex-1 flex-col gap-4 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="min-w-0 text-sm text-ink-muted">
            {document.paragraphs.length} cues in <span className="break-all text-ink">{document.fileName}</span>
          </p>
          <Button variant="secondary" size="sm" onClick={reset}>
            Replace file
          </Button>
        </div>

        <div
          ref={scrollerRef}
          className="min-h-0 min-w-0 flex-1 overflow-auto rounded-lg border border-base-border"
          onScroll={(event) => {
            const target = event.currentTarget;
            setScrollTop(target.scrollTop);
            setViewportHeight(target.clientHeight);
          }}
        >
          <table className="w-full table-fixed border-collapse text-left" aria-label="Subtitle cues">
            <thead className="sticky top-0 bg-base-surface">
              <tr className="border-b border-base-border">
                <th scope="col" className="hidden px-3 py-2.5 font-mono text-[11px] uppercase tracking-wide text-ink-faint sm:table-cell sm:px-4">
                  ID
                </th>
                <th scope="col" className="w-28 px-3 py-2.5 font-mono text-[11px] uppercase tracking-wide text-ink-faint sm:px-4">
                  Start
                </th>
                <th scope="col" className="hidden w-28 px-3 py-2.5 font-mono text-[11px] uppercase tracking-wide text-ink-faint md:table-cell md:px-4">
                  End
                </th>
                <th scope="col" className="hidden w-24 px-3 py-2.5 font-mono text-[11px] uppercase tracking-wide text-ink-faint lg:table-cell lg:px-4">
                  Duration
                </th>
                <th scope="col" className="px-3 py-2.5 font-mono text-[11px] uppercase tracking-wide text-ink-faint sm:px-4">
                  Subtitle Text
                </th>
                <th scope="col" className="w-24 px-3 py-2.5 font-mono text-[11px] uppercase tracking-wide text-ink-faint sm:px-4">
                  Status
                </th>
              </tr>
            </thead>
            <tbody>
              {topPad > 0 ? (
                <tr aria-hidden>
                  <td colSpan={6} style={{ height: topPad, padding: 0, border: 0 }} />
                </tr>
              ) : null}
              {visibleParagraphs.map((paragraph) => (
                <CueRow
                  key={paragraph.id}
                  paragraph={paragraph}
                  hasIssues={(issuesBySubtitleId.get(paragraph.id)?.length ?? 0) > 0}
                  isSelected={paragraph.id === selectedId}
                  onSelect={setSelectedId}
                />
              ))}
              {bottomPad > 0 ? (
                <tr aria-hidden>
                  <td colSpan={6} style={{ height: bottomPad, padding: 0, border: 0 }} />
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </div>

      {selectedParagraph ? (
        <div className="w-full shrink-0 lg:w-80">
          <CueInspector
            paragraph={selectedParagraph}
            issues={issuesBySubtitleId.get(selectedParagraph.id) ?? []}
            onClose={() => setSelectedId(null)}
          />
        </div>
      ) : null}
    </div>
  );
}
