"use client";

import Link from "next/link";
import { useDocumentStore } from "@/store/document-store";
import { useQCSummary } from "@/hooks/use-qc-summary";
import { Card, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/common/empty-state";
import { FolderOpen } from "lucide-react";

function formatUploadTime(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export function OverviewPanel() {
  const document = useDocumentStore((state) => state.document);
  const uploadedAt = useDocumentStore((state) => state.uploadedAt);
  const validationReport = useDocumentStore((state) => state.validationReport);
  const summary = useQCSummary();

  if (!document) {
    return (
      <div className="flex flex-1 flex-col px-6 pb-6">
        <EmptyState
          icon={FolderOpen}
          title="No document loaded"
          description="Upload a TTML file, or try the sample scan from the landing page, to populate this dashboard."
        />
        <div className="mt-4 flex justify-center">
          <Button asChild size="sm">
            <Link href="/validation">Go to Validation</Link>
          </Button>
        </div>
      </div>
    );
  }

  const validationStatus = !validationReport
    ? { label: "Not run", variant: "neutral" as const }
    : summary.errors > 0
      ? { label: "Failed", variant: "error" as const }
      : summary.warnings > 0
        ? { label: "Passed with warnings", variant: "warning" as const }
        : { label: "Passed", variant: "info" as const };

  const cards = [
    { label: "Document", value: document.fileName ?? "Untitled" },
    { label: "Subtitle count", value: String(document.paragraphs.length) },
    { label: "Region count", value: String(document.regions.length) },
    { label: "Style count", value: String(document.styles.length) },
    { label: "QC score", value: summary.score !== null ? `${summary.score}%` : "—" },
    { label: "Warnings", value: String(summary.warnings) },
    { label: "Errors", value: String(summary.errors) },
    { label: "Uploaded", value: formatUploadTime(uploadedAt) },
  ];

  return (
    <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((card) => (
          <Card key={card.label}>
            <CardHeader>
              <CardDescription>{card.label}</CardDescription>
              <CardTitle className="truncate font-mono text-xl">{card.value}</CardTitle>
            </CardHeader>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <div>
            <CardTitle>Recent validation</CardTitle>
            <CardDescription>
              {validationReport
                ? `Last run ${new Date(validationReport.generatedAt).toLocaleTimeString()}`
                : "This document hasn't been validated yet."}
            </CardDescription>
          </div>
          <Badge variant={validationStatus.variant}>{validationStatus.label}</Badge>
        </CardHeader>
      </Card>
    </div>
  );
}
