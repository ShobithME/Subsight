import type { SubtitleDocument } from "@/types/subtitle";
import type { Validator, ValidationResult, ValidationContext } from "@/types/validation";
import { BaseValidator } from "@/validators/base-validator";
import { detectDisplayAspect, safeAreaInsetsFor } from "@/constants/qc-rules";
import { insetRect, rectContains, regionToPercentRect } from "@/utils/geometry";

/**
 * Checks that subtitle placement stays within broadcast title-safe
 * and action-safe margins for the project's target aspect ratio.
 *
 * Reserved error code namespace: `SAFESPACE_*`.
 */
export class SafeSpaceValidator extends BaseValidator implements Validator {
  readonly name = "SafeSpaceValidator";
  readonly description =
    "Checks subtitle placement against title-safe and action-safe margins.";

  validate(document: SubtitleDocument, context: ValidationContext): ValidationResult {
    const startedAt = performance.now();
    const issue = this.createIssueFactory();
    const issues = [];
    const { rules } = context;

    const aspect = detectDisplayAspect(
      document.metadata.extent,
      document.metadata.displayAspectRatio,
    );
    const insets = safeAreaInsetsFor(rules, aspect);
    const titleSafe = insetRect(insets.titleSafeInsetPercent);
    const actionSafe = insetRect(insets.actionSafeInsetPercent);
    const regionsById = new Map(document.regions.map((region) => [region.id, region]));

    for (const paragraph of document.paragraphs) {
      const region = paragraph.regionRef ? regionsById.get(paragraph.regionRef) : undefined;
      if (!region) {
        issues.push(
          issue({
            severity: "info",
            errorCode: "SAFESPACE_NO_REGION",
            message: `Cue "${paragraph.id}" has no resolvable region, so safe-area placement cannot be measured.`,
            recommendation: "Assign a region with origin and extent.",
            subtitleId: paragraph.id,
          }),
        );
        continue;
      }

      const rect = regionToPercentRect(region.origin, region.extent, document.metadata.extent);
      if (!rect) {
        issues.push(
          issue({
            severity: "warning",
            errorCode: "SAFESPACE_UNRESOLVED_GEOMETRY",
            message: `Cue "${paragraph.id}" region "${region.id}" has no measurable geometry.`,
            recommendation: "Declare percentage or pixel origin/extent on the region.",
            subtitleId: paragraph.id,
          }),
        );
        continue;
      }

      if (!rectContains(actionSafe, rect)) {
        issues.push(
          issue({
            severity: "error",
            errorCode: "SAFESPACE_OUTSIDE_ACTION_SAFE",
            message: `Cue "${paragraph.id}" sits outside the ${100 - insets.actionSafeInsetPercent * 2}% action-safe area${aspect ? ` for ${aspect}` : ""}.`,
            recommendation: "Move the region inward so the caption stays inside action-safe.",
            subtitleId: paragraph.id,
          }),
        );
      } else if (!rectContains(titleSafe, rect)) {
        issues.push(
          issue({
            severity: "warning",
            errorCode: "SAFESPACE_OUTSIDE_TITLE_SAFE",
            message: `Cue "${paragraph.id}" sits outside the ${100 - insets.titleSafeInsetPercent * 2}% title-safe area${aspect ? ` for ${aspect}` : ""}.`,
            recommendation: "Move the region inward so the caption stays inside title-safe.",
            subtitleId: paragraph.id,
          }),
        );
      }
    }

    return this.buildResult(issues, startedAt);
  }
}
