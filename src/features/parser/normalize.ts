import type {
  SubtitleDocument,
  SubtitleMetadata,
  SubtitleParagraph,
  SubtitleRegion,
  SubtitleStyle,
  SubtitleTextRun,
  Timecode,
  DocumentExtent,
} from "@/types/subtitle";
import {
  collectText,
  findChild,
  findChildren,
  nodeAttributes,
  nodeChildren,
  nodeTag,
  nodeText,
  type OrderedXmlNode,
} from "@/features/parser/ordered-xml";
import {
  effectiveFrameRate,
  resolveTimeExpression,
  type TimeResolutionContext,
} from "@/utils/timecode";

interface TimingScope {
  begin?: string;
  end?: string;
  dur?: string;
}

function attr(attributes: Record<string, string>, ...names: string[]): string | undefined {
  for (const name of names) {
    const value = attributes[name];
    if (value !== undefined && value !== "") return value;
  }
  return undefined;
}

function resolveTimecode(
  value: string | undefined,
  context: TimeResolutionContext,
): Timecode {
  if (!value) {
    return { raw: "", milliseconds: 0 };
  }

  const milliseconds = resolveTimeExpression(value, context);
  if (milliseconds !== null) {
    return { raw: value, milliseconds };
  }

  return { raw: value, milliseconds: 0 };
}

function parseFrameRateMultiplier(value: string | undefined): [number, number] | undefined {
  if (!value) return undefined;
  const parts = value.trim().split(/\s+/);
  if (parts.length !== 2) return undefined;
  const numerator = Number(parts[0]);
  const denominator = Number(parts[1]);
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator === 0) {
    return undefined;
  }
  return [numerator, denominator];
}

/** Parses a `tts:extent` value like `"1920px 1080px"` into a {@link DocumentExtent}. */
function parseExtent(value: string | undefined): DocumentExtent | undefined {
  if (!value) return undefined;

  const match = /^(\d+(?:\.\d+)?)(px|%|c)\s+(\d+(?:\.\d+)?)(px|%|c)$/.exec(value.trim());
  if (!match) return undefined;

  const [, width, unit, height] = match;
  if (unit !== "px" && unit !== "%" && unit !== "c") return undefined;
  return {
    width: Number(width),
    height: Number(height),
    unit,
  };
}

function metadataText(headChildren: OrderedXmlNode[], names: readonly string[]): string | undefined {
  const metadata = findChild(headChildren, ["metadata", "ttm:metadata"]);
  if (!metadata) return undefined;
  const entry = findChild(nodeChildren(metadata), names);
  if (!entry) return undefined;
  const text = collectText(nodeChildren(entry)).trim();
  return text.length > 0 ? text : undefined;
}

function normalizeMetadata(ttNode: OrderedXmlNode): SubtitleMetadata {
  const attributes = nodeAttributes(ttNode);
  const head = findChild(nodeChildren(ttNode), ["head"]);
  const headChildren = head ? nodeChildren(head) : [];

  const frameRateRaw = attr(attributes, "ttp:frameRate");
  const tickRateRaw = attr(attributes, "ttp:tickRate");
  const timeBaseRaw = attr(attributes, "ttp:timeBase");
  const multiplier = parseFrameRateMultiplier(attr(attributes, "ttp:frameRateMultiplier"));

  const custom: Record<string, string> = {};
  const metadata = findChild(headChildren, ["metadata", "ttm:metadata"]);
  if (metadata) {
    for (const child of nodeChildren(metadata)) {
      const tag = nodeTag(child);
      if (!tag) continue;
      if (["title", "ttm:title", "copyright", "ttm:copyright", "desc", "ttm:desc"].includes(tag)) {
        continue;
      }
      const text = collectText(nodeChildren(child)).trim();
      if (text) custom[tag] = text;
    }
  }

  return {
    title: metadataText(headChildren, ["title", "ttm:title"]),
    language: attr(attributes, "xml:lang"),
    frameRate: frameRateRaw ? Number(frameRateRaw) : undefined,
    frameRateMultiplier: multiplier,
    tickRate: tickRateRaw ? Number(tickRateRaw) : undefined,
    timeBase:
      timeBaseRaw === "smpte" || timeBaseRaw === "clock" || timeBaseRaw === "media"
        ? timeBaseRaw
        : timeBaseRaw
          ? undefined
          : "media",
    displayAspectRatio: attr(attributes, "ttp:displayAspectRatio"),
    copyright: metadataText(headChildren, ["copyright", "ttm:copyright"]),
    profile: attr(attributes, "ttp:profile") ?? attr(attributes, "ttp:contentProfiles"),
    contentProfiles: attr(attributes, "ttp:contentProfiles"),
    extent: parseExtent(attr(attributes, "tts:extent")),
    custom,
  };
}

