import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseTTML, TTMLParseError } from "../src/features/parser/ttml-parser";
import { SAMPLE_TTML } from "../src/features/sample/sample-ttml";
import { parseClockTime, parseOffsetTime } from "../src/utils/timecode";
import { MINIMAL_TTML, parseFixture } from "./helpers";

describe("TTML parser", () => {
  it("parses the bundled sample document", () => {
    const document = parseTTML(SAMPLE_TTML, "sample-scan.ttml");
    assert.equal(document.paragraphs.length, 14);
    assert.equal(document.regions.length, 2);
    assert.equal(document.styles.length, 2);
    assert.equal(document.metadata.language, "en");
    assert.equal(document.metadata.extent?.width, 1920);
    assert.equal(document.paragraphs[0]?.begin.milliseconds, 1000);
    assert.equal(
      document.paragraphs[0]?.runs.map((run) => run.text).join(""),
      "Rain again. Same booth as always.",
    );
  });

  it("preserves mixed spans, line breaks, dur, and frame times", () => {
    const document = parseTTML(`<?xml version="1.0"?>
<tt xml:lang="en" ttp:frameRate="25" tts:extent="1920px 1080px" xmlns:ttp="http://www.w3.org/ns/ttml#parameter" xmlns:tts="http://www.w3.org/ns/ttml#styling">
  <head>
    <styling><style xml:id="basic" tts:color="white"/></styling>
    <layout><region xml:id="bottom" tts:origin="10% 80%" tts:extent="80% 10%"/></layout>
  </head>
  <body>
    <div>
      <p xml:id="p1" begin="00:00:01.000" dur="2.5s" region="bottom">Rain again.<br/>Same booth.</p>
      <p xml:id="p2" begin="00:00:04:00" end="00:00:06:00" region="bottom">Hello <span tts:fontStyle="italic">world</span>!</p>
    </div>
  </body>
</tt>`);

    assert.equal(document.paragraphs[0]?.end.milliseconds, 3500);
    assert.match(document.paragraphs[0]?.runs.map((run) => run.text).join("") ?? "", /Rain again\.\nSame booth\./);
    assert.equal(document.paragraphs[1]?.runs.map((run) => run.text).join(""), "Hello world!");
    assert.equal(document.paragraphs[1]?.begin.milliseconds, 4000);
  });

  it("resolves clock and offset times", () => {
    assert.equal(parseClockTime("00:00:12:12", { frameRate: 25 }), 12480);
    assert.equal(parseOffsetTime("12f", { frameRate: 25 }), 480);
  });

  it("rejects empty, malformed, entity, and oversized input", () => {
    assert.throws(() => parseTTML(""), TTMLParseError);
    assert.throws(() => parseTTML("<not-xml"), /well-formed XML/);
    assert.throws(() => parseTTML("<not-xml"), (error: unknown) => {
      assert.ok(error instanceof TTMLParseError);
      assert.equal(/Opening and ending tag mismatch|char\s+\d|XMLValidator/i.test(error.message), false);
      return true;
    });
    assert.throws(() => parseTTML("<root/>"), /missing a root <tt>/);
    assert.throws(
      () => parseTTML(`<!DOCTYPE tt [<!ENTITY x "boom">]><tt>&x;</tt>`),
      /entity declarations/,
    );
    assert.throws(() => parseTTML("x".repeat(10 * 1024 * 1024 + 1)), /too large/);
    const nested = `${"<div>".repeat(80)}cue${"</div>".repeat(80)}`;
    assert.throws(() => parseTTML(`<tt><body>${nested}</body></tt>`), /nested too deeply/);
  });

  it("parses a document that declares a DTD without expanding entities", () => {
    const xml = `<!DOCTYPE tt SYSTEM "http://www.w3.org/TR/ttaf1/dtd/ttaf1-dfxp.dtd">\n${MINIMAL_TTML}`;
    const document = parseTTML(xml, "dtd.ttml");
    assert.equal(document.paragraphs.length, 2);
    assert.match(document.sourceText ?? "", /<!DOCTYPE\b/);
  });

  it("reads display aspect ratio and media time base", () => {
    const document = parseFixture(MINIMAL_TTML);
    assert.equal(document.metadata.timeBase, "media");
    assert.equal(document.metadata.displayAspectRatio, "16 9");
  });
});
