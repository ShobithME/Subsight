import type { SubtitleDocument, SubtitleParagraph } from "@/types/subtitle";
import type { ValidationIssue, ValidationReport, ValidationSeverity } from "@/types/validation";
import type { QCRuleSet } from "@/constants/qc-rules";
import { profileById } from "@/constants/profiles";
import { detectDisplayAspect, safeAreaInsetsFor } from "@/constants/qc-rules";
import { flattenReportIssues, computeQCScore, countBySeverity } from "@/services/validation-service";
import { bbcFindingsToIssues } from "@/validators/bbc/run";
import type { BbcValidationReport } from "@/validators/bbc/types";
import { formatMilliseconds } from "@/utils/timecode";

export type ReportMode = "simple" | "technical";

/** Reports follow the studio dropdown: one SOP, or the BBC TTML Validator. */
export type ReportScope = "sop" | "bbc-validator";

export const BBC_VALIDATOR_SELECTION = "bbc-validator";

export function reportScopeForSelection(selection: string): ReportScope {
  return selection === BBC_VALIDATOR_SELECTION ? "bbc-validator" : "sop";
}

export type ReportVerdict = "Pass" | "Needs Review" | "Fail";

export type FindingGroupId =
  | "timing"
  | "reading-speed"
  | "line-length"
  | "safe-area"
  | "file-setup"
  | "bbc";

export interface PlainFinding {
  id: string;
  groupId: FindingGroupId;
  groupLabel: string;
  severity: ValidationSeverity;
  statusLabel: string;
  cueNumber: number | null;
  cueId: string | null;
  timecode: string | null;
  problem: string;
  studioLimit: string;
  howToFix: string;
  technicalCode: string;
  technicalSource: string;
  technicalMessage: string;
}

export interface FindingGroup {
  id: FindingGroupId;
  label: string;
  findings: PlainFinding[];
}

export interface ExecutiveSummary {
  verdict: ReportVerdict;
  score: number;
  cueCount: number;
  errors: number;
  warnings: number;
  info: number;
  profileName: string;
  fileName: string;
  takeaway: string;
  scope: ReportScope;
  bbcFail: number;
  bbcWarn: number;
}

const GROUP_LABELS: Record<FindingGroupId, string> = {
  timing: "Timing",
  "reading-speed": "Reading speed",
  "line-length": "Line length and layout",
  "safe-area": "Safe area",
  "file-setup": "File setup",
  bbc: "BBC delivery checks",
};