function timeContextFrom(metadata: SubtitleMetadata): TimeResolutionContext {
  return {
    frameRate: effectiveFrameRate(metadata.frameRate, metadata.frameRateMultiplier),
    tickRate: metadata.tickRate,
  };
}

function normalizeRegions(ttNode: OrderedXmlNode): SubtitleRegion[] {
  const head = findChild(nodeChildren(ttNode), ["head"]);
  if (!head) return [];
  const layout = findChild(nodeChildren(head), ["layout"]);
  if (!layout) return [];

  return findChildren(nodeChildren(layout), ["region"]).map((region) => {
    const attributes = nodeAttributes(region);
    const [originX, originY] = (attr(attributes, "tts:origin") ?? "").trim().split(/\s+/);
    const [extentWidth, extentHeight] = (attr(attributes, "tts:extent") ?? "").trim().split(/\s+/);

    return {
      id: attr(attributes, "xml:id") ?? "",
      styleRef: attr(attributes, "style"),
      origin: originX && originY ? { x: originX, y: originY } : undefined,
      extent:
        extentWidth && extentHeight
          ? { width: extentWidth, height: extentHeight }
          : undefined,
    };
  });
}

function styleAttributes(node: OrderedXmlNode): Record<string, string> {
  const attributes = nodeAttributes(node);
  const collected: Record<string, string> = {};
  for (const [key, value] of Object.entries(attributes)) {
    collected[key] = value;
  }
  return collected;
}

function normalizeStyles(ttNode: OrderedXmlNode): SubtitleStyle[] {
  const head = findChild(nodeChildren(ttNode), ["head"]);
  if (!head) return [];
  const styling = findChild(nodeChildren(head), ["styling"]);
  if (!styling) return [];

  return findChildren(nodeChildren(styling), ["style"]).map((style) => {
    const attributes = styleAttributes(style);
    return {
      id: attributes["xml:id"] ?? "",
      attributes,
      extendsStyleRef: attributes.style,
    };
  });
}

function extractRuns(nodes: OrderedXmlNode[], idPrefix: string): SubtitleTextRun[] {
  const runs: SubtitleTextRun[] = [];
  let index = 0;

  const pushText = (text: string, styleRef?: string) => {
    if (text.length === 0) return;
    const last = runs[runs.length - 1];
    if (last && last.styleRef === styleRef && !last.text.endsWith("\n")) {
      last.text += text;
      return;
    }
    runs.push({
      id: `${idPrefix}-run-${index}`,
      text,
      styleRef,
    });
    index += 1;
  };

  const walk = (children: OrderedXmlNode[], inheritedStyle?: string) => {
    for (const child of children) {
      const text = nodeText(child);
      if (text !== undefined) {
        pushText(text, inheritedStyle);
        continue;
      }

      const tag = nodeTag(child);
      if (!tag) continue;

      if (tag === "br") {
        pushText("\n", inheritedStyle);
        continue;
      }

      if (tag === "span") {
        const attributes = nodeAttributes(child);
        const styleRef = attr(attributes, "style") ?? inheritedStyle;
        const spanId = attr(attributes, "xml:id");
        const nested = extractRuns(nodeChildren(child), spanId ?? `${idPrefix}-span-${index}`);
        if (nested.length === 0) continue;
        for (const run of nested) {
          runs.push({
            ...run,
            styleRef: run.styleRef ?? styleRef,
          });
        }
        index += nested.length;
        continue;
      }

      walk(nodeChildren(child), inheritedStyle);
    }
  };

  walk(nodes);
  return runs.length > 0 ? runs : [{ id: `${idPrefix}-run-0`, text: "" }];
}

