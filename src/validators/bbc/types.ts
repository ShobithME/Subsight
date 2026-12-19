/**
 * Types for the client-side BBC TTML validator port.
 *
 * Ported from bbc/ttml-validator (BSD 3-Clause).
 * Copyright (c) 2026, British Broadcasting Corporation.
 * See third_party/bbc-ttml-validator/LICENSE.md.
 */

/** BBC validator status values, kept in the original Pass/Info/Warn/Fail set. */
export type BbcStatus = "pass" | "info" | "warn" | "fail" | "skip";

export type BbcFlavour = "bbc" | "dapt";

export interface BbcFinding {
  id: string;
  status: BbcStatus;
  code: string;
  location: string;
  message: string;
  subtitleId?: string;
}

export interface BbcSummary {
  pass: number;
  info: number;
  warn: number;
  fail: number;
  skip: number;
}

export interface BbcLayerVerdict {
  layer: "xml" | "ttml" | "ebuttd" | "bbc" | "dapt";
  status: BbcStatus;
  message: string;
}

export interface BbcValidationReport {
  flavour: BbcFlavour;
  documentName: string;
  findings: BbcFinding[];
  summary: BbcSummary;
  verdicts: BbcLayerVerdict[];
  generatedAt: string;
  durationMs: number;
}
