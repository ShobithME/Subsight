const UTF8_BOM = [0xef, 0xbb, 0xbf] as const;
const UTF16_BE_BOM = [0xfe, 0xff] as const;
const UTF16_LE_BOM = [0xff, 0xfe] as const;
const UTF32_BE_BOM = [0x00, 0x00, 0xfe, 0xff] as const;
const UTF32_LE_BOM = [0xff, 0xfe, 0x00, 0x00] as const;

export class SubtitleDecodeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SubtitleDecodeError";
  }
}

function startsWith(bytes: Uint8Array, prefix: readonly number[]): boolean {
  if (bytes.length < prefix.length) return false;
  return prefix.every((value, index) => bytes[index] === value);
}

function decodeWith(label: string, bytes: Uint8Array): string {
  try {
    return new TextDecoder(label, { fatal: false }).decode(bytes);
  } catch {
    throw new SubtitleDecodeError(`This file could not be decoded as ${label.toUpperCase()}.`);
  }
}

/**
 * Decodes subtitle bytes to a Unicode string before XML parsing.
 * UTF-16 LE/BE files with a BOM are accepted. UTF-32 is rejected
 * with a clear message. UTF-8, with or without a BOM, stays the default.
 */
export function decodeSubtitleBytes(bytes: Uint8Array): string {
  if (startsWith(bytes, UTF32_BE_BOM) || startsWith(bytes, UTF32_LE_BOM)) {
    throw new SubtitleDecodeError(
      "UTF-32 subtitle files are not supported. Save the file as UTF-8, or as UTF-16 with a BOM.",
    );
  }

  if (startsWith(bytes, UTF16_BE_BOM)) {
    return decodeWith("utf-16be", bytes.subarray(2)).replace(/^\uFEFF/, "");
  }

  if (startsWith(bytes, UTF16_LE_BOM)) {
    return decodeWith("utf-16le", bytes.subarray(2)).replace(/^\uFEFF/, "");
  }

  const text = decodeWith("utf-8", startsWith(bytes, UTF8_BOM) ? bytes.subarray(3) : bytes);
  return text.replace(/^\uFEFF/, "");
}
