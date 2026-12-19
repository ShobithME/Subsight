import type { SubtitleDocument } from "@/types/subtitle";
import type { ValidationIssue, ValidationReport } from "@/types/validation";
import { countBySeverity } from "@/services/validation-service";
import { profileById } from "@/constants/profiles";
import { computeCueStats } from "@/utils/cue-stats";
import { formatMilliseconds } from "@/utils/timecode";
import type { BbcValidationReport } from "@/validators/bbc/types";
import {
  hasReviewedIssues,
  reviewNote,
  reviewStatus,
  reviewStatusLabel,
  summarizeReviews,
  type ManualReviewMap,
} from "@/types/manual-review";
import { csvEscape, escapeHtml, sanitizeDownloadName } from "@/utils/sanitize";
import {
  buildExecutiveSummary,
  buildPlainFindings,
  groupPlainFindings,
  scopedReportIssues,
  type ReportMode,
  type ReportScope,
} from "@/services/report-plain-language";

export type { ReportMode };

export interface ReportExportPayload {
  document: SubtitleDocument;
  report: ValidationReport;
  profileId: string;
  enabledValidators?: Record<string, boolean>;
  bbcReport?: BbcValidationReport | null;
  mode?: ReportMode;
  scope?: ReportScope;
  reviews?: ManualReviewMap;
}

function reportMode(payload: ReportExportPayload): ReportMode {
  return payload.mode === "technical" ? "technical" : "simple";
}

function reportScope(payload: ReportExportPayload): ReportScope {
  return payload.scope === "bbc-validator" ? "bbc-validator" : "sop";
}

function scopedBbcReport(payload: ReportExportPayload): BbcValidationReport | null {
  return reportScope(payload) === "bbc-validator" ? (payload.bbcReport ?? null) : null;
}

function exportedSummary(payload: ReportExportPayload) {
  const summary = buildExecutiveSummary(
    payload.document,
    payload.report,
    payload.profileId,
    payload.bbcReport,
    reportScope(payload),
  );
  if (summary.scope === "bbc-validator") return summary;
  const { bbcFail: _bbcFail, bbcWarn: _bbcWarn, ...sopSummary } = summary;
  return sopSummary;
}

function verdict(errors: number, warnings: number): string {
  if (errors > 0) return "Failed";
  if (warnings > 0) return "Passed with warnings";
  return "Passed";
}

function issuesForCue(issues: ValidationIssue[], cueId: string): ValidationIssue[] {
  return issues.filter((issue) => issue.subtitleId === cueId);
}

function reviewed(payload: ReportExportPayload, issueId: string): boolean {
  return reviewStatus(payload.reviews, issueId) !== "unreviewed" || reviewNote(payload.reviews, issueId).trim().length > 0;
}

function reviewHtml(payload: ReportExportPayload, issueId: string, className: string): string {
  if (!reviewed(payload, issueId)) return "";
  const note = reviewNote(payload.reviews, issueId).trim();
  return `<p class="${className}">Manual review: ${escapeHtml(reviewStatusLabel(reviewStatus(payload.reviews, issueId)))}${
    note ? ` · ${escapeHtml(note)}` : ""
  }</p>`;
}

function reviewSummaryHtml(payload: ReportExportPayload, issueIds: readonly string[]): string {
  if (!hasReviewedIssues(payload.reviews, issueIds)) return "";
  const summary = summarizeReviews(issueIds, payload.reviews);
  return `<p class="note">Manual review: ${summary.reviewed} of ${summary.total} reviewed · ${summary.confirmed} confirmed · ${summary.dismissed} dismissed · ${summary.unreviewed} unreviewed.</p>`;
}

