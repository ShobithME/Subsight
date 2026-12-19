"use client";

import { useRef, useState, type DragEvent } from "react";
import { UploadCloud } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface UploadDropzoneProps {
  onFileSelected: (file: File) => void;
  isLoading: boolean;
}

/**
 * File picker for TTML upload. Click-to-browse and drag-and-drop
 * both hand the chosen file to the caller; parsing stays local.
 */
export function UploadDropzone({ onFileSelected, isLoading }: UploadDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  function takeFile(file: File | undefined) {
    if (!file || isLoading) return;
    onFileSelected(file);
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragging(false);
    takeFile(event.dataTransfer.files[0]);
  }

  return (
    <div
      onDragEnter={(event) => {
        event.preventDefault();
        setIsDragging(true);
      }}
      onDragOver={(event) => {
        event.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={(event) => {
        event.preventDefault();
        if (event.currentTarget.contains(event.relatedTarget as Node)) return;
        setIsDragging(false);
      }}
      onDrop={handleDrop}
      className={cn(
        "flex flex-col items-center gap-4 rounded-lg border border-dashed p-10 text-center",
        isDragging ? "border-signal bg-signal/5" : "border-base-border",
      )}
    >
      <UploadCloud className="h-8 w-8 text-ink-faint" strokeWidth={1.5} />
      <div className="space-y-1">
        <p className="font-display text-sm font-medium text-ink">
          Upload a TTML document
        </p>
        <p className="text-sm text-ink-muted">.ttml or .xml, read locally in your browser. Files are never uploaded.</p>
      </div>

      <Button
        variant="secondary"
        onClick={() => inputRef.current?.click()}
        disabled={isLoading}
      >
        {isLoading ? "Parsing…" : "Choose file"}
      </Button>

      <input
        ref={inputRef}
        type="file"
        accept=".ttml,.xml"
        className="hidden"
        onChange={(event) => {
          takeFile(event.target.files?.[0]);
          event.target.value = "";
        }}
      />
    </div>
  );
}
