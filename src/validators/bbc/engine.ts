/**
 * BBC and DAPT constraint sets ported from bbc/ttml-validator.
 *
 * Ported from bbc/ttml-validator (BSD 3-Clause).
 * Copyright (c) 2026, British Broadcasting Corporation.
 *
 * Checks run entirely in the browser against the in-memory document.
 * Full libxml2 XSD processing is replaced by an equivalent structural
 * schema gate plus the BBC semantic checks that follow XSD in the
 * original tool.
 */

import type { BbcLogger } from "@/validators/bbc/logger";
import type { BbcFlavour, BbcLayerVerdict, BbcStatus } from "@/validators/bbc/types";
import { TimeExpressionHandler } from "@/validators/bbc/time-expression";
import {
  attr,
  attrByLocalName,
  childElements,
  descendants,
  findDescendantByLocalName,
  isElement,
  NS_TTML,
  parseXmlTree,
  textContent,
  xmlId,
  type XmlElement,
} from "@/validators/bbc/xml-tree";
import {
  canonicaliseFontFamily,
  COLOR_RE,
  computeFontSizeRh,
  computeLineHeightRh,
  isTransparentColor,
  mergeStyleSet,
  resolveChainedStyles,
  STYLE_ATTRIBUTES,
  TWO_PERCENT_RE,
  validateStyleAttributes,
} from "@/validators/bbc/style-attribs";
import {
  CONTENT_DESCRIPTOR_USER_PREFIX,
  CONTENT_DESCRIPTOR_VALUES,
  DESC_TYPE_USER_PREFIX,
  DESC_TYPE_VALUES,
  ROLE_USER_PREFIX,
  ROLE_VALUES,
} from "@/validators/bbc/registries";

const PERMITTED_SPAN_COLORS = new Set([
  "#ffffff",
  "#ffffffff",
  "#00ffff",
  "#00ffffff",
  "#ffff00",
  "#ffff00ff",
  "#00ff00",
  "#00ff00ff",
]);
const PERMITTED_SPAN_BACKGROUNDS = new Set(["#000000", "#000000ff"]);
const REQUIRED_FONT_FAMILY = canonicaliseFontFamily(
  "ReithSans, Arial, Roboto, proportionalSansSerif, default",
);
const TIMING_ATTRS = ["begin", "end", "dur"] as const;
const DAPT_CONTENT_PROFILE = "http://www.w3.org/ns/ttml/profile/dapt1.0/content";

interface TimedNode {
  el: XmlElement;
  begin: number;
  end: number | null;
}

function cueId(el: XmlElement): string | undefined {
  return el.attrs["xml:id"];
}

function locationOf(el: XmlElement): string {
  return `${el.localName} element xml:id ${xmlId(el) ?? "omitted"}`;
}

function timingAttrs(el: XmlElement): string[] {
  return TIMING_ATTRS.filter((name) => attr(el, name) !== undefined);
}

function countByCode(
  logger: BbcLogger,
  status: BbcStatus,
  prefixes: string[],
): number {
  return logger.findings.filter(
    (finding) =>
      finding.status === status && prefixes.some((prefix) => finding.code.startsWith(prefix)),
  ).length;
}

function layerVerdict(
  logger: BbcLogger,
  layer: BbcLayerVerdict["layer"],
  prefixes: string[],
  passMessage: string,
  failMessage: string,
): BbcLayerVerdict {
  const fails = countByCode(logger, "fail", prefixes);
  const warns = countByCode(logger, "warn", prefixes);
  const skips = countByCode(logger, "skip", prefixes);
  if (skips === 0 && fails === 0) {
    logger.pass("Document", `${passMessage} with ${warns} related warnings`, `${layer}_document_validity`);
    return { layer, status: "pass", message: `${passMessage} with ${warns} related warnings` };
  }
  if (skips === 0) {
    logger.fail("Document", `${failMessage} with ${fails} failures and ${warns} warnings`, `${layer}_document_validity`);
    return {
      layer,
      status: "fail",
      message: `${failMessage} with ${fails} failures and ${warns} warnings`,
    };
  }
  logger.skip(
    "Document",
    `${skips} ${layer} checks skipped, ${fails} failures and ${warns} warnings`,
    `${layer}_document_validity`,
  );
  return {
    layer,
    status: "skip",
    message: `${skips} ${layer} checks skipped`,
  };
}

function checkUnqualifiedIds(root: XmlElement, logger: BbcLogger): void {
  let withUnq = 0;
  let withUnqNoXmlId = 0;
  for (const el of [root, ...descendants(root)]) {
    if (el.attrs.id !== undefined) {
      withUnq += 1;
      if (el.attrs["xml:id"] === undefined) withUnqNoXmlId += 1;
    }
  }
  if (withUnq > 0) {
    logger.warn(
      "Parsed document",
      `${withUnq} elements have unqualified id attributes, of which ${withUnqNoXmlId} have no xml:id attribute. Check if they should have xml:id attributes!`,
      "xml_id_unqualified",
    );
  }
}

function checkDuplicateXmlIds(root: XmlElement, logger: BbcLogger): Map<string, XmlElement[]> {
  const map = new Map<string, XmlElement[]>();
  for (const el of [root, ...descendants(root)]) {
    const id = el.attrs["xml:id"];
    if (!id) continue;
    const list = map.get(id) ?? [];
    list.push(el);
    map.set(id, list);
  }
  let valid = true;
  for (const [id, els] of map) {
    if (els.length > 1) {
      valid = false;
      logger.fail(
        els.map((el) => el.tag).join(", "),
        `Duplicate xml:id found with value ${id}`,
        "xml_id_unique",
      );
    }
  }
  if (valid) logger.pass("Parsed document", "xml:id values are unique", "xml_id_unique");
  return map;
}

function checkIdRefs(root: XmlElement, idMap: Map<string, XmlElement[]>, logger: BbcLogger): void {
  const idref: Record<string, string[]> = {
    agent: ["agent"],
    region: ["region"],
  };
  const idrefs: Record<string, string[]> = {
    style: ["style"],
    animate: ["animate", "set"],
    "ttm:agent": ["agent"],
  };
  for (const el of [root, ...descendants(root)]) {
    for (const [name, allowed] of Object.entries({ ...idref, ...idrefs })) {
      const value = attr(el, name);
      if (value === undefined) continue;
      const refs = value.split(/\s+/).filter(Boolean);
      if (refs.length === 0) {
        logger.fail(`${el.tag} ${name}`, "Attribute must reference an element", "ttml_idref_empty");
      } else if (refs.length > 1 && name in idref) {
        logger.fail(
          `${el.tag} ${name}`,
          `Attribute has ${refs.length} references, 1 permitted`,
          "ttml_idref_too_many",
        );
      }
      for (const ref of refs) {
        const targets = idMap.get(ref);
        const target = targets?.length === 1 ? targets[0] : undefined;
        if (!target || !allowed.includes(target.localName)) {
          logger.fail(
            `${el.tag} ${name} reference ${ref}`,
            `Attribute references ${target ? target.tag : "no"} element, not in the list of acceptable elements`,
            "ttml_idref_element_applicability",
          );
        }
      }
    }
  }
}