/** Builds a complete JSON export of the current document and validation report. */
export function buildReportJson(payload: ReportExportPayload): string {
  const { document, report, profileId } = payload;
  const bbcReport = scopedBbcReport(payload);
  const scope = reportScope(payload);
  const summary = exportedSummary(payload);
  const mode = reportMode(payload);

  if (mode === "simple") {
    const findings = buildPlainFindings(document, report, profileId, bbcReport, scope);
    return JSON.stringify(
      {
        product: "SubSight",
        mode: "simple",
        privacy: "Generated locally in the browser. Source files were not uploaded.",
        generatedAt: report.generatedAt,
        executiveSummary: summary,
        highlights: findings.map((finding) => ({
          status: finding.statusLabel,
          group: finding.groupLabel,
          cueNumber: finding.cueNumber,
          timecode: finding.timecode,
          problem: finding.problem,
          studioLimit: finding.studioLimit,
          howToFix: finding.howToFix,
          ...(reviewStatus(payload.reviews, finding.id) !== "unreviewed" || reviewNote(payload.reviews, finding.id)
            ? {
                manualReview: reviewStatusLabel(reviewStatus(payload.reviews, finding.id)),
                testerNote: reviewNote(payload.reviews, finding.id) || null,
              }
            : {}),
        })),
        ...(hasReviewedIssues(payload.reviews, findings.map((finding) => finding.id))
          ? { manualReview: summarizeReviews(findings.map((finding) => finding.id), payload.reviews) }
          : {}),
      },
      null,
      2,
    );
  }

  const profile = profileById(profileId);
  const issues = scopedReportIssues(report, bbcReport, scope);
  const counts =
    scope === "bbc-validator"
      ? {
          errors: bbcReport?.summary.fail ?? 0,
          warnings: bbcReport?.summary.warn ?? 0,
          info: bbcReport?.summary.info ?? 0,
        }
      : countBySeverity(report);
  const score = summary.score;

  return JSON.stringify(
    {
      product: "SubSight",
      mode: "technical",
      scope,
      privacy: "Generated locally in the browser. Source files were not uploaded.",
      generatedAt: scope === "bbc-validator" ? (bbcReport?.generatedAt ?? report.generatedAt) : report.generatedAt,
      executiveSummary: summary,
      verdict: verdict(counts.errors, counts.warnings),
      ...(scope === "sop"
        ? {
            profile: {
              id: profile.id,
              name: profile.name,
              description: profile.description,
              rules: profile.rules,
            },
          }
        : {}),
      ...(bbcReport
        ? {
            bbcValidator: {
              flavour: bbcReport.flavour,
              summary: bbcReport.summary,
              verdicts: bbcReport.verdicts,
              findings: bbcReport.findings,
              attribution:
                "Checks ported from bbc/ttml-validator, Copyright (c) 2026 British Broadcasting Corporation, BSD 3-Clause.",
            },
          }
        : {}),
      document: {
        fileName: document.fileName ?? report.documentName,
        format: document.format,
        title: document.metadata.title ?? null,
        language: document.metadata.language ?? null,
        copyright: document.metadata.copyright ?? null,
        frameRate: document.metadata.frameRate ?? null,
        timeBase: document.metadata.timeBase ?? null,
        extent: document.metadata.extent ?? null,
        cueCount: document.paragraphs.length,
        regionCount: document.regions.length,
        styleCount: document.styles.length,
        regions: document.regions,
        styles: document.styles,
      },
      score,
      counts,
      ...(scope === "sop"
        ? {
            validators: report.results.map((result) => ({
              name: result.validatorName,
              durationMs: result.durationMs ?? null,
              issueCount: result.issues.length,
              passed: result.issues.length === 0,
            })),
            results: report.results,
          }
        : {}),
      issues: issues.map((issue) => ({
        ...issue,
        ...(reviewStatus(payload.reviews, issue.id) !== "unreviewed" || reviewNote(payload.reviews, issue.id)
          ? {
              manualReview: reviewStatusLabel(reviewStatus(payload.reviews, issue.id)),
              testerNote: reviewNote(payload.reviews, issue.id) || null,
            }
          : {}),
      })),
      ...(hasReviewedIssues(payload.reviews, issues.map((issue) => issue.id))
        ? { manualReview: summarizeReviews(issues.map((issue) => issue.id), payload.reviews) }
        : {}),
      cues: document.paragraphs.map((paragraph) => {
        const stats = computeCueStats(paragraph);
        const cueIssues = issuesForCue(issues, paragraph.id);
        return {
          id: paragraph.id,
          begin: paragraph.begin.raw || formatMilliseconds(paragraph.begin.milliseconds),
          end: paragraph.end.raw || formatMilliseconds(paragraph.end.milliseconds),
          durationMs: stats.durationMs,
          region: paragraph.regionRef ?? null,
          style: paragraph.styleRef ?? null,
          text: stats.text,
          characterCount: stats.characterCount,
          wordCount: stats.wordCount,
          charsPerSecond: Number(stats.charsPerSecond.toFixed(2)),
          status: cueIssues.length > 0 ? "Flagged" : "Clean",
          issues: cueIssues,
        };
      }),
    },
    null,
    2,
  );
}

