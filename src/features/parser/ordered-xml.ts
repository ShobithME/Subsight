/**
 * Helpers for walking the preserveOrder tree produced by
 * fast-xml-parser. Preserve-order mode is what lets the TTML
 * normalizer keep mixed content (`Hello <span>world</span>!`) and
 * `<br/>` line breaks in author order — the default object tree
 * collapses those into unordered bags of tags and text.
 */

export interface OrderedXmlNode {
  [key: string]: unknown;
}

export function isOrderedXmlNode(value: unknown): value is OrderedXmlNode {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isOrderedXmlNodeArray(value: unknown): value is OrderedXmlNode[] {
  return Array.isArray(value) && value.every(isOrderedXmlNode);
}

const ATTR_KEY = ":@";
const TEXT_KEY = "#text";

/** Attribute map for a node, with the `@_` prefix stripped. */
export function nodeAttributes(node: OrderedXmlNode): Record<string, string> {
  const raw = node[ATTR_KEY];
  if (!raw || typeof raw !== "object") return {};

  if (!isOrderedXmlNode(raw)) return {};

  const attributes: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (typeof value !== "string" && typeof value !== "number") continue;
    const name = key.startsWith("@_") ? key.slice(2) : key;
    attributes[name] = String(value);
  }
  return attributes;
}

/** Element tag name, or `null` for text nodes and attribute bags. */
export function nodeTag(node: OrderedXmlNode): string | null {
  for (const key of Object.keys(node)) {
    if (key !== ATTR_KEY && key !== TEXT_KEY) return key;
  }
  return null;
}

/** Direct children of an element node. */
export function nodeChildren(node: OrderedXmlNode): OrderedXmlNode[] {
  const tag = nodeTag(node);
  if (!tag) return [];
  const value = node[tag];
  return isOrderedXmlNodeArray(value) ? value : [];
}

/** Text content of a `#text` node, or `undefined` for elements. */
export function nodeText(node: OrderedXmlNode): string | undefined {
  const value = node[TEXT_KEY];
  return typeof value === "string" ? value : undefined;
}

/** First child element matching any of the given tag names. */
export function findChild(
  nodes: OrderedXmlNode[],
  names: readonly string[],
): OrderedXmlNode | undefined {
  return nodes.find((node) => {
    const tag = nodeTag(node);
    return tag !== null && names.includes(tag);
  });
}

/** All child elements matching any of the given tag names. */
export function findChildren(
  nodes: OrderedXmlNode[],
  names: readonly string[],
): OrderedXmlNode[] {
  return nodes.filter((node) => {
    const tag = nodeTag(node);
    return tag !== null && names.includes(tag);
  });
}

/** Concatenated descendant text, ignoring element structure. */
export function collectText(nodes: OrderedXmlNode[]): string {
  let text = "";
  for (const node of nodes) {
    const own = nodeText(node);
    if (own !== undefined) {
      text += own;
      continue;
    }
    text += collectText(nodeChildren(node));
  }
  return text;
}
