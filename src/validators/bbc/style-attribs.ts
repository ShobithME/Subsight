/**
 * EBU-TT-D / BBC style attribute tables ported from bbc/ttml-validator.
 *
 * Ported from bbc/ttml-validator (BSD 3-Clause).
 * Copyright (c) 2026, British Broadcasting Corporation.
 */

import {
  attr,
  attrByLocalName,
  NS_EBUTTS,
  NS_ITTS,
  type XmlElement,
} from "@/validators/bbc/xml-tree";
import type { BbcLogger } from "@/validators/bbc/logger";

export const COLOR_RE = /^#(?<r>[0-9a-fA-F]{2})(?<g>[0-9a-fA-F]{2})(?<b>[0-9a-fA-F]{2})(?<a>[0-9a-fA-F]{2})?$/;
export const TWO_PERCENT_RE =
  /^(?<x>[0]*((100(\.[0]+)?)|[\d]{1,2}(\.[\d]+)?))%\s+(?<y>[0]*((100(\.[0]+)?)|[\d]{1,2}(\.[\d]+)?))%$/;
export const PERCENT_RE = /^(?<percent>[0-9]+(\.[0-9]+)?)%$/;

export interface StyleAttributeDef {
  localName: string;
  prefix: "tts" | "ebutts" | "itts" | "";
  appliesTo: string[];
  syntax: RegExp;
  defaultValue: string;
  inherited: boolean;
}

export const STYLE_ATTRIBUTES: StyleAttributeDef[] = [
  { localName: "direction", prefix: "tts", appliesTo: ["p", "span"], syntax: /^(ltr)|(rtl)$/, defaultValue: "ltr", inherited: true },
  { localName: "fontFamily", prefix: "tts", appliesTo: ["span"], syntax: /^.+$/, defaultValue: "default", inherited: true },
  { localName: "fontSize", prefix: "tts", appliesTo: ["span"], syntax: /^(?<percent>[\d]+(\.[\d]+)?%)$/, defaultValue: "100%", inherited: true },
  { localName: "lineHeight", prefix: "tts", appliesTo: ["p"], syntax: /^(normal)|([\d]+(\.[\d]+)?%)$/, defaultValue: "normal", inherited: true },
  { localName: "textAlign", prefix: "tts", appliesTo: ["p"], syntax: /^(left)|(center)|(right)|(start)|(end)|(justify)$/, defaultValue: "start", inherited: true },
  { localName: "color", prefix: "tts", appliesTo: ["span"], syntax: COLOR_RE, defaultValue: "#ffffffff", inherited: true },
  { localName: "backgroundColor", prefix: "tts", appliesTo: ["region", "body", "div", "p", "span"], syntax: COLOR_RE, defaultValue: "#00000000", inherited: false },
  { localName: "fontStyle", prefix: "tts", appliesTo: ["span"], syntax: /^(normal)|(italic)$/, defaultValue: "normal", inherited: true },
  { localName: "fontWeight", prefix: "tts", appliesTo: ["span"], syntax: /^(normal)|(bold)$/, defaultValue: "normal", inherited: true },
  { localName: "textDecoration", prefix: "tts", appliesTo: ["span"], syntax: /^(none)|(underline)$/, defaultValue: "none", inherited: true },
  { localName: "unicodeBidi", prefix: "tts", appliesTo: ["p", "span"], syntax: /^(normal)|(embed)|(bidiOverride)$/, defaultValue: "normal", inherited: true },
  { localName: "wrapOption", prefix: "tts", appliesTo: ["span"], syntax: /^(wrap)|(noWrap)$/, defaultValue: "wrap", inherited: true },
  { localName: "multiRowAlign", prefix: "ebutts", appliesTo: ["p"], syntax: /^(auto)|(start)|(center)|(end)$/, defaultValue: "auto", inherited: true },
  { localName: "linePadding", prefix: "ebutts", appliesTo: ["p"], syntax: /^([\d]+(\.[\d]+)?)c$/, defaultValue: "0c", inherited: true },
  { localName: "fillLineGap", prefix: "itts", appliesTo: ["p"], syntax: /^(false)|(true)$/, defaultValue: "false", inherited: true },
  { localName: "origin", prefix: "tts", appliesTo: ["region"], syntax: TWO_PERCENT_RE, defaultValue: "0% 0%", inherited: false },
  { localName: "extent", prefix: "tts", appliesTo: ["region"], syntax: TWO_PERCENT_RE, defaultValue: "100% 100%", inherited: false },
  { localName: "displayAlign", prefix: "tts", appliesTo: ["region"], syntax: /^(before)|(center)|(after)$/, defaultValue: "before", inherited: false },
  { localName: "padding", prefix: "tts", appliesTo: ["region"], syntax: /^([\d]+(\.[\d]+)?%)(\s+([\d]+(\.[\d]+)?%)){0,3}$/, defaultValue: "0%", inherited: false },
  { localName: "writingMode", prefix: "tts", appliesTo: ["region"], syntax: /^(lrtb)|(rltb)|(tbrl)|(tblr)|(lr)|(rl)|(tb)$/, defaultValue: "lrtb", inherited: false },
  { localName: "showBackground", prefix: "tts", appliesTo: ["region"], syntax: /^(always)|(whenActive)$/, defaultValue: "always", inherited: false },
  { localName: "overflow", prefix: "tts", appliesTo: ["region"], syntax: /^(visible)|(hidden)$/, defaultValue: "hidden", inherited: false },
];

