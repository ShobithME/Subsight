import { QC_RULES_BY_PROFILE, type QCRuleSet } from "@/constants/qc-rules";

/**
 * QC delivery profiles. Each profile keeps the original id and
 * Settings presentation. Netflix, Disney+, and Amazon MGM apply
 * the published timed-text limits named in their descriptions.
 */
export interface QCProfile {
  id: string;
  name: string;
  description: string;
  /** Whether this profile ships with the product or was user-defined. */
  isCustom: boolean;
  rules: QCRuleSet;
}

export const QC_PROFILES: readonly QCProfile[] = [
  {
    id: "default",
    name: "Default",
    description: "Baseline checks with no studio-specific rules applied.",
    isCustom: false,
    rules: QC_RULES_BY_PROFILE.default!,
  },
  {
    id: "netflix",
    name: "Netflix",
    description:
      "Netflix Timed Text Style Guide: TTML/IMSC, 42 chars/line, 2 lines, 20/17 CPS, 833 ms–7 s, 2-frame gap.",
    isCustom: false,
    rules: QC_RULES_BY_PROFILE.netflix!,
  },
  {
    id: "disney",
    name: "Disney+",
    description:
      "Disney+ IMSC 1.1: media timeBase, 16:9 or 4:3 DAR, Noto Sans / proportionalSansSerif, #DCDCDC, 250/200 WPM.",
    isCustom: false,
    rules: QC_RULES_BY_PROFILE.disney!,
  },
  {
    id: "bbc",
    name: "BBC",
    description:
      "BBC house thresholds for SubSight QC.",
    isCustom: false,
    rules: QC_RULES_BY_PROFILE.bbc!,
  },
  {
    id: "amazon",
    name: "Amazon MGM",
    description:
      "Prime Video: DFXP/TTML and SMPTE-TT, no timecode offset, 42 chars/line, 17/13 CPS, 833 ms–7 s, 2-frame gap.",
    isCustom: false,
    rules: QC_RULES_BY_PROFILE.amazon!,
  },
  {
    id: "mgm",
    name: "MGM",
    description:
      "Amazon MGM / Prime Video timed-text rules: DFXP/TTML and SMPTE-TT, no timecode offset, 17/13 CPS.",
    isCustom: false,
    rules: QC_RULES_BY_PROFILE.mgm!,
  },
] as const;

/** Looks up a profile by id, falling back to Default. */
export function profileById(profileId: string): QCProfile {
  return QC_PROFILES.find((profile) => profile.id === profileId) ?? QC_PROFILES[0]!;
}