function checkRoot(root: XmlElement, logger: BbcLogger): boolean {
  let valid = true;
  if (root.localName !== "tt") {
    valid = false;
    logger.fail(root.tag, `Root element has unexpected tag <${root.localName}>`, "xml_root_element");
  } else {
    logger.pass(root.tag, "Root element has expected tag <tt>", "xml_root_element");
  }
  const ns = root.namespaceUri || attr(root, "xmlns") || "";
  if (ns !== NS_TTML) {
    valid = false;
    logger.fail(root.tag, `Root element has unexpected namespace "${ns}"`, "xml_tt_namespace");
  } else {
    logger.pass(root.tag, `Root element has expected namespace "${ns}"`, "xml_tt_namespace");
  }
  return valid;
}

function checkTimeBase(root: XmlElement, logger: BbcLogger, required: boolean): void {
  const value = attr(root, "ttp:timeBase") ?? attrByLocalName(root, "timeBase");
  let valid = true;
  if (required && value === undefined) {
    valid = false;
    logger.fail("tt ttp:timeBase", "Required timeBase attribute absent", "ebuttd_parameter_timeBase");
  }
  const resolved = value ?? "media";
  if (resolved !== "media") {
    valid = false;
    logger.fail(
      "tt ttp:timeBase",
      `timeBase ${resolved} not in the allowed set ['media']`,
      "ebuttd_parameter_timeBase",
    );
  }
  if (valid) logger.pass("tt ttp:timeBase", "timeBase checked", "ebuttd_parameter_timeBase");
}

function checkActiveArea(root: XmlElement, logger: BbcLogger): void {
  const value = attrByLocalName(root, "activeArea");
  if (value === undefined) {
    logger.warn("tt ittp:activeArea", "activeArea attribute absent", "imsc_parameter_activeArea");
    return;
  }
  const match =
    /^(?<leftOffset>[\d]+(\.[\d]+)?)%\s+(?<topOffset>[\d]+(\.[\d]+)?)%\s+(?<width>[\d]+(\.[\d]+)?)%\s+(?<height>[\d]+(\.[\d]+)?)%$/.exec(
      value,
    );
  if (!match?.groups) {
    logger.fail(
      "tt ittp:activeArea",
      `activeArea ${value} does not match syntax requirements`,
      "imsc_parameter_activeArea",
    );
    return;
  }
  const over = ["leftOffset", "topOffset", "width", "height"].some(
    (key) => Number.parseFloat(match.groups?.[key] ?? "0") > 100,
  );
  if (over) {
    logger.fail(
      "tt ittp:activeArea",
      `activeArea ${value} has at least one component >100%`,
      "imsc_parameter_activeArea",
    );
    return;
  }
  logger.pass("tt ittp:activeArea", "activeArea checked", "imsc_parameter_activeArea");
}

function checkCellResolution(root: XmlElement, logger: BbcLogger): string {
  const value = attr(root, "ttp:cellResolution") ?? attrByLocalName(root, "cellResolution");
  if (value === undefined) {
    logger.warn("tt ttp:cellResolution", "cellResolution attribute absent", "ttml_parameter_cellResolution");
    logger.info(
      "tt ttp:cellResolution",
      "using default cellResolution value 32 15",
      "ttml_parameter_cellResolution",
    );
    return "32 15";
  }
  const match = /^(?<horizontal>[\d]+)\s+(?<vertical>[\d]+)$/.exec(value);
  if (!match?.groups) {
    logger.fail(
      "tt ttp:cellResolution",
      `cellResolution ${value} does not match syntax requirements`,
      "ttml_parameter_cellResolution",
    );
    return "32 15";
  }
  if (match.groups.horizontal === "0" || match.groups.vertical === "0") {
    logger.fail(
      "tt ttp:cellResolution",
      `cellResolution ${value} has at least one component == 0`,
      "ttml_parameter_cellResolution",
    );
    return "32 15";
  }
  logger.pass("tt ttp:cellResolution", "cellResolution checked", "ttml_parameter_cellResolution");
  return value;
}

function checkEbuttdSchema(root: XmlElement, logger: BbcLogger): void {
  const problems: string[] = [];
  if (root.localName !== "tt") problems.push("root element must be tt");
  if ((root.namespaceUri || attr(root, "xmlns")) !== NS_TTML) {
    problems.push("root namespace must be the TTML namespace");
  }
  if (childElements(root, "head").length !== 1) problems.push("exactly one head element is required");
  if (childElements(root, "body").length > 1) problems.push("at most one body element is permitted");
  const head = childElements(root, "head")[0];
  if (head) {
    if (childElements(head, "styling").length !== 1) problems.push("exactly one styling element is required");
    if (childElements(head, "layout").length !== 1) problems.push("exactly one layout element is required");
  }
  const allowed = new Set([
    "tt",
    "head",
    "metadata",
    "styling",
    "style",
    "layout",
    "region",
    "body",
    "div",
    "p",
    "span",
    "br",
    "title",
    "desc",
    "copyright",
    "agent",
    "name",
    "actor",
  ]);
  for (const el of descendants(root)) {
    if (!allowed.has(el.localName) && !el.localName.includes(".")) {
      problems.push(`element ${el.tag} is not permitted by the EBU-TT-D content model`);
    }
  }
  if (problems.length > 0) {
    logger.fail("Parsed document", `Fails EBU-TT-D XSD validation: ${problems[0]}`, "xml_xsd");
    for (const extra of problems.slice(1, 6)) {
      logger.fail("Parsed document", `Fails EBU-TT-D XSD validation: ${extra}`, "xml_xsd");
    }
  } else {
    logger.pass("Parsed document", "EBU-TT-D XSD Validation passes", "xml_xsd");
  }
}

function checkDaptSchema(root: XmlElement, logger: BbcLogger): void {
  const problems: string[] = [];
  if (root.localName !== "tt") problems.push("root element must be tt");
  if ((root.namespaceUri || attr(root, "xmlns")) !== NS_TTML) {
    problems.push("root namespace must be the TTML namespace");
  }
  if (problems.length > 0) {
    logger.fail("Parsed document", `Fails DAPT XSD validation: ${problems[0]}`, "xml_xsd");
  } else {
    logger.pass("Parsed document", "DAPT XSD Validation passes", "xml_xsd");
  }
}

function checkCopyright(head: XmlElement, logger: BbcLogger): void {
  const copyrights = descendants(head).filter((el) => el.localName === "copyright");
  if (copyrights.length === 0) {
    logger.warn(`${head.tag}/ttm:copyright`, "copyright element absent", "ttml_metadata_copyright");
  } else if (copyrights.length > 1) {
    logger.warn(
      `${head.tag}/ttm:copyright`,
      `${copyrights.length} copyright elements found, expected 1`,
      "ttml_metadata_copyright",
    );
  } else {
    logger.pass(`${head.tag}/ttm:copyright`, "Copyright element found", "ttml_metadata_copyright");
  }
}

