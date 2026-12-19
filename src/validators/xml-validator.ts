import { XMLValidator as FastXMLValidator } from "fast-xml-parser";
import type { SubtitleDocument } from "@/types/subtitle";
import type { Validator, ValidationResult, ValidationContext } from "@/types/validation";
import { BaseValidator } from "@/validators/base-validator";
import { stripXmlDoctype } from "@/utils/sanitize";
import { friendlyXmlError } from "@/utils/xml-errors";

const P_TAG_PATTERN = /<p\b([^>]*)>/gi;
const XML_ID_PATTERN = /\bxml:id\s*=\s*["']([^"']+)["']/i;

/**
 * Checks structural well-formedness of the source document beyond
 * what parsing alone guarantees — required elements, id uniqueness,
 * empty cues, and cues that never declared an `xml:id`.
 *
 * Reserved error code namespace: `XML_*`.
 */
export class XMLValidator extends BaseValidator implements Validator {
  readonly name = "XMLValidator";
  readonly description =
    "Checks XML structure, required elements, and id uniqueness.";

  validate(document: SubtitleDocument, _context: ValidationContext): ValidationResult {
    const startedAt = performance.now();
    const issue = this.createIssueFactory();
    const issues = [];

    if (document.sourceText) {
      const wellFormed = FastXMLValidator.validate(stripXmlDoctype(document.sourceText).trimStart());
      if (wellFormed !== true) {
        issues.push(
          issue({
            severity: "error",
            errorCode: "XML_NOT_WELL_FORMED",
            message: friendlyXmlError(wellFormed),
            recommendation: "Fix the XML syntax error and re-upload the document.",
          }),
        );
      }

      if (!/<body[\s>]/i.test(document.sourceText)) {
        issues.push(
          issue({
            severity: "error",
            errorCode: "XML_MISSING_BODY",
            message: "The document has no <body> element.",
            recommendation: "Add a <body> containing the subtitle <div> and <p> cues.",
          }),
        );
      }

      const seenSourceIds = new Map<string, number>();
      const idPattern = /\bxml:id\s*=\s*["']([^"']+)["']/gi;
      let idMatch: RegExpExecArray | null;
      while ((idMatch = idPattern.exec(document.sourceText)) !== null) {
        const id = idMatch[1]!;
        seenSourceIds.set(id, (seenSourceIds.get(id) ?? 0) + 1);
      }
      for (const [id, count] of seenSourceIds) {
        if (count > 1) {
          issues.push(
            issue({
              severity: "error",
              errorCode: "XML_DUPLICATE_ID",
              message: `xml:id "${id}" is used ${count} times.`,
              recommendation: "Give every element a unique xml:id.",
            }),
          );
        }
      }

      let paragraphIndex = 0;
      let pMatch: RegExpExecArray | null;
      P_TAG_PATTERN.lastIndex = 0;
      while ((pMatch = P_TAG_PATTERN.exec(document.sourceText)) !== null) {
        const attrs = pMatch[1] ?? "";
        if (!XML_ID_PATTERN.test(attrs)) {
          const generatedId = document.paragraphs[paragraphIndex]?.id;
          issues.push(
            issue({
              severity: "warning",
              errorCode: "XML_MISSING_CUE_ID",
              message: `Cue ${paragraphIndex + 1} has no xml:id.`,
              recommendation: "Assign a stable xml:id to every <p> so issues can be traced back to the source.",
              subtitleId: generatedId,
            }),
          );
        }
        paragraphIndex += 1;
      }
    }

    if (document.paragraphs.length === 0) {
      issues.push(
        issue({
          severity: "error",
          errorCode: "XML_EMPTY_DOCUMENT",
          message: "The document contains no subtitle cues.",
          recommendation: "Add at least one <p> cue inside the document body.",
        }),
      );
    }

    const seenParagraphIds = new Set<string>();
    for (const paragraph of document.paragraphs) {
      if (seenParagraphIds.has(paragraph.id)) {
        issues.push(
          issue({
            severity: "error",
            errorCode: "XML_DUPLICATE_CUE_ID",
            message: `Cue id "${paragraph.id}" is duplicated.`,
            recommendation: "Give every cue a unique xml:id.",
            subtitleId: paragraph.id,
          }),
        );
      }
      seenParagraphIds.add(paragraph.id);

      const text = paragraph.runs.map((run) => run.text).join("").trim();
      if (text.length === 0) {
        issues.push(
          issue({
            severity: "warning",
            errorCode: "XML_EMPTY_CUE",
            message: `Cue "${paragraph.id}" has no text.`,
            recommendation: "Remove the empty cue or add the missing caption text.",
            subtitleId: paragraph.id,
          }),
        );
      }
    }

    return this.buildResult(issues, startedAt);
  }
}