const PROBLEM_BY_CODE: Record<string, string> = {
  TIMING_MISSING_BEGIN: "This cue has no start time.",
  TIMING_UNRESOLVED_BEGIN: "This cue's start time could not be read.",
  TIMING_MISSING_END: "This cue has no end time.",
  TIMING_NEGATIVE_DURATION: "This cue ends before it starts.",
  TIMING_ZERO_DURATION: "This cue has no duration.",
  TIMING_TOO_SHORT: "This cue is on screen too briefly to read comfortably.",
  TIMING_TOO_LONG: "This cue stays on screen longer than the studio allows.",
  TIMING_READING_SPEED: "This cue is too fast to read in the time available.",
  TIMING_READING_SPEED_CHILDREN: "This cue is too fast for general or children's titles.",
  TIMING_OUT_OF_ORDER: "This cue starts before the previous cue.",
  TIMING_OVERLAP: "This cue overlaps the next cue.",
  TIMING_GAP_TOO_SMALL: "The gap before this cue is shorter than the studio minimum.",
  TIMING_GAP_CHAIN: "The gap before this cue is neither the minimum gap nor a full half-second.",
  STYLE_TOO_MANY_LINES: "This cue has more lines than the studio allows.",
  STYLE_LINE_TOO_LONG: "A line in this cue is longer than the studio character limit.",
  STYLE_MISSING_ID: "A style is missing its ID.",
  STYLE_DUPLICATE_ID: "Two styles share the same ID.",
  STYLE_CIRCULAR_INHERITANCE: "Styles refer to each other in a loop.",
  STYLE_UNRESOLVED_REF: "A cue or region points at a style that does not exist.",
  STYLE_INVALID_COLOR: "A colour value is not valid.",
  STYLE_INVALID_FONT_SIZE: "A font size is not valid.",
  STYLE_FONT_REQUIRED: "The studio requires a named font family.",
  STYLE_FONT_NOT_ALLOWED: "The font family is not on the studio allowed list.",
  STYLE_COLOR_REQUIRED: "The studio requires a default text colour.",
  STYLE_COLOR_NOT_DEFAULT: "The text colour is not the studio default.",
  SAFESPACE_NO_REGION: "This cue is not placed in a region.",
  SAFESPACE_UNRESOLVED_GEOMETRY: "This cue's on-screen position could not be measured.",
  SAFESPACE_OUTSIDE_ACTION_SAFE: "This cue sits outside the action-safe area.",
  SAFESPACE_OUTSIDE_TITLE_SAFE: "This cue sits outside the title-safe area.",
  REGION_MISSING_ID: "A region is missing its ID.",
  REGION_DUPLICATE_ID: "Two regions share the same ID.",
  REGION_MISSING_GEOMETRY: "A region is missing its position or size.",
  REGION_UNRESOLVED_GEOMETRY: "A region's position or size could not be read.",
  REGION_EMPTY_EXTENT: "A region has no usable size.",
  REGION_OUT_OF_BOUNDS: "A region extends outside the picture.",
  REGION_CUE_UNASSIGNED: "This cue is not assigned to a region.",
  REGION_UNRESOLVED_REF: "This cue points at a region that does not exist.",
  REGION_UNUSED: "A region is defined but never used.",
  REGION_OVERLAP: "Two regions overlap on screen.",
  XML_NOT_WELL_FORMED: "The file is not well-formed XML.",
  XML_MISSING_BODY: "The file has no subtitle body.",
  XML_DUPLICATE_ID: "Two elements share the same ID.",
  XML_MISSING_CUE_ID: "This cue has no ID.",
  XML_EMPTY_DOCUMENT: "The file contains no cues.",
  XML_DUPLICATE_CUE_ID: "Two cues share the same ID.",
  XML_EMPTY_CUE: "This cue has no text.",
  METADATA_MISSING_LANGUAGE: "The file does not declare a language.",
  METADATA_INVALID_LANGUAGE: "The language tag is not valid.",
  METADATA_MISSING_TITLE: "The file does not declare a title.",
  METADATA_MISSING_FRAME_RATE: "The file does not declare a frame rate.",
  METADATA_INVALID_FRAME_RATE: "The frame rate is not valid.",
  METADATA_UNUSUAL_FRAME_RATE: "The frame rate is unusual and should be confirmed.",
  METADATA_INVALID_FRAME_RATE_MULTIPLIER: "The frame-rate multiplier is not valid.",
  METADATA_MISSING_EXTENT: "The file does not declare a picture size.",
  METADATA_INVALID_EXTENT: "The picture size is not valid.",
  METADATA_FRAME_TIMES_WITHOUT_RATE: "Frame-based times are used without a frame rate.",
  METADATA_TTML_IMSC_REQUIRED: "The studio requires TTML or IMSC delivery.",
  METADATA_IMSC11_REQUIRED: "The studio requires IMSC 1.1.",
  METADATA_TIMEBASE_MEDIA_REQUIRED: "The studio requires a media time base.",
  METADATA_DAR_MISSING: "The file does not declare a display aspect ratio.",
  METADATA_DAR_NOT_ALLOWED: "The display aspect ratio is not allowed by the studio.",
  METADATA_PRIME_FORMAT_REQUIRED: "The studio requires DFXP/TTML or SMPTE-TT.",
  METADATA_TIMECODE_OFFSET: "The file uses a timecode offset, which this studio does not allow.",
  VALIDATOR_CRASH: "A QC check could not finish for this file.",
};

function groupForCode(code: string): FindingGroupId {
  if (code.startsWith("TIMING_READING_SPEED")) return "reading-speed";
  if (code.startsWith("TIMING_")) return "timing";
  if (code === "STYLE_TOO_MANY_LINES" || code === "STYLE_LINE_TOO_LONG") return "line-length";
  if (code.startsWith("SAFESPACE_")) return "safe-area";
  if (code.startsWith("Bbc") || code.includes("bbc") || code.startsWith("preParse") || code.startsWith("xml_") || code.startsWith("ebuttd") || code.startsWith("imsc") || code.startsWith("dapt")) {
    return "bbc";
  }
  return "file-setup";
}

function statusLabel(severity: ValidationSeverity): string {
  if (severity === "error") return "Must fix";
  if (severity === "warning") return "Needs attention";
  return "Note";
}

function cueLookup(document: SubtitleDocument): Map<string, { paragraph: SubtitleParagraph; number: number }> {
  const map = new Map<string, { paragraph: SubtitleParagraph; number: number }>();
  document.paragraphs.forEach((paragraph, index) => {
    map.set(paragraph.id, { paragraph, number: index + 1 });
  });
  return map;
}