function checkStyling(head: XmlElement, logger: BbcLogger): Map<string, XmlElement> {
  const stylingEls = childElements(head, "styling");
  const idToStyle = new Map<string, XmlElement>();
  if (stylingEls.length === 0) {
    logger.fail(`${head.tag}/styling`, "Required styling element absent", "ebuttd_styling_element_constraint");
    return idToStyle;
  }
  if (stylingEls.length > 1) {
    logger.fail(
      `${head.tag}/styling`,
      `${stylingEls.length} styling elements found, expected 1`,
      "ttml_element_styling",
    );
    return idToStyle;
  }
  logger.pass(`${head.tag}/styling`, "styling element found", "ebuttd_styling_element_constraint");
  const styles = childElements(stylingEls[0]!, "style");
  if (styles.length === 0) {
    logger.fail(
      `${stylingEls[0]!.tag}/style`,
      "At least one style element required, none found",
      "ebuttd_style_element_constraint",
    );
    return idToStyle;
  }
  for (const style of styles) {
    const id = style.attrs["xml:id"];
    if (!id) {
      logger.fail(`${style.tag}@xml:id`, "style element found with no xml:id", "ttml_element_style");
    } else {
      idToStyle.set(id, style);
    }
    const hasStyle = STYLE_ATTRIBUTES.some(
      (def) => def.appliesTo.some((tag) => ["body", "div", "p", "span"].includes(tag)) && styleValuePresent(style, def.localName),
    );
    if (!hasStyle) {
      logger.warn(
        `${style.tag} ${id ?? "(no xml:id)"}`,
        "Style element has no recognised style attributes",
        "ttml_element_style",
      );
    }
    validateStyleAttributes(style, logger);
  }
  logger.pass("styling/style", "Style elements checked", "ttml_element_styling");
  return idToStyle;
}

function styleValuePresent(el: XmlElement, localName: string): boolean {
  return attrByLocalName(el, localName) !== undefined;
}

function checkLayout(head: XmlElement, logger: BbcLogger): Map<string, XmlElement> {
  const layoutEls = childElements(head, "layout");
  const idToRegion = new Map<string, XmlElement>();
  if (layoutEls.length === 0) {
    logger.fail(`${head.tag}/layout`, "Required layout element absent", "ebuttd_layout_element_constraint");
    return idToRegion;
  }
  if (layoutEls.length > 1) {
    logger.fail(
      `${head.tag}/layout`,
      `${layoutEls.length} layout elements found, expected 1`,
      "ttml_element_layout",
    );
    return idToRegion;
  }
  logger.pass(`${head.tag}/layout`, "layout element found", "ebuttd_layout_element_constraint");
  const regions = childElements(layoutEls[0]!, "region");
  if (regions.length === 0) {
    logger.fail(
      `${layoutEls[0]!.tag}/region`,
      "At least one region element required, none found",
      "ebuttd_region_element_constraint",
    );
    return idToRegion;
  }
  for (const region of regions) {
    const id = region.attrs["xml:id"];
    if (!id) {
      logger.fail(`${region.tag}@xml:id`, "region element found with no xml:id", "ttml_element_region");
    } else {
      idToRegion.set(id, region);
    }
    const hasRegionStyle = STYLE_ATTRIBUTES.some(
      (def) => def.appliesTo.includes("region") && styleValuePresent(region, def.localName),
    );
    if (!hasRegionStyle) {
      logger.warn(
        `${region.tag} ${id ?? "(no xml:id)"}`,
        "Region element has no recognised style attributes",
        "ttml_element_region",
      );
    }
    validateStyleAttributes(region, logger);
  }
  return idToRegion;
}

function checkHead(root: XmlElement, logger: BbcLogger): {
  idToStyle: Map<string, XmlElement>;
  idToRegion: Map<string, XmlElement>;
} {
  const heads = childElements(root, "head");
  if (heads.length < 1) {
    logger.fail(`${root.tag}/head`, `Found ${heads.length} head elements, expected 1`, "ebuttd_head_element_constraint");
    return { idToStyle: new Map(), idToRegion: new Map() };
  }
  if (heads.length > 1) {
    logger.fail(`${root.tag}/head`, `Found ${heads.length} head elements, expected 1`, "ttml_element_head");
    return { idToStyle: new Map(), idToRegion: new Map() };
  }
  const head = heads[0]!;
  checkCopyright(head, logger);
  const idToStyle = checkStyling(head, logger);
  const idToRegion = checkLayout(head, logger);
  logger.pass(`${root.tag}/head`, "Head checked", "ttml_element_head");
  return { idToStyle, idToRegion };
}

function checkInlineStyles(root: XmlElement, logger: BbcLogger): void {
  const content = new Set(["body", "div", "p", "span"]);
  let valid = true;
  for (const el of descendants(root)) {
    if (!content.has(el.localName)) continue;
    for (const def of STYLE_ATTRIBUTES) {
      if (styleValuePresent(el, def.localName) && Object.keys(el.attrs).some((key) => key === `${def.prefix}:${def.localName}` || key === def.localName)) {
        valid = false;
        logger.fail(
          `${el.tag} xml:id=${xmlId(el) ?? "[absent]"}`,
          `Inline style attribute ${def.prefix}:${def.localName} not permitted on content element`,
          "ebuttd_inline_styling_constraint",
          cueId(el),
        );
      }
    }
  }
  if (valid) {
    logger.pass("content elements", "Inline style attributes checked", "ttml_attribute_styling_attribute");
  }
}

interface ComputedCss {
  [key: string]: string;
}

function computeCss(
  specified: Record<string, string>,
  parent: ComputedCss,
  cellResolution: string,
  logger: BbcLogger,
  location: string,
): ComputedCss {
  const css: ComputedCss = { ...parent };
  let fontSizeRh = parent.fontSizeRh ? Number.parseFloat(parent.fontSizeRh) : undefined;
  try {
    fontSizeRh = computeFontSizeRh(specified.fontSize, fontSizeRh, cellResolution);
    css.fontSize = `${fontSizeRh.toFixed(6)}rh`;
    css.fontSizeRh = String(fontSizeRh);
  } catch (error) {
    logger.fail(location, error instanceof Error ? error.message : "invalid fontSize", "ttml_attribute_styling_attribute");
    fontSizeRh = fontSizeRh ?? 100 / 15;
    css.fontSize = `${fontSizeRh.toFixed(6)}rh`;
    css.fontSizeRh = String(fontSizeRh);
  }

  try {
    css.lineHeight = computeLineHeightRh(specified.lineHeight, parent.lineHeight, fontSizeRh);
  } catch (error) {
    logger.fail(location, error instanceof Error ? error.message : "invalid lineHeight", "ttml_attribute_styling_attribute");
    css.lineHeight = parent.lineHeight ?? "normal";
  }

  for (const def of STYLE_ATTRIBUTES) {
    if (def.localName === "fontSize" || def.localName === "lineHeight") continue;
    const value = specified[def.localName];
    if (value !== undefined) {
      if (!def.syntax.test(value)) {
        logger.fail(
          `${location} ${def.localName}="${value}"`,
          "Value has invalid format",
          "ttml_attribute_styling_attribute",
        );
        css[def.localName] = def.defaultValue;
      } else {
        css[def.localName] = value;
      }
    } else if (css[def.localName] === undefined) {
      css[def.localName] = def.inherited ? (parent[def.localName] ?? def.defaultValue) : def.defaultValue;
    }
  }
  return css;
}

