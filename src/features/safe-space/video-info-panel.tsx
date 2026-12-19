"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Info } from "lucide-react";
import type { SubtitleDocument } from "@/types/subtitle";
import type { AspectRatioOption } from "@/constants/aspect-ratios";
import { ASPECT_RATIOS } from "@/constants/aspect-ratios";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";

const FORMAT_NOTICE = "Supported formats: MP4 or MKV only. No ProRes files.";

export interface VideoInfoPanelProps {
  document: SubtitleDocument;
  activeRatio: AspectRatioOption;
  onRatioChange: (ratioId: string) => void;
  videoFileName?: string | null;
  videoFileSize?: number | null;
  videoNotice?: string | null;
  onVideoSelected?: (file: File) => void;
  onVideoCleared?: () => void;
}

function InfoField({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-[11px] uppercase tracking-wide text-ink-faint">{label}</span>
      <span className="font-mono text-sm text-ink">{value}</span>
    </div>
  );
}

/**
 * Summarizes what the source document tells us about the frame
 * this subtitle track was authored for. `Resolution` and `DAR` only
 * populate when the document declares `tts:extent`. `PAR` is shown
 * as an assumed value: TTML carries no pixel-aspect-ratio attribute,
 * so 1:1 is labeled as an assumption rather than a measurement.
 *
 * Local video is attached with URL.createObjectURL and never leaves
 * the browser.
 */
export function VideoInfoPanel({
  document,
  activeRatio,
  onRatioChange,
  videoFileName,
  videoFileSize,
  videoNotice,
  onVideoSelected,
  onVideoCleared,
}: VideoInfoPanelProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const extent = document.metadata.extent;
  const resolution = extent ? `${extent.width}×${extent.height}` : "Not specified in source";
  const dar = extent
    ? simplifyRatio(extent.width, extent.height)
    : "Not specified in source";
  const frameRate = document.metadata.frameRate
    ? `${document.metadata.frameRate} fps`
    : "Not specified in source";
  const regionList =
    document.regions.length > 0 ? document.regions.map((r) => r.id).join(", ") : "None defined";

  return (
    <div className="grid grid-cols-2 gap-3 border-b border-base-border p-3 sm:grid-cols-3 lg:grid-cols-6">
      <InfoField label="Resolution" value={resolution} />
      <InfoField label="Display aspect ratio" value={dar} />
      <InfoField label="Pixel aspect ratio" value="1:1 (assumed)" />
      <InfoField label="Frame rate" value={frameRate} />
      <InfoField label="Subtitle region" value={regionList} />

      <div className="flex flex-col gap-0.5">
        <span className="text-[11px] uppercase tracking-wide text-ink-faint">
          Preview ratio
        </span>
        <Select value={activeRatio.id} onValueChange={onRatioChange}>
          <SelectTrigger className="h-7 w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {ASPECT_RATIOS.map((ratio) => (
              <SelectItem key={ratio.id} value={ratio.id}>
                {ratio.label} ({ratio.ratio.toFixed(2)})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="col-span-2 flex flex-col gap-1 sm:col-span-3 lg:col-span-6">
        <span className="text-[11px] uppercase tracking-wide text-ink-faint">
          Local video
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => inputRef.current?.click()}>
            {videoFileName ? "Replace local video" : "Load local video"}
          </Button>
          <FormatNoticeButton />
          {videoFileName ? (
            <>
              <span className="font-mono text-xs text-ink-muted">
                {videoFileName}
                {typeof videoFileSize === "number" ? ` · ${formatFileSize(videoFileSize)}` : ""}
              </span>
              <Button variant="ghost" size="sm" onClick={onVideoCleared}>
                Clear
              </Button>
            </>
          ) : (
            <span className="text-xs text-ink-faint">Stays on this computer. Nothing is uploaded.</span>
          )}
        </div>
        <p className="text-xs text-ink-faint">
          Local review video is streamed with a browser object URL. Large files stay on this computer
          and are not copied into memory or uploaded.
        </p>
        {videoNotice ? <p className="text-xs text-signal">{videoNotice}</p> : null}
        <input
          ref={inputRef}
          type="file"
          accept="video/*"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) onVideoSelected?.(file);
            event.target.value = "";
          }}
        />
      </div>
    </div>
  );
}

function FormatNoticeButton() {
  const noticeId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const [pinned, setPinned] = useState(false);
  const [preview, setPreview] = useState(false);
  const open = pinned || preview;

  useEffect(() => {
    if (!open) return;

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        setPinned(false);
        setPreview(false);
      }
    }

    function onPointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) {
        setPinned(false);
        setPreview(false);
      }
    }

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("pointerdown", onPointerDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open]);

  return (
    <div
      ref={rootRef}
      className="relative"
      onMouseEnter={() => setPreview(true)}
      onMouseLeave={() => setPreview(false)}
    >
      <button
        type="button"
        aria-label={FORMAT_NOTICE}
        aria-expanded={pinned}
        aria-controls={noticeId}
        className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-signal/35 bg-base-raised text-signal transition-colors hover:border-signal/60 hover:bg-signal/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal/60 focus-visible:ring-offset-2 focus-visible:ring-offset-base"
        onFocus={() => setPreview(true)}
        onBlur={(event) => {
          if (!rootRef.current?.contains(event.relatedTarget as Node)) {
            setPreview(false);
            setPinned(false);
          }
        }}
        onClick={() => {
          setPinned((current) => {
            const next = !current;
            if (!next) setPreview(false);
            return next;
          });
        }}
      >
        <Info className="h-3.5 w-3.5" aria-hidden />
      </button>
      {open ? (
        <div
          id={noticeId}
          role="tooltip"
          className="absolute left-0 top-[calc(100%+0.4rem)] z-20 w-max max-w-[16rem] rounded-md border border-signal/30 bg-base-surface px-2.5 py-1.5 text-xs text-ink shadow-lg"
        >
          {FORMAT_NOTICE}
        </div>
      ) : null}
    </div>
  );
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

/** Reduces a pixel width/height pair to a small-integer ratio label, e.g. 1920×1080 → "16:9". */
function simplifyRatio(width: number, height: number): string {
  const divisor = gcd(width, height);
  return `${width / divisor}:${height / divisor}`;
}

function gcd(a: number, b: number): number {
  const x = Math.round(Math.abs(a));
  const y = Math.round(Math.abs(b));
  return y === 0 ? x : gcd(y, x % y);
}
