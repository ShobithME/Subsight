const HTML_ESCAPE: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

/** Escapes text for safe insertion into HTML reports. */
export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => HTML_ESCAPE[char] ?? char);
}

const CSV_FORMULA_PREFIX = /^[=+\-@\t\r]/;

/**
 * Escapes a CSV field and neutralizes spreadsheet formula injection.
 * Values that start with =, +, -, @, tab, or CR are prefixed with a
 * single quote so Excel/Sheets treat them as text.
 */
export function csvEscape(value: string): string {
  const neutralized = CSV_FORMULA_PREFIX.test(value) ? `'${value}` : value;
  if (/[",\n\r]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}

/** Strips path segments and unsafe characters from a download filename. */
export function sanitizeDownloadName(fileName: string | undefined, fallback = "subsight-report"): string {
  const base = (fileName ?? fallback).split(/[/\\]/).pop() ?? fallback;
  const cleaned = base.replace(/[^\w.\- ()[\]]+/g, "_").replace(/^\.+/, "").trim();
  return cleaned.length > 0 ? cleaned.slice(0, 120) : fallback;
}

/** True when XML declares an entity the parser must not expand. */
export function hasXmlEntityDeclaration(xml: string): boolean {
  return /<!ENTITY\b/i.test(xml);
}

/**
 * Removes a DOCTYPE declaration, including an internal subset, so the
 * TTML parser can read the document while the original source text
 * still carries the declaration for the BBC DTD rule.
 */
export function stripXmlDoctype(xml: string): string {
  const match = /<!DOCTYPE\b/i.exec(xml);
  if (!match || match.index === undefined) return xml;

  let index = match.index + match[0].length;
  let quote: '"' | "'" | null = null;
  let subsetDepth = 0;

  while (index < xml.length) {
    const char = xml[index]!;
    if (quote) {
      if (char === quote) quote = null;
    } else if (char === '"' || char === "'") {
      quote = char;
    } else if (char === "[") {
      subsetDepth += 1;
    } else if (char === "]") {
      subsetDepth = Math.max(0, subsetDepth - 1);
    } else if (char === ">" && subsetDepth === 0) {
      return `${xml.slice(0, match.index)}${xml.slice(index + 1)}`.trimStart();
    }
    index += 1;
  }

  return xml;
}

/**
 * Iterative nesting scan used before recursive parse/normalize walks.
 * Comments, CDATA, and processing instructions are skipped.
 */
export function xmlExceedsNestingDepth(xml: string, maxDepth: number): boolean {
  let index = 0;
  let depth = 0;

  while (index < xml.length) {
    const start = xml.indexOf("<", index);
    if (start < 0) break;

    if (xml.startsWith("<!--", start)) {
      const end = xml.indexOf("-->", start + 4);
      index = end < 0 ? xml.length : end + 3;
      continue;
    }
    if (xml.startsWith("<![CDATA[", start)) {
      const end = xml.indexOf("]]>", start + 9);
      index = end < 0 ? xml.length : end + 3;
      continue;
    }
    if (xml.startsWith("<?", start) || xml.startsWith("<!", start)) {
      const end = xml.indexOf(">", start + 2);
      index = end < 0 ? xml.length : end + 1;
      continue;
    }

    let cursor = start + 1;
    let quote: '"' | "'" | null = null;
    while (cursor < xml.length) {
      const char = xml[cursor];
      if (quote) {
        if (char === quote) quote = null;
      } else if (char === '"' || char === "'") {
        quote = char;
      } else if (char === ">") {
        break;
      }
      cursor += 1;
    }

    const raw = xml.slice(start + 1, cursor).trim();
    if (raw.startsWith("/")) {
      depth = Math.max(0, depth - 1);
    } else if (!raw.endsWith("/")) {
      depth += 1;
      if (depth > maxDepth) return true;
    }
    index = cursor + 1;
  }

  return false;
}