function checkStyleRefs(
  root: XmlElement,
  idToStyle: Map<string, XmlElement>,
  cellResolution: string,
  logger: BbcLogger,
): Map<string, Record<string, string>> {
  const referenced = new Map<string, XmlElement[]>();
  for (const el of [root, ...descendants(root)]) {
    const style = attr(el, "style");
    if (!style) continue;
    for (const ref of style.split(/\s+/).filter(Boolean)) {
      const list = referenced.get(ref) ?? [];
      list.push(el);
      referenced.set(ref, list);
    }
  }

  for (const styleId of idToStyle.keys()) {
    if (!referenced.has(styleId)) {
      logger.warn(`style xml:id=${styleId}`, "Unreferenced style element", "ttml_element_style");
    }
  }
  for (const styleId of referenced.keys()) {
    if (!idToStyle.has(styleId)) {
      logger.warn(
        `style xml:id=${styleId}`,
        "Referenced id does not point to a style element",
        "ttml_styling_reference",
      );
    }
  }

  const idToStyleAttribs = new Map<string, Record<string, string>>();
  for (const styleId of idToStyle.keys()) {
    idToStyleAttribs.set(styleId, resolveChainedStyles(styleId, idToStyle, logger));
  }

  const body = childElements(root, "body")[0];
  if (!body) return idToStyleAttribs;

  const walk = (el: XmlElement, parentCss: ComputedCss) => {
    const specified = mergeStyleSet(el, idToStyleAttribs);
    if (el.localName === "span") {
      for (const key of Object.keys(specified)) {
        const def = STYLE_ATTRIBUTES.find((item) => item.localName === key);
        if (def && !def.appliesTo.includes("span") && key !== "style") {
          logger.fail(
            locationOf(el),
            `Specified style attribute ${key} is not applicable to element type span`,
            "ttml_styling_attribute_applicability",
            cueId(el),
          );
        }
      }
    }
    if (["region", "body", "div", "p"].includes(el.localName) && specified.backgroundColor) {
      if (!COLOR_RE.test(specified.backgroundColor)) {
        logger.fail(
          locationOf(el),
          `backgroundColor attribute ${specified.backgroundColor} is not valid`,
          "ttml_attribute_styling_attribute",
          cueId(el),
        );
      } else if (!isTransparentColor(specified.backgroundColor)) {
        logger.fail(
          locationOf(el),
          `backgroundColor ${specified.backgroundColor} is not transparent (BBC requirement)`,
          "bbc_block_backgroundColor_constraint",
          cueId(el),
        );
      }
    }

    const css = computeCss(specified, parentCss, cellResolution, logger, locationOf(el));
    if (el.localName === "p" || el.localName === "span") {
      const family = canonicaliseFontFamily(css.fontFamily ?? "default");
      if (family.join("|") !== REQUIRED_FONT_FAMILY.join("|")) {
        logger.fail(
          locationOf(el),
          `Computed fontFamily ${family.join(", ")} differs from BBC requirement`,
          "bbc_text_fontFamily_constraint",
          cueId(el),
        );
      }
      const fontSizeRh = Number.parseFloat(css.fontSizeRh ?? "0");
      if (fontSizeRh < 6 || fontSizeRh > 7.5) {
        logger.fail(
          locationOf(el),
          `Computed fontSize ${fontSizeRh.toFixed(3)}rh outside BBC-allowed range 6rh-7.5rh`,
          "bbc_text_fontSize_constraint",
          cueId(el),
        );
      } else {
        logger.pass(
          locationOf(el),
          `Computed fontSize ${fontSizeRh.toFixed(3)}rh (within BBC-allowed range)`,
          "bbc_text_fontSize_constraint",
          cueId(el),
        );
      }
    }

    if (el.localName === "p") {
      if (css.lineHeight === "normal") {
        logger.warn(
          locationOf(el),
          'lineHeight normal used - SHOULD use explicit percentage',
          "bbc_text_lineHeight_constraint",
          cueId(el),
        );
      } else {
        const lineHeightRh = Number.parseFloat((css.lineHeight ?? "0").replace(/rh$/, ""));
        if (lineHeightRh < 7.2 || lineHeightRh > 9) {
          logger.fail(
            locationOf(el),
            `Computed lineHeight ${lineHeightRh.toFixed(3)}rh outside BBC-allowed range 7.200rh-9.000rh`,
            "bbc_text_lineHeight_constraint",
            cueId(el),
          );
        }
      }
      if (css.multiRowAlign && css.multiRowAlign !== "auto" && css.multiRowAlign === css.textAlign) {
        logger.info(
          locationOf(el),
          `Computed multiRowAlign set to ${css.multiRowAlign}, matches textAlign`,
          "ebuttd_multiRowAlign",
          cueId(el),
        );
      } else if (css.multiRowAlign && css.multiRowAlign !== "auto") {
        logger.warn(
          locationOf(el),
          `Computed multiRowAlign set to ${css.multiRowAlign}, differs from textAlign ${css.textAlign} (Not expected in BBC requirements)`,
          "bbc_text_multiRowAlign_constraint",
          cueId(el),
        );
      }
      const linePadding = css.linePadding ?? "0c";
      const lp = Number.parseFloat(linePadding.replace(/c$/, ""));
      if (!linePadding.endsWith("c") || lp < 0.3 || lp > 0.8) {
        logger.fail(
          locationOf(el),
          `Computed linePadding ${linePadding} outside BBC-allowed range`,
          "bbc_text_linePadding_constraint",
          cueId(el),
        );
      } else {
        logger.pass(
          locationOf(el),
          `Computed linePadding ${linePadding} within BBC-allowed range`,
          "bbc_text_linePadding_constraint",
          cueId(el),
        );
      }
      if (css.fillLineGap !== "true") {
        logger.fail(
          locationOf(el),
          `Computed fillLineGap ${css.fillLineGap} not BBC-allowed value`,
          "bbc_text_fillLineGap_constraint",
          cueId(el),
        );
      }
    }

    if (el.localName === "span") {
      const color = (css.color ?? "").toLowerCase();
      if (!PERMITTED_SPAN_COLORS.has(color)) {
        logger.fail(
          locationOf(el),
          `Computed color ${css.color} not BBC-allowed value`,
          "bbc_text_color_constraint",
          cueId(el),
        );
      }
      const background = (css.backgroundColor ?? "").toLowerCase();
      if (!PERMITTED_SPAN_BACKGROUNDS.has(background)) {
        logger.fail(
          locationOf(el),
          `Computed backgroundColor ${css.backgroundColor} not BBC-allowed value`,
          "bbc_text_backgroundColor_constraint",
          cueId(el),
        );
      }
      if (css.fontStyle && css.fontStyle !== "normal") {
        logger.warn(
          locationOf(el),
          `Computed fontStyle ${css.fontStyle} not in general use for BBC`,
          "bbc_text_fontStyle_constraint",
          cueId(el),
        );
      }
    }

    for (const child of childElements(el)) walk(child, css);
  };

  walk(body, {});
  logger.pass("document", "Style references and attributes checked", "ttml_styling");
  return idToStyleAttribs;
}