/** Builds a CSV of every issue in the current validation report. */
export function buildReportCsv(payload: ReportExportPayload): string {
  const findings = buildPlainFindings(
    payload.document,
    payload.report,
    payload.profileId,
    scopedBbcReport(payload),
    reportScope(payload),
  );

  const includeReviews = hasReviewedIssues(
    payload.reviews,
    findings.map((finding) => finding.id),
  );

  if (reportMode(payload) === "simple") {
    const header = ["Status", "Cue number", "Timecode", "Problem", "Studio limit", "How to fix"];
    if (includeReviews) header.push("Manual review", "Tester note");
    const rows = findings.map((finding) =>
      [
        finding.statusLabel,
        finding.cueNumber ? String(finding.cueNumber) : "Whole file",
        finding.timecode ?? "",
        finding.problem,
        finding.studioLimit,
        finding.howToFix,
        ...(includeReviews
          ? [reviewStatusLabel(reviewStatus(payload.reviews, finding.id)), reviewNote(payload.reviews, finding.id)]
          : []),
      ]
        .map(csvEscape)
        .join(","),
    );
    return [header.join(","), ...rows].join("\n");
  }

  const header = [
    "severity",
    "errorCode",
    "validator",
    "cueNumber",
    "subtitleId",
    "timecode",
    "message",
    "recommendation",
  ];
  if (includeReviews) header.push("manualReview", "testerNote");
  const rows = findings.map((finding) =>
    [
      finding.severity,
      finding.technicalCode,
      finding.technicalSource,
      finding.cueNumber ? String(finding.cueNumber) : "",
      finding.cueId ?? "",
      finding.timecode ?? "",
      finding.technicalMessage,
      finding.howToFix,
      ...(includeReviews
        ? [reviewStatusLabel(reviewStatus(payload.reviews, finding.id)), reviewNote(payload.reviews, finding.id)]
        : []),
    ]
      .map(csvEscape)
      .join(","),
  );

  return [header.join(","), ...rows].join("\n");
}

