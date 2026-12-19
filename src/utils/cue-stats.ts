import type { SubtitleParagraph } from "@/types/subtitle";

export interface CueStats {
  durationMs: number;
  text: string;
  lines: string[];
  characterCount: number;
  wordCount: number;
  charsPerSecond: number;
  charsPerSecondIncludingSpaces: number;
  wordsPerMinute: number;
}

/**
 * Joins a cue's text runs and derives the counts shown in
 * inspectors, tables, and reading-speed checks. Runs are
 * concatenated without an extra separator so mixed TTML content
 * (`Hello <span>world</span>!`) keeps the author's spacing.
 */
export function computeCueStats(paragraph: SubtitleParagraph): CueStats {
  const text = paragraph.runs.map((run) => run.text).join("").replace(/\r\n/g, "\n");
  const lines = text.split("\n").map((line) => line.trimEnd());
  const collapsed = text.replace(/\s+/g, " ").trim();
  const wordCount = collapsed.length === 0 ? 0 : collapsed.split(/\s+/).length;
  const durationMs = Math.max(0, paragraph.end.milliseconds - paragraph.begin.milliseconds);
  const visibleChars = collapsed.replace(/\s/g, "").length;
  const charsPerSecond = durationMs > 0 ? (visibleChars / durationMs) * 1000 : 0;
  const charsPerSecondIncludingSpaces =
    durationMs > 0 ? (collapsed.length / durationMs) * 1000 : 0;
  const wordsPerMinute = durationMs > 0 ? (wordCount / durationMs) * 60000 : 0;

  return {
    durationMs,
    text: collapsed.length > 0 ? text.trim() : "",
    lines: lines.filter((line, index) => line.length > 0 || index < lines.length - 1),
    characterCount: collapsed.length,
    wordCount,
    charsPerSecond,
    charsPerSecondIncludingSpaces,
    wordsPerMinute,
  };
}