const STYLE_BY_LOCAL = new Map(STYLE_ATTRIBUTES.map((item) => [item.localName, item]));

export function qualifiedStyleName(def: StyleAttributeDef): string {
  return def.prefix ? `${def.prefix}:${def.localName}` : def.localName;
}

export function styleValue(el: XmlElement, localName: string): string | undefined {
  const def = STYLE_BY_LOCAL.get(localName);
  if (def) {
    const qualified = qualifiedStyleName(def);
    return attr(el, qualified) ?? attrByLocalName(el, localName);
  }
  return attrByLocalName(el, localName);
}

export function validateStyleAttributes(el: XmlElement, logger: BbcLogger): boolean {
  let valid = true;
  for (const def of STYLE_ATTRIBUTES) {
    const value = styleValue(el, def.localName);
    if (value === undefined) continue;
    if (!def.syntax.test(value)) {
      valid = false;
      logger.fail(
        `${el.tag}@${qualifiedStyleName(def)}`,
        `Attribute value [${value}] is invalid`,
        "ttml_attribute_styling_attribute",
        xmlIdSafe(el),
      );
    }
  }
  return valid;
}

function xmlIdSafe(el: XmlElement): string | undefined {
  return el.attrs["xml:id"];
}

export function canonicaliseFontFamily(fontFamily: string): string[] {
  return fontFamily.split(",").map((part) => part.trim());
}

export function cellHeightRh(cellResolution: string | undefined): number {
  const parts = (cellResolution ?? "32 15").trim().split(/\s+/);
  const rows = Number.parseInt(parts[1] ?? "15", 10);
  if (!rows) return 100 / 15;
  return 100 / rows;
}

export function computeFontSizeRh(
  specified: string | undefined,
  parentRh: number | undefined,
  cellResolution: string | undefined,
): number {
  const basis = parentRh ?? cellHeightRh(cellResolution);
  if (!specified) return basis;
  const match = PERCENT_RE.exec(specified);
  if (!match?.groups?.percent) {
    throw new Error(`${specified} is not a valid fontSize`);
  }
  return (Number.parseFloat(match.groups.percent) / 100) * basis;
}

export function computeLineHeightRh(
  specified: string | undefined,
  parent: string | undefined,
  fontSizeRh: number,
): string {
  if (specified === "normal") return "normal";
  if (specified) {
    const match = PERCENT_RE.exec(specified);
    if (!match?.groups?.percent) throw new Error(`${specified} is not a valid lineHeight`);
    return `${((Number.parseFloat(match.groups.percent) / 100) * fontSizeRh).toFixed(6)}rh`;
  }
  return parent ?? "normal";
}

export function mergeStyleSet(
  el: XmlElement,
  idToStyleAttribs: Map<string, Record<string, string>>,
): Record<string, string> {
  const merged: Record<string, string> = {};
  const refs = (attr(el, "style") ?? "").split(/\s+/).filter(Boolean);
  for (const ref of refs) {
    const attribs = idToStyleAttribs.get(ref);
    if (!attribs) continue;
    Object.assign(merged, attribs);
  }
  for (const def of STYLE_ATTRIBUTES) {
    const value = styleValue(el, def.localName);
    if (value !== undefined) merged[def.localName] = value;
  }
  return merged;
}

export function collectStyleAttribs(styleEl: XmlElement): Record<string, string> {
  const attribs: Record<string, string> = {};
  for (const def of STYLE_ATTRIBUTES) {
    const value = styleValue(styleEl, def.localName);
    if (value !== undefined) attribs[def.localName] = value;
  }
  return attribs;
}

export function resolveChainedStyles(
  styleId: string,
  idToStyle: Map<string, XmlElement>,
  logger: BbcLogger,
  visiting: string[] = [],
): Record<string, string> {
  if (visiting.includes(styleId)) {
    logger.fail("style element", `Cyclic style ref to ${styleId} found`, "ttml_styling_referential_chained");
    return {};
  }
  const styleEl = idToStyle.get(styleId);
  if (!styleEl) return {};
  const nextVisiting = [...visiting, styleId];
  const merged: Record<string, string> = {};
  const refs = (attr(styleEl, "style") ?? "").split(/\s+/).filter(Boolean);
  for (const ref of refs) {
    Object.assign(merged, resolveChainedStyles(ref, idToStyle, logger, nextVisiting));
  }
  Object.assign(merged, collectStyleAttribs(styleEl));
  return merged;
}

export function isTransparentColor(value: string | undefined): boolean {
  if (!value) return true;
  const match = COLOR_RE.exec(value);
  if (!match) return false;
  const alpha = match.groups?.a;
  return alpha !== undefined && alpha.toLowerCase() === "00";
}

export const NS_STYLE_PREFIX: Record<string, string> = {
  ebutts: NS_EBUTTS,
  itts: NS_ITTS,
};
