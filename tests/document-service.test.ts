import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ingestSubtitleFile } from "../src/services/document-service";
import { decodeSubtitleBytes } from "../src/utils/subtitle-encoding";
import { MINIMAL_TTML } from "./helpers";

function utf16Bytes(text: string, littleEndian: boolean): Uint8Array {
  const body = Buffer.from(text, "utf16le");
  if (!littleEndian) {
    for (let index = 0; index < body.length; index += 2) {
      const first = body[index]!;
      body[index] = body[index + 1]!;
      body[index + 1] = first;
    }
  }
  const bom = littleEndian ? [0xff, 0xfe] : [0xfe, 0xff];
  return new Uint8Array([...bom, ...body]);
}

describe("document ingest", () => {
  it("parses a local TTML file", async () => {
    const file = new File([MINIMAL_TTML], "ok.ttml", { type: "application/xml" });
    const result = await ingestSubtitleFile(file);
    assert.equal(result.ok, true);
    if (result.ok) assert.equal(result.document.paragraphs.length, 2);
  });

  it("rejects unsupported, empty, corrupt, and oversized files", async () => {
    const unsupported = await ingestSubtitleFile(new File(["x"], "notes.txt"));
    assert.equal(unsupported.ok, false);

    const empty = await ingestSubtitleFile(new File([], "empty.ttml"));
    assert.equal(empty.ok, false);

    const corrupt = await ingestSubtitleFile(new File(["<tt><body>"], "bad.ttml"));
    assert.equal(corrupt.ok, false);
    if (!corrupt.ok) assert.ok(corrupt.error.length > 0);

    const huge = new File([new Uint8Array(10 * 1024 * 1024 + 8)], "huge.ttml");
    const oversized = await ingestSubtitleFile(huge);
    assert.equal(oversized.ok, false);
    if (!oversized.ok) assert.match(oversized.error, /10 MB/);
  });

  it("decodes UTF-16 LE and BE subtitle files with a BOM", async () => {
    assert.equal(decodeSubtitleBytes(utf16Bytes(MINIMAL_TTML, true)), MINIMAL_TTML);
    assert.equal(decodeSubtitleBytes(utf16Bytes(MINIMAL_TTML, false)), MINIMAL_TTML);

    const le = await ingestSubtitleFile(new File([Buffer.from(utf16Bytes(MINIMAL_TTML, true))], "le.ttml"));
    assert.equal(le.ok, true);
    if (le.ok) assert.equal(le.document.paragraphs.length, 2);

    const be = await ingestSubtitleFile(new File([Buffer.from(utf16Bytes(MINIMAL_TTML, false))], "be.ttml"));
    assert.equal(be.ok, true);
    if (be.ok) assert.equal(be.document.paragraphs[0]?.id, "p1");
  });

  it("rejects UTF-32 subtitle files with a clear message", async () => {
    const utf32 = new File([new Uint8Array([0xff, 0xfe, 0x00, 0x00, 0x3c, 0x00, 0x00, 0x00])], "wide.ttml");
    const result = await ingestSubtitleFile(utf32);
    assert.equal(result.ok, false);
    if (!result.ok) assert.match(result.error, /UTF-32/);
  });
});
