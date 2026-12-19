/**
 * Preview aspect ratios available in the Safe Space frame.
 * Safe-area checks themselves use percentage insets of the authored
 * raster; the selected ratio changes how that raster is previewed.
 */
export interface AspectRatioOption {
  id: string;
  label: string;
  ratio: number;
}

export const ASPECT_RATIOS: readonly AspectRatioOption[] = [
  { id: "4-3", label: "4:3", ratio: 4 / 3 },
  { id: "academy", label: "Academy", ratio: 1.37 },
  { id: "16-9", label: "16:9", ratio: 16 / 9 },
  { id: "flat", label: "Flat", ratio: 1.85 },
  { id: "univisium", label: "Univisium", ratio: 2.0 },
  { id: "70mm", label: "70mm", ratio: 2.2 },
  { id: "cinemascope", label: "CinemaScope", ratio: 2.35 },
  { id: "scope", label: "Scope", ratio: 2.39 },
] as const;