function studioLimitFor(
  issue: ValidationIssue,
  rules: QCRuleSet,
  profileName: string,
  document: SubtitleDocument,
): string {
  const aspect = detectDisplayAspect(document.metadata.extent, document.metadata.displayAspectRatio);
  const insets = safeAreaInsetsFor(rules, aspect);
  const titleSafe = 100 - insets.titleSafeInsetPercent * 2;
  const actionSafe = 100 - insets.actionSafeInsetPercent * 2;

  switch (issue.errorCode) {
    case "TIMING_TOO_SHORT":
      return `${profileName} minimum duration is ${rules.minDurationMs} ms${
        rules.minDurationFrames ? ` (${rules.minDurationFrames} frames)` : ""
      }.`;
    case "TIMING_TOO_LONG":
      return `${profileName} maximum duration is ${rules.maxDurationMs / 1000} seconds.`;
    case "TIMING_READING_SPEED":
      if (rules.maxWordsPerMinute) {
        return `${profileName} adult reading speed must stay under ${rules.maxWordsPerMinute} words per minute.`;
      }
      if (rules.lastResortCharsPerSecond) {
        return `${profileName} reading speed is ${rules.maxCharsPerSecond} characters per second, with ${rules.lastResortCharsPerSecond} as a last resort.`;
      }
      return `${profileName} reading speed limit is ${rules.maxCharsPerSecond} characters per second.`;
    case "TIMING_READING_SPEED_CHILDREN":
      if (rules.childrenWordsPerMinute) {
        return `${profileName} children's reading speed must stay under ${rules.childrenWordsPerMinute} words per minute.`;
      }
      return `${profileName} general/children reading speed limit is ${rules.childrenCharsPerSecond ?? rules.maxCharsPerSecond} characters per second.`;
    case "TIMING_GAP_TOO_SMALL":
      return rules.minGapFrames
        ? `${profileName} requires at least ${rules.minGapFrames} frames between cues.`
        : `${profileName} requires at least ${rules.minGapMs} ms between cues.`;
    case "TIMING_GAP_CHAIN":
      return `${profileName} gaps should be ${rules.minGapFrames ?? 2} frames or at least half a second.`;
    case "TIMING_OVERLAP":
      return "Cues must not overlap.";
    case "STYLE_LINE_TOO_LONG":
      return `${profileName} allows ${rules.maxCharsPerLine} characters per line.`;
    case "STYLE_TOO_MANY_LINES":
      return `${profileName} allows ${rules.maxLines} lines per cue.`;
    case "SAFESPACE_OUTSIDE_TITLE_SAFE":
      return `${profileName} title-safe area is the inner ${titleSafe}% of the picture.`;
    case "SAFESPACE_OUTSIDE_ACTION_SAFE":
      return `${profileName} action-safe area is the inner ${actionSafe}% of the picture.`;
    case "STYLE_FONT_REQUIRED":
    case "STYLE_FONT_NOT_ALLOWED":
      return `${profileName} allows ${(rules.allowedFontFamilies ?? ["the studio fonts"]).join(", ")}.`;
    case "STYLE_COLOR_REQUIRED":
    case "STYLE_COLOR_NOT_DEFAULT":
      return `${profileName} default text colour is ${rules.defaultTextColor ?? "the studio default"}.`;
    case "METADATA_TIMEBASE_MEDIA_REQUIRED":
      return `${profileName} requires timeBase="media".`;
    case "METADATA_DAR_MISSING":
    case "METADATA_DAR_NOT_ALLOWED":
      return `${profileName} allows ${(rules.allowedAspectRatios ?? ["16:9", "4:3"]).join(" or ")}.`;
    case "METADATA_TIMECODE_OFFSET":
      return `${profileName} does not allow a timecode offset.`;
    case "METADATA_IMSC11_REQUIRED":
      return `${profileName} requires IMSC 1.1.`;
    case "METADATA_TTML_IMSC_REQUIRED":
      return `${profileName} requires TTML or IMSC.`;
    default:
      if (issue.source === "BbcTtmlValidator") {
        return "BBC TTML Validator / EBU-TT-D delivery rules.";
      }
      return `${profileName} studio rule.`;
  }
}

function plainProblem(issue: ValidationIssue): string {
  return PROBLEM_BY_CODE[issue.errorCode] ?? issue.message;
}

export function verdictFromCounts(errors: number, warnings: number, bbcFail = 0, bbcWarn = 0): ReportVerdict {
  if (errors > 0 || bbcFail > 0) return "Fail";
  if (warnings > 0 || bbcWarn > 0) return "Needs Review";
  return "Pass";
}

