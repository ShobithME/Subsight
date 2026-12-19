/**
 * Pass/Info/Warn/Fail logger for the BBC TTML validator port.
 *
 * Ported from bbc/ttml-validator (BSD 3-Clause).
 * Copyright (c) 2026, British Broadcasting Corporation.
 */

import type { BbcFinding, BbcStatus, BbcSummary } from "@/validators/bbc/types";

export class BbcLogger {
  readonly findings: BbcFinding[] = [];
  private sequence = 0;

  private push(
    status: BbcStatus,
    location: string,
    message: string,
    code: string,
    subtitleId?: string,
  ): void {
    this.sequence += 1;
    this.findings.push({
      id: `bbc-${code}-${this.sequence}`,
      status,
      code,
      location,
      message,
      subtitleId,
    });
  }

  pass(location: string, message: string, code: string, subtitleId?: string): void {
    this.push("pass", location, message, code, subtitleId);
  }

  info(location: string, message: string, code: string, subtitleId?: string): void {
    this.push("info", location, message, code, subtitleId);
  }

  warn(location: string, message: string, code: string, subtitleId?: string): void {
    this.push("warn", location, message, code, subtitleId);
  }

  fail(location: string, message: string, code: string, subtitleId?: string): void {
    this.push("fail", location, message, code, subtitleId);
  }

  skip(location: string, message: string, code: string, subtitleId?: string): void {
    this.push("skip", location, message, code, subtitleId);
  }

  summary(): BbcSummary {
    const summary: BbcSummary = { pass: 0, info: 0, warn: 0, fail: 0, skip: 0 };
    for (const finding of this.findings) {
      summary[finding.status] += 1;
    }
    return summary;
  }

  count(status: BbcStatus, codePrefix?: string): number {
    return this.findings.filter(
      (finding) =>
        finding.status === status &&
        (codePrefix ? finding.code.startsWith(codePrefix) : true),
    ).length;
  }
}
