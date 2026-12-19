import type { ValidationResult, ValidationIssue, ValidationSeverity } from "@/types/validation";

export interface IssueDraft {
  severity: ValidationSeverity;
  errorCode: string;
  message: string;
  recommendation: string;
  subtitleId?: string;
}

/**
 * Shared scaffolding for validator implementations. Not part of the
 * public `Validator` contract (see `types/validation.ts`) — purely
 * a convenience base so individual validators don't repeat result
 * bookkeeping.
 */
export abstract class BaseValidator {
  abstract readonly name: string;
  abstract readonly description: string;

  protected createIssueFactory(): (draft: IssueDraft) => ValidationIssue {
    let sequence = 0;
    return (draft) => {
      sequence += 1;
      return {
        id: `${this.name}-${draft.errorCode}-${draft.subtitleId ?? "doc"}-${sequence}`,
        source: this.name,
        ...draft,
      };
    };
  }

  protected buildResult(
    issues: ValidationIssue[],
    startedAt: number,
  ): ValidationResult {
    return {
      validatorName: this.name,
      issues,
      durationMs: Math.max(0, Math.round(performance.now() - startedAt)),
    };
  }
}