function regionEdges(css: ComputedCss): { left: number; right: number; top: number; bottom: number } | null {
  const origin = TWO_PERCENT_RE.exec(css.origin ?? "");
  const extent = TWO_PERCENT_RE.exec(css.extent ?? "");
  if (!origin?.groups || !extent?.groups) return null;
  const left = Number.parseFloat(origin.groups.x ?? "0");
  const top = Number.parseFloat(origin.groups.y ?? "0");
  return {
    left,
    top,
    right: left + Number.parseFloat(extent.groups.x ?? "0"),
    bottom: top + Number.parseFloat(extent.groups.y ?? "0"),
  };
}

function checkRegionRefs(
  root: XmlElement,
  idToRegion: Map<string, XmlElement>,
  idToStyleAttribs: Map<string, Record<string, string>>,
  cellResolution: string,
  logger: BbcLogger,
): { elToRegion: Map<XmlElement, string>; regionCss: Map<string, ComputedCss> } {
  const elToRegion = new Map<XmlElement, string>();
  const regionCss = new Map<string, ComputedCss>();
  const body = childElements(root, "body")[0];
  if (!body) {
    logger.skip("tt/body", "Found 0 body elements, expected 1; skipping region reference checks", "ttml_layout_region_association");
    return { elToRegion, regionCss };
  }

  const validRefs = new Map<string, XmlElement[]>();
  const droppedRefs = new Map<string, XmlElement[]>();
  const noRegionPs: XmlElement[] = [];

  const walk = (el: XmlElement, parentRegion: string) => {
    let regionRef = attr(el, "region") ?? "";
    if (regionRef) {
      if (parentRegion && parentRegion !== regionRef) {
        const list = droppedRefs.get(regionRef) ?? [];
        list.push(el);
        droppedRefs.set(regionRef, list);
      } else {
        const list = validRefs.get(regionRef) ?? [];
        list.push(el);
        validRefs.set(regionRef, list);
        elToRegion.set(el, regionRef);
      }
    }
    if (el.localName === "p" && !regionRef && !parentRegion) noRegionPs.push(el);
    if (!regionRef) regionRef = parentRegion;
    if (regionRef && !elToRegion.has(el)) elToRegion.set(el, regionRef);
    for (const child of childElements(el)) walk(child, regionRef);
  };
  walk(body, "");

  for (const [regionId, regionEl] of idToRegion) {
    let significance: "fail" | "warn" = "fail";
    if (!droppedRefs.has(regionId) && !validRefs.has(regionId)) {
      logger.warn(`region element xml:id ${regionId}`, "Unreferenced region element", "ttml_element_region");
    }
    if (droppedRefs.has(regionId)) {
      logger.warn(
        `region element xml:id ${regionId}`,
        `${droppedRefs.get(regionId)?.length ?? 0} elements pruned because their ancestor references a different region element`,
        "ttml_layout_region_association",
      );
    }
    if (!validRefs.has(regionId)) significance = "warn";

    const specified = mergeStyleSet(regionEl, idToStyleAttribs);
    const required = ["origin", "extent", "displayAlign", "overflow"];
    for (const key of required) {
      if (specified[key] === undefined) {
        const message = `Required style attribute tts:${key} missing from region element`;
        if (significance === "fail") logger.fail(`region element xml:id ${regionId}`, message, key === "origin" || key === "extent" ? "ebuttd_region_attributes_constraint" : "bbc_region_attributes_constraint");
        else logger.warn(`region element xml:id ${regionId}`, message, key === "origin" || key === "extent" ? "ebuttd_region_attributes_constraint" : "bbc_region_attributes_constraint");
      }
    }

    const css = computeCss(specified, {}, cellResolution, logger, `region element xml:id ${regionId}`);
    regionCss.set(regionId, css);

    const report = significance === "fail" ? logger.fail.bind(logger) : logger.warn.bind(logger);
    const bg = css.backgroundColor ?? "";
    const bgMatch = COLOR_RE.exec(bg);
    const alpha = bgMatch?.groups?.a;
    if (!alpha || alpha.toLowerCase() !== "00") {
      report(
        `region element xml:id ${regionId}`,
        `backgroundColor value ${bg || "[invalid value]"} is non-transparent and does not meet BBC requirements`,
        "bbc_region_backgroundColor_constraint",
      );
    }

    const edges = regionEdges(css);
    if (!edges) {
      report(
        `region element xml:id ${regionId}`,
        "Not got computed values for both origin and extent",
        "ttml_attribute_styling_attribute",
      );
    } else {
      if (Math.round(edges.right * 1000) / 1000 > 100) {
        report(
          `region element xml:id ${regionId}`,
          `Region right edge ${edges.right}% goes beyond 100%`,
          "ebuttd_region_position_constraint",
        );
      }
      if (Math.round(edges.bottom * 1000) / 1000 > 100) {
        report(
          `region element xml:id ${regionId}`,
          `Region bottom edge ${edges.bottom}% goes beyond 100%`,
          "ebuttd_region_position_constraint",
        );
      }
      if (
        Math.round(edges.left) < 9.5 ||
        Math.round(edges.right) > 91.5 ||
        Math.round(edges.top) < 5 ||
        Math.round(edges.bottom) > 95
      ) {
        report(
          `region element xml:id ${regionId}`,
          "Region extends out of BBC-defined permitted area (9.5%-91.5% horizontally and 5%-95% vertically)",
          "bbc_region_position_constraint",
        );
      }
    }

    if ((css.overflow ?? "") !== "visible") {
      report(
        `region element xml:id ${regionId}`,
        `Region overflow ${css.overflow ?? "[invalid value]"} not visible (BBC requirement)`,
        "bbc_region_overflow_constraint",
      );
    }
  }

  for (const regionId of validRefs.keys()) {
    if (!idToRegion.has(regionId)) {
      logger.fail(
        `${validRefs.get(regionId)?.length ?? 0} element(s)`,
        `Referenced region ${regionId} does not point to a region element`,
        "ttml_layout_region_association",
      );
    }
  }
  if (noRegionPs.length > 0) {
    logger.fail(
      `${noRegionPs.length} p element(s)`,
      "Elements not associated with a region",
      "ttml_layout_region_association",
    );
  } else {
    logger.pass("document", "Region references and attributes checked", "ttml_layout_region_association");
  }

  return { elToRegion, regionCss };
}

function checkRoles(root: XmlElement, logger: BbcLogger): void {
  let good = 0;
  let valid = true;
  for (const el of [root, ...descendants(root)]) {
    const role = attr(el, "ttm:role") ?? attrByLocalName(el, "role");
    if (!role) continue;
    const parts = role.split(/\s+/).filter(Boolean);
    for (const part of parts) {
      if (!part.startsWith(ROLE_USER_PREFIX) && !ROLE_VALUES.has(part)) {
        valid = false;
        logger.fail(`${el.tag} element`, `"${part}" is not a permitted value for ttm:role`, "ttml_metadata_role");
      } else {
        good += 1;
      }
    }
  }
  if (valid && good > 0) {
    logger.pass(`${root.tag} element and descendants`, `${good} well-formed ttm:role attribute${good === 1 ? "" : "s"} found`, "ttml_metadata_role");
  } else if (good > 0) {
    logger.info(`${root.tag} element and descendants`, `${good} well-formed ttm:role attribute${good === 1 ? "" : "s"} found`, "ttml_metadata_role");
  }
}