export function buildTakeaway(summary: Omit<ExecutiveSummary, "takeaway">): string {
  if (summary.scope === "bbc-validator") {
    if (summary.verdict === "Pass") {
      return "This file passed the BBC TTML Validator and is ready for the next delivery review.";
    }
    if (summary.verdict === "Fail") {
      return `This file failed the BBC TTML Validator. Fix the ${summary.bbcFail} BBC fail${summary.bbcFail === 1 ? "" : "s"} before delivery.`;
    }
    return `This file needs review against the BBC TTML Validator. Look at the ${summary.bbcWarn} BBC warning${summary.bbcWarn === 1 ? "" : "s"} before delivery.`;
  }
  if (summary.verdict === "Pass") {
    return `This file passed QC against the ${summary.profileName} SOP and is ready for the next delivery review.`;
  }
  if (summary.verdict === "Fail") {
    return `This file failed QC against the ${summary.profileName} SOP. Fix the ${summary.errors} error${summary.errors === 1 ? "" : "s"} before delivery.`;
  }
  return `This file needs review against the ${summary.profileName} SOP. Look at the ${summary.warnings} warning${summary.warnings === 1 ? "" : "s"} before delivery.`;
}

function bbcScore(bbcReport: BbcValidationReport): number {
  const deduction = bbcReport.summary.fail * 10 + bbcReport.summary.warn * 3;
  return Math.max(0, 100 - deduction);
}

export function scopedReportIssues(
  report: ValidationReport,
  bbcReport: BbcValidationReport | null | undefined,
  scope: ReportScope = "sop",
): ValidationIssue[] {
  if (scope === "bbc-validator") {
    return bbcReport ? bbcFindingsToIssues(bbcReport) : [];
  }
  return flattenReportIssues(report);
}

export function buildExecutiveSummary(
  document: SubtitleDocument,
  report: ValidationReport,
  profileId: string,
  bbcReport?: BbcValidationReport | null,
  scope: ReportScope = "sop",
): ExecutiveSummary {
  if (scope === "bbc-validator") {
    const bbcFail = bbcReport?.summary.fail ?? 0;
    const bbcWarn = bbcReport?.summary.warn ?? 0;
    const base = {
      verdict: verdictFromCounts(0, 0, bbcFail, bbcWarn),
      score: bbcReport ? bbcScore(bbcReport) : 100,
      cueCount: document.paragraphs.length,
      errors: bbcFail,
      warnings: bbcWarn,
      info: bbcReport?.summary.info ?? 0,
      profileName: "BBC TTML Validator",
      fileName: document.fileName ?? report.documentName,
      scope,
      bbcFail,
      bbcWarn,
    };
    return { ...base, takeaway: buildTakeaway(base) };
  }

  const profile = profileById(profileId);
  const counts = countBySeverity(report);
  const base = {
    verdict: verdictFromCounts(counts.errors, counts.warnings),
    score: computeQCScore(report),
    cueCount: document.paragraphs.length,
    errors: counts.errors,
    warnings: counts.warnings,
    info: counts.info,
    profileName: profile.name,
    fileName: document.fileName ?? report.documentName,
    scope,
    bbcFail: 0,
    bbcWarn: 0,
  };
  return { ...base, takeaway: buildTakeaway(base) };
}

export function toPlainFinding(
  issue: ValidationIssue,
  document: SubtitleDocument,
  profileId: string,
): PlainFinding {
  const profile = profileById(profileId);
  const cue = issue.subtitleId ? cueLookup(document).get(issue.subtitleId) : undefined;
  const groupId = issue.source === "BbcTtmlValidator" ? "bbc" : groupForCode(issue.errorCode);

  return {
    id: issue.id,
    groupId,
    groupLabel: GROUP_LABELS[groupId],
    severity: issue.severity,
    statusLabel: statusLabel(issue.severity),
    cueNumber: cue?.number ?? null,
    cueId: issue.subtitleId ?? null,
    timecode: cue ? formatMilliseconds(cue.paragraph.begin.milliseconds) : null,
    problem: plainProblem(issue),
    studioLimit: studioLimitFor(issue, profile.rules, profile.name, document),
    howToFix: issue.recommendation,
    technicalCode: issue.errorCode,
    technicalSource: issue.source,
    technicalMessage: issue.message,
  };
}

export function buildPlainFindings(
  document: SubtitleDocument,
  report: ValidationReport,
  profileId: string,
  bbcReport?: BbcValidationReport | null,
  scope: ReportScope = "sop",
): PlainFinding[] {
  return scopedReportIssues(report, bbcReport, scope).map((issue) =>
    toPlainFinding(issue, document, profileId),
  );
}

export function groupPlainFindings(findings: PlainFinding[]): FindingGroup[] {
  const order: FindingGroupId[] = [
    "timing",
    "reading-speed",
    "line-length",
    "safe-area",
    "file-setup",
    "bbc",
  ];
  return order
    .map((id) => ({
      id,
      label: GROUP_LABELS[id],
      findings: findings.filter((finding) => finding.groupId === id),
    }))
    .filter((group) => group.findings.length > 0);
}