function buildTechnicalReportHtml(payload: ReportExportPayload): string {
  const { document, report, profileId } = payload;
  const scope = reportScope(payload);
  const bbcReport = scopedBbcReport(payload);
  const profile = profileById(profileId);
  const summary = buildExecutiveSummary(document, report, profileId, bbcReport, scope);
  const counts =
    scope === "bbc-validator"
      ? {
          errors: bbcReport?.summary.fail ?? 0,
          warnings: bbcReport?.summary.warn ?? 0,
          info: bbcReport?.summary.info ?? 0,
        }
      : countBySeverity(report);
  const issues = scopedReportIssues(report, bbcReport, scope);
  const score = summary.score;
  const fileName = document.fileName ?? report.documentName;

  const validatorRows = report.results
    .map((result) => {
      const passed = result.issues.length === 0;
      return `<tr>
        <td>${escapeHtml(result.validatorName)}</td>
        <td>${passed ? "PASS" : "FAIL"}</td>
        <td>${result.issues.length}</td>
        <td>${result.durationMs ?? "—"} ms</td>
      </tr>`;
    })
    .join("");

  const includeReviews = hasReviewedIssues(
    payload.reviews,
    issues.map((issue) => issue.id),
  );
  const findingColspan = includeReviews ? 9 : 7;
  const issueRows =
    issues.length === 0
      ? `<tr><td colspan="${findingColspan}">No issues were recorded on this run.</td></tr>`
      : issues
          .map((issue) => {
            const cue = issue.subtitleId
              ? document.paragraphs.find((paragraph) => paragraph.id === issue.subtitleId)
              : undefined;
            const timecode = cue
              ? `${formatMilliseconds(cue.begin.milliseconds)} – ${formatMilliseconds(cue.end.milliseconds)}`
              : "—";
            const reviewCells = includeReviews
              ? `<td>${escapeHtml(reviewStatusLabel(reviewStatus(payload.reviews, issue.id)))}</td>
              <td>${escapeHtml(reviewNote(payload.reviews, issue.id) || "—")}</td>`
              : "";
            return `<tr>
              <td>${escapeHtml(issue.severity)}</td>
              <td>${escapeHtml(issue.errorCode)}</td>
              <td>${escapeHtml(issue.source)}</td>
              <td>${escapeHtml(issue.subtitleId ?? "—")}</td>
              <td>${escapeHtml(timecode)}</td>
              <td>${escapeHtml(issue.message)}</td>
              <td>${escapeHtml(issue.recommendation)}</td>
              ${reviewCells}
            </tr>`;
          })
          .join("");

  const cueRows = document.paragraphs
    .map((paragraph) => {
      const stats = computeCueStats(paragraph);
      const cueIssues = issuesForCue(issues, paragraph.id);
      return `<tr>
        <td>${escapeHtml(paragraph.id)}</td>
        <td>${escapeHtml(formatMilliseconds(paragraph.begin.milliseconds))}</td>
        <td>${escapeHtml(formatMilliseconds(paragraph.end.milliseconds))}</td>
        <td>${(stats.durationMs / 1000).toFixed(2)}s</td>
        <td>${escapeHtml(paragraph.regionRef ?? "—")}</td>
        <td>${escapeHtml(stats.text || "—")}</td>
        <td>${cueIssues.length > 0 ? "Flagged" : "Clean"}</td>
        <td>${escapeHtml(cueIssues.map((issue) => issue.errorCode).join(", ") || "—")}</td>
      </tr>`;
    })
    .join("");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src 'none'; base-uri 'none'; form-action 'none'" />
  <title>SubSight Detailed Technical Report — ${escapeHtml(fileName)}</title>
  <style>
    body { font-family: Georgia, serif; color: #1b1f24; margin: 32px; line-height: 1.45; }
    h1, h2 { font-family: Arial, sans-serif; }
    .meta, table { width: 100%; border-collapse: collapse; margin: 12px 0 24px; }
    th, td { border: 1px solid #cfd6de; padding: 8px; text-align: left; vertical-align: top; font-size: 13px; }
    th { background: #f3f5f7; }
    .score { font-size: 28px; font-weight: 700; }
    .note { color: #4b5563; font-size: 13px; }
  </style>
</head>
<body>
  <h1>SubSight Detailed Technical Report</h1>
  <p class="note">Generated locally in the browser. Source subtitle and video files were not uploaded to a server.</p>
  <p class="score">${score}% · ${escapeHtml(summary.verdict)}</p>
  <p>${escapeHtml(summary.takeaway)}</p>
  ${reviewSummaryHtml(payload, issues.map((issue) => issue.id))}
  <table class="meta">
    <tr><th>Document</th><td>${escapeHtml(fileName)}</td><th>Generated</th><td>${escapeHtml(new Date(scope === "bbc-validator" ? (bbcReport?.generatedAt ?? report.generatedAt) : report.generatedAt).toLocaleString())}</td></tr>
    <tr><th>Title</th><td>${escapeHtml(document.metadata.title ?? "—")}</td><th>Language</th><td>${escapeHtml(document.metadata.language ?? "—")}</td></tr>
    <tr><th>${scope === "bbc-validator" ? "Report" : "Profile"}</th><td>${escapeHtml(scope === "bbc-validator" ? "BBC TTML Validator" : profile.name)}</td><th>Format</th><td>${escapeHtml(document.format)}</td></tr>
    <tr><th>Cues</th><td>${document.paragraphs.length}</td><th>Regions / styles</th><td>${document.regions.length} / ${document.styles.length}</td></tr>
    <tr><th>Errors</th><td>${counts.errors}</td><th>Warnings / info</th><td>${counts.warnings} / ${counts.info}</td></tr>
    <tr><th>Frame rate</th>      <td>${escapeHtml(String(document.metadata.frameRate ?? "—"))}</td><th>Extent</th><td>${
      document.metadata.extent
        ? escapeHtml(
            `${document.metadata.extent.width}×${document.metadata.extent.height}${document.metadata.extent.unit}`,
          )
        : "—"
    }</td></tr>
    <tr><th>Time base</th><td>${escapeHtml(document.metadata.timeBase ?? "—")}</td><th>Display aspect</th><td>${escapeHtml(document.metadata.displayAspectRatio ?? "—")}</td></tr>
  </table>

  ${
    scope === "sop"
      ? `<h2>Profile rules</h2>
  <table>
    <tr><th>Min duration</th><th>Max duration</th><th>Min gap</th><th>Max chars / line</th><th>Max lines</th><th>Max cps</th><th>Title safe</th><th>Action safe</th></tr>
    <tr>
      <td>${profile.rules.minDurationMs} ms</td>
      <td>${profile.rules.maxDurationMs} ms</td>
      <td>${
        profile.rules.minGapFrames
          ? `${profile.rules.minGapFrames} frames`
          : `${profile.rules.minGapMs} ms`
      }</td>
      <td>${profile.rules.maxCharsPerLine}</td>
      <td>${profile.rules.maxLines}</td>
      <td>${
        profile.rules.maxWordsPerMinute
          ? `${profile.rules.maxWordsPerMinute} WPM`
          : `${profile.rules.maxCharsPerSecond} cps`
      }</td>
      <td>${100 - profile.rules.titleSafeInsetPercent * 2}%</td>
      <td>${100 - profile.rules.actionSafeInsetPercent * 2}%</td>
    </tr>
  </table>
  ${
    profile.rules.guidelineNotes?.length
      ? `<h2>Published guideline notes</h2><ul>${profile.rules.guidelineNotes
          .map((note) => `<li>${escapeHtml(note)}</li>`)
          .join("")}</ul>`
      : ""
  }

  <h2>Validator checklist</h2>
  <table>
    <tr><th>Validator</th><th>Result</th><th>Issues</th><th>Duration</th></tr>
    ${validatorRows}
  </table>`
      : ""
  }

  <h2>Findings</h2>
  <table>
    <tr><th>Severity</th><th>Rule ID</th><th>Validator</th><th>Cue</th><th>Timecode</th><th>Message</th><th>Recommendation</th>${
      includeReviews ? "<th>Manual review</th><th>Tester note</th>" : ""
    }</tr>
    ${issueRows}
  </table>

  ${
    bbcReport
      ? `<h2>BBC TTML Validator</h2>
  <p class="note">Checks ported from bbc/ttml-validator, Copyright (c) 2026 British Broadcasting Corporation, BSD 3-Clause. SubSight is not an official BBC product.</p>
  <table>
    <tr><th>Flavour</th><td>${escapeHtml(bbcReport.flavour)}</td><th>Pass / Info / Warn / Fail</th><td>${bbcReport.summary.pass} / ${bbcReport.summary.info} / ${bbcReport.summary.warn} / ${bbcReport.summary.fail}</td></tr>
  </table>
  <table>
    <tr><th>Layer</th><th>Status</th><th>Message</th></tr>
    ${bbcReport.verdicts
      .map(
        (item) => `<tr><td>${escapeHtml(item.layer)}</td><td>${escapeHtml(item.status)}</td><td>${escapeHtml(item.message)}</td></tr>`,
      )
      .join("")}
  </table>`
      : ""
  }

  <h2>Cue inventory</h2>
  <table>
    <tr><th>ID</th><th>Start</th><th>End</th><th>Duration</th><th>Region</th><th>Text</th><th>Status</th><th>Issue codes</th></tr>
    ${cueRows}
  </table>
</body>
</html>`;
}

function buildSimpleReportHtml(payload: ReportExportPayload): string {
  const { document, report, profileId } = payload;
  const scope = reportScope(payload);
  const bbcReport = scopedBbcReport(payload);
  const summary = buildExecutiveSummary(document, report, profileId, bbcReport, scope);
  const findings = buildPlainFindings(document, report, profileId, bbcReport, scope);
  const groups = groupPlainFindings(findings);

  const groupHtml =
    groups.length === 0
      ? `<p class="note">No problems were found on this run.</p>`
      : groups
          .map((group) => {
            const items = group.findings
              .map((finding) => {
                const cueLabel = finding.cueNumber ? `Cue ${finding.cueNumber}` : "Whole file";
                const time = finding.timecode ?? "—";
                return `<article class="finding">
        <p class="finding-meta">${escapeHtml(finding.statusLabel)} · ${escapeHtml(cueLabel)} · ${escapeHtml(time)}</p>
        <p class="finding-problem">${escapeHtml(finding.problem)}</p>
        <p class="finding-limit">${escapeHtml(finding.studioLimit)}</p>
        <p class="finding-fix">${escapeHtml(finding.howToFix)}</p>
        ${reviewHtml(payload, finding.id, "finding-review")}
      </article>`;
              })
              .join("");
            return `<h2>${escapeHtml(group.label)}</h2>${items}`;
          })
          .join("");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src 'none'; base-uri 'none'; form-action 'none'" />
  <title>SubSight Simple Summary — ${escapeHtml(summary.fileName)}</title>
  <style>
    body { font-family: Georgia, serif; color: #1b1f24; margin: 40px auto; max-width: 760px; line-height: 1.55; }
    h1, h2 { font-family: Arial, sans-serif; }
    h1 { margin-bottom: 8px; }
    h2 { margin-top: 32px; }
    .verdict { display: inline-block; padding: 4px 10px; border-radius: 999px; font-family: Arial, sans-serif; font-size: 13px; font-weight: 700; }
    .Pass { background: #e5f6ee; color: #0f6b3c; }
    .NeedsReview { background: #fff4d6; color: #8a5a00; }
    .Fail { background: #fde8e8; color: #9b1c1c; }
    .stats { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; margin: 24px 0; }
    .stat { border: 1px solid #d7dee6; border-radius: 10px; padding: 12px 14px; }
    .stat span { display: block; color: #5b6570; font-size: 12px; font-family: Arial, sans-serif; }
    .stat strong { font-size: 22px; }
    .finding { border: 1px solid #d7dee6; border-radius: 10px; padding: 14px 16px; margin: 10px 0; }
    .finding-meta { margin: 0 0 6px; color: #5b6570; font-family: Arial, sans-serif; font-size: 13px; }
    .finding-problem { margin: 0 0 6px; font-size: 16px; }
    .finding-limit, .finding-fix, .finding-review, .note { color: #4b5563; font-size: 14px; }
    .finding-fix { margin-bottom: 0; }
    .finding-review { margin: 8px 0 0; }
  </style>
</head>
<body>
  <p class="note">Simple summary · Generated locally in the browser. Source files were not uploaded.</p>
  <h1>${escapeHtml(summary.fileName)}</h1>
  <p class="verdict ${summary.verdict === "Needs Review" ? "NeedsReview" : summary.verdict}">${escapeHtml(summary.verdict)}</p>
  <p>${escapeHtml(summary.takeaway)}</p>
  ${reviewSummaryHtml(payload, findings.map((finding) => finding.id))}
  <div class="stats">
    <div class="stat"><span>Overall score</span><strong>${summary.score}%</strong></div>
    <div class="stat"><span>Cues checked</span><strong>${summary.cueCount}</strong></div>
    <div class="stat"><span>Errors / warnings</span><strong>${summary.errors} / ${summary.warnings}</strong></div>
    <div class="stat"><span>${scope === "bbc-validator" ? "BBC TTML Validator" : "Studio SOP"}</span><strong>${escapeHtml(summary.profileName)}</strong></div>
  </div>
  ${groupHtml}
</body>
</html>`;
}

/** Builds a self-contained HTML QC report for local download or print. */
export function buildReportHtml(payload: ReportExportPayload): string {
  return reportMode(payload) === "technical"
    ? buildTechnicalReportHtml(payload)
    : buildSimpleReportHtml(payload);
}

/** Triggers a browser download of a text file. */
export function downloadTextFile(filename: string, contents: string, mime: string): void {
  const blob = new Blob([contents], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = window.document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function stem(fileName: string | undefined): string {
  const safe = sanitizeDownloadName(fileName, "subsight-report");
  return safe.replace(/\.[^.]+$/, "") || "subsight-report";
}

function modeSuffix(payload: ReportExportPayload): string {
  return reportMode(payload) === "technical" ? "technical" : "simple";
}

/** Downloads a complete local HTML QC report. */
export function exportReportHtml(payload: ReportExportPayload): void {
  downloadTextFile(
    `${stem(payload.document.fileName)}-${modeSuffix(payload)}-qc-report.html`,
    buildReportHtml(payload),
    "text/html;charset=utf-8",
  );
}

/** Downloads a complete local HTML QC report, plus JSON and CSV companions. */
export function exportReport(payload: ReportExportPayload): void {
  exportReportHtml(payload);
  exportReportJson(payload);
  exportReportCsv(payload);
}

/** Downloads the current report as JSON. */
export function exportReportJson(payload: ReportExportPayload): void {
  downloadTextFile(
    `${stem(payload.document.fileName)}-${modeSuffix(payload)}-qc-report.json`,
    buildReportJson(payload),
    "application/json",
  );
}

/** Downloads the current report issues as CSV. */
export function exportReportCsv(payload: ReportExportPayload): void {
  downloadTextFile(
    `${stem(payload.document.fileName)}-${modeSuffix(payload)}-qc-report.csv`,
    buildReportCsv(payload),
    "text/csv;charset=utf-8",
  );
}
