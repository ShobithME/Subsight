import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseTTML } from "../src/features/parser/ttml-parser";
import { runValidation } from "../src/services/validation-service";
import { runBbcValidator } from "../src/validators/bbc/run";
import { buildLargeTtml } from "./helpers";

describe("large document performance", () => {
  it("parses and validates 2,000 cues without throwing", () => {
    const xml = buildLargeTtml(2000);
    const started = performance.now();
    const document = parseTTML(xml, "large.ttml", new TextEncoder().encode(xml));
    assert.equal(document.paragraphs.length, 2000);
    const report = runValidation(document, { profileId: "default" });
    assert.equal(report.results.length, 6);
    const bbc = runBbcValidator(document, { flavour: "bbc" });
    assert.ok(bbc.summary.fail + bbc.summary.warn + bbc.summary.pass > 0);
    const elapsed = performance.now() - started;
    assert.ok(elapsed < 15000, `large document QC took ${elapsed.toFixed(0)}ms`);
  });

  it("rejects pathological XML attribute whitespace without hanging", () => {
    const xml = `<tt xml:lang="en"${" ".repeat(80_000)}= "x"><body><div><p begin="1s" end="2s">Hi</p></div></body></tt>`;
    const started = performance.now();
    assert.throws(() => parseTTML(xml));
    const elapsed = performance.now() - started;
    assert.ok(elapsed < 2000, `pathological XML validation took ${elapsed.toFixed(0)}ms`);
  });
});
