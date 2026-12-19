import type { DocumentExtent } from "@/types/subtitle";

export interface ParsedLength {
  amount: number;
  unit: "px" | "%" | "c";
}

export interface PercentRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

const LENGTH_PATTERN = /^(-?\d+(?:\.\d+)?)(px|%|c)$/;

/** Parses a TTML length such as `"10%"`, `"1920px"`, or `"12c"`. */
export function parseLength(value: string | undefined): ParsedLength | null {
  if (!value) return null;
  const match = LENGTH_PATTERN.exec(value.trim());
  if (!match) return null;
  const unit = match[2];
  if (unit !== "px" && unit !== "%" && unit !== "c") return null;
  return {
    amount: Number(match[1]),
    unit,
  };
}

/**
 * Converts a TTML length into a percentage of the given axis.
 * Pixel values need a document extent; cell (`c`) units are treated
 * as unresolved because they depend on font metrics the QC pass
 * does not have.
 */
export function lengthToPercent(
  value: string | undefined,
  axis: "x" | "y",
  extent: DocumentExtent | undefined,
): number | null {
  const parsed = parseLength(value);
  if (!parsed) return null;

  if (parsed.unit === "%") return parsed.amount;
  if (parsed.unit === "c") return null;

  if (!extent || extent.unit !== "px") return null;
  const basis = axis === "x" ? extent.width : extent.height;
  if (!basis) return null;
  return (parsed.amount / basis) * 100;
}

/** Builds a percentage-space rectangle from a region's origin and extent. */
export function regionToPercentRect(
  origin: { x: string; y: string } | undefined,
  extent: { width: string; height: string } | undefined,
  documentExtent: DocumentExtent | undefined,
): PercentRect | null {
  if (!origin || !extent) return null;

  const x = lengthToPercent(origin.x, "x", documentExtent);
  const y = lengthToPercent(origin.y, "y", documentExtent);
  const width = lengthToPercent(extent.width, "x", documentExtent);
  const height = lengthToPercent(extent.height, "y", documentExtent);

  if (x === null || y === null || width === null || height === null) {
    return null;
  }

  return { x, y, width, height };
}

/** True when `inner` sits entirely inside `outer`, allowing a tiny epsilon. */
export function rectContains(outer: PercentRect, inner: PercentRect, epsilon = 0.05): boolean {
  return (
    inner.x + epsilon >= outer.x &&
    inner.y + epsilon >= outer.y &&
    inner.x + inner.width - epsilon <= outer.x + outer.width &&
    inner.y + inner.height - epsilon <= outer.y + outer.height
  );
}

/** Axis-aligned overlap test; touching edges do not count as overlap. */
export function rectsOverlap(a: PercentRect, b: PercentRect, epsilon = 0.05): boolean {
  return (
    a.x + a.width - epsilon > b.x &&
    b.x + b.width - epsilon > a.x &&
    a.y + a.height - epsilon > b.y &&
    b.y + b.height - epsilon > a.y
  );
}

/** Inset rectangle for a safe-area guide, e.g. 10 → 10% inset on every side. */
export function insetRect(insetPercent: number): PercentRect {
  return {
    x: insetPercent,
    y: insetPercent,
    width: 100 - insetPercent * 2,
    height: 100 - insetPercent * 2,
  };
}
