/**
 * TTML time-expression helpers ported from bbc/ttml-validator.
 *
 * Ported from bbc/ttml-validator (BSD 3-Clause).
 * Copyright (c) 2026, British Broadcasting Corporation.
 */

const FRM_RE = /^(?<numerator>\d+)\s(?<denominator>\d+)$/;
const TC_RE =
  /^(?<h>[0-9][0-9]):(?<m>[0-5][0-9]):(?<s>[0-5][0-9]):(?<f>[0-9][0-9])$/;
const HMS_RE =
  /^(?<h>[0-9][0-9]+):(?<m>[0-5][0-9]):(?<s>([0-5][0-9])(\.[0-9]+)?)$/;
const TM_RE =
  /^(?<count>([0-9]+)(\.[0-9]+)?)(?<metric>(h)|(m)|(s)|(ms)|(f)|(t))$/;

export class TimeExpressionHandler {
  private framerate = 25;
  private framerateMultiplier = 1;
  private effectiveFramerate = 25;
  private tickrate = 1;

  constructor(
    framerate?: string | null,
    framerateMultiplier?: string | null,
    tickrate?: string | null,
  ) {
    if (framerate) this.framerate = Number.parseInt(framerate, 10);
    if (framerateMultiplier) {
      const match = FRM_RE.exec(framerateMultiplier);
      if (!match?.groups) {
        throw new Error(`Framerate multiplier ${framerateMultiplier} not valid`);
      }
      this.framerateMultiplier =
        Number.parseInt(match.groups.numerator ?? "1", 10) /
        Number.parseInt(match.groups.denominator ?? "1", 10);
    }
    this.effectiveFramerate = this.framerate * this.framerateMultiplier;
    if (tickrate) {
      const parsed = Number.parseInt(tickrate, 10);
      if (parsed < 1) throw new Error("tickrate must be positive integer");
      this.tickrate = parsed;
    } else if (framerate) {
      this.tickrate = this.effectiveFramerate;
    }
  }

  seconds(timeValue: string): number {
    const hms = HMS_RE.exec(timeValue);
    if (hms?.groups) {
      return (
        Number.parseInt(hms.groups.h ?? "0", 10) * 3600 +
        Number.parseInt(hms.groups.m ?? "0", 10) * 60 +
        Number.parseFloat(hms.groups.s ?? "0")
      );
    }

    const offset = TM_RE.exec(timeValue);
    if (offset?.groups) {
      const count = Number.parseFloat(offset.groups.count ?? "0");
      switch (offset.groups.metric) {
        case "h":
          return count * 3600;
        case "m":
          return count * 60;
        case "s":
          return count;
        case "ms":
          return count / 1000;
        case "f":
          return count / this.effectiveFramerate;
        case "t":
          return count / this.tickrate;
        default:
          break;
      }
    }

    const tc = TC_RE.exec(timeValue);
    if (tc?.groups) {
      const frames = Number.parseInt(tc.groups.f ?? "0", 10);
      if (frames >= this.framerate) {
        throw new Error(
          `${timeValue} has illegal frame value for frame rate ${this.framerate}`,
        );
      }
      return (
        Number.parseInt(tc.groups.h ?? "0", 10) * 3600 +
        Number.parseInt(tc.groups.m ?? "0", 10) * 60 +
        Number.parseInt(tc.groups.s ?? "0", 10) +
        frames / this.effectiveFramerate
      );
    }

    throw new Error(`${timeValue} is not a recognised time expression`);
  }

  isNonFrameClockTime(value: string): boolean {
    return HMS_RE.test(value);
  }

  isFrameClockTime(value: string): boolean {
    return TC_RE.test(value);
  }

  isOffsetTime(value: string): boolean {
    return TM_RE.test(value);
  }

  usesFrames(value: string): boolean {
    if (this.isFrameClockTime(value)) return true;
    const match = TM_RE.exec(value);
    return match?.groups?.metric === "f";
  }

  usesTicks(value: string): boolean {
    const match = TM_RE.exec(value);
    return match?.groups?.metric === "t";
  }
}
