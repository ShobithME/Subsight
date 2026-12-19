import type { SubtitleDocument } from "@/types/subtitle";
import type { Validator, ValidationResult, ValidationContext } from "@/types/validation";
import { BaseValidator } from "@/validators/base-validator";
import { regionToPercentRect, rectsOverlap } from "@/utils/geometry";

/**
 * Checks region definitions: unresolved region references from
 * paragraphs, overlapping region extents, and regions positioned
 * outside the document's declared extent.
 *
 * Reserved error code namespace: `REGION_*`.
 */
export class RegionValidator extends BaseValidator implements Validator {
  readonly name = "RegionValidator";
  readonly description =
    "Checks region definitions, references, and placement.";

  validate(document: SubtitleDocument, _context: ValidationContext): ValidationResult {
    const startedAt = performance.now();
    const issue = this.createIssueFactory();
    const issues = [];

    const regionsById = new Map<string, (typeof document.regions)[number]>();
    for (const region of document.regions) {
      if (!region.id) {
        issues.push(
          issue({
            severity: "error",
            errorCode: "REGION_MISSING_ID",
            message: "A region definition has no xml:id.",
            recommendation: "Give every <region> a unique xml:id.",
          }),
        );
        continue;
      }
      if (regionsById.has(region.id)) {
        issues.push(
          issue({
            severity: "error",
            errorCode: "REGION_DUPLICATE_ID",
            message: `Region id "${region.id}" is duplicated.`,
            recommendation: "Give every region a unique xml:id.",
          }),
        );
      }
      regionsById.set(region.id, region);

      if (!region.origin || !region.extent) {
        issues.push(
          issue({
            severity: "warning",
            errorCode: "REGION_MISSING_GEOMETRY",
            message: `Region "${region.id}" is missing tts:origin or tts:extent.`,
            recommendation: "Declare both origin and extent so placement can be checked.",
          }),
        );
        continue;
      }

      const rect = regionToPercentRect(region.origin, region.extent, document.metadata.extent);
      if (!rect) {
        issues.push(
          issue({
            severity: "warning",
            errorCode: "REGION_UNRESOLVED_GEOMETRY",
            message: `Region "${region.id}" uses coordinates that could not be converted to the document raster.`,
            recommendation: "Use percentage coordinates, or pixel coordinates with tts:extent declared.",
          }),
        );
        continue;
      }

      if (rect.width <= 0 || rect.height <= 0) {
        issues.push(
          issue({
            severity: "error",
            errorCode: "REGION_EMPTY_EXTENT",
            message: `Region "${region.id}" has a zero or negative extent.`,
            recommendation: "Give the region a positive width and height.",
          }),
        );
      }

      if (rect.x < 0 || rect.y < 0 || rect.x + rect.width > 100.05 || rect.y + rect.height > 100.05) {
        issues.push(
          issue({
            severity: "error",
            errorCode: "REGION_OUT_OF_BOUNDS",
            message: `Region "${region.id}" extends outside the document frame.`,
            recommendation: "Keep origin and extent inside 0–100% of the raster.",
          }),
        );
      }
    }

    const usedRegionIds = new Set<string>();
    for (const paragraph of document.paragraphs) {
      if (!paragraph.regionRef) {
        if (document.regions.length > 0) {
          issues.push(
            issue({
              severity: "info",
              errorCode: "REGION_CUE_UNASSIGNED",
              message: `Cue "${paragraph.id}" does not reference a region.`,
              recommendation: "Assign a region so placement is explicit.",
              subtitleId: paragraph.id,
            }),
          );
        }
        continue;
      }

      usedRegionIds.add(paragraph.regionRef);
      if (!regionsById.has(paragraph.regionRef)) {
        issues.push(
          issue({
            severity: "error",
            errorCode: "REGION_UNRESOLVED_REF",
            message: `Cue "${paragraph.id}" references unknown region "${paragraph.regionRef}".`,
            recommendation: "Define the region in <layout> or correct the reference.",
            subtitleId: paragraph.id,
          }),
        );
      }
    }

    for (const region of document.regions) {
      if (region.id && !usedRegionIds.has(region.id)) {
        issues.push(
          issue({
            severity: "info",
            errorCode: "REGION_UNUSED",
            message: `Region "${region.id}" is defined but never referenced.`,
            recommendation: "Remove the unused region or assign cues to it.",
          }),
        );
      }
    }

    const resolved = document.regions
      .map((region) => ({
        region,
        rect: regionToPercentRect(region.origin, region.extent, document.metadata.extent),
      }))
      .filter((entry) => entry.rect !== null);

    for (let i = 0; i < resolved.length; i += 1) {
      for (let j = i + 1; j < resolved.length; j += 1) {
        const a = resolved[i]!;
        const b = resolved[j]!;
        if (a.rect && b.rect && rectsOverlap(a.rect, b.rect)) {
          issues.push(
            issue({
              severity: "info",
              errorCode: "REGION_OVERLAP",
              message: `Regions "${a.region.id}" and "${b.region.id}" overlap.`,
              recommendation: "Overlapping regions are legal in TTML but can hide collisions; confirm the layout is intentional.",
            }),
          );
        }
      }
    }

    return this.buildResult(issues, startedAt);
  }
}
