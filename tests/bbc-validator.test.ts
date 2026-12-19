import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseTTML } from "../src/features/parser/ttml-parser";
import { SAMPLE_TTML } from "../src/features/sample/sample-ttml";
import { runBbcValidator } from "../src/validators/bbc/run";
import { BBC_GOOD_TTML, parseFixture } from "./helpers";

describe("BBC ttml-validator port", () => {
  it("fails the bundled sample and passes a compliant BBC fixture", () => {
    const sample = parseTTML(SAMPLE_TTML, "sample-scan.ttml", new TextEncoder().encode(SAMPLE_TTML));
    const sampleReport = runBbcValidator(sample, { flavour: "bbc" });
    assert.ok(sampleReport.summary.fail > 0);
    assert.ok(sampleReport.findings.some((finding) => finding.code === "bbc_text_span_constraint"));

    const good = parseFixture(BBC_GOOD_TTML, "bbc-good.ttml");
    const goodReport = runBbcValidator(good, { flavour: "bbc" });
    assert.equal(
      goodReport.summary.fail,
      0,
      goodReport.findings.filter((finding) => finding.status === "fail").map((finding) => finding.message).join("; "),
    );
  });

  it("fails UTF-8 BOM, null bytes, and invalid encoding", () => {
    const bomBytes = new Uint8Array([0xef, 0xbb, 0xbf, ...new TextEncoder().encode(SAMPLE_TTML)]);
    const bomDoc = parseTTML(SAMPLE_TTML, "bom.ttml", bomBytes);
    const bomReport = runBbcValidator(bomDoc, { flavour: "bbc", sourceBytes: bomBytes });
    assert.ok(bomReport.findings.some((finding) => finding.code === "preParse_byteOrderMark" && finding.status === "fail"));

    const withNull = new TextEncoder().encode(SAMPLE_TTML);
    const nullBytes = new Uint8Array(withNull.length + 1);
    nullBytes.set(withNull);
    nullBytes[10] = 0;
    const nullDoc = parseTTML(SAMPLE_TTML, "null.ttml", nullBytes);
    const nullReport = runBbcValidator(nullDoc, { flavour: "bbc", sourceBytes: nullBytes });
    assert.ok(nullReport.findings.some((finding) => finding.code === "preParse_nullBytes" && finding.status === "fail"));

    const invalidUtf8 = new Uint8Array([...new TextEncoder().encode(SAMPLE_TTML), 0xff, 0xfe]);
    const encodingDoc = parseTTML(SAMPLE_TTML, "encoding.ttml", invalidUtf8);
    const encodingReport = runBbcValidator(encodingDoc, { flavour: "bbc", sourceBytes: invalidUtf8 });
    assert.ok(encodingReport.findings.some((finding) => finding.code === "preParse_encoding" && finding.status === "fail"));
  });

  it("flags a DTD that ingest now allows through to the BBC rule", () => {
    const xml = `<!DOCTYPE tt SYSTEM "http://www.w3.org/TR/ttaf1/dtd/ttaf1-dfxp.dtd">\n${BBC_GOOD_TTML}`;
    const document = parseTTML(xml, "dtd.ttml", new TextEncoder().encode(xml));
    const report = runBbcValidator(document, { flavour: "bbc" });
    assert.ok(report.findings.some((finding) => finding.code === "xml_dtd" && finding.status === "fail"));
  });

  it("runs EBU-TT-D / BBC layers and DAPT checks", () => {
    const good = parseFixture(BBC_GOOD_TTML, "bbc-good.ttml");
    const bbcReport = runBbcValidator(good, { flavour: "bbc" });
    assert.ok(bbcReport.verdicts.some((verdict) => verdict.layer === "ebuttd" || verdict.layer === "bbc"));

    const daptXml = `<?xml version="1.0" encoding="UTF-8"?>
<tt xmlns="http://www.w3.org/ns/ttml" xmlns:ttp="http://www.w3.org/ns/ttml#parameter" xmlns:ttm="http://www.w3.org/ns/ttml#metadata" xml:lang="en" ttp:timeBase="media" ttp:contentProfiles="http://www.w3.org/ns/ttml/profile/dapt1.0/content">
  <head><metadata><ttm:copyright>Demo</ttm:copyright></metadata></head>
  <body><div>
    <p xml:id="p1" begin="00:00:01.000" end="00:00:03.000">Hello</p>
  </div></body>
</tt>`;
    const daptDoc = parseFixture(daptXml, "dapt.ttml");
    const daptReport = runBbcValidator(daptDoc, { flavour: "auto" });
    assert.equal(daptReport.flavour, "dapt");
    assert.ok(daptReport.verdicts.some((verdict) => verdict.layer === "dapt" || verdict.layer === "xml"));
  });
});