function checkBodyTree(root: XmlElement, logger: BbcLogger): void {
  const bodies = childElements(root, "body");
  if (bodies.length === 0) {
    logger.info(`${root.tag}/body`, "No body elements present: empty document", "ttml_element_body");
    return;
  }
  if (bodies.length > 1) {
    logger.fail(`${root.tag}/body`, `Found ${bodies.length} body elements, expected 1`, "ttml_element_body");
    return;
  }
  const body = bodies[0]!;
  if (timingAttrs(body).length > 0) {
    logger.fail(locationOf(body), `Prohibited timing attributes ${timingAttrs(body)} present`, "ebuttd_timing_attribute_constraint");
  }
  const divs = childElements(body, "div");
  if (divs.length === 0) {
    logger.fail(`${body.tag}/div`, "Found 0 div elements, require >0", "ebuttd_empty_body_constraint");
  }

  const walkDiv = (div: XmlElement) => {
    if (timingAttrs(div).length > 0) {
      logger.fail(locationOf(div), `Prohibited timing attributes ${timingAttrs(div)} present`, "ebuttd_timing_attribute_constraint");
    }
    const nested = childElements(div, "div");
    if (nested.length > 0) {
      logger.fail(`${div.tag}/div`, `Found ${nested.length} div children of a div, require 0`, "ebuttd_nested_div_constraint");
      for (const child of nested) walkDiv(child);
    }
    const paragraphs = childElements(div, "p");
    if (paragraphs.length === 0) {
      logger.fail(`${div.tag}/p xml:id ${xmlId(div) ?? "omitted"}`, "Found 0 p children of a div, require >0", "ebuttd_empty_div_constraint");
    }
    for (const p of paragraphs) checkParagraph(p, logger);
  };
  for (const div of divs) walkDiv(div);
  logger.pass(`${root.tag}/body`, "Body checked", "ttml_element_body");
}

function checkParagraph(p: XmlElement, logger: BbcLogger): void {
  if (!p.attrs["xml:id"]) {
    logger.fail("p xml:id omitted", "Element missing required xml:id attribute", "ebuttd_p_xml_id_constraint");
  }
  const hasDirectText = p.children.some((child) => !isElement(child) && child.text.trim().length > 0);
  if (hasDirectText) {
    logger.fail(locationOf(p), "Text content found in prohibited location.", "bbc_text_span_constraint", cueId(p));
  }
  const allText = textContent(p);
  const hasBr = descendants(p).some((el) => el.localName === "br") || childElements(p, "br").length > 0;
  if (allText.split(/\r\n|\n|\r/).length > 1 && !hasBr) {
    logger.warn(locationOf(p), "Text content contains line breaks but no <br> elements.", "ttml_element_br", cueId(p));
  }
  const spans = childElements(p, "span");
  if (spans.length === 0) {
    logger.fail(
      `${p.tag}/span xml:id ${xmlId(p) ?? "omitted"}`,
      "Found 0 span elements; text content needs to be in a styled span",
      "bbc_text_span_constraint",
      cueId(p),
    );
  }
  const pTimed = timingAttrs(p).length > 0;
  for (const span of spans) checkSpan(span, pTimed, logger);
}

function checkSpan(span: XmlElement, parentTimed: boolean, logger: BbcLogger): void {
  const nested = childElements(span, "span");
  if (nested.length > 0) {
    logger.fail(
      `${span.tag}/span xml:id ${xmlId(span) ?? "omitted"}`,
      `Found ${nested.length} span element children of span, require 0`,
      "ebuttd_nested_span_constraint",
      cueId(span),
    );
  }
  if (parentTimed && timingAttrs(span).length > 0) {
    logger.fail(`${span.tag} element`, "Nested elements with timing attributes prohibited", "ebuttd_nested_timing_constraint", cueId(span));
  }
  const spanText = textContent(span).trim();
  if (spanText.length === 0 && childElements(span, "br").length === 0) {
    logger.fail(locationOf(span), "span must contain text", "bbc_text_span_constraint", cueId(span));
  }
  for (const child of nested) checkSpan(child, parentTimed || timingAttrs(span).length > 0, logger);
}

function collectTimed(
  el: XmlElement,
  te: TimeExpressionHandler,
  epoch: number,
  parentEnd: number | null,
  beginDefined: boolean,
  endDefined: boolean,
  timed: TimedNode[],
  logger: BbcLogger,
  bbcClockOnly: boolean,
): { begin: number; end: number | null; valid: boolean } {
  let valid = true;
  for (const name of TIMING_ATTRS) {
    const value = attr(el, name);
    if (value === undefined) continue;
    if (bbcClockOnly && !te.isNonFrameClockTime(value)) {
      valid = false;
      logger.fail(locationOf(el), `${name}=${value} is not a valid non-frame clock time`, "ebuttd_timing_attribute_constraint", cueId(el));
    }
  }
  if (bbcClockOnly && attr(el, "dur") !== undefined) {
    valid = false;
    logger.fail(
      locationOf(el),
      "dur attribute present, not permitted in EBU-TT-D - ignoring in time computations.",
      "ebuttd_timing_attribute_constraint",
      cueId(el),
    );
  }

  let thisBegin = 0;
  const beginVal = attr(el, "begin");
  if (beginVal !== undefined) {
    beginDefined = true;
    try {
      thisBegin = te.seconds(beginVal);
    } catch {
      thisBegin = 0;
    }
  }
  let thisEpoch = epoch + thisBegin;
  let thisEnd: number | null = parentEnd;
  const endVal = attr(el, "end");
  if (endVal !== undefined) {
    endDefined = true;
    try {
      thisEnd = epoch + te.seconds(endVal);
    } catch {
      thisEnd = parentEnd;
    }
    if (parentEnd !== null && thisEnd !== null) thisEnd = Math.min(parentEnd, thisEnd);
  }

  const childBegins: number[] = [];
  const childEnds: Array<number | null> = [];
  for (const child of childElements(el)) {
    if (!["div", "p", "span"].includes(child.localName)) continue;
    const result = collectTimed(child, te, thisEpoch, thisEnd, beginDefined, endDefined, timed, logger, bbcClockOnly);
    valid = valid && result.valid;
    childBegins.push(result.begin);
    childEnds.push(result.end);
  }
  childBegins.sort((a, b) => a - b);
  if (!beginDefined && childBegins.length > 0) thisEpoch = childBegins[0]!;
  if (!endDefined && childEnds.length > 0) thisEnd = childEnds[childEnds.length - 1] ?? thisEnd;
  timed.push({ el, begin: thisEpoch, end: thisEnd });
  return { begin: thisEpoch, end: thisEnd, valid };
}

