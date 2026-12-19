import type { SubtitleDocument } from "@/types/subtitle";
import type { Validator, ValidationResult, ValidationContext } from "@/types/validation";
import { BaseValidator } from "@/validators/base-validator";
import { detectDisplayAspect } from "@/constants/qc-rules";
import { effectiveFrameRate } from "@/utils/timecode";

const KNOWN_FRAME_RATES = [23.976, 24, 25, 29.97, 30, 48, 50, 59.94, 60];

/**
 * Checks document-level metadata: presence of required fields
 * (language, frame rate, extent), and consistency of declared
 * frame rate / time base.
 *
 * Reserved error code namespace: `METADATA_*`.
 */
export class MetadataValidator extends BaseValidator implements Validator {
  readonly name = "MetadataValidator";
  readonly description =
    "Checks required document metadata for presence and consistency.";

  validate(document: SubtitleDocument, context: ValidationContext): ValidationResult {
    const startedAt = performance.now();
    const issue = this.createIssueFactory();
    const issues = [];
    const { metadata } = document;
    const { rules } = context;
    const source = document.sourceText ?? "";

    if (!metadata.language) {
      issues.push(
        issue({
          severity: "error",
          errorCode: "METADATA_MISSING_LANGUAGE",
          message: "The document does not declare xml:lang.",
          recommendation: "Set xml:lang on the root <tt> element, e.g. xml:lang=\"en\".",
        }),
      );
    } else if (!/^[a-zA-Z]{2,3}(-[a-zA-Z0-9]+)*$/.test(metadata.language)) {
      issues.push(
        issue({
          severity: "warning",
          errorCode: "METADATA_INVALID_LANGUAGE",
          message: `xml:lang "${metadata.language}" is not a recognizable language tag.`,
          recommendation: "Use a BCP 47 tag such as en, en-US, or pt-BR.",
        }),
      );
    }

    if (!metadata.title) {
      issues.push(
        issue({
          severity: "info",
          errorCode: "METADATA_MISSING_TITLE",
          message: "The document has no title metadata.",
          recommendation: "Add a <ttm:title> (or <title>) so reports can identify the programme.",
        }),
      );
    }

    if (metadata.frameRate === undefined) {
      issues.push(
        issue({
          severity: "warning",
          errorCode: "METADATA_MISSING_FRAME_RATE",
          message: "ttp:frameRate is not declared.",
          recommendation: "Declare the authored frame rate so frame-based times can be resolved.",
        }),
      );
    } else if (!Number.isFinite(metadata.frameRate) || metadata.frameRate <= 0) {
      issues.push(
        issue({
          severity: "error",
          errorCode: "METADATA_INVALID_FRAME_RATE",
          message: `ttp:frameRate "${metadata.frameRate}" is not a positive number.`,
          recommendation: "Set ttp:frameRate to the programme frame rate, e.g. 25.",
        }),
      );
    } else {
      const effective = effectiveFrameRate(metadata.frameRate, metadata.frameRateMultiplier);
      const known = KNOWN_FRAME_RATES.some(
        (rate) => effective !== undefined && Math.abs(rate - effective) < 0.02,
      );
      if (!known) {
        issues.push(
          issue({
            severity: "info",
            errorCode: "METADATA_UNUSUAL_FRAME_RATE",
            message: `Effective frame rate ${effective?.toFixed(3)} fps is unusual for delivery.`,
            recommendation: "Confirm the programme really runs at this rate.",
          }),
        );
      }
    }

    if (metadata.frameRateMultiplier) {
      const [numerator, denominator] = metadata.frameRateMultiplier;
      if (numerator <= 0 || denominator <= 0) {
        issues.push(
          issue({
            severity: "error",
            errorCode: "METADATA_INVALID_FRAME_RATE_MULTIPLIER",
            message: "ttp:frameRateMultiplier must be two positive integers.",
            recommendation: "Use a pair such as 1000 1001 for drop-frame rates.",
          }),
        );
      }
    }

    if (!metadata.extent) {
      issues.push(
        issue({
          severity: "warning",
          errorCode: "METADATA_MISSING_EXTENT",
          message: "tts:extent is not declared on the root <tt> element.",
          recommendation: "Declare the authored raster, e.g. tts:extent=\"1920px 1080px\".",
        }),
      );
    } else if (metadata.extent.width <= 0 || metadata.extent.height <= 0) {
      issues.push(
        issue({
          severity: "error",
          errorCode: "METADATA_INVALID_EXTENT",
          message: "tts:extent width and height must be positive.",
          recommendation: "Set a real pixel raster for the programme.",
        }),
      );
    }

    const usesFrameTimes = document.paragraphs.some(
      (paragraph) =>
        /:\d{2}(?:\.\d+)?$/.test(paragraph.begin.raw) ||
        /:\d{2}(?:\.\d+)?$/.test(paragraph.end.raw) ||
        /f$/.test(paragraph.begin.raw) ||
        /f$/.test(paragraph.end.raw),
    );
    if (usesFrameTimes && metadata.frameRate === undefined) {
      issues.push(
        issue({
          severity: "error",
          errorCode: "METADATA_FRAME_TIMES_WITHOUT_RATE",
          message: "The document uses frame-based times but does not declare ttp:frameRate.",
          recommendation: "Add ttp:frameRate so frame counts can be converted to milliseconds.",
        }),
      );
    }

    if (rules.requireTtmlOrImsc) {
      const isTtml =
        /<tt[\s>]/i.test(source) &&
        (/www\.w3\.org\/ns\/ttml/i.test(source) ||
          /www\.w3\.org\/ns\/ttml\/profile\/imsc/i.test(source) ||
          /imsc1/i.test(source));
      if (!isTtml) {
        issues.push(
          issue({
            severity: "error",
            errorCode: "METADATA_TTML_IMSC_REQUIRED",
            message: "The Netflix profile requires a TTML or IMSC timed-text document.",
            recommendation: "Deliver TTML/IMSC with the TTML namespace on the root <tt> element.",
          }),
        );
      }
    }

    if (rules.requireImsc11) {
      const profileBlob = `${metadata.profile ?? ""} ${metadata.contentProfiles ?? ""} ${source}`;
      const isImsc11 = /imsc1\.1/i.test(profileBlob);
      if (!isImsc11) {
        issues.push(
          issue({
            severity: "error",
            errorCode: "METADATA_IMSC11_REQUIRED",
            message: "The Disney+ profile requires IMSC 1.1.",
            recommendation:
              'Declare ttp:profile or ttp:contentProfiles with an IMSC 1.1 Text profile URI.',
          }),
        );
      }
    }

    if (rules.requiredTimeBase === "media") {
      const declared = /ttp:timeBase\s*=\s*["']([^"']+)["']/i.exec(source)?.[1];
      if (declared !== "media") {
        issues.push(
          issue({
            severity: "error",
            errorCode: "METADATA_TIMEBASE_MEDIA_REQUIRED",
            message: declared
              ? `ttp:timeBase is "${declared}"; the profile requires timeBase="media".`
              : 'ttp:timeBase="media" is required and was not declared.',
            recommendation: 'Set ttp:timeBase="media" on the root <tt> element.',
          }),
        );
      }
    }

    if (rules.allowedAspectRatios) {
      const aspect = detectDisplayAspect(metadata.extent, metadata.displayAspectRatio);
      if (!metadata.displayAspectRatio) {
        issues.push(
          issue({
            severity: "warning",
            errorCode: "METADATA_DAR_MISSING",
            message: "ttp:displayAspectRatio is not declared.",
            recommendation: 'Declare ttp:displayAspectRatio="16 9" or "4 3".',
          }),
        );
      }
      if (!aspect || !rules.allowedAspectRatios.includes(aspect)) {
        issues.push(
          issue({
            severity: "error",
            errorCode: "METADATA_DAR_NOT_ALLOWED",
            message: `Display aspect ratio ${metadata.displayAspectRatio ?? aspect ?? "unknown"} is not allowed; use 16:9 or 4:3.`,
            recommendation: "Author the document for 16:9 or 4:3.",
          }),
        );
      }
    }

    if (rules.forbidTimecodeOffset) {
      const isAcceptedFormat =
        /www\.w3\.org\/ns\/ttml/i.test(source) ||
        /www\.w3\.org\/2006\/10\/ttaf1/i.test(source) ||
        /smpte-ra\.org\/schemas\/2052-1/i.test(source) ||
        /smpte:image|smpte:information/i.test(source);
      if (!isAcceptedFormat) {
        issues.push(
          issue({
            severity: "error",
            errorCode: "METADATA_PRIME_FORMAT_REQUIRED",
            message: "Prime Video accepts DFXP/TTML and SMPTE-TT timed text.",
            recommendation: "Deliver a DFXP/TTML or SMPTE-TT document.",
          }),
        );
      }

      const declaredTimeBase = /ttp:timeBase\s*=\s*["']([^"']+)["']/i.exec(source)?.[1];
      const earliestBegin = document.paragraphs.reduce(
        (min, paragraph) => Math.min(min, paragraph.begin.milliseconds),
        Number.POSITIVE_INFINITY,
      );
      const hourOffsetCue = document.paragraphs.find((paragraph) =>
        /^(0[1-9]|[1-9]\d):/.test(paragraph.begin.raw.trim()),
      );
      if (declaredTimeBase === "smpte" && hourOffsetCue) {
        issues.push(
          issue({
            severity: "error",
            errorCode: "METADATA_TIMECODE_OFFSET",
            message: `Cue "${hourOffsetCue.id}" starts at ${hourOffsetCue.begin.raw} with SMPTE time base, which looks like a timecode offset.`,
            recommendation: "Start the file at 00:00:00 with no programme-start timecode offset.",
            subtitleId: hourOffsetCue.id,
          }),
        );
      } else if (Number.isFinite(earliestBegin) && earliestBegin >= 60 * 60 * 1000) {
        issues.push(
          issue({
            severity: "error",
            errorCode: "METADATA_TIMECODE_OFFSET",
            message: "The first cue starts at or after 01:00:00, which is treated as a timecode offset.",
            recommendation: "Start the file at 00:00:00 with no timecode offset.",
          }),
        );
      }
    }

    return this.buildResult(issues, startedAt);
  }
}
