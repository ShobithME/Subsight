import type { SubtitleDocument, SubtitleParagraph } from "@/types/subtitle";
import type { Validator, ValidationResult, ValidationContext } from "@/types/validation";
import { BaseValidator } from "@/validators/base-validator";
import { computeCueStats } from "@/utils/cue-stats";
import { resolveTimeExpression, effectiveFrameRate } from "@/utils/timecode";

function isUnresolved(paragraph: SubtitleParagraph, which: "begin" | "end"): boolean {
  const stamp = paragraph[which];
  return stamp.raw.length > 0 && stamp.milliseconds === 0 && !/^0+(:0+){2}([.:]0+)?$/.test(stamp.raw) && stamp.raw !== "0s" && stamp.raw !== "0ms";
}

function msToFrames(ms: number, frameRate: number | undefined): number | null {
  if (!frameRate || frameRate <= 0) return null;
  return (ms * frameRate) / 1000;
}

/**
 * Checks cue timing: overlaps, minimum/maximum duration, gaps below
 * a legibility threshold, out-of-order begin/end pairs, unresolved
 * time expressions, and reading speed.
 *
 * Reserved error code namespace: `TIMING_*`.
 */
export class TimingValidator extends BaseValidator implements Validator {
  readonly name = "TimingValidator";
  readonly description =
    "Checks cue overlaps, durations, gaps, and reading speed.";