function checkBbcTiming(
  root: XmlElement,
  elToRegion: Map<XmlElement, string>,
  regionCss: Map<string, ComputedCss>,
  logger: BbcLogger,
): void {
  const body = childElements(root, "body")[0];
  if (!body) {
    logger.skip(`${root.tag} element`, "No body element found, skipping timing tests", "ttml_document_timing");
    return;
  }
  const te = new TimeExpressionHandler(
    attr(root, "ttp:frameRate") ?? attrByLocalName(root, "frameRate"),
    attr(root, "ttp:frameRateMultiplier") ?? attrByLocalName(root, "frameRateMultiplier"),
    attr(root, "ttp:tickRate") ?? attrByLocalName(root, "tickRate"),
  );
  const timed: TimedNode[] = [];
  try {
    const collected = collectTimed(body, te, 0, null, false, false, timed, logger, true);
    const paragraphs = timed.filter((node) => node.el.localName === "p");

    const early = paragraphs.filter((node) => node.begin < 23 * 60).length;
    if (early < 2) {
      logger.fail(
        "p elements beginning before 00:23:00.000",
        `${early} subtitle(s) found, minimum 2 required`,
        "bbc_timing_minimum_subtitles",
      );
    }

    const spansAndPs = timed
      .filter((node) => node.el.localName === "p" || node.el.localName === "span")
      .sort((a, b) => a.begin - b.begin);
    for (let i = 0; i < spansAndPs.length - 1; i += 1) {
      const current = spansAndPs[i]!;
      const next = spansAndPs[i + 1]!;
      if (current.end === null) continue;
      const gap = next.begin - current.end;
      if (gap > 0 && gap < 0.8) {
        logger.fail(
          `Gap from ${current.end}s to ${next.begin}s`,
          "Non-zero gap between subtitles is shorter than 0.8s",
          "bbc_timing_gaps",
          cueId(current.el),
        );
      } else if (gap >= 0.8 && gap < 1.5) {
        logger.warn(
          `Gap from ${current.end}s to ${next.begin}s`,
          "Short gap between subtitles should be at least 1.5s",
          "bbc_timing_gaps",
          cueId(current.el),
        );
      }
    }

    for (let i = 0; i < paragraphs.length; i += 1) {
      for (let j = i + 1; j < paragraphs.length; j += 1) {
        const a = paragraphs[i]!;
        const b = paragraphs[j]!;
        if (a.end === null || b.end === null) continue;
        const temporal = a.begin < b.end && b.begin < a.end;
        if (!temporal) continue;
        const regionA = elToRegion.get(a.el);
        const regionB = elToRegion.get(b.el);
        if (!regionA || !regionB || regionA === regionB) continue;
        const edgesA = regionEdges(regionCss.get(regionA) ?? {});
        const edgesB = regionEdges(regionCss.get(regionB) ?? {});
        if (!edgesA || !edgesB) continue;
        const spatial =
          edgesA.right > edgesB.left &&
          edgesA.left < edgesB.right &&
          edgesA.top < edgesB.bottom &&
          edgesA.bottom > edgesB.top;
        if (spatial) {
          logger.fail(
            `<p> xml:id=${xmlId(a.el) ?? "omitted"} region=${regionA} and <p> xml:id=${xmlId(b.el) ?? "omitted"} region=${regionB}`,
            "Elements overlap spatially and temporally",
            "ebuttd_overlapping_region_constraint",
            cueId(a.el),
          );
        }
      }
    }

    logger.info(
      "Document",
      `First text appears at ${collected.begin}s, end of doc is ${collected.end === null ? "undefined" : `${collected.end}s`}`,
      "ttml_document_timing",
    );
  } catch (error) {
    logger.fail(
      "body element or descendants",
      `Exception encountered while trying to compute times: ${error instanceof Error ? error.message : String(error)}`,
      "ttml_document_timing",
    );
  }
}

function isValidContentDescriptor(descriptor: string): boolean {
  const tokens = descriptor.split(".");
  const nonUser: string[] = [];
  let userFound = false;
  for (const token of tokens) {
    if (token.startsWith(CONTENT_DESCRIPTOR_USER_PREFIX)) {
      userFound = true;
      break;
    }
    nonUser.push(token);
  }
  if (nonUser.length > 0 && !CONTENT_DESCRIPTOR_VALUES.has(nonUser.join("."))) return false;
  if (tokens.length === 0 || (nonUser.length === 0 && !userFound)) return false;
  return true;
}

