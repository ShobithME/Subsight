/**
 * Namespace-aware XML tree used by the BBC TTML validator port.
 *
 * Ported from bbc/ttml-validator (BSD 3-Clause).
 * Copyright (c) 2026, British Broadcasting Corporation.
 */

import { XMLParser, XMLValidator as FastXMLValidator } from "fast-xml-parser";
import {
  isOrderedXmlNodeArray,
  nodeAttributes,
  nodeChildren,
  nodeTag,
  nodeText,
  type OrderedXmlNode,
} from "@/features/parser/ordered-xml";

export const NS_TTML = "http://www.w3.org/ns/ttml";
export const NS_TTP = "http://www.w3.org/ns/ttml#parameter";
export const NS_TTS = "http://www.w3.org/ns/ttml#styling";
export const NS_TTM = "http://www.w3.org/ns/ttml#metadata";
export const NS_XML = "http://www.w3.org/XML/1998/namespace";
export const NS_EBUTTS = "urn:ebu:tt:style";
export const NS_ITTS = "http://www.w3.org/ns/ttml/profile/imsc1#styling";
export const NS_ITTP = "http://www.w3.org/ns/ttml/profile/imsc1#parameter";
export const NS_DAPTM = "http://www.w3.org/ns/ttml/profile/dapt#metadata";
export const NS_EBUTTM = "urn:ebu:tt:metadata";

export interface XmlElement {
  tag: string;
  localName: string;
  prefix: string;
  namespaceUri: string;
  attrs: Record<string, string>;
  children: XmlNode[];
  parent: XmlElement | null;
}

export type XmlNode = XmlElement | { kind: "text"; text: string };

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  preserveOrder: true,
  trimValues: false,
  parseAttributeValue: false,
  parseTagValue: false,
  processEntities: false,
  commentPropName: "#comment",
});

export function localNameOf(tag: string): string {
  const colon = tag.indexOf(":");
  return colon >= 0 ? tag.slice(colon + 1) : tag;
}

export function prefixOf(tag: string): string {
  const colon = tag.indexOf(":");
  return colon >= 0 ? tag.slice(0, colon) : "";
}

export function isElement(node: XmlNode): node is XmlElement {
  return !("kind" in node);
}

export function childElements(el: XmlElement, localName?: string): XmlElement[] {
  return el.children.filter((child): child is XmlElement => {
    if (!isElement(child)) return false;
    return localName ? child.localName === localName : true;
  });
}

export function descendants(el: XmlElement): XmlElement[] {
  const out: XmlElement[] = [];
  const walk = (current: XmlElement) => {
    for (const child of childElements(current)) {
      out.push(child);
      walk(child);
    }
  };
  walk(el);
  return out;
}

export function attr(el: XmlElement, name: string): string | undefined {
  if (el.attrs[name] !== undefined) return el.attrs[name];
  if (!name.includes(":")) {
    if (el.attrs[name] !== undefined) return el.attrs[name];
    return undefined;
  }
  const wantedLocal = localNameOf(name);
  const wantedPrefix = prefixOf(name);
  for (const [key, value] of Object.entries(el.attrs)) {
    if (localNameOf(key) === wantedLocal && prefixOf(key) === wantedPrefix) {
      return value;
    }
  }
  return undefined;
}

/** Looks up an attribute by local name, ignoring prefix. */
export function attrByLocalName(el: XmlElement, localName: string): string | undefined {
  if (el.attrs[localName] !== undefined) return el.attrs[localName];
  for (const [key, value] of Object.entries(el.attrs)) {
    if (localNameOf(key) === localName) return value;
  }
  return undefined;
}

export function hasAttr(el: XmlElement, name: string): boolean {
  return attr(el, name) !== undefined;
}

export function xmlId(el: XmlElement): string | undefined {
  return el.attrs["xml:id"] ?? el.attrs["id"];
}

export function textContent(el: XmlElement): string {
  let text = "";
  for (const child of el.children) {
    if (!isElement(child)) text += child.text;
    else text += textContent(child);
  }
  return text;
}

export function directText(el: XmlElement): string {
  return el.children
    .filter((child): child is { kind: "text"; text: string } => !isElement(child))
    .map((child) => child.text)
    .join("");
}

function resolveNamespace(
  tag: string,
  attrs: Record<string, string>,
  inherited: Record<string, string>,
): { nsMap: Record<string, string>; namespaceUri: string } {
  const nsMap = { ...inherited };
  for (const [key, value] of Object.entries(attrs)) {
    if (key === "xmlns") nsMap[""] = value;
    else if (key.startsWith("xmlns:")) nsMap[key.slice(6)] = value;
  }
  const prefix = prefixOf(tag);
  const namespaceUri = nsMap[prefix] ?? "";
  return { nsMap, namespaceUri };
}

function convertNode(
  node: OrderedXmlNode,
  parent: XmlElement | null,
  inheritedNs: Record<string, string>,
): XmlNode | null {
  const text = nodeText(node);
  if (text !== undefined && nodeTag(node) === null) {
    return { kind: "text", text };
  }

  const tag = nodeTag(node);
  if (!tag || tag.startsWith("?") || tag.startsWith("#")) return null;

  const attrs = nodeAttributes(node);
  const { nsMap, namespaceUri } = resolveNamespace(tag, attrs, inheritedNs);
  const element: XmlElement = {
    tag,
    localName: localNameOf(tag),
    prefix: prefixOf(tag),
    namespaceUri,
    attrs,
    children: [],
    parent,
  };

  for (const child of nodeChildren(node)) {
    const converted = convertNode(child, element, nsMap);
    if (converted) element.children.push(converted);
  }
  return element;
}

export interface ParsedXml {
  wellFormed: boolean;
  parseError?: string;
  root: XmlElement | null;
}

export function parseXmlTree(xml: string): ParsedXml {
  const wellFormed = FastXMLValidator.validate(xml);
  if (wellFormed !== true) {
    return { wellFormed: false, parseError: wellFormed.err.msg, root: null };
  }

  let raw: unknown;
  try {
    raw = parser.parse(xml);
  } catch (error) {
    return {
      wellFormed: false,
      parseError: error instanceof Error ? error.message : "XML parse failed",
      root: null,
    };
  }

  if (!isOrderedXmlNodeArray(raw)) {
    return { wellFormed: false, parseError: "XML parse produced no document", root: null };
  }

  for (const node of raw) {
    const converted = convertNode(node, null, { xml: NS_XML });
    if (converted && isElement(converted)) {
      return { wellFormed: true, root: converted };
    }
  }

  return { wellFormed: false, parseError: "Document has no root element", root: null };
}

export function findDescendantByLocalName(
  root: XmlElement,
  localName: string,
): XmlElement | undefined {
  if (root.localName === localName) return root;
  return descendants(root).find((el) => el.localName === localName);
}
