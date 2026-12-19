import type { SubtitleDocument } from "@/types/subtitle";
import type { QCRuleSet } from "@/constants/qc-rules";

/**
 * Severity of a single validation finding. Ordered from least to
 * most severe so callers can compare with `<` / `>` where useful.
 */
export type ValidationSeverity = "info" | "warning" | "error";

/**
 * A stable, greppable identifier for a specific rule, e.g.
 * "TIMING_OVERLAP" or "XML_MALFORMED_ENTITY". Error codes are
 * namespaced per-validator by convention (see each validator file)
 * so two plugins can never collide.
 */
export type ValidationErrorCode = string;

/** A single finding produced by a validator against one document. */
export interface ValidationIssue {
  /** Stable identifier for this specific issue instance. */
  id: string;
  /** Which validator produced this issue, e.g. "TimingValidator". */
  source: string;
  severity: ValidationSeverity;
  /** Stable, namespaced rule identifier. */
  errorCode: ValidationErrorCode;
  /** Human-readable description of what was found. */
  message: string;
  /** Suggested remediation, shown to the QC operator. */
  recommendation: string;
  /** The subtitle paragraph this issue relates to, if applicable. */
  subtitleId?: string;
}

/** Aggregate result returned by a single validator run. */
export interface ValidationResult {
  validatorName: string;
  issues: ValidationIssue[];
  /** Milliseconds the validator took to run, for perf visibility. */
  durationMs?: number;
}

/** Combined result across every validator in a validation pass. */
export interface ValidationReport {
  documentName: string;
  results: ValidationResult[];
  generatedAt: string;
}

/** Runtime context passed into every validator for a single run. */
export interface ValidationContext {
  profileId: string;
  rules: QCRuleSet;
}

/**
 * Contract every validator plugin implements. Validators are pure
 * with respect to the document — no shared mutable state — so they
 * can run in any order or in parallel.
 *
 * To add a new validator: implement this interface, then register
 * it in `src/validators/registry.ts`. See Architecture.md for the
 * full walkthrough.
 */
export interface Validator {
  /** Unique, stable name — used as `ValidationResult.validatorName`. */
  readonly name: string;
  /** Short description shown in Settings / validator listings. */
  readonly description: string;
  validate(document: SubtitleDocument, context: ValidationContext): ValidationResult;
}
