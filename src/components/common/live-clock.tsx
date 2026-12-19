"use client";

import { useEffect, useState } from "react";

/** Formats the current time as an SMPTE-style HH:MM:SS:FF readout (25fps assumed for display only). */
function formatSMPTE(date: Date): string {
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  const seconds = String(date.getSeconds()).padStart(2, "0");
  const frames = String(Math.floor((date.getMilliseconds() / 1000) * 25)).padStart(2, "0");
  return `${hours}:${minutes}:${seconds}:${frames}`;
}

/**
 * A ticking SMPTE-style timecode readout. Used throughout the app
 * as a small recurring signature of the product's broadcast-tool
 * identity — not a functional media clock.
 */
export function LiveClock() {
  const [display, setDisplay] = useState<string | null>(null);

  useEffect(() => {
    const interval = setInterval(() => {
      setDisplay(formatSMPTE(new Date()));
    }, 40);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="flex items-center gap-2 font-mono text-xs text-ink-faint">
      <span className="h-1.5 w-1.5 rounded-full bg-scope animate-fade-flicker" aria-hidden />
      <span suppressHydrationWarning>{display ?? "00:00:00:00"}</span>
    </div>
  );
}
