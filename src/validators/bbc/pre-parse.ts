/**
 * Pre-parse checks ported from bbc/ttml-validator.
 *
 * Ported from bbc/ttml-validator (BSD 3-Clause).
 * Copyright (c) 2026, British Broadcasting Corporation.
 */

import type { BbcLogger } from "@/validators/bbc/logger";

const UTF8_BOM = Uint8Array.of(0xef, 0xbb, 0xbf);
const UTF16_BE_BOM = Uint8Array.of(0xfe, 0xff);
const UTF16_LE_BOM = Uint8Array.of(0xff, 0xfe);
const UTF32_BE_BOM = Uint8Array.of(0x00, 0x00, 0xfe, 0xff);
const UTF32_LE_BOM = Uint8Array.of(0xff, 0xfe, 0x00, 0x00);
const WEIRD_UTF8_BOM = Uint8Array.of(0xc3, 0xaf, 0xc2, 0xbb, 0xc2, 0xbf);

const LATIN1_SIRENS: Uint8Array[] = [
  Uint8Array.of(0xc3, 0xa2, 0xc2, 0x80, 0xc2, 0x98),
  Uint8Array.of(0xc3, 0xa2, 0xc2, 0x80, 0xc2, 0x99),
  Uint8Array.of(0xc3, 0x83, 0xc2, 0xb8),
  Uint8Array.of(0xc3, 0x83, 0xc2, 0xa0),
  Uint8Array.of(0xc3, 0x83, 0xc2, 0xb9),
  Uint8Array.of(0xc3, 0x83, 0xc2, 0xa8),
  Uint8Array.of(0xc3, 0x83, 0xc2, 0xac),
  Uint8Array.of(0xc3, 0x83, 0xc2, 0xb2),
];

function startsWith(bytes: Uint8Array, prefix: Uint8Array): boolean {
  if (bytes.length < prefix.length) return false;
  for (let i = 0; i < prefix.length; i += 1) {
    if (bytes[i] !== prefix[i]) return false;
  }
  return true;
}

function contains(bytes: Uint8Array, needle: Uint8Array): boolean {
  outer: for (let i = 0; i <= bytes.length - needle.length; i += 1) {
    for (let j = 0; j < needle.length; j += 1) {
      if (bytes[i + j] !== needle[j]) continue outer;
    }
    return true;
  }
  return false;
}

function indexOfByte(bytes: Uint8Array, value: number): number {
  return bytes.indexOf(value);
}

function isValidUtf8(bytes: Uint8Array): boolean {
  try {
    new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    return true;
  } catch {
    return false;
  }
}

function decodeUtf8(bytes: Uint8Array): string {
  return new TextDecoder("utf-8", { fatal: false }).decode(bytes);
}

export interface PreParseResult {
  ok: boolean;
  bytes: Uint8Array;
  text: string;
}

export function runPreParseChecks(input: Uint8Array, logger: BbcLogger): PreParseResult {
  let bytes = input;
  let ok = true;

  // Byte order mark
  if (startsWith(bytes, UTF8_BOM)) {
    ok = false;
    logger.fail(
      `First ${UTF8_BOM.length} bytes`,
      "File has a prohibited Byte Order Mark (BOM): UTF-8 BOM - continuing.",
      "preParse_byteOrderMark",
    );
  } else if (
    startsWith(bytes, UTF32_BE_BOM) ||
    startsWith(bytes, UTF32_LE_BOM) ||
    startsWith(bytes, UTF16_BE_BOM) ||
    startsWith(bytes, UTF16_LE_BOM)
  ) {
    ok = false;
    logger.fail(
      "First bytes",
      "File has a prohibited Byte Order Mark (BOM)",
      "preParse_byteOrderMark",
    );
  } else if (startsWith(bytes, WEIRD_UTF8_BOM)) {
    ok = false;
    logger.fail(
      `First ${WEIRD_UTF8_BOM.length} bytes`,
      "File has a corrupt Byte Order Mark (BOM) - removing and hoping for the best.",
      "preParse_byteOrderMark_corrupt",
    );
    bytes = bytes.slice(WEIRD_UTF8_BOM.length);
  } else {
    logger.pass("Unparsed file", "No Byte Order Mark (BOM) found", "preParse_byteOrderMark");
  }

  // Encoding sirens / UTF-8 validity
  const latin1Found = LATIN1_SIRENS.some((siren) => contains(bytes, siren));
  if (latin1Found) {
    ok = false;
    logger.fail(
      "Unparsed file",
      "Bad latin-1 encoding found, re-encoding as UTF-8",
      "preParse_encoding",
    );
    try {
      const asUtf8 = decodeUtf8(bytes);
      bytes = Uint8Array.from(asUtf8, (ch) => ch.charCodeAt(0) & 0xff);
    } catch {
      // keep original bytes if re-encode fails
    }
  } else if (!isValidUtf8(bytes) && !startsWith(bytes, UTF8_BOM)) {
    ok = false;
    logger.fail(
      "Unparsed file",
      "Input is not valid UTF-8. UTF-8 encoding is required.",
      "preParse_encoding",
    );
  } else {
    logger.pass("Unparsed file", "No bad encoding sirens found", "preParse_encoding");
  }

  // Null bytes
  const nullAt = indexOfByte(bytes, 0);
  if (nullAt >= 0) {
    ok = false;
    logger.fail(`1st at byte ${nullAt}`, "Null byte(s) found in input", "preParse_nullBytes");
    bytes = bytes.filter((value) => value !== 0);
  } else {
    logger.pass("Unparsed file", "No null bytes found", "preParse_nullBytes");
  }

  const text = decodeUtf8(bytes);
  ok = runXmlStructureChecks(text, logger) && ok;
  return { ok, bytes, text };
}

