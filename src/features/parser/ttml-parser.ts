import { XMLParser, XMLValidator } from "fast-xml-parser";
import type { SubtitleDocument } from "@/types/subtitle";
import { isOrderedXmlNodeArray, nodeTag } from "@/features/parser/ordered-xml";
import { normalizeTTMLDocument } from "@/features/parser/normalize";
import { MAX_SUBTITLE_XML_CHARS, MAX_XML_NESTING_DEPTH } from "@/constants/limits";
import { hasXmlEntityDeclaration, stripXmlDoctype, xmlExceedsNestingDepth } from "@/utils/sanitize";
import { friendlyXmlError } from "@/utils/xml-errors";

const parserOptions = {
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  preserveOrder: true,
  trimValues: false,
  parseAttributeValue: false,
  parseTagValue: false,
  processEntities: true,
} as const;

/** Thrown when input cannot be parsed as well-formed XML at all. */
export class TTMLParseError extends Error {
  constructor(message: string, public override readonly cause?: unknown) {
    super(message);
    this.name = "TTMLParseError";
  }
}

/**
 * Parses a raw TTML XML string into a normalized {@link SubtitleDocument}.
 *
 * Structural parsing (XML → ordered tree → normalized document) lives
 * here. Correctness checks — duplicate ids, timing, safe-area — belong
 * to the `validators` layer, which operates on the document this
 * function returns.
 */
export function parseTTML(
  xml: string,
  fileName?: string,
  sourceBytes?: Uint8Array,
): SubtitleDocument {
  if (xml.length === 0) {
    throw new TTMLParseError("The file is empty.");
  }
  if (xml.length > MAX_SUBTITLE_XML_CHARS) {
    throw new TTMLParseError("The file is too large to parse safely in the browser.");
  }
  if (hasXmlEntityDeclaration(xml)) {
    throw new TTMLParseError(
      "XML entity declarations are not allowed. Remove <!ENTITY declarations and re-upload the file.",
    );
  }

  const parsableXml = stripXmlDoctype(xml);
  if (xmlExceedsNestingDepth(parsableXml, MAX_XML_NESTING_DEPTH)) {
    throw new TTMLParseError("The document is nested too deeply to parse safely.");
  }

  const wellFormed = XMLValidator.validate(parsableXml);
  if (wellFormed !== true) {
    throw new TTMLParseError(friendlyXmlError(wellFormed));
  }

  const parser = new XMLParser(parserOptions);

  let raw: unknown;
  try {
    raw = parser.parse(parsableXml);
  } catch (error) {
    throw new TTMLParseError(friendlyXmlError(error), error);
  }

  if (!isOrderedXmlNodeArray(raw)) {
    throw new TTMLParseError(friendlyXmlError(null));
  }

  const ttNode = raw.find((node) => nodeTag(node) === "tt");
  if (!ttNode) {
    throw new TTMLParseError("Document is missing a root <tt> element.");
  }

  try {
    const document = normalizeTTMLDocument(ttNode, fileName, xml);
    if (sourceBytes) document.sourceBytes = sourceBytes;
    return document;
  } catch (error) {
    throw new TTMLParseError("The TTML document could not be normalized.", error);
  }
}
