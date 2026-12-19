import { useMemo } from "react";
import { useDocumentStore } from "@/store/document-store";
import { computeQCScore, countBySeverity } from "@/services/validation-service";

export interface ValidatorSummaryRow {
  validatorName: string;
  passed: boolean;
  issueCount: number;
}

export interface QCSummary {
  score: number | null;
  errors: number;
  warnings: number;
  info: number;
  validators: ValidatorSummaryRow[];
}

/**
 * Derives the numbers every dashboard-style page needs (Overview,
 * Validation, Reports) from the store's `validationReport`, so each
 * page doesn't recompute severity counts or the QC score itself.
 */
export function useQCSummary(): QCSummary {
  const report = useDocumentStore((state) => state.validationReport);

  return useMemo(() => {
    if (!report) {
      return { score: null, errors: 0, warnings: 0, info: 0, validators: [] };
    }

    const { errors, warnings, info } = countBySeverity(report);
    const score = computeQCScore(report);
    const validators = report.results.map((result) => ({
      validatorName: result.validatorName,
      passed: result.issues.length === 0,
      issueCount: result.issues.length,
    }));

    return { score, errors, warnings, info, validators };
  }, [report]);
}