export function runXmlStructureChecks(text: string, logger: BbcLogger): boolean {
  let ok = true;
  const prolog = text.match(/^\uFEFF?\s*<\?xml\b([^?]*)\?>/i);
  if (prolog) {
    const encodingMatch = prolog[1]?.match(/\bencoding\s*=\s*["']([^"']+)["']/i);
    if (encodingMatch?.[1] && encodingMatch[1].toUpperCase() !== "UTF-8") {
      ok = false;
      logger.fail(
        "XML prolog",
        `Non-UTF-8 encoding declaration: ${encodingMatch[1]}, UTF-8 required`,
        "xml_encoding_decl",
      );
    } else if (encodingMatch?.[1]) {
      logger.pass("XML prolog", "XML Prolog declares UTF-8 encoding", "xml_encoding_decl");
    } else {
      logger.warn(
        "XML prolog",
        "XML Prolog found with no encoding declaration, assuming UTF-8",
        "xml_encoding_decl",
      );
    }
  } else {
    logger.warn(
      "XML prolog",
      "No XML Prolog present, assuming XML document with UTF-8 encoding",
      "xml_encoding_decl",
    );
  }

  if (/<!DOCTYPE\b/i.test(text)) {
    ok = false;
    const external = text.match(/<!DOCTYPE\b[^>]*\bSYSTEM\s+["']([^"']+)["']/i);
    logger.fail(
      "XML Document Type Declaration",
      `Prohibited Document Type Declaration present${
        external?.[1] ? ` referencing external DTD ${external[1]}` : ""
      }`,
      "xml_dtd",
    );
  } else {
    logger.pass(
      "XML Document Type Declaration",
      "No Document Type Declarations found",
      "xml_dtd",
    );
  }

  if (/<!ENTITY\b/i.test(text)) {
    ok = false;
    logger.fail(
      "XML Document Type Declaration",
      "XML Entity declaration found - these are not permitted",
      "xml_entity_decl",
    );
  } else {
    logger.pass("XML Document Type", "No XML Entity declarations found", "xml_entity_decl");
  }

  // Namespace prefix declarations outside the root element.
  const rootMatch = text.match(/<([A-Za-z_][\w:.-]*)\b[^>]*>/);
  if (rootMatch) {
    const afterRoot = text.slice((rootMatch.index ?? 0) + rootMatch[0].length);
    const nestedXmlns = afterRoot.match(/<([A-Za-z_][\w:.-]*)\b[^>]*\sxmlns(?::[\w.-]+)?\s*=/g);
    if (nestedXmlns) {
      for (const hit of nestedXmlns) {
        const name = hit.match(/<([A-Za-z_][\w:.-]*)/)?.[1] ?? "element";
        logger.warn(
          `Element ${name}`,
          "Namespace prefix declaration found outside root element",
          "xml_non_root_namespace_prefix_declaration",
        );
      }
    }
  }

  return ok;
}

export function bytesFromText(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}
