import { parseTTML } from "../src/features/parser/ttml-parser";
import { SAMPLE_TTML } from "../src/features/sample/sample-ttml";
import {
  runValidation,
  flattenReportIssues,
  computeQCScore,
} from "../src/services/validation-service";
import { parseClockTime, parseOffsetTime } from "../src/utils/timecode";
import { buildReportCsv, buildReportHtml, buildReportJson } from "../src/services/report-export";
import { runBbcValidator } from "../src/validators/bbc/run";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

const sample = parseTTML(SAMPLE_TTML, "sample-scan.ttml");
assert(sample.paragraphs.length === 14, `expected 14 cues, got ${sample.paragraphs.length}`);
assert(sample.regions.length === 2, "expected 2 regions");
assert(sample.styles.length === 2, "expected 2 styles");
assert(sample.metadata.language === "en", "expected xml:lang en");
assert(sample.metadata.extent?.width === 1920, "expected 1920 extent");
assert(sample.paragraphs[0]?.begin.milliseconds === 1000, "p1 begin");
assert(
  sample.paragraphs[0]?.runs.map((r) => r.text).join("") === "Rain again. Same booth as always.",
  "p1 text",
);

const mixed = parseTTML(`<?xml version="1.0"?>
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

assert(mixed.paragraphs[0]?.end.milliseconds === 3500, `dur end ${mixed.paragraphs[0]?.end.milliseconds}`);
assert(
  mixed.paragraphs[0]?.runs.map((r) => r.text).join("").includes("Rain again.\nSame booth."),
  `br text: ${mixed.paragraphs[0]?.runs.map((r) => r.text).join("")}`,
);
assert(
  mixed.paragraphs[1]?.runs.map((r) => r.text).join("") === "Hello world!",
  `mixed text: ${mixed.paragraphs[1]?.runs.map((r) => r.text).join("")}`,
);
assert(mixed.paragraphs[1]?.begin.milliseconds === 4000, `frame begin ${mixed.paragraphs[1]?.begin.milliseconds}`);

assert(parseClockTime("00:00:12:12", { frameRate: 25 }) === 12480, "clock frames");
assert(parseOffsetTime("12f", { frameRate: 25 }) === 480, "offset frames");

const report = runValidation(sample, { profileId: "default" });
const issues = flattenReportIssues(report);
assert(report.results.length === 6, "six validators");
assert(issues.length > 0, "sample should produce real findings");
assert(
  issues.some((issue) => issue.errorCode.startsWith("SAFESPACE_")),
  "sample regions should trip safe-space",
);
const score = computeQCScore(report);
assert(score < 100, `score should drop, got ${score}`);

const bbc = runValidation(sample, { profileId: "bbc" });
assert(bbc.results.length === 6, "bbc still runs all validators");

const netflix = flattenReportIssues(runValidation(sample, { profileId: "netflix" }));
assert(
  netflix.some((issue) => issue.errorCode === "TIMING_GAP_CHAIN"),
  "Netflix should flag short chain gaps under half a second",
);
assert(
  netflix.some((issue) => issue.errorCode === "METADATA_TTML_IMSC_REQUIRED") === false,
  "sample is TTML",
);

const disney = flattenReportIssues(runValidation(sample, { profileId: "disney" }));
assert(
  disney.some((issue) => issue.errorCode === "METADATA_IMSC11_REQUIRED"),
  "sample is not IMSC 1.1",
);
assert(
  disney.some((issue) => issue.errorCode === "STYLE_FONT_NOT_ALLOWED"),
  "sample sansSerif is not a Disney+ font",
);
assert(
  disney.some((issue) => issue.errorCode === "STYLE_COLOR_NOT_DEFAULT"),
  "sample white is not Disney+ #DCDCDC",
);
assert(
  disney.some((issue) => issue.errorCode === "METADATA_DAR_MISSING"),
  "sample has no displayAspectRatio",
);

const amazon = flattenReportIssues(runValidation(sample, { profileId: "amazon" }));
assert(
  amazon.some((issue) => issue.errorCode === "METADATA_PRIME_FORMAT_REQUIRED") === false,
  "sample is TTML for Prime Video",
);
assert(
  amazon.some((issue) => issue.errorCode === "METADATA_TIMECODE_OFFSET") === false,
  "sample starts at 00:00 without an offset",
);

const disabled = runValidation(sample, {
  profileId: "default",
  enabledValidators: {
    XMLValidator: true,
    TimingValidator: false,
    StyleValidator: false,
    MetadataValidator: false,
    RegionValidator: false,
    SafeSpaceValidator: false,
  },
});
assert(
  disabled.results.length === 1 && disabled.results[0]?.validatorName === "XMLValidator",
  "toggle skips validators",
);

const bbcSample = runBbcValidator(sample, { flavour: "bbc" });
assert(bbcSample.summary.fail > 0, "sample should fail BBC TTML checks");
assert(
  bbcSample.findings.some((finding) => finding.code === "bbc_text_span_constraint"),
  "sample text is not wrapped in spans",
);
assert(
  bbcSample.findings.some((finding) => finding.code === "preParse_byteOrderMark" && finding.status === "pass"),
  "sample has no BOM",
);

const bbcGoodXml = `<?xml version="1.0" encoding="UTF-8"?>
<tt xmlns="http://www.w3.org/ns/ttml" xmlns:ttp="http://www.w3.org/ns/ttml#parameter" xmlns:tts="http://www.w3.org/ns/ttml#styling" xmlns:ttm="http://www.w3.org/ns/ttml#metadata" xmlns:ebutts="urn:ebu:tt:style" xmlns:itts="http://www.w3.org/ns/ttml/profile/imsc1#styling" xmlns:ittp="http://www.w3.org/ns/ttml/profile/imsc1#parameter" xml:lang="en" ttp:timeBase="media" ttp:cellResolution="32 15" ittp:activeArea="0% 0% 100% 100%">
  <head>
    <metadata><ttm:copyright>Demo</ttm:copyright></metadata>
    <styling>
      <style xml:id="pStyle" tts:fontFamily="ReithSans, Arial, Roboto, proportionalSansSerif, default" tts:fontSize="100%" tts:lineHeight="120%" ebutts:linePadding="0.5c" itts:fillLineGap="true"/>
      <style xml:id="sStyle" tts:color="#ffffffff" tts:backgroundColor="#000000ff"/>
    </styling>
    <layout>
      <region xml:id="r1" tts:origin="10% 80%" tts:extent="80% 15%" tts:displayAlign="after" tts:overflow="visible" tts:backgroundColor="#00000000"/>
    </layout>
  </head>
  <body>
    <div>
      <p xml:id="p1" begin="00:00:01.000" end="00:00:03.000" region="r1" style="pStyle"><span style="sStyle">Hello world.</span></p>
      <p xml:id="p2" begin="00:00:05.000" end="00:00:07.000" region="r1" style="pStyle"><span style="sStyle">Second cue.</span></p>
    </div>
  </body>
</tt>`;
const bbcGood = parseTTML(bbcGoodXml, "bbc-good.ttml", new TextEncoder().encode(bbcGoodXml));
const bbcGoodReport = runBbcValidator(bbcGood, { flavour: "bbc" });
assert(bbcGoodReport.summary.fail === 0, `compliant BBC fixture failed: ${bbcGoodReport.findings.filter((f) => f.status === "fail").map((f) => f.message).join("; ")}`);
assert(bbcGoodReport.verdicts.every((verdict) => verdict.status === "pass"), "compliant BBC fixture verdicts");

const bomBytes = new Uint8Array([0xef, 0xbb, 0xbf, ...new TextEncoder().encode(SAMPLE_TTML)]);
const bomDoc = parseTTML(SAMPLE_TTML, "bom.ttml", bomBytes);
const bomReport = runBbcValidator(bomDoc, { flavour: "bbc", sourceBytes: bomBytes });
assert(
  bomReport.findings.some((finding) => finding.code === "preParse_byteOrderMark" && finding.status === "fail"),
  "BOM should fail pre-parse",
);

const simplePayload = { document: sample, report, profileId: "default", bbcReport: bbcSample, mode: "simple" as const };
const technicalPayload = { ...simplePayload, mode: "technical" as const };
const json = buildReportJson(technicalPayload);
assert(json.includes('"score"'), "json export");
assert(json.includes('"cues"'), "json includes cue inventory");
assert(!json.includes("bbcValidator"), "default json omits BBC validator report");
assert(!json.includes("BBC"), "default json omits BBC mentions");
const simpleHtml = buildReportHtml(simplePayload);
assert(simpleHtml.includes("Simple summary"), "simple html summary");
assert(!simpleHtml.includes("BBC"), "default simple html omits BBC mentions");
assert(!simpleHtml.includes("<script"), "simple html report has no script tags");
const html = buildReportHtml(technicalPayload);
assert(html.includes("Validator checklist"), "html checklist");
assert(html.includes("Cue inventory"), "html cue inventory");
assert(html.includes("SAFESPACE_OUTSIDE_TITLE_SAFE"), "html findings");
assert(!html.includes("BBC TTML Validator"), "default html omits BBC section");
assert(!html.includes("<script"), "html report has no script tags");
const csv = buildReportCsv(technicalPayload);
assert(csv.startsWith("severity,errorCode"), "csv header");
assert(!csv.includes("BbcTtmlValidator"), "default csv omits BBC findings");
const simpleCsv = buildReportCsv(simplePayload);
assert(simpleCsv.startsWith("Status,Cue number"), "simple csv header");
const bbcPayload = { ...technicalPayload, scope: "bbc-validator" as const };
assert(buildReportJson(bbcPayload).includes("bbcValidator"), "bbc scope json includes BBC validator report");
assert(buildReportHtml(bbcPayload).includes("BBC TTML Validator"), "bbc scope html includes BBC section");
assert(buildReportCsv(bbcPayload).includes("BbcTtmlValidator"), "bbc scope csv includes BBC findings");

console.log("sample issues", issues.length, "score", score);
console.log(issues.map((issue) => `${issue.severity} ${issue.errorCode} ${issue.subtitleId ?? ""}`).join("\n"));
console.log("OK");
