"use client";

import { useEffect, useMemo, useState } from "react";
import { useDocumentStore } from "@/store/document-store";
import { UploadDropzone } from "@/features/upload/upload-dropzone";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/common/empty-state";
import { BadgeCheck } from "lucide-react";
import type { BbcStatus } from "@/validators/bbc/types";

const STATUS_VARIANT: Record<BbcStatus, "info" | "warning" | "error" | "neutral" | "signal"> = {
  pass: "info",
  info: "info",
  warn: "warning",
  fail: "error",
  skip: "neutral",
};

const STATUS_LABEL: Record<BbcStatus, string> = {
  pass: "Pass",
  info: "Info",
  warn: "Warn",
  fail: "Fail",
  skip: "Skip",
};

export function BbcValidatorPanel() {
  const document = useDocumentStore((state) => state.document);
  const bbcReport = useDocumentStore((state) => state.bbcReport);
  const bbcFlavour = useDocumentStore((state) => state.bbcFlavour);
  const error = useDocumentStore((state) => state.error);
  const isLoading = useDocumentStore((state) => state.isLoading);
  const loadFile = useDocumentStore((state) => state.loadFile);
  const runBbcValidation = useDocumentStore((state) => state.runBbcValidation);
  const setBbcFlavour = useDocumentStore((state) => state.setBbcFlavour);
  const setStudioSelection = useDocumentStore((state) => state.setStudioSelection);
  const reset = useDocumentStore((state) => state.reset);

  useEffect(() => {
    setStudioSelection("bbc-validator");
  }, [setStudioSelection]);
  const [filter, setFilter] = useState<BbcStatus | "all">("all");
  const [visibleFindingsCount, setVisibleFindingsCount] = useState(100);

  const visibleFindings = useMemo(() => {
    if (!bbcReport) return [];
    if (filter === "all") {
      return bbcReport.findings.filter((finding) => finding.status !== "pass");
    }
    return bbcReport.findings.filter((finding) => finding.status === filter);
  }, [bbcReport, filter]);

  if (!document) {
    return (
      <div className="flex flex-1 flex-col gap-4 p-6">
        <UploadDropzone onFileSelected={loadFile} isLoading={isLoading} />
        {error ? <p className="text-center text-sm text-severity-error">{error}</p> : null}
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-4 p-6">
      <Card>
        <CardHeader className="flex-row items-start justify-between space-y-0 gap-4">
          <div>
            <CardTitle>BBC TTML Validator</CardTitle>
            <CardDescription>
              Client-side port of bbc/ttml-validator for EBU-TT-D / IMSC Text against
              the BBC Subtitle Guidelines, plus the DAPT profile of TTML2. Files stay
              in this browser.
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={reset}>
              Replace file
            </Button>
            <Button size="sm" onClick={() => runBbcValidation()}>
              Run BBC checks
            </Button>
          </div>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-2">
          {(["auto", "bbc", "dapt"] as const).map((flavour) => (
            <button
              key={flavour}
              type="button"
              aria-pressed={bbcFlavour === flavour}
              aria-label={
                flavour === "auto"
                  ? "Detect BBC validator flavour automatically"
                  : flavour === "bbc"
                    ? "Use BBC / EBU-TT-D flavour"
                    : "Use DAPT flavour"
              }
              onClick={() => setBbcFlavour(flavour)}
              className={`rounded-md border px-3 py-1.5 text-xs font-medium ${
                bbcFlavour === flavour
                  ? "border-signal/50 bg-signal/10 text-ink"
                  : "border-base-border text-ink-muted hover:text-ink"
              }`}
            >
              {flavour === "auto" ? "Auto" : flavour === "bbc" ? "BBC / EBU-TT-D" : "DAPT"}
            </button>
          ))}
          <Badge variant="neutral">{document.fileName ?? "Untitled document"}</Badge>
        </CardContent>
      </Card>

      {bbcReport ? (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {(
              [
                ["pass", bbcReport.summary.pass],
                ["info", bbcReport.summary.info],
                ["warn", bbcReport.summary.warn],
                ["fail", bbcReport.summary.fail],
                ["skip", bbcReport.summary.skip],
              ] as const
            ).map(([status, count]) => (
              <button
                key={status}
                type="button"
                aria-pressed={filter === status}
                aria-label={`Show ${STATUS_LABEL[status]} findings`}
                onClick={() => setFilter(filter === status ? "all" : status)}
                className="rounded-md border border-base-border p-3 text-center"
              >
                <p className="font-mono text-xl text-ink">{count}</p>
                <p className="text-xs text-ink-muted">{STATUS_LABEL[status]}</p>
              </button>
            ))}
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Constraint verdicts</CardTitle>
              <CardDescription>
                Flavour {bbcReport.flavour.toUpperCase()} · {bbcReport.durationMs} ms
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col divide-y divide-base-border rounded-md border border-base-border">
              {bbcReport.verdicts.map((verdict) => (
                <div key={verdict.layer} className="flex items-start justify-between gap-3 px-4 py-3">
                  <div>
                    <p className="text-sm font-medium uppercase text-ink">{verdict.layer}</p>
                    <p className="text-xs text-ink-muted">{verdict.message}</p>
                  </div>
                  <Badge variant={STATUS_VARIANT[verdict.status]}>{STATUS_LABEL[verdict.status]}</Badge>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Findings</CardTitle>
              <CardDescription>
                Pass results are counted above. The list shows Info, Warn, Fail, and Skip
                unless a status filter is selected.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-2">
              {visibleFindings.length === 0 ? (
                <p className="text-sm text-ink-muted">No findings in this filter.</p>
              ) : (
                <>
                  {visibleFindings.slice(0, visibleFindingsCount).map((finding) => (
                    <div
                      key={finding.id}
                      className="flex items-start gap-3 rounded-md border border-base-border p-3"
                    >
                      <Badge variant={STATUS_VARIANT[finding.status]}>{STATUS_LABEL[finding.status]}</Badge>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs text-ink-faint">{finding.code}</span>
                          {finding.subtitleId ? (
                            <span className="font-mono text-xs text-ink-muted">{finding.subtitleId}</span>
                          ) : null}
                        </div>
                        <p className="text-sm text-ink">{finding.message}</p>
                        <p className="text-xs text-ink-muted">{finding.location}</p>
                      </div>
                    </div>
                  ))}
                  {visibleFindingsCount < visibleFindings.length ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setVisibleFindingsCount((count) => count + 100)}
                    >
                      Show more findings
                    </Button>
                  ) : null}
                </>
              )}
            </CardContent>
          </Card>
        </>
      ) : (
        <EmptyState
          icon={BadgeCheck}
          title="Ready to run BBC checks"
          description="Run the BBC TTML validator against the loaded document."
        />
      )}

      <p className="text-xs text-ink-faint">
        Checks ported from bbc/ttml-validator, Copyright (c) 2026 British Broadcasting
        Corporation, BSD 3-Clause. SubSight is not an official BBC product and the BBC
        name is not used as an endorsement.
      </p>
    </div>
  );
}
