import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseTTML } from "../src/features/parser/ttml-parser";
import { SAMPLE_TTML } from "../src/features/sample/sample-ttml";
import { flattenReportIssues, runValidation } from "../src/services/validation-service";
import { rulesForProfile } from "../src/constants/qc-rules";
import { parseFixture } from "./helpers";

describe("studio SOP rules", () => {
  const sample = parseTTML(SAMPLE_TTML, "sample-scan.ttml");

  it("applies published Netflix limits", () => {
    const rules = rulesForProfile("netflix");
    assert.equal(rules.maxCharsPerLine, 42);
    assert.equal(rules.maxLines, 2);
    assert.equal(rules.maxCharsPerSecond, 20);
    assert.equal(rules.childrenCharsPerSecond, 17);
    assert.equal(rules.minDurationMs, 833);
    assert.equal(rules.maxDurationMs, 7000);
    assert.equal(rules.minGapFrames, 2);

    const issues = flattenReportIssues(runValidation(sample, { profileId: "netflix" }));
    assert.ok(issues.some((issue) => issue.errorCode === "TIMING_GAP_CHAIN"));
    assert.equal(issues.some((issue) => issue.errorCode === "METADATA_TTML_IMSC_REQUIRED"), false);
  });

  it("applies published Disney+ IMSC 1.1 limits", () => {
    const rules = rulesForProfile("disney");
    assert.equal(rules.minDurationMs, 1000);
    assert.equal(rules.maxDurationMs, 7000);
    assert.equal(rules.minGapFrames, 4);
    assert.equal(rules.maxWordsPerMinute, 250);
    assert.equal(rules.childrenWordsPerMinute, 200);
    assert.equal(rules.defaultTextColor, "#DCDCDC");
    assert.equal(rules.requireImsc11, true);
    assert.equal(rules.requiredTimeBase, "media");

    const issues = flattenReportIssues(runValidation(sample, { profileId: "disney" }));
    assert.ok(issues.some((issue) => issue.errorCode === "METADATA_IMSC11_REQUIRED"));
    assert.ok(issues.some((issue) => issue.errorCode === "STYLE_FONT_NOT_ALLOWED"));
    assert.ok(issues.some((issue) => issue.errorCode === "STYLE_COLOR_NOT_DEFAULT"));
    assert.ok(issues.some((issue) => issue.errorCode === "METADATA_DAR_MISSING"));
  });

  it("applies published Amazon MGM / Prime Video limits", () => {
    const rules = rulesForProfile("amazon");
    assert.equal(rules.maxCharsPerSecond, 17);
    assert.equal(rules.childrenCharsPerSecond, 13);
    assert.equal(rules.lastResortCharsPerSecond, 22);
    assert.equal(rules.minDurationMs, 833);
    assert.equal(rules.maxDurationMs, 7000);
    assert.equal(rules.minGapFrames, 2);
    assert.equal(rules.forbidTimecodeOffset, true);
    assert.deepEqual(rulesForProfile("mgm"), rules);

    const issues = flattenReportIssues(runValidation(sample, { profileId: "amazon" }));
    assert.equal(issues.some((issue) => issue.errorCode === "METADATA_PRIME_FORMAT_REQUIRED"), false);
    assert.equal(issues.some((issue) => issue.errorCode === "METADATA_TIMECODE_OFFSET"), false);
    assert.ok(issues.some((issue) => issue.errorCode === "TIMING_READING_SPEED" || issue.errorCode === "TIMING_READING_SPEED_CHILDREN"));
  });

  it("flags Prime Video timecode offsets and Disney safe-area by aspect", () => {
    const offsetDoc = parseFixture(`<?xml version="1.0"?>
<tt xml:lang="en" ttp:frameRate="24" ttp:timeBase="smpte" xmlns="http://www.w3.org/ns/ttml" xmlns:ttp="http://www.w3.org/ns/ttml#parameter">
  <body><div>
    <p xml:id="p1" begin="01:00:00:00" end="01:00:02:00">Offset cue</p>
  </div></body>
</tt>`);
    const amazonIssues = flattenReportIssues(runValidation(offsetDoc, { profileId: "amazon" }));
    assert.ok(amazonIssues.some((issue) => issue.errorCode === "METADATA_TIMECODE_OFFSET"));

    const fourThree = parseFixture(`<?xml version="1.0"?>
<tt xml:lang="en" ttp:frameRate="24" ttp:timeBase="media" ttp:displayAspectRatio="4 3" ttp:profile="http://www.w3.org/ns/ttml/profile/imsc1.1/text" tts:extent="1440px 1080px" xmlns="http://www.w3.org/ns/ttml" xmlns:ttp="http://www.w3.org/ns/ttml#parameter" xmlns:tts="http://www.w3.org/ns/ttml#styling">
  <head>
    <styling><style xml:id="basic" tts:color="#DCDCDC" tts:fontFamily="Noto Sans"/></styling>
    <layout><region xml:id="bottom" tts:origin="2% 80%" tts:extent="96% 12%"/></layout>
  </head>
  <body><div>
    <p xml:id="p1" begin="00:00:01.000" end="00:00:03.000" region="bottom" style="basic">Hello</p>
  </div></body>
</tt>`);
    const disneyIssues = flattenReportIssues(runValidation(fourThree, { profileId: "disney" }));
    assert.ok(disneyIssues.some((issue) => issue.errorCode.startsWith("SAFESPACE_")));
  });
});
