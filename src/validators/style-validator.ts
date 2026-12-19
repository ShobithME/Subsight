import type { SubtitleDocument, SubtitleStyle } from "@/types/subtitle";
import type { Validator, ValidationResult, ValidationContext } from "@/types/validation";
import { BaseValidator } from "@/validators/base-validator";
import { computeCueStats } from "@/utils/cue-stats";

const COLOR_PATTERN =
  /^(#[0-9a-fA-F]{3,8}|rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}(?:\s*,\s*(?:0|1|0?\.\d+))?\s*\)|[a-zA-Z]+)$/;

const FONT_SIZE_PATTERN = /^(\d+(?:\.\d+)?)(px|%|c|em)$/;

function resolveStyleChain(
  styleId: string,
  stylesById: Map<string, SubtitleStyle>,
): { chain: SubtitleStyle[]; circular: boolean; missing?: string } {
  const chain: SubtitleStyle[] = [];
  const seen = new Set<string>();
  let current: string | undefined = styleId;

  while (current) {
    if (seen.has(current)) {
      return { chain, circular: true };
    }
    seen.add(current);
    const style = stylesById.get(current);
    if (!style) {
      return { chain, circular: false, missing: current };
    }
    chain.push(style);
    current = style.extendsStyleRef;
  }

  return { chain, circular: false };
}

/**
 * Checks style definitions: unresolved style references, invalid
 * property values, conflicting inherited attributes, line length,
 * and line count.
 *
 * Reserved error code namespace: `STYLE_*`.
 */
export class StyleValidator extends BaseValidator implements Validator {
  readonly name = "StyleValidator";
  readonly description =
    "Checks style definitions, references, line length, and line count.";

  validate(document: SubtitleDocument, context: ValidationContext): ValidationResult {
    const startedAt = performance.now();
    const issue = this.createIssueFactory();
    const issues = [];
    const { rules } = context;

    const stylesById = new Map<string, SubtitleStyle>();
    for (const style of document.styles) {
      if (!style.id) {
        issues.push(
          issue({
            severity: "error",
            errorCode: "STYLE_MISSING_ID",
            message: "A style definition has no xml:id.",
            recommendation: "Give every <style> a unique xml:id.",
          }),
        );
        continue;
      }
      if (stylesById.has(style.id)) {
        issues.push(
          issue({
            severity: "error",
            errorCode: "STYLE_DUPLICATE_ID",
            message: `Style id "${style.id}" is duplicated.`,
            recommendation: "Give every style a unique xml:id.",
          }),
        );
      }
      stylesById.set(style.id, style);
    }

    for (const style of document.styles) {
      if (!style.id) continue;
      const resolved = resolveStyleChain(style.id, stylesById);
      if (resolved.circular) {
        issues.push(
          issue({
            severity: "error",
            errorCode: "STYLE_CIRCULAR_INHERITANCE",
            message: `Style "${style.id}" inherits from itself through a cycle.`,
            recommendation: "Break the style inheritance cycle.",
          }),
        );
      } else if (resolved.missing) {
        issues.push(
          issue({
            severity: "error",
            errorCode: "STYLE_UNRESOLVED_REF",
            message: `Style "${style.id}" references unknown style "${resolved.missing}".`,
            recommendation: "Point the style attribute at a defined xml:id.",
          }),
        );
      }

      const color = style.attributes["tts:color"];
      if (color && !COLOR_PATTERN.test(color.trim())) {
        issues.push(
          issue({
            severity: "warning",
            errorCode: "STYLE_INVALID_COLOR",
            message: `Style "${style.id}" has an unrecognized color "${color}".`,
            recommendation: "Use a named color, hex value, or rgb()/rgba() function.",
          }),
        );
      }

      const fontSize = style.attributes["tts:fontSize"];
      if (fontSize && !FONT_SIZE_PATTERN.test(fontSize.trim()) && !/^\d+(?:\.\d+)?%$/.test(fontSize.trim())) {
        issues.push(
          issue({
            severity: "warning",
            errorCode: "STYLE_INVALID_FONT_SIZE",
            message: `Style "${style.id}" has an unrecognized font size "${fontSize}".`,
            recommendation: "Use a length such as 100%, 24px, or 1c.",
          }),
        );
      }
    }

    const checkRef = (styleRef: string | undefined, owner: string, subtitleId?: string) => {
      if (!styleRef) return;
      for (const ref of styleRef.trim().split(/\s+/)) {
        if (!stylesById.has(ref)) {
          issues.push(
            issue({
              severity: "error",
              errorCode: "STYLE_UNRESOLVED_REF",
              message: `${owner} references unknown style "${ref}".`,
              recommendation: "Define the style in <styling> or remove the reference.",
              subtitleId,
            }),
          );
        }
      }
    };

    for (const region of document.regions) {
      checkRef(region.styleRef, `Region "${region.id}"`);
    }

    for (const paragraph of document.paragraphs) {
      checkRef(paragraph.styleRef, `Cue "${paragraph.id}"`, paragraph.id);
      for (const run of paragraph.runs) {
        checkRef(run.styleRef, `Cue "${paragraph.id}" span`, paragraph.id);
      }

      const stats = computeCueStats(paragraph);
      const lines = stats.text.split("\n").map((line) => line.trim()).filter(Boolean);
      if (lines.length > rules.maxLines) {
        issues.push(
          issue({
            severity: "warning",
            errorCode: "STYLE_TOO_MANY_LINES",
            message: `Cue "${paragraph.id}" has ${lines.length} lines; the profile allows ${rules.maxLines}.`,
            recommendation: "Split the cue or rebreak the text.",
            subtitleId: paragraph.id,
          }),
        );
      }
      for (const line of lines) {
        if (line.length > rules.maxCharsPerLine) {
          issues.push(
            issue({
              severity: "warning",
              errorCode: "STYLE_LINE_TOO_LONG",
              message: `Cue "${paragraph.id}" has a ${line.length}-character line; the profile allows ${rules.maxCharsPerLine}.`,
              recommendation: "Break the line or shorten the text.",
              subtitleId: paragraph.id,
            }),
          );
          break;
        }
      }
    }

    if (rules.allowedFontFamilies || rules.defaultTextColor) {
      const allowedFonts = (rules.allowedFontFamilies ?? []).map((font) => font.toLowerCase());
      const requiredColor = rules.defaultTextColor?.toLowerCase();
      const source = document.sourceText ?? "";

      const fontValues = [
        ...document.styles
          .map((style) => style.attributes["tts:fontFamily"])
          .filter((value): value is string => Boolean(value)),
        ...[...source.matchAll(/tts:fontFamily\s*=\s*["']([^"']+)["']/gi)].map((match) => match[1]!),
      ];
      const colorValues = [
        ...document.styles
          .map((style) => style.attributes["tts:color"])
          .filter((value): value is string => Boolean(value)),
        ...[...source.matchAll(/\btts:color\s*=\s*["']([^"']+)["']/gi)].map((match) => match[1]!),
      ];

      if (allowedFonts.length > 0) {
        if (fontValues.length === 0) {
          issues.push(
            issue({
              severity: "error",
              errorCode: "STYLE_FONT_REQUIRED",
              message: "No tts:fontFamily is declared; the profile requires proportionalSansSerif or Noto Sans.",
              recommendation: "Set tts:fontFamily to proportionalSansSerif or Noto Sans.",
            }),
          );
        }
        for (const font of new Set(fontValues)) {
          const parts = font
            .split(",")
            .map((part) => part.trim().toLowerCase().replace(/^["']|["']$/g, ""));
          const ok = parts.some((part) =>
            allowedFonts.some((allowed) => part === allowed || part.replace(/\s+/g, "") === allowed.replace(/\s+/g, "")),
          );
          if (!ok) {
            issues.push(
              issue({
                severity: "error",
                errorCode: "STYLE_FONT_NOT_ALLOWED",
                message: `Font family "${font}" is not allowed; use proportionalSansSerif or Noto Sans.`,
                recommendation: "Change the font family to proportionalSansSerif or Noto Sans.",
              }),
            );
          }
        }
      }

      if (requiredColor) {
        if (colorValues.length === 0) {
          issues.push(
            issue({
              severity: "error",
              errorCode: "STYLE_COLOR_REQUIRED",
              message: `No tts:color is declared; the profile default text colour is ${rules.defaultTextColor}.`,
              recommendation: `Set tts:color to ${rules.defaultTextColor}.`,
            }),
          );
        }
        for (const color of new Set(colorValues)) {
          const normalized = color.trim().toLowerCase();
          const ok =
            normalized === requiredColor ||
            normalized === `${requiredColor}ff` ||
            normalized === "rgb(220,220,220)" ||
            normalized === "rgba(220,220,220,1)";
          if (!ok) {
            issues.push(
              issue({
                severity: "error",
                errorCode: "STYLE_COLOR_NOT_DEFAULT",
                message: `Text colour "${color}" is not the required default ${rules.defaultTextColor}.`,
                recommendation: `Use ${rules.defaultTextColor} unless a speaker colour is explicitly required.`,
              }),
            );
          }
        }
      }
    }

    return this.buildResult(issues, startedAt);
  }
}
