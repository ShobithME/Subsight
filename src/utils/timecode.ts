/**
 * Pure helpers for converting between raw TTML timecode strings and
 * millisecond offsets. Deliberately isolated from parsing/validation
 * logic so both can depend on it without a circular relationship.
 */

const CLOCK_TIME_PATTERN =
  /^(\d{2,}):(\d{2}):(\d{2})(?:\.(\d+)|:(\d{2})(?:\.(\d+))?)?$/;

const OFFSET_TIME_PATTERN = /^(\d+(?:\.\d+)?)(h|m|s|ms|f|t)$/;

export interface TimeResolutionContext {
  /** Frames per second, already multiplied by frameRateMultiplier when present. */
  frameRate?: number;
  tickRate?: number;
}

/**
 * Converts a TTML clock-time string (`HH:MM:SS`, `HH:MM:SS.mmm`,
 * or `HH:MM:SS:FF`) into milliseconds. Frame-based clock times
 * require `frameRate`; without it the function returns `null`
 * rather than treating the frame field as a fractional second.
 */
export function parseClockTime(
  value: string,
  context: TimeResolutionContext = {},
): number | null {
  const match = CLOCK_TIME_PATTERN.exec(value.trim());
  if (!match) return null;

  const [, hours, minutes, seconds, fraction, frames, subFrames] = match;
  const h = Number(hours);
  const m = Number(minutes);
  const s = Number(seconds);

  if (m > 59 || s > 59) return null;

  let ms = 0;
  if (fraction !== undefined) {
    ms = Number(fraction.padEnd(3, "0").slice(0, 3));
  } else if (frames !== undefined) {
    const frameRate = context.frameRate;
    if (!frameRate || frameRate <= 0) return null;
    const frameValue = Number(frames);
    if (frameValue >= frameRate) return null;
    const subframe = subFrames ? Number(`0.${subFrames}`) : 0;
    ms = ((frameValue + subframe) / frameRate) * 1000;
  }

  return h * 3_600_000 + m * 60_000 + s * 1_000 + ms;
}

/**
 * Converts a TTML offset-time string (e.g. `"12.5s"`, `"500ms"`,
 * `"12f"`, `"100t"`) into milliseconds. Frame and tick units need
 * document-level frameRate/tickRate; without that context they
 * return `null`.
 */
export function parseOffsetTime(
  value: string,
  context: TimeResolutionContext = {},
): number | null {
  const match = OFFSET_TIME_PATTERN.exec(value.trim());
  if (!match) return null;

  const [, amount, unit] = match;
  const n = Number(amount);

  switch (unit) {
    case "h":
      return n * 3_600_000;
    case "m":
      return n * 60_000;
    case "s":
      return n * 1_000;
    case "ms":
      return n;
    case "f": {
      const frameRate = context.frameRate;
      if (!frameRate || frameRate <= 0) return null;
      return (n / frameRate) * 1000;
    }
    case "t": {
      const tickRate = context.tickRate;
      if (!tickRate || tickRate <= 0) return null;
      return (n / tickRate) * 1000;
    }
    default:
      return null;
  }
}

/** Resolves any supported TTML time expression to milliseconds. */
export function resolveTimeExpression(
  value: string | undefined,
  context: TimeResolutionContext = {},
): number | null {
  if (!value) return null;
  const clock = parseClockTime(value, context);
  if (clock !== null) return clock;
  return parseOffsetTime(value, context);
}

/** Formats a millisecond offset as `HH:MM:SS.mmm` for display. */
export function formatMilliseconds(ms: number): string {
  const clamped = Math.max(0, Math.round(ms));
  const hours = Math.floor(clamped / 3_600_000);
  const minutes = Math.floor((clamped % 3_600_000) / 60_000);
  const seconds = Math.floor((clamped % 60_000) / 1_000);
  const millis = clamped % 1_000;

  return [hours, minutes, seconds]
    .map((n) => String(n).padStart(2, "0"))
    .join(":")
    .concat(".", String(millis).padStart(3, "0"));
}

/** Effective frames-per-second after applying an optional multiplier. */
export function effectiveFrameRate(
  frameRate: number | undefined,
  multiplier: [number, number] | undefined,
): number | undefined {
  if (frameRate === undefined || !Number.isFinite(frameRate) || frameRate <= 0) {
    return undefined;
  }
  if (!multiplier) return frameRate;
  const [numerator, denominator] = multiplier;
  if (!denominator) return frameRate;
  return (frameRate * numerator) / denominator;
}
