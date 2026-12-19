import type { SubtitleDocument } from "@/types/subtitle";
import type { ValidationReport, ValidationContext } from "@/types/validation";
import { VALIDATOR_REGISTRY } from "@/validators/registry";
import { profileById } from "@/constants/profiles";

export interface RunValidationOptions {
  profileId: string;
  enabledValidators?: Record<string, boolean>;
}

/**
 * Orchestration layer between the UI and the validator plugins.
 * Components should never import individual validators directly —
 * they call `runValidation`, which owns iterating the registry and
 * shaping the combined report.
 */
export function runValidation(
  document: SubtitleDocument,
  options: RunValidationOptions,
): ValidationReport {
  const profile = profileById(options.profileId);
  const context: ValidationContext = {
    profileId: profile.id,
    rules: profile.rules,
  };

  const results = VALIDATOR_REGISTRY.filter((validator) => {
    if (!options.enabledValidators) return true;
    return options.enabledValidators[validator.name] !== false;
  }).map((validator) => {
    try {
      return validator.validate(document, context);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Validator failed unexpectedly.";
      return {
        validatorName: validator.name,
        issues: [
          {
            id: `${validator.name}-VALIDATOR_CRASH-doc-1`,
            source: validator.name,
            severity: "error" as const,
            errorCode: "VALIDATOR_CRASH",
            message: `${validator.name} could not finish: ${message}`,
            recommendation: "Replace the file or re-run validation. The rest of the suite still ran.",
          },
        ],
      };
    }
  });

  return {
    documentName: document.fileName ?? "Untitled document",
    results,
    generatedAt: new Date().toISOString(),
  };
}

/** Flattens a report into a single issue list, sorted by severity. */
export function flattenReportIssues(report: ValidationReport) {
  const severityWeight = { error: 0, warning: 1, info: 2 } as const;

  return report.results
    .flatMap((result) => result.issues)
    .sort((a, b) => severityWeight[a.severity] - severityWeight[b.severity]);
}

/**
 * Derives a single 0-100 QC score from a report. Errors weigh more
 * than warnings; the score is a simple deduction model rather than
 * anything statistically calibrated — it exists to give operators a
 * single at-a-glance number, not a certification.
 */
export function computeQCScore(report: ValidationReport): number {
  const issues = flattenReportIssues(report);
  const errorCount = issues.filter((issue) => issue.severity === "error").length;
  const warningCount = issues.filter((issue) => issue.severity === "warning").length;

  const deduction = errorCount * 10 + warningCount * 3;
  return Math.max(0, 100 - deduction);
}

/** Counts issues by severity across an entire report. */
export function countBySeverity(report: ValidationReport) {
  const issues = flattenReportIssues(report);
  return {
    errors: issues.filter((issue) => issue.severity === "error").length,
    warnings: issues.filter((issue) => issue.severity === "warning").length,
    info: issues.filter((issue) => issue.severity === "info").length,
  };
}
