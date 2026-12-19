/**
 * Domain-level types for a parsed subtitle/caption document.
 *
 * These types are format-agnostic: a TTML parser, and eventually
 * SRT/VTT/SCC/IMSC parsers, all normalize into this shape so that
 * downstream code (validators, UI, reports) never needs to know
 * which source format produced the document.
 */

/** A single point in time within a subtitle document, in ticks of a known rate. */
export interface Timecode {
  /** Raw timestamp as authored in the source file (e.g. "00:00:12.500"). */
  raw: string;
  /** Timestamp normalized to milliseconds from document start. */
  milliseconds: number;
}

/** Frame of reference for coordinates and regions inside a document. */
export interface DocumentExtent {
  width: number;
  height: number;
  unit: "px" | "%" | "c";
}

/** A styled text run within a paragraph (span-level styling). */
export interface SubtitleTextRun {
  id: string;
  text: string;
  styleRef?: string;
}

/** A single subtitle/caption cue (one <p> element in TTML terms). */
export interface SubtitleParagraph {
  id: string;
  begin: Timecode;
  end: Timecode;
  regionRef?: string;
  styleRef?: string;
  runs: SubtitleTextRun[];
}

/** A named region defining placement/extent of subtitles on screen. */
export interface SubtitleRegion {
  id: string;
  origin?: { x: string; y: string };
  extent?: { width: string; height: string };
  styleRef?: string;
}

/** A named style definition, keyed by attribute name to raw value. */
export interface SubtitleStyle {
  id: string;
  attributes: Record<string, string>;
  /** Style this style inherits from, if any. */
  extendsStyleRef?: string;
}

/** Document-level metadata extracted from the <head><metadata> block. */
export interface SubtitleMetadata {
  title?: string;
  language?: string;
  frameRate?: number;
  frameRateMultiplier?: [number, number];
  tickRate?: number;
  timeBase?: "media" | "smpte" | "clock";
  displayAspectRatio?: string;
  copyright?: string;
  profile?: string;
  contentProfiles?: string;
  extent?: DocumentExtent;
  custom: Record<string, string>;
}

/** The full normalized document produced by a parser. */
export interface SubtitleDocument {
  /** Source format identifier, e.g. "ttml". */
  format: SubtitleSourceFormat;
  metadata: SubtitleMetadata;
  regions: SubtitleRegion[];
  styles: SubtitleStyle[];
  paragraphs: SubtitleParagraph[];
  /** Original filename, if parsed from an uploaded file. */
  fileName?: string;
  /**
   * Original source text, retained so XML-level validators can
   * re-check well-formedness and attributes the normalizer does
   * not copy onto every cue (for example a missing `xml:id`).
   */
  sourceText?: string;
  /**
   * Original file bytes, retained so BBC pre-parse checks can inspect
   * BOM, encoding, and null bytes without re-reading the upload.
   */
  sourceBytes?: Uint8Array;
}

export type SubtitleSourceFormat = "ttml" | "srt" | "vtt" | "scc" | "unknown";
