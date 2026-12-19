"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useDocumentStore } from "@/store/document-store";
import { Card, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/common/empty-state";
import { Download, FileBarChart } from "lucide-react";
import {
  exportReportCsv,
  exportReportHtml,
  exportReportJson,
} from "@/services/report-export";
import {
  buildExecutiveSummary,
  buildPlainFindings,
  groupPlainFindings,
  reportScopeForSelection,
  scopedReportIssues,
  type PlainFinding,
  type ReportMode,
  type ReportVerdict,
} from "@/services/report-plain-language";
import { profileById } from "@/constants/profiles";
import { formatMilliseconds } from "@/utils/timecode";
import { cn } from "@/lib/utils";
import {
  hasReviewedIssues,
  reviewNote,
  reviewStatus,
  reviewStatusLabel,
  summarizeReviews,
  type ManualReviewMap,
} from "@/types/manual-review";

const FINDING_PAGE_SIZE = 100;

function verdictVariant(verdict: ReportVerdict): "info" | "warning" | "error" {
  if (verdict === "Fail") return "error";
  if (verdict === "Needs Review") return "warning";
  return "info";
}

function ReportModeToggle({
  mode,
  onChange,
}: {
  mode: ReportMode;
  onChange: (mode: ReportMode) => void;
}) {
  return (
    <div
      role="group"
      aria-label="Report view"
      className="inline-flex rounded-lg border border-base-border bg-base-surface p-1"
    >
      {(
        [
          ["simple", "Simple Summary"],
          ["technical", "Detailed Technical"],
        ] as const
      ).map(([value, label]) => (
        <button
          key={value}
          type="button"
          aria-pressed={mode === value}
          onClick={() => onChange(value)}
          className={cn(
            "rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
            mode === value ? "bg-base-raised text-ink" : "text-ink-muted hover:text-ink",
          )}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

function reviewWasRecorded(reviews: ManualReviewMap, issueId: string): boolean {
  return reviewStatus(reviews, issueId) !== "unreviewed" || reviewNote(reviews, issueId).trim().length > 0;
}

function ReviewLine({ reviews, issueId }: { reviews: ManualReviewMap; issueId: string }) {
  if (!reviewWasRecorded(reviews, issueId)) return null;
  const note = reviewNote(reviews, issueId).trim();
  return (
    <p className="mt-2 text-xs text-ink-muted">
      Manual review: {reviewStatusLabel(reviewStatus(reviews, issueId))}
      {note ? ` · ${note}` : ""}
    </p>
  );
}

function SimpleFindingCard({ finding, reviews }: { finding: PlainFinding; reviews: ManualReviewMap }) {
  return (
    <article className="rounded-lg border border-base-border bg-base p-4">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={finding.severity === "error" ? "error" : finding.severity === "warning" ? "warning" : "info"}>
          {finding.statusLabel}
        </Badge>
        <span className="text-sm font-medium text-ink">
          {finding.cueNumber ? `Cue ${finding.cueNumber}` : "Whole file"}
        </span>
        {finding.timecode ? (
          <span className="font-mono text-xs text-ink-muted">{finding.timecode}</span>
        ) : null}
      </div>
      <p className="mt-2 text-sm text-ink">{finding.problem}</p>
      <p className="mt-1 text-sm text-ink-muted">{finding.studioLimit}</p>
      <p className="mt-1 text-xs text-ink-faint">{finding.howToFix}</p>
      <ReviewLine reviews={reviews} issueId={finding.id} />
    </article>
  );
}

/**
 * Report dashboard. Populates automatically from the global store
 * once a validation run exists — there is no persisted report
 * history (no backend, no database), so "the report" is always
 * the most recent run against the currently loaded document.
 */
export function ReportsPanel() {
  const document = useDocumentStore((state) => state.document);
  const validationReport = useDocumentStore((state) => state.validationReport);
  const activeProfileId = useDocumentStore((state) => state.activeProfileId);
  const studioSelection = useDocumentStore((state) => state.studioSelection);
  const bbcReport = useDocumentStore((state) => state.bbcReport);
  const manualReviews = useDocumentStore((state) => state.manualReviews);
  const scope = reportScopeForSelection(studioSelection);
  const [mode, setMode] = useState<ReportMode>("simple");
  const [visibleFindings, setVisibleFindings] = useState(FINDING_PAGE_SIZE);

  const summary = useMemo(() => {
    if (!document || !validationReport) return null;
    if (scope === "bbc-validator" && !bbcReport) return null;
    return buildExecutiveSummary(document, validationReport, activeProfileId, bbcReport, scope);
  }, [document, validationReport, activeProfileId, bbcReport, scope]);

  const findings = useMemo(() => {
    if (!document || !validationReport) return [];
    if (scope === "bbc-validator" && !bbcReport) return [];
    return buildPlainFindings(document, validationReport, activeProfileId, bbcReport, scope);
  }, [document, validationReport, activeProfileId, bbcReport, scope]);

  if (!document) {
    return (
      <div className="flex flex-1 flex-col px-6 pb-6">
        <EmptyState
          icon={FileBarChart}
          title="No document loaded"
          description="Load a document and run validation to generate a report."
        />
        <div className="mt-4 flex justify-center">
          <Button asChild size="sm">
            <Link href="/validation">Go to Validation</Link>
          </Button>
        </div>
      </div>
    );
  }

  if (!validationReport || !summary || (scope === "bbc-validator" && !bbcReport)) {
    return (
      <div className="flex flex-1 flex-col px-6 pb-6">
        <EmptyState
          icon={FileBarChart}
          title={scope === "bbc-validator" ? "BBC validation has not run" : "Not validated yet"}
          description={
            scope === "bbc-validator"
              ? "Open BBC TTML Validator to generate this report."
              : "Run validation from the Validation page to generate this report."
          }
        />
        <div className="mt-4 flex justify-center">
          <Button asChild size="sm">
            <Link href={scope === "bbc-validator" ? "/bbc-validator" : "/validation"}>
              {scope === "bbc-validator" ? "Open BBC TTML Validator" : "Run validation"}
            </Link>
          </Button>
        </div>
      </div>
    );
  }

  const payload = {
    document,
    report: validationReport,
    profileId: activeProfileId,
    bbcReport: scope === "bbc-validator" ? bbcReport : null,
    mode,
    scope,
    reviews: manualReviews,
  };
  const profile = profileById(activeProfileId);
  const visible = findings.slice(0, visibleFindings);
  const groups = groupPlainFindings(visible);
  const technicalIssues = scopedReportIssues(validationReport, bbcReport, scope).slice(0, visibleFindings);
  const reviewSummary = summarizeReviews(
    findings.map((finding) => finding.id),
    manualReviews,
  );
  const showReviewSummary = hasReviewedIssues(
    manualReviews,
    findings.map((finding) => finding.id),
  );

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-6 overflow-y-auto p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <ReportModeToggle
          mode={mode}
          onChange={(next) => {
            setMode(next);
            setVisibleFindings(FINDING_PAGE_SIZE);
          }}
        />
        <p className="text-xs text-ink-muted">
          {mode === "simple"
            ? "Plain-English summary for clients and reviewers."
            : "Full QC detail for engineers, including rule IDs and metadata."}
        </p>
      </div>

      {showReviewSummary ? (
        <Card>
          <CardHeader>
            <CardTitle>Manual verification</CardTitle>
            <CardDescription>
              {reviewSummary.reviewed} of {reviewSummary.total} reviewed · {reviewSummary.confirmed} confirmed ·{" "}
              {reviewSummary.dismissed} dismissed · {reviewSummary.unreviewed} unreviewed
            </CardDescription>
          </CardHeader>
        </Card>
      ) : null}

      {mode === "simple" ? (
        <>
          <Card>
            <CardHeader className="gap-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <CardDescription>Executive summary</CardDescription>
                  <CardTitle className="mt-1 text-2xl text-ink">{summary.fileName}</CardTitle>
                </div>
                <Badge variant={verdictVariant(summary.verdict)} className="px-3 py-1 text-sm">
                  {summary.verdict}
                </Badge>
              </div>
              <p className="text-base leading-relaxed text-ink">{summary.takeaway}</p>
            </CardHeader>
            <div className="grid grid-cols-2 gap-3 px-5 pb-5 sm:grid-cols-4">
              <div className="rounded-md border border-base-border p-3">
                <p className="text-xs text-ink-muted">Overall score</p>
                <p className={cn("mt-1 font-display text-2xl", summary.score === 100 ? "text-scope" : "text-ink")}>
                  {summary.score}%
                </p>
              </div>
              <div className="rounded-md border border-base-border p-3">
                <p className="text-xs text-ink-muted">Cues checked</p>
                <p className="mt-1 font-display text-2xl text-ink">{summary.cueCount}</p>
              </div>
              <div className="rounded-md border border-base-border p-3">
                <p className="text-xs text-ink-muted">Errors / warnings</p>
                <p className="mt-1 font-display text-2xl text-ink">
                  {summary.errors} / {summary.warnings}
                </p>
              </div>
              <div className="rounded-md border border-base-border p-3">
                <p className="text-xs text-ink-muted">
                  {scope === "bbc-validator" ? "BBC TTML Validator" : "Studio SOP"}
                </p>
                <p className="mt-1 font-display text-2xl text-ink">{summary.profileName}</p>
              </div>
            </div>
          </Card>

          {findings.length === 0 ? (
            <Card>
              <CardHeader>
                <CardTitle>Issue highlights</CardTitle>
                <CardDescription>No problems were found on this run.</CardDescription>
              </CardHeader>
            </Card>
          ) : (
            groups.map((group) => (
              <section key={group.id} className="flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-sm font-medium text-ink">{group.label}</h2>
                  <Badge variant="neutral">{group.findings.length}</Badge>
                </div>
                {group.findings.map((finding) => (
                  <SimpleFindingCard key={finding.id} finding={finding} reviews={manualReviews} />
                ))}
              </section>
            ))
          )}
        </>
      ) : (
        <>
          <Card>
            <CardHeader>
              <CardTitle>Document metadata</CardTitle>
              <CardDescription>
                {document.fileName ?? "Untitled"} · {document.format.toUpperCase()} ·{" "}
                {document.paragraphs.length} cues · {document.regions.length} regions ·{" "}
                {document.styles.length} styles
              </CardDescription>
            </CardHeader>
            <dl className="grid grid-cols-2 gap-3 px-5 pb-5 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-xs text-ink-faint">Title</dt>
                <dd className="text-ink">{document.metadata.title ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-xs text-ink-faint">Language</dt>
                <dd className="font-mono text-ink">{document.metadata.language ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-xs text-ink-faint">Frame rate</dt>
                <dd className="font-mono text-ink">{document.metadata.frameRate ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-xs text-ink-faint">Time base</dt>
                <dd className="font-mono text-ink">{document.metadata.timeBase ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-xs text-ink-faint">Extent</dt>
                <dd className="font-mono text-ink">
                  {document.metadata.extent
                    ? `${document.metadata.extent.width}×${document.metadata.extent.height}${document.metadata.extent.unit}`
                    : "—"}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-ink-faint">Display aspect</dt>
                <dd className="font-mono text-ink">{document.metadata.displayAspectRatio ?? "—"}</dd>
              </div>
            </dl>
          </Card>

          {scope === "sop" ? (
            <>
              <Card>
                <CardHeader>
                  <CardTitle>Studio SOP · {profile.name}</CardTitle>
                  <CardDescription>{profile.description}</CardDescription>
                </CardHeader>
                <div className="grid grid-cols-2 gap-3 px-5 pb-5 text-sm sm:grid-cols-4">
                  <p>Min duration {profile.rules.minDurationMs} ms</p>
                  <p>Max duration {profile.rules.maxDurationMs} ms</p>
                  <p>
                    Min gap{" "}
                    {profile.rules.minGapFrames
                      ? `${profile.rules.minGapFrames} frames`
                      : `${profile.rules.minGapMs} ms`}
                  </p>
                  <p>
                    {profile.rules.maxWordsPerMinute
                      ? `${profile.rules.maxWordsPerMinute} WPM`
                      : `${profile.rules.maxCharsPerSecond} CPS`}
                  </p>
                  <p>{profile.rules.maxCharsPerLine} chars / line</p>
                  <p>{profile.rules.maxLines} lines</p>
                  <p>Title safe inset {profile.rules.titleSafeInsetPercent}%</p>
                  <p>Action safe inset {profile.rules.actionSafeInsetPercent}%</p>
                </div>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Validator checklist</CardTitle>
                  <CardDescription>
                    {profile.name} QC score {summary.score}% · {summary.verdict}
                  </CardDescription>
                </CardHeader>
                <div className="flex flex-col divide-y divide-base-border px-5 pb-5">
                  {validationReport.results.map((result) => (
                    <div key={result.validatorName} className="flex items-center justify-between py-2 text-sm">
                      <span className="text-ink">{result.validatorName}</span>
                      <span className="font-mono text-xs text-ink-muted">
                        {result.issues.length === 0 ? "PASS" : `${result.issues.length} issues`} ·{" "}
                        {result.durationMs ?? "—"} ms
                      </span>
                    </div>
                  ))}
                </div>
              </Card>
            </>
          ) : null}

          {scope === "bbc-validator" && bbcReport ? (
            <Card>
              <CardHeader>
                <CardTitle>BBC TTML Validator</CardTitle>
                <CardDescription>
                  Flavour {bbcReport.flavour.toUpperCase()} · Pass {bbcReport.summary.pass} · Info{" "}
                  {bbcReport.summary.info} · Warn {bbcReport.summary.warn} · Fail {bbcReport.summary.fail}
                </CardDescription>
              </CardHeader>
              <div className="flex flex-col gap-2 px-5 pb-5">
                {bbcReport.verdicts.map((item) => (
                  <div key={item.layer} className="flex items-start justify-between gap-3 text-sm">
                    <span className="text-ink">{item.layer}</span>
                    <span className="font-mono text-xs uppercase text-ink-muted">{item.status}</span>
                  </div>
                ))}
              </div>
            </Card>
          ) : null}

          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <div>
                <CardTitle>Technical findings</CardTitle>
                <CardDescription>Rule IDs, exact timecodes, and remediation notes.</CardDescription>
              </div>
              <Badge variant="neutral">{findings.length} issues</Badge>
            </CardHeader>
            <div className="flex flex-col gap-2 px-5 pb-5">
              {technicalIssues.length === 0 ? (
                <p className="text-sm text-ink-muted">No findings on this run.</p>
              ) : (
                technicalIssues.map((issue) => {
                  const cue = issue.subtitleId
                    ? document.paragraphs.find((paragraph) => paragraph.id === issue.subtitleId)
                    : undefined;
                  return (
                    <div key={issue.id} className="rounded-md border border-base-border p-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant={issue.severity === "error" ? "error" : issue.severity === "warning" ? "warning" : "info"}>
                          {issue.severity}
                        </Badge>
                        <span className="font-mono text-xs text-ink-faint">{issue.errorCode}</span>
                        <span className="font-mono text-xs text-ink-muted">{issue.source}</span>
                        {issue.subtitleId ? (
                          <span className="font-mono text-xs text-ink-muted">{issue.subtitleId}</span>
                        ) : null}
                        {cue ? (
                          <span className="font-mono text-xs text-scope-soft">
                            {formatMilliseconds(cue.begin.milliseconds)} – {formatMilliseconds(cue.end.milliseconds)}
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-2 text-sm text-ink">{issue.message}</p>
                      <p className="mt-1 text-xs text-ink-muted">{issue.recommendation}</p>
                      <ReviewLine reviews={manualReviews} issueId={issue.id} />
                    </div>
                  );
                })
              )}
            </div>
          </Card>
        </>
      )}

      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" onClick={() => exportReportHtml(payload)}>
          <Download className="h-4 w-4" />
          Export HTML
        </Button>
        <Button variant="secondary" onClick={() => exportReportJson(payload)}>
          <Download className="h-4 w-4" />
          Export JSON
        </Button>
        <Button variant="secondary" onClick={() => exportReportCsv(payload)}>
          <Download className="h-4 w-4" />
          Export CSV
        </Button>
      </div>

      {visibleFindings < findings.length ? (
        <Button
          variant="secondary"
          size="sm"
          className="self-start"
          onClick={() => setVisibleFindings((count) => count + FINDING_PAGE_SIZE)}
        >
          Show more findings
        </Button>
      ) : null}
    </div>
  );
}
