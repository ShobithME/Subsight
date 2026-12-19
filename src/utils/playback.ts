/**
 * Playback helpers for the Safe Space manual QC player.
 * Cue lookup stays independent of React so the player can update
 * the active cue without re-rendering on every video frame.
 */

export interface TimedCue {
  id: string;
  beginMs: number;
  endMs: number;
}

export function sortTimedCues(cues: readonly TimedCue[]): TimedCue[] {
  return [...cues].sort((a, b) => a.beginMs - b.beginMs || a.endMs - b.endMs || a.id.localeCompare(b.id));
}

export function longestCueDuration(cues: readonly TimedCue[]): number {
  let longest = 0;
  for (const cue of cues) {
    longest = Math.max(longest, cue.endMs - cue.beginMs);
  }
  return longest;
}

/**
 * Returns cues active at `timeMs` (`begin <= time < end`).
 * `sorted` must already be ordered by begin time. The scan walks
 * backward only across the longest cue duration, so lookup stays
 * cheap on large documents.
 */
export function activeCuesAt(
  sorted: readonly TimedCue[],
  timeMs: number,
  maxDurationMs: number,
): TimedCue[] {
  let low = 0;
  let high = sorted.length;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (sorted[mid]!.beginMs <= timeMs) low = mid + 1;
    else high = mid;
  }

  const active: TimedCue[] = [];
  for (let index = low - 1; index >= 0; index -= 1) {
    const cue = sorted[index]!;
    if (timeMs - cue.beginMs > maxDurationMs) break;
    if (cue.beginMs <= timeMs && timeMs < cue.endMs) active.push(cue);
  }
  return active.reverse();
}

export function timelineDurationMs(cues: readonly TimedCue[]): number {
  let end = 0;
  for (const cue of cues) end = Math.max(end, cue.endMs, cue.beginMs);
  return Math.max(end, 1000);
}

/** SMPTE-style `HH:MM:SS:FF` using the document frame rate. */
export function formatSmpte(ms: number, frameRate: number): string {
  const fps = Number.isFinite(frameRate) && frameRate > 0 ? frameRate : 25;
  const framesPerSecond = Math.max(1, Math.round(fps));
  const totalFrames = Math.max(0, Math.floor((Math.max(0, ms) / 1000) * fps + 1e-6));
  const frames = totalFrames % framesPerSecond;
  const totalSeconds = Math.floor(totalFrames / framesPerSecond);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return [hours, minutes, seconds, frames].map((part) => String(part).padStart(2, "0")).join(":");
}

export function frameDurationMs(frameRate: number): number {
  const fps = Number.isFinite(frameRate) && frameRate > 0 ? frameRate : 25;
  return 1000 / fps;
}
