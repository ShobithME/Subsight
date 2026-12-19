"use client";

import { useEffect, useState } from "react";
import { useDocumentStore } from "@/store/document-store";
import { profileById } from "@/constants/profiles";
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
import { SeverityBadge } from "@/components/subtitle/severity-badge";
import { EmptyState } from "@/components/common/empty-state";
import { Clapperboard, CheckCircle2, XCircle } from "lucide-react";
import { flattenReportIssues } from "@/services/validation-service";
import { bbcFindingsToIssues } from "@/validators/bbc/run";

export function StudioSopPanel({ studioId }: { studioId: string }) {
  const profile = profileById(studioId);
  const document = useDocumentStore((state) => state.document);
  const validationReport = useDocumentStore((state) => state.validationReport);
  const bbcReport = useDocumentStore((state) => state.bbcReport);
  const activeProfileId = useDocumentStore((state) => state.activeProfileId);
  const setActiveProfile = useDocumentStore((state) => state.setActiveProfile);
  const error = useDocumentStore((state) => state.error);
  const isLoading = useDocumentStore((state) => state.isLoading);
  const isValidating = useDocumentStore((state) => state.isValidating);
  const loadFile = useDocumentStore((state) => state.loadFile);
  const runValidation = useDocumentStore((state) => state.runValidation);
  const reset = useDocumentStore((state) => state.reset);
  const [visibleFindings, setVisibleFindings] = useState(100);

  useEffect(() => {
    if (activeProfileId !== profile.id) setActiveProfile(profile.id);
  }, [activeProfileId, profile.id, setActiveProfile]);

  if (!document) {
    return (
      <div className="flex flex-1 flex-col gap-4 p-6">
        <UploadDropzone onFileSelected={loadFile} isLoading={isLoading} />
        {error ? <p className="text-center text-sm text-severity-error">{error}</p> : null}
      </div>
    );
  }

  const houseIssues = validationReport ? flattenReportIssues(validationReport) : [];
  const bbcIssues =
    profile.id === "bbc" && bbcReport ? bbcFindingsToIssues(bbcReport) : [];
  const issues = [...houseIssues, ...bbcIssues];

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 p-6">
      <Card>
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <div>
            <CardTitle>{profile.name} SOP</CardTitle>
            <CardDescription>{profile.description}</CardDescription>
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
        <CardContent>
          <div className="grid grid-cols-2 gap-2 text-xs text-ink-muted sm:grid-cols-4">
            <p>Min duration {profile.rules.minDurationMs} ms</p>
            <p>Max duration {profile.rules.maxDurationMs} ms</p>
            <p>
              Min gap{" "}
              {profile.rules.minGapFrames
                ? `${profile.rules.minGapFrames} frames`
                : `${profile.rules.minGapMs} ms`}
            </p>
            <p>Max {profile.rules.maxCharsPerLine} chars/line</p>
            <p>Max {profile.rules.maxLines} lines</p>
            <p>
              {profile.rules.maxWordsPerMinute
                ? `Under ${profile.rules.maxWordsPerMinute} WPM`
                : `Max ${profile.rules.maxCharsPerSecond} cps`}
            </p>
            <p>Title safe inset {profile.rules.titleSafeInsetPercent}%</p>
            <p>Action safe inset {profile.rules.actionSafeInsetPercent}%</p>
          </div>
          {profile.rules.guidelineNotes && profile.rules.guidelineNotes.length > 0 ? (
            <ul className="mt-4 list-disc space-y-1 pl-5 text-xs text-ink-muted">
              {profile.rules.guidelineNotes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          ) : null}
        </CardContent>
      </Card>

      {validationReport ? (
        <>
          <Card>
            <CardHeader>
              <CardTitle>Validation summary</CardTitle>
              <CardDescription>
                House QC checks for the {profile.name} delivery profile
                {profile.id === "bbc" ? ", plus BBC TTML validator findings" : ""}.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col divide-y divide-base-border rounded-md border border-base-border">
              {validationReport.results.map((result) => {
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
              {profile.id === "bbc" && bbcReport ? (
                <div className="flex items-center justify-between px-4 py-3">
                  <div className="flex items-center gap-2.5">
                    {bbcReport.summary.fail === 0 ? (
                      <CheckCircle2 className="h-4 w-4 text-scope" strokeWidth={2} />
                    ) : (
                      <XCircle className="h-4 w-4 text-severity-error" strokeWidth={2} />
                    )}
                    <span className="text-sm text-ink">BbcTtmlValidator</span>
                  </div>
                  <Badge variant={bbcReport.summary.fail === 0 ? "info" : "error"}>
                    {bbcReport.summary.fail === 0
                      ? "PASS"
                      : `${bbcReport.summary.fail} fail`}
                  </Badge>
                </div>
              ) : null}
            </CardContent>
          </Card>

          {issues.length > 0 ? (
            <Card>
              <CardHeader className="flex-row items-center justify-between space-y-0">
                <CardTitle>SOP findings</CardTitle>
                <Badge variant="neutral">{issues.length} issues</Badge>
              </CardHeader>
              <CardContent className="flex flex-col gap-2">
                {issues.slice(0, visibleFindings).map((issue) => (
                  <div
                    key={issue.id}
                    className="flex items-start gap-3 rounded-md border border-base-border p-3"
                  >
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
                {visibleFindings < issues.length ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setVisibleFindings((count) => count + 100)}
                  >
                    Show more findings
                  </Button>
                ) : null}
              </CardContent>
            </Card>
          ) : null}
        </>
      ) : (
        <EmptyState
          icon={Clapperboard}
          title="Ready to validate"
          description={`Run validation against the ${profile.name} SOP.`}
        />
      )}
    </div>
  );
}
