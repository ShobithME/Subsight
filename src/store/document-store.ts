import { create } from "zustand";
import type { SubtitleDocument } from "@/types/subtitle";
import type { ValidationReport } from "@/types/validation";
import { ingestSubtitleFile } from "@/services/document-service";
import { parseTTML, TTMLParseError } from "@/features/parser";
import { runValidation } from "@/services/validation-service";
import { SAMPLE_TTML } from "@/features/sample/sample-ttml";
import { QC_PROFILES } from "@/constants/profiles";
import { VALIDATOR_REGISTRY } from "@/validators/registry";
import { runBbcValidator } from "@/validators/bbc/run";
import type { BbcFlavour, BbcValidationReport } from "@/validators/bbc/types";
import type { ManualReviewMap, ManualReviewStatus } from "@/types/manual-review";

function defaultEnabledValidators(): Record<string, boolean> {
  return Object.fromEntries(VALIDATOR_REGISTRY.map((validator) => [validator.name, true]));
}

interface DocumentStoreState {
  document: SubtitleDocument | null;
  validationReport: ValidationReport | null;
  bbcReport: BbcValidationReport | null;
  bbcFlavour: BbcFlavour | "auto";
  activeProfileId: string;
  /** Last studio-dropdown choice. `bbc-validator` is separate from the BBC SOP profile. */
  studioSelection: string;
  enabledValidators: Record<string, boolean>;
  manualReviews: ManualReviewMap;
  uploadedAt: string | null;
  isLoading: boolean;
  isValidating: boolean;
  error: string | null;

  loadFile: (file: File) => Promise<void>;
  loadSample: () => void;
  runValidation: () => void;
  runBbcValidation: (flavour?: BbcFlavour | "auto") => void;
  setActiveProfile: (profileId: string) => void;
  setStudioSelection: (selection: string) => void;
  setBbcFlavour: (flavour: BbcFlavour | "auto") => void;
  setValidatorEnabled: (validatorName: string, enabled: boolean) => void;
  setManualReview: (issueId: string, status: ManualReviewStatus, note?: string) => void;
  reset: () => void;
}

/**
 * The single source of truth for "the document currently being QC'd".
 *
 * Every page in the console reads from this store instead of owning
 * its own copy of upload/parse/validate state — uploading one file
 * on any page populates Overview, Validation, Safe Space, Explorer,
 * and Reports simultaneously.
 *
 * Validator enable/disable lives here because the next validation
 * run has to know which plugins to skip. The store remains
 * in-memory only and resets on reload.
 */
export const useDocumentStore = create<DocumentStoreState>((set, get) => ({
  document: null,
  validationReport: null,
  bbcReport: null,
  bbcFlavour: "auto",
  activeProfileId: QC_PROFILES[0]!.id,
  studioSelection: QC_PROFILES[0]!.id,
  enabledValidators: defaultEnabledValidators(),
  manualReviews: {},
  uploadedAt: null,
  isLoading: false,
  isValidating: false,
  error: null,

  loadFile: async (file: File) => {
    set({ isLoading: true, error: null });
    const result = await ingestSubtitleFile(file);

    if (result.ok) {
      set({
        document: result.document,
        validationReport: null,
        manualReviews: {},
        uploadedAt: new Date().toISOString(),
        isLoading: false,
        error: null,
      });
      get().runValidation();
      get().runBbcValidation();
    } else {
      set({ isLoading: false, error: result.error });
    }
  },

  loadSample: () => {
    try {
      const document = parseTTML(
        SAMPLE_TTML,
        "sample-scan.ttml",
        new TextEncoder().encode(SAMPLE_TTML),
      );
      set({
        document,
        validationReport: null,
        manualReviews: {},
        uploadedAt: new Date().toISOString(),
        isLoading: false,
        error: null,
      });
      get().runValidation();
      get().runBbcValidation();
    } catch (error) {
      const message =
        error instanceof TTMLParseError
          ? error.message
          : "The bundled sample document could not be parsed.";
      set({ isLoading: false, error: message });
    }
  },

  runValidation: () => {
    const { document, activeProfileId, enabledValidators } = get();
    if (!document) return;

    set({ isValidating: true, error: null });
    try {
      const report = runValidation(document, { profileId: activeProfileId, enabledValidators });
      set({ validationReport: report, isValidating: false });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Validation could not finish for this document.";
      set({ isValidating: false, error: message });
    }
  },

  runBbcValidation: (flavour) => {
    const { document, bbcFlavour } = get();
    if (!document) return;
    const nextFlavour = flavour ?? bbcFlavour;
    try {
      const bbcReport = runBbcValidator(document, {
        flavour: nextFlavour,
        sourceBytes: document.sourceBytes,
      });
      set({ bbcReport, bbcFlavour: nextFlavour });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "BBC validation could not finish for this document.";
      set({ error: message });
    }
  },

  setBbcFlavour: (flavour) => {
    set({ bbcFlavour: flavour });
    if (get().document) get().runBbcValidation(flavour);
  },

  setActiveProfile: (profileId: string) => {
    set({ activeProfileId: profileId, studioSelection: profileId });
    if (get().document) get().runValidation();
  },

  setStudioSelection: (selection: string) => {
    if (selection === "bbc-validator") {
      set({ studioSelection: "bbc-validator" });
      return;
    }
    get().setActiveProfile(selection);
  },

  setManualReview: (issueId, status, note) => {
    set((state) => ({
      manualReviews: {
        ...state.manualReviews,
        [issueId]: {
          status,
          note: note ?? state.manualReviews[issueId]?.note ?? "",
        },
      },
    }));
  },

  setValidatorEnabled: (validatorName: string, enabled: boolean) => {
    set((state) => ({
      enabledValidators: { ...state.enabledValidators, [validatorName]: enabled },
    }));
    if (get().document) get().runValidation();
  },

  reset: () =>
    set({
      document: null,
      validationReport: null,
      bbcReport: null,
      studioSelection: QC_PROFILES[0]!.id,
      manualReviews: {},
      uploadedAt: null,
      isLoading: false,
      isValidating: false,
      error: null,
    }),
}));
