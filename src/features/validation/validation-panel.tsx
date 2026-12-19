"use client";

import { useState } from "react";
import { useDocumentStore } from "@/store/document-store";
import { useQCSummary } from "@/hooks/use-qc-summary";
import { UploadDropzone } from "@/features/upload/upload-dropzone";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { SeverityBadge } from "@/components/subtitle/severity-badge";
import { EmptyState } from "@/components/common/empty-state";
import { ShieldCheck, FileWarning, CheckCircle2, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ValidationReport } from "@/types/validation";

function ValidatorChecklist({ report }: { report: ValidationReport }) {
  const summary = useQCSummary();

  return (
    <Card>
      <CardHeader>
        <CardTitle>Validation summary</CardTitle>
        <CardDescription>
          What every registered validator checked on this run.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-col divide-y divide-base-border rounded-md border border-base-border">
          {report.results.map((result) => {
            const passed = result.issues.length === 0;
            return (
              <div
                key={result.validatorName}
                className="flex items-center justify-between px-4 py-3"
              >
                <div className="flex items-center gap-2.5">
                  {passed ? (
                    <CheckCircle2 className="h-4 w-4 text-scope" strokeWidth={2} />
                  ) : (
                    <XCircle className="h-4 w-4 text-severity-error" strokeWidth={2} />
                  )}
                  <span className="text-sm text-ink">{result.validatorName}</span>
                </div>
                <Badge variant={passed ? "info" : "error"}>
                  {passed ? "PASS" : `${result.issues.length} issue${result.issues.length === 1 ? "" : "s"}`}
                </Badge>
              </div>
            );
          })}
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div className="rounded-md border border-base-border p-3 text-center">
            <p className="font-mono text-xl text-severity-error">{summary.errors}</p>
            <p className="text-xs text-ink-muted">Errors</p>
          </div>
          <div className="rounded-md border border-base-border p-3 text-center">
            <p className="font-mono text-xl text-signal">{summary.warnings}</p>
            <p className="text-xs text-ink-muted">Warnings</p>
          </div>
          <div className="rounded-md border border-base-border p-3 text-center">
            <p className={cn("font-mono text-xl", (summary.score ?? 0) === 100 ? "text-scope" : "text-ink")}>
              {summary.score ?? "—"}%
            </p>
            <p className="text-xs text-ink-muted">QC score</p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

const ISSUE_PAGE_SIZE = 100;

function ValidationIssueList({ report }: { report: ValidationReport }) {
  const withIssues = report.results.filter((result) => result.issues.length > 0);
  const [visibleByValidator, setVisibleByValidator] = useState<Record<string, number>>({});
  if (withIssues.length === 0) return null;

  return (
    <div className="flex flex-col gap-3">
      {withIssues.map((result) => {
        const visible = visibleByValidator[result.validatorName] ?? ISSUE_PAGE_SIZE;
        const shown = result.issues.slice(0, visible);
        return (
          <Card key={result.validatorName}>
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <CardTitle>{result.validatorName}</CardTitle>
              <Badge variant="neutral">{result.issues.length} issues</Badge>
            </CardHeader>
            <CardContent className="flex flex-col gap-2">
              {shown.map((issue) => (
                <div
                  key={issue.id}
                  className="flex items-start gap-3 rounded-md border border-base-border p-3"
                >
                  <FileWarning className="mt-0.5 h-4 w-4 shrink-0 text-ink-faint" />
                  <div className="flex-1 space-y-1">
                    <div className="flex items-center gap-2">
                      <SeverityBadge severity={issue.severity} />
                      <span className="font-mono text-xs text-ink-faint">{issue.errorCode}</span>
                    </div>
                    <p className="text-sm text-ink">{issue.message}</p>
                    <p className="text-xs text-ink-muted">{issue.recommendation}</p>
                  </div>
                </div>
              ))}
              {visible < result.issues.length ? (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    setVisibleByValidator((current) => ({
                      ...current,
                      [result.validatorName]: visible + ISSUE_PAGE_SIZE,
                    }))
                  }
                >
                  Show more findings
                </Button>
              ) : null}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}

export function ValidationPanel() {
  const document = useDocumentStore((state) => state.document);
  const validationReport = useDocumentStore((state) => state.validationReport);
  const error = useDocumentStore((state) => state.error);
  const isLoading = useDocumentStore((state) => state.isLoading);
  const isValidating = useDocumentStore((state) => state.isValidating);
  const loadFile = useDocumentStore((state) => state.loadFile);
  const runValidation = useDocumentStore((state) => state.runValidation);
  const reset = useDocumentStore((state) => state.reset);

  if (!document) {
    return (
      <div className="flex flex-1 flex-col gap-4 p-6">
        <UploadDropzone onFileSelected={loadFile} isLoading={isLoading} />
        {error ? <p className="text-center text-sm text-severity-error">{error}</p> : null}
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 p-6">
      <Card>
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <div>
            <CardTitle>{document.fileName ?? "Untitled document"}</CardTitle>
            <CardDescription>
              {document.paragraphs.length} cues · {document.regions.length} regions ·{" "}
              {document.styles.length} styles
            </CardDescription>
          </div>
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" onClick={reset}>
              Replace file
            </Button>
            <Button size="sm" onClick={runValidation} disabled={isValidating}>
              {isValidating ? "Validating…" : "Run validation"}
            </Button>
          </div>
        </CardHeader>
      </Card>

      {validationReport ? (
        <>
          <ValidatorChecklist report={validationReport} />
          <ValidationIssueList report={validationReport} />
        </>
      ) : (
        <EmptyState
          icon={ShieldCheck}
          title="Ready to validate"
          description="Run validation to check this document against the active validator suite."
        />
      )}
    </div>
  );
}
