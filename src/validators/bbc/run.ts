/**
 * Public entry point for the client-side BBC TTML validator port.
 *
 * Ported from bbc/ttml-validator (BSD 3-Clause).
 * Copyright (c) 2026, British Broadcasting Corporation.
 */

import type { SubtitleDocument } from "@/types/subtitle";
import type { ValidationIssue, ValidationSeverity } from "@/types/validation";
import { BbcLogger } from "@/validators/bbc/logger";
import { bytesFromText, runPreParseChecks } from "@/validators/bbc/pre-parse";
import {
  looksLikeDapt,
  runBbcConstraintSet,
  runDaptConstraintSet,
} from "@/validators/bbc/engine";
import type { BbcFlavour, BbcValidationReport } from "@/validators/bbc/types";

export interface RunBbcValidatorOptions {
  flavour?: BbcFlavour | "auto";
  sourceBytes?: Uint8Array;
}

export function runBbcValidator(
  document: SubtitleDocument,
  options: RunBbcValidatorOptions = {},
): BbcValidationReport {
  const startedAt = performance.now();
  const logger = new BbcLogger();
  const sourceText = document.sourceText ?? "";
  const bytes = options.sourceBytes ?? document.sourceBytes ?? bytesFromText(sourceText);

  try {
    const pre = runPreParseChecks(bytes, logger);
    const xml = pre.text || sourceText;
    const flavour: BbcFlavour =
      options.flavour && options.flavour !== "auto"
        ? options.flavour
        : looksLikeDapt(xml)
          ? "dapt"
          : "bbc";

    const verdicts =
      flavour === "dapt" ? runDaptConstraintSet(xml, logger) : runBbcConstraintSet(xml, logger);

    return {
      flavour,
      documentName: document.fileName ?? "Untitled document",
      findings: logger.findings,
      summary: logger.summary(),
      verdicts,
      generatedAt: new Date().toISOString(),
      durationMs: Math.max(0, Math.round(performance.now() - startedAt)),
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "BBC validator failed unexpectedly.";
    logger.fail("BBC TTML Validator", message, "bbc_validator_crash");
    return {
      flavour: options.flavour && options.flavour !== "auto" ? options.flavour : "bbc",
      documentName: document.fileName ?? "Untitled document",
      findings: logger.findings,
      summary: logger.summary(),
      verdicts: [
        {
          layer: "xml",
          status: "fail",
          message: "BBC validator stopped before completing its constraint sets.",
        },
      ],
      generatedAt: new Date().toISOString(),
      durationMs: Math.max(0, Math.round(performance.now() - startedAt)),
    };
  }
}

function severityOf(status: "fail" | "warn" | "info"): ValidationSeverity {
  if (status === "fail") return "error";
  if (status === "warn") return "warning";
  return "info";
}

/** Maps Fail/Warn/Info BBC findings into SubSight validation issues. */
export function bbcFindingsToIssues(report: BbcValidationReport): ValidationIssue[] {
  return report.findings
    .filter((finding) => finding.status === "fail" || finding.status === "warn" || finding.status === "info")
    .map((finding, index) => ({
      id: `BbcTtmlValidator-${finding.code}-${finding.subtitleId ?? "doc"}-${index + 1}`,
      source: "BbcTtmlValidator",
      severity: severityOf(
        finding.status === "fail" || finding.status === "warn" ? finding.status : "info",
      ),
      errorCode: finding.code,
      message: finding.message,
      recommendation: `BBC TTML validator (${report.flavour.toUpperCase()}): ${finding.location}`,
      subtitleId: finding.subtitleId,
    }));
}