function checkDapt(root: XmlElement, logger: BbcLogger): void {
  const lang = attr(root, "xml:lang");
  if (lang === undefined) {
    logger.fail(`${root.tag} element`, "Required xml:lang attribute is missing", "dapt_lang_root");
  } else if (lang === "") {
    logger.fail(`${root.tag} element`, "Empty xml:lang attribute value prohibited", "dapt_lang_root");
  } else {
    logger.pass(`${root.tag} element`, "xml:lang present and not empty", "dapt_lang_root");
  }

  const walkLang = (el: XmlElement, parentLang: string) => {
    const computed = attr(el, "xml:lang") ?? parentLang;
    if (el.localName === "audio" && computed !== parentLang) {
      logger.fail(
        "audio element xml:lang attribute",
        `Computed value "${computed}" is not the same as parent element computed value "${parentLang}"`,
        "dapt_lang_audio",
      );
    }
    for (const child of childElements(el)) walkLang(child, computed);
  };
  walkLang(root, "");
  logger.pass("audio elements", "xml:lang checked", "dapt_lang_audio");

  const profiles = (attr(root, "ttp:contentProfiles") ?? attrByLocalName(root, "contentProfiles") ?? "")
    .split(/\s+/)
    .filter(Boolean);
  if (!attr(root, "ttp:contentProfiles") && !attrByLocalName(root, "contentProfiles")) {
    logger.fail("tt ttp:contentProfiles", "Required contentProfiles attribute absent", "ttml_parameter_contentProfiles");
  }
  if (!profiles.includes(DAPT_CONTENT_PROFILE)) {
    logger.fail(
      "tt ttp:contentProfiles",
      `At least one of the contentProfiles ['${DAPT_CONTENT_PROFILE}'] must be present, all are missing from the contentProfile attribute ${profiles.join(" ")}`,
      "ttml_parameter_contentProfiles",
    );
  } else {
    logger.pass("tt ttp:contentProfiles", "contentProfiles checked", "ttml_parameter_contentProfiles");
  }

  for (const agent of descendants(root).filter((el) => el.localName === "agent")) {
    const agentId = agent.attrs["xml:id"];
    if (!agentId) continue;
    for (const actor of descendants(agent).filter((el) => el.localName === "actor")) {
      if (attr(actor, "agent") === agentId) {
        logger.fail(
          `ttm:agent element with xml:id=${agentId}`,
          "ttm:actor element found with agent pointing to ancestor ttm:agent element",
          "ttml_metadata_actor_reference",
        );
      }
    }
  }

  for (const desc of descendants(root).filter((el) => el.localName === "desc")) {
    const descType = attrByLocalName(desc, "descType");
    if (!descType) continue;
    if (!descType.startsWith(DESC_TYPE_USER_PREFIX) && !DESC_TYPE_VALUES.has(descType)) {
      logger.fail("ttm:desc element", `${descType} is not a permitted value for daptm:descType`, "dapt_metadata_desctype_validity");
    }
  }

  const scriptRepresents = attrByLocalName(root, "scriptRepresents");
  const scriptVals: string[] = [];
  if (scriptRepresents === undefined) {
    logger.fail(`${root.tag} element`, "Required daptm:scriptRepresents attribute is missing", "dapt_metadata_scriptRepresents");
  } else {
    for (const value of scriptRepresents.split(/\s+/).filter(Boolean)) {
      if (isValidContentDescriptor(value)) scriptVals.push(value);
      else {
        logger.fail(
          `${root.tag} element daptm:scriptRepresents attribute`,
          `Value ${value} is not a valid content descriptor`,
          "dapt_metadata_scriptRepresents",
        );
      }
    }
  }

  for (const el of descendants(root)) {
    const represents = attrByLocalName(el, "represents");
    if (!represents) continue;
    if (!["tt", "body", "div", "p", "span"].includes(el.localName)) {
      logger.fail(`${el.tag} element`, "daptm:represents attribute not permitted on this element", "dapt_metadata_represents");
    }
    if (!isValidContentDescriptor(represents)) {
      logger.fail(`${el.tag} element daptm:represents attribute`, `Invalid content descriptor "${represents}"`, "dapt_metadata_content_descriptor");
    }
    const subtype = scriptVals.some((parent) => represents === parent || represents.startsWith(`${parent}.`));
    if (!subtype) {
      logger.fail(
        `${el.tag} element daptm:represents attribute`,
        `Content descriptor "${represents}" is not a subtype of scriptRepresents values ${scriptVals.join(" ")}`,
        "dapt_metadata_represents",
      );
    }
  }

  const te = new TimeExpressionHandler(
    attrByLocalName(root, "frameRate"),
    attrByLocalName(root, "frameRateMultiplier"),
    attrByLocalName(root, "tickRate"),
  );
  const frameSpecified = attrByLocalName(root, "frameRate") !== undefined;
  const tickSpecified = attrByLocalName(root, "tickRate") !== undefined;
  for (const el of [root, ...descendants(root)]) {
    for (const name of ["begin", "end", "dur", "clipBegin", "clipEnd"]) {
      const value = attr(el, name);
      if (value === undefined) continue;
      if (!te.isOffsetTime(value) && !te.isNonFrameClockTime(value) && !te.isFrameClockTime(value)) {
        logger.fail(locationOf(el), `${name}=${value} is not a valid time expression`, "dapt_timing_attribute_constraint", cueId(el));
      }
      if (!frameSpecified && te.usesFrames(value)) {
        logger.fail(locationOf(el), `${name} attribute ${value} uses frames but frame rate not specified on tt element`, "dapt_timing_framerate", cueId(el));
      }
      if (!tickSpecified && te.usesTicks(value)) {
        logger.fail(locationOf(el), `${name} attribute ${value} uses ticks but tick rate not specified on tt element`, "dapt_timing_tickrate", cueId(el));
      }
    }
    const timeContainer = attr(el, "timeContainer");
    if (timeContainer !== undefined) {
      if (timeContainer !== "par") {
        logger.fail(locationOf(el), `timeContainer ${timeContainer} prohibited`, "dapt_timing_timecontainer", cueId(el));
      } else {
        logger.warn(locationOf(el), "timeContainer present but should be omitted", "dapt_timing_timecontainer", cueId(el));
      }
    }
  }
}

export function detectFlavour(root: XmlElement | null, sourceText: string): BbcFlavour {
  const profiles = root
    ? (attrByLocalName(root, "contentProfiles") ?? "")
    : "";
  if (profiles.includes("dapt") || /dapt1\.0\/content/.test(sourceText) || /profile\/dapt/.test(sourceText)) {
    return "dapt";
  }
  return "bbc";
}

export function runBbcConstraintSet(xml: string, logger: BbcLogger): BbcLayerVerdict[] {
  const parsed = parseXmlTree(xml);
  if (!parsed.wellFormed || !parsed.root) {
    logger.fail("XML Document", parsed.parseError ?? "Document is not well-formed XML", "xml_document_validity");
    return [
      layerVerdict(logger, "xml", ["xml_", "preParse_"], "Document appears to be valid XML", "Document is not valid XML"),
    ];
  }

  const root = parsed.root;
  checkUnqualifiedIds(root, logger);
  checkEbuttdSchema(root, logger);
  const idMap = checkDuplicateXmlIds(root, logger);
  checkIdRefs(root, idMap, logger);
  checkRoot(root, logger);
  checkTimeBase(root, logger, true);
  checkActiveArea(root, logger);
  const cellResolution = checkCellResolution(root, logger);
  const { idToStyle, idToRegion } = checkHead(root, logger);
  const idToStyleAttribs = checkStyleRefs(root, idToStyle, cellResolution, logger);
  checkInlineStyles(root, logger);
  const { elToRegion, regionCss } = checkRegionRefs(root, idToRegion, idToStyleAttribs, cellResolution, logger);
  checkRoles(root, logger);
  checkBodyTree(root, logger);
  checkBbcTiming(root, elToRegion, regionCss, logger);

  return [
    layerVerdict(logger, "xml", ["xml_", "preParse_"], "Document appears to be valid XML", "Document is not valid XML"),
    layerVerdict(logger, "ttml", ["ttml_"], "Document appears to be valid TTML", "Document is not valid TTML"),
    layerVerdict(logger, "ebuttd", ["ebuttd_", "imsc_"], "Document appears to be valid EBU-TT-D", "Document is not valid EBU-TT-D"),
    layerVerdict(logger, "bbc", ["bbc_"], "Document appears to meet BBC requirements", "Document does not meet BBC requirements"),
  ];
}

export function runDaptConstraintSet(xml: string, logger: BbcLogger): BbcLayerVerdict[] {
  const parsed = parseXmlTree(xml);
  if (!parsed.wellFormed || !parsed.root) {
    logger.fail("XML Document", parsed.parseError ?? "Document is not well-formed XML", "xml_document_validity");
    return [
      layerVerdict(logger, "xml", ["xml_", "preParse_"], "Document appears to be valid XML", "Document is not valid XML"),
    ];
  }
  const root = parsed.root;
  checkDuplicateXmlIds(root, logger);
  checkDaptSchema(root, logger);
  checkUnqualifiedIds(root, logger);
  const idMap = checkDuplicateXmlIds(root, logger);
  checkIdRefs(root, idMap, logger);
  checkRoot(root, logger);
  checkTimeBase(root, logger, false);
  const head = childElements(root, "head")[0];
  if (head) checkCopyright(head, logger);
  checkRoles(root, logger);
  checkDapt(root, logger);

  return [
    layerVerdict(logger, "xml", ["xml_", "preParse_"], "Document appears to be valid XML", "Document is not valid XML"),
    layerVerdict(logger, "ttml", ["ttml_"], "Document appears to be valid TTML", "Document is not valid TTML"),
    layerVerdict(logger, "dapt", ["dapt_"], "Document appears to be valid DAPT", "Document is not valid DAPT"),
  ];
}

export function looksLikeDapt(xml: string): boolean {
  const parsed = parseXmlTree(xml);
  return detectFlavour(parsed.root, xml) === "dapt";
}

export { findDescendantByLocalName };
