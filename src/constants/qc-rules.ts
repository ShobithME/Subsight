/**
 * Delivery-oriented QC thresholds used by the validators.
 *
 * Default and BBC keep SubSight house thresholds. Netflix, Disney+,
 * and Amazon MGM / Prime Video use the published timed-text limits
 * named on each profile.
 */
export type DisplayAspect = "16:9" | "4:3";

export interface SafeAreaInsets {
  titleSafeInsetPercent: number;
  actionSafeInsetPercent: number;
}

export interface QCRuleSet {
  minDurationMs: number;
  maxDurationMs: number;
  minGapMs: number;
  minGapFrames?: number;
  /** Netflix: close gaps shorter than half a second down to the 2-frame minimum. */
  chainGapsBelowMs?: number;
  minDurationFrames?: number;
  maxCharsPerLine: number;
  maxLines: number;
  maxCharsPerSecond: number;
  childrenCharsPerSecond?: number;
  lastResortCharsPerSecond?: number;
  maxWordsPerMinute?: number;
  childrenWordsPerMinute?: number;
  countSpacesInReadingSpeed?: boolean;
  titleSafeInsetPercent: number;
  actionSafeInsetPercent: number;
  safeAreaByAspect?: Partial<Record<DisplayAspect, SafeAreaInsets>>;
  requiredTimeBase?: "media";
  allowedAspectRatios?: DisplayAspect[];
  allowedFontFamilies?: string[];
  defaultTextColor?: string;
  requireTtmlOrImsc?: boolean;
  requireImsc11?: boolean;
  forbidTimecodeOffset?: boolean;
  guidelineNotes?: string[];
}

export const DEFAULT_QC_RULES: QCRuleSet = {
  minDurationMs: 1000,
  maxDurationMs: 7000,
  minGapMs: 80,
  maxCharsPerLine: 42,
  maxLines: 2,
  maxCharsPerSecond: 20,
  titleSafeInsetPercent: 10,
  actionSafeInsetPercent: 5,
};

const NETFLIX_RULES: QCRuleSet = {
  ...DEFAULT_QC_RULES,
  minDurationMs: 833,
  minDurationFrames: 20,
  maxDurationMs: 7000,
  minGapMs: 83,
  minGapFrames: 2,
  chainGapsBelowMs: 500,
  maxCharsPerLine: 42,
  maxLines: 2,
  maxCharsPerSecond: 20,
  childrenCharsPerSecond: 17,
  countSpacesInReadingSpeed: true,
  requireTtmlOrImsc: true,
  guidelineNotes: [
    "TTML / IMSC delivery",
    "Max 42 characters per line, max 2 lines",
    "Reading speed up to 20 CPS adult English / 17 CPS general and children",
    "Min duration 833 ms (5/6 s, 20 frames at 24 fps), max duration 7 s",
    "Min gap 2 frames; flag 3–11 frame gaps at 24 fps (under half a second)",
  ],
};

const DISNEY_RULES: QCRuleSet = {
  ...DEFAULT_QC_RULES,
  minDurationMs: 1000,
  maxDurationMs: 7000,
  minGapMs: 167,
  minGapFrames: 4,
  maxCharsPerLine: 42,
  maxLines: 2,
  maxCharsPerSecond: 21,
  maxWordsPerMinute: 250,
  childrenWordsPerMinute: 200,
  titleSafeInsetPercent: 5,
  actionSafeInsetPercent: 5,
  safeAreaByAspect: {
    "16:9": { titleSafeInsetPercent: 5, actionSafeInsetPercent: 5 },
    "4:3": { titleSafeInsetPercent: 10, actionSafeInsetPercent: 5 },
  },
  requiredTimeBase: "media",
  allowedAspectRatios: ["16:9", "4:3"],
  allowedFontFamilies: ["proportionalsansserif", "noto sans", "notosans"],
  defaultTextColor: "#DCDCDC",
  requireImsc11: true,
  guidelineNotes: [
    "IMSC 1.1 with timeBase=\"media\"",
    "DAR 16:9 or 4:3",
    "proportionalSansSerif / Noto Sans, default text colour #DCDCDC",
    "Max 42 characters per line, max 2 lines",
    "Min duration 1 s, max duration 7 s, min gap 4 frames",
    "Reading speed under 250 WPM adult / 200 WPM children",
    "Safe area: 5% inset on 16:9, 10% title-safe inset on 4:3",
  ],
};

const PRIME_VIDEO_RULES: QCRuleSet = {
  ...DEFAULT_QC_RULES,
  minDurationMs: 833,
  maxDurationMs: 7000,
  minGapMs: 83,
  minGapFrames: 2,
  maxCharsPerLine: 42,
  maxLines: 2,
  maxCharsPerSecond: 17,
  childrenCharsPerSecond: 13,
  lastResortCharsPerSecond: 22,
  countSpacesInReadingSpeed: true,
  forbidTimecodeOffset: true,
  guidelineNotes: [
    "DFXP/TTML and SMPTE-TT with no timecode offset",
    "Max 42 characters per line, max 2 lines",
    "Reading speed 17 CPS adult / 13 CPS children, 22 CPS last resort",
    "Min duration 833 ms (5/6 s), max duration 7 s",
    "Min gap 2 frames",
  ],
};

export const QC_RULES_BY_PROFILE: Record<string, QCRuleSet> = {
  default: DEFAULT_QC_RULES,
  netflix: NETFLIX_RULES,
  disney: DISNEY_RULES,
  bbc: {
    ...DEFAULT_QC_RULES,
    minDurationMs: 1000,
    maxDurationMs: 6000,
    maxCharsPerLine: 37,
    maxCharsPerSecond: 15,
    minGapMs: 80,
  },
  amazon: PRIME_VIDEO_RULES,
  mgm: PRIME_VIDEO_RULES,
};

/** Looks up the rule set for a profile id, falling back to Default. */
export function rulesForProfile(profileId: string): QCRuleSet {
  return QC_RULES_BY_PROFILE[profileId] ?? DEFAULT_QC_RULES;
}

export function detectDisplayAspect(
  extent: { width: number; height: number } | undefined,
  displayAspectRatio?: string,
): DisplayAspect | null {
  const declared = displayAspectRatio?.trim().replace(/\s+/g, " ");
  if (declared === "16 9" || declared === "16:9") return "16:9";
  if (declared === "4 3" || declared === "4:3") return "4:3";
  if (!extent || extent.height === 0) return null;
  const ratio = extent.width / extent.height;
  if (Math.abs(ratio - 16 / 9) < 0.04) return "16:9";
  if (Math.abs(ratio - 4 / 3) < 0.04) return "4:3";
  return null;
}

export function safeAreaInsetsFor(
  rules: QCRuleSet,
  aspect: DisplayAspect | null,
): SafeAreaInsets {
  if (aspect && rules.safeAreaByAspect?.[aspect]) {
    return rules.safeAreaByAspect[aspect]!;
  }
  return {
    titleSafeInsetPercent: rules.titleSafeInsetPercent,
    actionSafeInsetPercent: rules.actionSafeInsetPercent,
  };
}
