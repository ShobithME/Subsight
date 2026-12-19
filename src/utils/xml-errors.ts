export interface XmlValidationFailure {
  err: {
    msg?: string;
    line?: number;
    col?: number;
  };
}

/** Turns a parser failure into a short message an operator can act on. */
export function friendlyXmlError(failure: XmlValidationFailure | unknown): string {
  const line =
    failure && typeof failure === "object" && "err" in failure
      ? (failure as XmlValidationFailure).err.line
      : undefined;
  if (typeof line === "number" && line > 0) {
    return `This file is not well-formed XML near line ${line}. Check for unclosed tags, invalid characters, or a truncated document.`;
  }
  return "This file is not well-formed XML. Check for unclosed tags, invalid characters, or a truncated document.";
}
