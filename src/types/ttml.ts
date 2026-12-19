/**
 * Types describing the raw shape of a parsed TTML XML tree, as
 * produced by fast-xml-parser, before it is normalized into the
 * format-agnostic types in `subtitle.ts`.
 *
 * These intentionally mirror the TTML element/attribute names
 * (with `@_` attribute prefixing, matching fast-xml-parser's
 * default `attributeNamePrefix`) rather than our own domain
 * vocabulary — normalization is the parser's job, not these types'.
 */

export interface TTMLRawAttributes {
  "@_xml:id"?: string;
  "@_xml:lang"?: string;
  "@_begin"?: string;
  "@_end"?: string;
  "@_dur"?: string;
  "@_region"?: string;
  "@_style"?: string;
}

export interface TTMLRawSpan extends TTMLRawAttributes {
  "#text"?: string;
}

export interface TTMLRawParagraph extends TTMLRawAttributes {
  "#text"?: string;
  span?: TTMLRawSpan | TTMLRawSpan[];
}

export interface TTMLRawDiv extends TTMLRawAttributes {
  p?: TTMLRawParagraph | TTMLRawParagraph[];
}

export interface TTMLRawBody extends TTMLRawAttributes {
  div?: TTMLRawDiv | TTMLRawDiv[];
  p?: TTMLRawParagraph | TTMLRawParagraph[];
}

export interface TTMLRawStyle extends TTMLRawAttributes {
  "@_style"?: string;
}

export interface TTMLRawRegion extends TTMLRawAttributes {
  style?: TTMLRawStyle | TTMLRawStyle[];
  "@_tts:origin"?: string;
  "@_tts:extent"?: string;
}

export interface TTMLRawLayout {
  region?: TTMLRawRegion | TTMLRawRegion[];
}

export interface TTMLRawStyling {
  style?: TTMLRawStyle | TTMLRawStyle[];
}

export interface TTMLRawMetadataEntry {
  "#text"?: string;
  [key: string]: unknown;
}

export interface TTMLRawMetadata {
  title?: TTMLRawMetadataEntry | string;
  copyright?: TTMLRawMetadataEntry | string;
  [key: string]: unknown;
}

export interface TTMLRawHead {
  metadata?: TTMLRawMetadata;
  styling?: TTMLRawStyling;
  layout?: TTMLRawLayout;
}

export interface TTMLRawTT extends TTMLRawAttributes {
  "@_xmlns"?: string;
  "@_ttp:frameRate"?: string;
  "@_ttp:frameRateMultiplier"?: string;
  "@_ttp:tickRate"?: string;
  "@_ttp:timeBase"?: string;
  "@_tts:extent"?: string;
  head?: TTMLRawHead;
  body?: TTMLRawBody;
}

export interface TTMLRawDocument {
  "?xml"?: unknown;
  tt?: TTMLRawTT;
}
