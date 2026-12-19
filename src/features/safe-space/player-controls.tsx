"use client";

import type { RefObject } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface ScrubberMarker {
  id: string;
  timeMs: number;
  severity: "error" | "warning" | "info";
  label: string;
}

export interface PlayerControlsProps {
  playing: boolean;
  muted: boolean;
  volume: number;
  speed: number;
  showSafeAreas: boolean;
  durationMs: number;
  markers: ScrubberMarker[];
  timecodeRef: RefObject<HTMLSpanElement | null>;
  scrubberRef: RefObject<HTMLInputElement | null>;
  onTogglePlay: () => void;
  onStep: (direction: -1 | 1) => void;
  onSpeedChange: (speed: number) => void;
  onToggleMute: () => void;
  onVolumeChange: (volume: number) => void;
  onToggleSafeAreas: () => void;
  onSeekRatio: (ratio: number) => void;
  onMarkerSelect: (marker: ScrubberMarker) => void;
  onPreviousError: () => void;
  onNextError: () => void;
  errorCount: number;
}

const SPEEDS = [0.5, 1, 1.5, 2] as const;

export function PlayerControls({
  playing,
  muted,
  volume,
  speed,
  showSafeAreas,
  durationMs,
  markers,
  timecodeRef,
  scrubberRef,
  onTogglePlay,
  onStep,
  onSpeedChange,
  onToggleMute,
  onVolumeChange,
  onToggleSafeAreas,
  onSeekRatio,
  onMarkerSelect,
  onPreviousError,
  onNextError,
  errorCount,
}: PlayerControlsProps) {
  return (
    <div className="flex w-full flex-col gap-3 rounded-lg border border-base-border bg-base-surface p-3">
      <div className="relative h-8">
        <input
          ref={scrubberRef}
          type="range"
          min={0}
          max={1000}
          defaultValue={0}
          aria-label="Playback position"
          className="absolute inset-x-0 top-3 h-2 w-full cursor-pointer accent-signal"
          onChange={(event) => onSeekRatio(Number(event.target.value) / 1000)}
        />
        {markers.map((marker) => {
          const left = durationMs > 0 ? Math.min(100, Math.max(0, (marker.timeMs / durationMs) * 100)) : 0;
          return (
            <button
              key={marker.id}
              type="button"
              title={marker.label}
              aria-label={marker.label}
              onClick={() => onMarkerSelect(marker)}
              className={cn(
                "absolute top-0 h-3 w-1.5 -translate-x-1/2 rounded-sm",
                marker.severity === "error" ? "bg-severity-error" : marker.severity === "warning" ? "bg-signal" : "bg-scope",
              )}
              style={{ left: `${left}%` }}
            />
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" size="sm" onClick={onTogglePlay} aria-label={playing ? "Pause" : "Play"}>
          {playing ? "Pause" : "Play"}
        </Button>
        <Button variant="secondary" size="sm" onClick={() => onStep(-1)} aria-label="Step back one frame">
          Frame −
        </Button>
        <Button variant="secondary" size="sm" onClick={() => onStep(1)} aria-label="Step forward one frame">
          Frame +
        </Button>
        <Button variant="secondary" size="sm" onClick={onPreviousError} disabled={errorCount === 0}>
          Previous error
        </Button>
        <Button variant="secondary" size="sm" onClick={onNextError} disabled={errorCount === 0}>
          Next error
        </Button>
        <span ref={timecodeRef} className="font-mono text-xs text-ink">
          00:00:00:00
        </span>
        <div className="flex items-center gap-1" role="group" aria-label="Playback speed">
          {SPEEDS.map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={speed === value}
              onClick={() => onSpeedChange(value)}
              className={cn(
                "rounded-md px-2 py-1 font-mono text-xs",
                speed === value ? "bg-base-raised text-ink" : "text-ink-muted hover:text-ink",
              )}
            >
              {value}x
            </button>
          ))}
        </div>
        <Button variant="ghost" size="sm" onClick={onToggleMute} aria-pressed={muted}>
          {muted ? "Unmute" : "Mute"}
        </Button>
        <label className="flex items-center gap-2 text-xs text-ink-muted">
          Volume
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={muted ? 0 : volume}
            aria-label="Volume"
            className="w-20 accent-signal"
            onChange={(event) => onVolumeChange(Number(event.target.value))}
          />
        </label>
        <Button variant="ghost" size="sm" onClick={onToggleSafeAreas} aria-pressed={showSafeAreas}>
          {showSafeAreas ? "Hide safe areas" : "Show safe areas"}
        </Button>
      </div>
      <p className="text-[11px] text-ink-faint">
        Space plays or pauses. P and N jump to the previous or next flagged cue.
      </p>
    </div>
  );
}
