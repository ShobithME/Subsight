import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { SAMPLE_TTML } from "../src/features/sample/sample-ttml";
import { parseTTML } from "../src/features/parser/ttml-parser";
import { flattenReportIssues, runValidation } from "../src/services/validation-service";
import { XMLValidator } from "../src/validators/xml-validator";
import { TimingValidator } from "../src/validators/timing-validator";
import { StyleValidator } from "../src/validators/style-validator";
import { MetadataValidator } from "../src/validators/metadata-validator";
import { RegionValidator } from "../src/validators/region-validator";
import { SafeSpaceValidator } from "../src/validators/safe-space-validator";
import { rulesForProfile } from "../src/constants/qc-rules";
import { MINIMAL_TTML, parseFixture } from "./helpers";

const context = { profileId: "default", rules: rulesForProfile("default") };

describe("core validators", () => {
  it("runs all six validators against the sample", () => {
    const sample = parseTTML(SAMPLE_TTML, "sample-scan.ttml");
    const report = runValidation(sample, { profileId: "default" });
    assert.equal(report.results.length, 6);
    const issues = flattenReportIssues(report);
    assert.ok(issues.length > 0);
    assert.ok(issues.some((issue) => issue.errorCode.startsWith("SAFESPACE_")));
    assert.ok(issues.some((issue) => issue.errorCode === "STYLE_LINE_TOO_LONG"));
  });

  it("XMLValidator flags missing cue ids and empty cues", () => {
    const document = parseFixture(`<?xml version="1.0"?>
<tt xml:lang="en" xmlns="http://www.w3.org/ns/ttml">
  <body><div>
    <p begin="00:00:01.000" end="00:00:02.000">No id</p>
    <p xml:id="empty" begin="00:00:03.000" end="00:00:04.000"></p>
  </div></body>
</tt>`);
    const issues = new XMLValidator().validate(document, context).issues;
    assert.ok(issues.some((issue) => issue.errorCode === "XML_MISSING_CUE_ID"));
    assert.ok(issues.some((issue) => issue.errorCode === "XML_EMPTY_CUE"));
  });

  it("TimingValidator flags overlaps, short cues, and reading speed", () => {
    const document = parseFixture(`<?xml version="1.0"?>
<tt xml:lang="en" ttp:frameRate="24" xmlns="http://www.w3.org/ns/ttml" xmlns:ttp="http://www.w3.org/ns/ttml#parameter">
  <body><div>
    <p xml:id="short" begin="00:00:01.000" end="00:00:01.200">Hi</p>
    <p xml:id="fast" begin="00:00:01.100" end="00:00:01.400">This cue is far too fast to read comfortably.</p>
  </div></body>
</tt>`);
    const issues = new TimingValidator().validate(document, context).issues;
    assert.ok(issues.some((issue) => issue.errorCode === "TIMING_TOO_SHORT"));
    assert.ok(issues.some((issue) => issue.errorCode === "TIMING_OVERLAP"));
    assert.ok(issues.some((issue) => issue.errorCode === "TIMING_READING_SPEED"));
  });

  it("StyleValidator flags long lines and unresolved style refs", () => {
    const document = parseFixture(`<?xml version="1.0"?>
<tt xml:lang="en" xmlns="http://www.w3.org/ns/ttml">
  <body><div>
    <p xml:id="p1" begin="00:00:01.000" end="00:00:04.000" style="missing">This line is deliberately far longer than forty-two characters.</p>
  </div></body>
</tt>`);
    const issues = new StyleValidator().validate(document, context).issues;
    assert.ok(issues.some((issue) => issue.errorCode === "STYLE_LINE_TOO_LONG"));
    assert.ok(issues.some((issue) => issue.errorCode === "STYLE_UNRESOLVED_REF"));
  });

  it("MetadataValidator flags missing language and frame rate", () => {
    const document = parseFixture(`<?xml version="1.0"?>
<tt xmlns="http://www.w3.org/ns/ttml">
  <body><div>
    <p xml:id="p1" begin="00:00:01.000" end="00:00:03.000">Hello</p>
  </div></body>
</tt>`);
    const issues = new MetadataValidator().validate(document, context).issues;
    assert.ok(issues.some((issue) => issue.errorCode === "METADATA_MISSING_LANGUAGE"));
    assert.ok(issues.some((issue) => issue.errorCode === "METADATA_MISSING_FRAME_RATE"));
  });

  it("RegionValidator flags unresolved region references", () => {
    const document = parseFixture(`<?xml version="1.0"?>
<tt xml:lang="en" xmlns="http://www.w3.org/ns/ttml">
  <body><div>
    <p xml:id="p1" begin="00:00:01.000" end="00:00:03.000" region="nowhere">Hello</p>
  </div></body>
</tt>`);
    const issues = new RegionValidator().validate(document, context).issues;
    assert.ok(issues.some((issue) => issue.errorCode.startsWith("REGION_")));
  });

  it("SafeSpaceValidator flags cues outside title-safe", () => {
    const sample = parseTTML(SAMPLE_TTML, "sample-scan.ttml");
    const issues = new SafeSpaceValidator().validate(sample, context).issues;
    assert.ok(issues.some((issue) => issue.errorCode === "SAFESPACE_OUTSIDE_TITLE_SAFE"));
  });

  it("accepts a minimal well-formed document with no XML errors", () => {
    const document = parseFixture(MINIMAL_TTML);
    const issues = new XMLValidator().validate(document, context).issues;
    assert.equal(issues.filter((issue) => issue.severity === "error").length, 0);
  });
});