function resolveCueTiming(
  attributes: Record<string, string>,
  inherited: TimingScope,
  context: TimeResolutionContext,
): { begin: Timecode; end: Timecode } {
  const beginRaw = attr(attributes, "begin") ?? inherited.begin;
  const endRaw = attr(attributes, "end") ?? inherited.end;
  const durRaw = attr(attributes, "dur") ?? inherited.dur;

  const begin = resolveTimecode(beginRaw, context);
  let end = resolveTimecode(endRaw, context);

  if (!endRaw && durRaw) {
    const duration = resolveTimeExpression(durRaw, context);
    if (duration !== null) {
      end = { raw: durRaw, milliseconds: begin.milliseconds + duration };
    } else {
      end = { raw: durRaw, milliseconds: 0 };
    }
  }

  return { begin, end };
}

function collectParagraphs(
  nodes: OrderedXmlNode[],
  inherited: TimingScope,
  context: TimeResolutionContext,
  paragraphs: SubtitleParagraph[],
): void {
  for (const node of nodes) {
    const tag = nodeTag(node);
    if (!tag) continue;

    if (tag === "div" || tag === "body") {
      const attributes = nodeAttributes(node);
      collectParagraphs(
        nodeChildren(node),
        {
          begin: attr(attributes, "begin") ?? inherited.begin,
          end: attr(attributes, "end") ?? inherited.end,
          dur: attr(attributes, "dur") ?? inherited.dur,
        },
        context,
        paragraphs,
      );
      continue;
    }

    if (tag !== "p") continue;

    const attributes = nodeAttributes(node);
    const index = paragraphs.length;
    const explicitId = attr(attributes, "xml:id");
    const { begin, end } = resolveCueTiming(attributes, inherited, context);

    paragraphs.push({
      id: explicitId ?? `p-${index}`,
      begin,
      end,
      regionRef: attr(attributes, "region"),
      styleRef: attr(attributes, "style"),
      runs: extractRuns(nodeChildren(node), explicitId ?? `p-${index}`),
    });
  }
}

function normalizeParagraphs(
  ttNode: OrderedXmlNode,
  context: TimeResolutionContext,
): SubtitleParagraph[] {
  const body = findChild(nodeChildren(ttNode), ["body"]);
  if (!body) return [];

  const paragraphs: SubtitleParagraph[] = [];
  const bodyAttributes = nodeAttributes(body);
  collectParagraphs(
    nodeChildren(body),
    {
      begin: attr(bodyAttributes, "begin"),
      end: attr(bodyAttributes, "end"),
      dur: attr(bodyAttributes, "dur"),
    },
    context,
    paragraphs,
  );
  return paragraphs;
}

/** Converts a preserveOrder TTML tree into a normalized {@link SubtitleDocument}. */
export function normalizeTTMLDocument(
  ttNode: OrderedXmlNode,
  fileName?: string,
  sourceText?: string,
): SubtitleDocument {
  const metadata = normalizeMetadata(ttNode);
  const context = timeContextFrom(metadata);

  return {
    format: "ttml",
    metadata,
    regions: normalizeRegions(ttNode),
    styles: normalizeStyles(ttNode),
    paragraphs: normalizeParagraphs(ttNode, context),
    fileName,
    sourceText,
  };
}
