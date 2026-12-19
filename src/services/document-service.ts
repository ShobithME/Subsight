import type { SubtitleDocument } from "@/types/subtitle";
import { parseTTML, TTMLParseError } from "@/features/parser";
import { MAX_SUBTITLE_FILE_BYTES } from "@/constants/limits";
import { decodeSubtitleBytes, SubtitleDecodeError } from "@/utils/subtitle-encoding";

export type DocumentIngestResult =
  | { ok: true; document: SubtitleDocument }
  | { ok: false; error: string };

/**
 * Reads an uploaded file's bytes and parses it into a
 * {@link SubtitleDocument}. Isolated in `services/` (rather than
 * called directly from the upload UI) so the UI never needs to
 * know which parser handles which file extension — that dispatch
 * lives here as the format list grows beyond TTML.
 *
 * Files are read with the browser File API only. Nothing is sent
 * over the network.
 */
export async function ingestSubtitleFile(
  file: File,
): Promise<DocumentIngestResult> {
  const extension = file.name.split(".").pop()?.toLowerCase();

  if (extension !== "ttml" && extension !== "xml") {
    return {
      ok: false,
      error: `Unsupported file type ".${extension ?? "unknown"}". SubSight currently supports TTML (.ttml/.xml) only.`,
    };
  }

  if (file.size === 0) {
    return { ok: false, error: "The selected file is empty." };
  }

  if (file.size > MAX_SUBTITLE_FILE_BYTES) {
    return {
      ok: false,
      error: `The selected file is ${(file.size / (1024 * 1024)).toFixed(1)} MB. SubSight accepts TTML files up to 10 MB.`,
    };
  }

  try {
    const buffer = await file.arrayBuffer();
    const sourceBytes = new Uint8Array(buffer);
    const text = decodeSubtitleBytes(sourceBytes);
    const document = parseTTML(text, file.name, sourceBytes);
    return { ok: true, document };
  } catch (error) {
    if (error instanceof TTMLParseError || error instanceof SubtitleDecodeError) {
      return { ok: false, error: error.message };
    }
    return { ok: false, error: "An unexpected error occurred while parsing the file." };
  }
}