  validate(document: SubtitleDocument, context: ValidationContext): ValidationResult {
    const startedAt = performance.now();
    const issue = this.createIssueFactory();
    const issues = [];
    const { rules } = context;
    const frameRate = effectiveFrameRate(
      document.metadata.frameRate,
      document.metadata.frameRateMultiplier,
    );
    const timeContext = {
      frameRate,
      tickRate: document.metadata.tickRate,
    };

    const sorted = [...document.paragraphs].sort(
      (a, b) => a.begin.milliseconds - b.begin.milliseconds,
    );

    for (const paragraph of document.paragraphs) {
      if (!paragraph.begin.raw) {
        issues.push(
          issue({
            severity: "error",
            errorCode: "TIMING_MISSING_BEGIN",
            message: `Cue "${paragraph.id}" has no begin time.`,
            recommendation: "Add a begin attribute, or inherit one from the parent div.",
            subtitleId: paragraph.id,
          }),
        );
      } else if (
        resolveTimeExpression(paragraph.begin.raw, timeContext) === null &&
        isUnresolved(paragraph, "begin")
      ) {
        issues.push(
          issue({
            severity: "error",
            errorCode: "TIMING_UNRESOLVED_BEGIN",
            message: `Cue "${paragraph.id}" begin time "${paragraph.begin.raw}" could not be resolved.`,
            recommendation: "Use a clock time (HH:MM:SS.mmm) or an offset with the matching frame/tick rate declared.",
            subtitleId: paragraph.id,
          }),
        );
      }

      if (!paragraph.end.raw) {
        issues.push(
          issue({
            severity: "error",
            errorCode: "TIMING_MISSING_END",
            message: `Cue "${paragraph.id}" has no end time or duration.`,
            recommendation: "Add an end attribute or a dur attribute.",
            subtitleId: paragraph.id,
          }),
        );
      }

      const stats = computeCueStats(paragraph);

      if (paragraph.end.milliseconds < paragraph.begin.milliseconds) {
        issues.push(
          issue({
            severity: "error",
            errorCode: "TIMING_NEGATIVE_DURATION",
            message: `Cue "${paragraph.id}" ends before it begins.`,
            recommendation: "Set end (or begin + dur) to a time after begin.",
            subtitleId: paragraph.id,
          }),
        );
        continue;
      }

      if (stats.durationMs === 0 && paragraph.begin.raw && paragraph.end.raw) {
        issues.push(
          issue({
            severity: "error",
            errorCode: "TIMING_ZERO_DURATION",
            message: `Cue "${paragraph.id}" has zero duration.`,
            recommendation: "Give the cue a visible on-screen duration.",
            subtitleId: paragraph.id,
          }),
        );
      } else if (stats.durationMs > 0) {
        const durationFrames = msToFrames(stats.durationMs, frameRate);
        const belowMs = stats.durationMs + 0.5 < rules.minDurationMs;
        const belowFrames =
          rules.minDurationFrames !== undefined &&
          durationFrames !== null &&
          durationFrames + 1e-6 < rules.minDurationFrames;
        if (belowMs || belowFrames) {
          const frameNote =
            rules.minDurationFrames !== undefined
              ? ` / ${rules.minDurationFrames} frames`
              : "";
          issues.push(
            issue({
              severity: "warning",
              errorCode: "TIMING_TOO_SHORT",
              message: `Cue "${paragraph.id}" lasts ${(stats.durationMs / 1000).toFixed(2)}s, below the ${rules.minDurationMs}ms${frameNote} minimum.`,
              recommendation: "Hold the cue on screen longer so it can be read.",
              subtitleId: paragraph.id,
            }),
          );
        }
      }

      if (stats.durationMs > rules.maxDurationMs) {
        issues.push(
          issue({
            severity: "warning",
            errorCode: "TIMING_TOO_LONG",
            message: `Cue "${paragraph.id}" lasts ${(stats.durationMs / 1000).toFixed(2)}s, above the ${rules.maxDurationMs / 1000}s maximum.`,
            recommendation: "Split the cue or shorten its duration.",
            subtitleId: paragraph.id,
          }),
        );
      }

      if (stats.characterCount > 0) {
        if (rules.maxWordsPerMinute !== undefined) {
          if (stats.wordsPerMinute + 1e-6 >= rules.maxWordsPerMinute) {
            issues.push(
              issue({
                severity: "error",
                errorCode: "TIMING_READING_SPEED",
                message: `Cue "${paragraph.id}" reads at ${stats.wordsPerMinute.toFixed(0)} WPM, at or above the ${rules.maxWordsPerMinute} WPM adult limit.`,
                recommendation: "Shorten the text or extend the cue duration.",
                subtitleId: paragraph.id,
              }),
            );
          } else if (
            rules.childrenWordsPerMinute !== undefined &&
            stats.wordsPerMinute + 1e-6 >= rules.childrenWordsPerMinute
          ) {
            issues.push(
              issue({
                severity: "warning",
                errorCode: "TIMING_READING_SPEED_CHILDREN",
                message: `Cue "${paragraph.id}" reads at ${stats.wordsPerMinute.toFixed(0)} WPM, at or above the ${rules.childrenWordsPerMinute} WPM children limit.`,
                recommendation: "Shorten the text or extend the cue duration for children's titles.",
                subtitleId: paragraph.id,
              }),
            );
          }
        } else {
          const cps = rules.countSpacesInReadingSpeed
            ? stats.charsPerSecondIncludingSpaces
            : stats.charsPerSecond;
          if (rules.lastResortCharsPerSecond !== undefined && cps > rules.lastResortCharsPerSecond) {
            issues.push(
              issue({
                severity: "error",
                errorCode: "TIMING_READING_SPEED",
                message: `Cue "${paragraph.id}" reads at ${cps.toFixed(1)} characters/second, above the ${rules.lastResortCharsPerSecond} cps last-resort limit.`,
                recommendation: "Shorten the text or extend the cue duration.",
                subtitleId: paragraph.id,
              }),
            );
          } else if (cps > rules.maxCharsPerSecond) {
            issues.push(
              issue({
                severity: rules.childrenCharsPerSecond !== undefined ? "error" : "warning",
                errorCode: "TIMING_READING_SPEED",
                message: `Cue "${paragraph.id}" reads at ${cps.toFixed(1)} characters/second, above the ${rules.maxCharsPerSecond} cps adult limit.`,
                recommendation: "Shorten the text or extend the cue duration.",
                subtitleId: paragraph.id,
              }),
            );
          } else if (
            rules.childrenCharsPerSecond !== undefined &&
            cps > rules.childrenCharsPerSecond
          ) {
            issues.push(
              issue({
                severity: "warning",
                errorCode: "TIMING_READING_SPEED_CHILDREN",
                message: `Cue "${paragraph.id}" reads at ${cps.toFixed(1)} characters/second, above the ${rules.childrenCharsPerSecond} cps general/children limit.`,
                recommendation: "Shorten the text or extend the cue duration for general and children's titles.",
                subtitleId: paragraph.id,
              }),
            );
          }
        }
      }
    }

    for (let i = 0; i < document.paragraphs.length - 1; i += 1) {
      const current = document.paragraphs[i]!;
      const next = document.paragraphs[i + 1]!;
      if (next.begin.milliseconds < current.begin.milliseconds) {
        issues.push(
          issue({
            severity: "warning",
            errorCode: "TIMING_OUT_OF_ORDER",
            message: `Cue "${next.id}" begins before the previous cue "${current.id}".`,
            recommendation: "Keep cues in chronological order in the document.",
            subtitleId: next.id,
          }),
        );
      }
    }

    for (let i = 0; i < sorted.length - 1; i += 1) {
      const current = sorted[i]!;
      const next = sorted[i + 1]!;
      const gap = next.begin.milliseconds - current.end.milliseconds;

      if (gap < 0) {
        issues.push(
          issue({
            severity: "error",
            errorCode: "TIMING_OVERLAP",
            message: `Cue "${current.id}" overlaps "${next.id}" by ${Math.abs(gap)}ms.`,
            recommendation: "End the first cue before the next one begins.",
            subtitleId: current.id,
          }),
        );
        continue;
      }

      if (gap === 0) continue;

      const gapFrames = msToFrames(gap, frameRate);
      if (rules.minGapFrames !== undefined && gapFrames !== null) {
        if (gapFrames + 1e-6 < rules.minGapFrames) {
          issues.push(
            issue({
              severity: "warning",
              errorCode: "TIMING_GAP_TOO_SMALL",
              message: `Only ${gapFrames.toFixed(1)} frames separate "${current.id}" and "${next.id}"; the profile asks for ${rules.minGapFrames} frames.`,
              recommendation: "Leave the required frame gap between consecutive cues.",
              subtitleId: next.id,
            }),
          );
        } else if (
          rules.chainGapsBelowMs !== undefined &&
          gap < rules.chainGapsBelowMs &&
          gapFrames + 1e-6 >= rules.minGapFrames + 1
        ) {
          issues.push(
            issue({
              severity: "warning",
              errorCode: "TIMING_GAP_CHAIN",
              message: `A ${gapFrames.toFixed(1)}-frame gap separates "${current.id}" and "${next.id}". Gaps should be ${rules.minGapFrames} frames or at least half a second.`,
              recommendation: "Close short gaps to the 2-frame minimum, or open them to half a second or more.",
              subtitleId: next.id,
            }),
          );
        }
      } else if (gap < rules.minGapMs) {
        issues.push(
          issue({
            severity: "info",
            errorCode: "TIMING_GAP_TOO_SMALL",
            message: `Only ${gap}ms separates "${current.id}" and "${next.id}"; the profile asks for ${rules.minGapMs}ms.`,
            recommendation: "Leave a short gap between consecutive cues so the change is visible.",
            subtitleId: next.id,
          }),
        );
      }
    }

    return this.buildResult(issues, startedAt);
  }
}
