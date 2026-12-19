import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseTTML } from "../src/features/parser/ttml-parser";
import { SAMPLE_TTML } from "../src/features/sample/sample-ttml";
import { runValidation } from "../src/services/validation-service";
import { runBbcValidator } from "../src/validators/bbc/run";
import { buildReportCsv, buildReportHtml, buildReportJson } from "../src/services/report-export";
import { csvEscape, escapeHtml, sanitizeDownloadName } from "../src/utils/sanitize";
import { parseFixture } from "./helpers";

describe("report export sanitization", () => {
  it("escapes HTML and CSV injection payloads", () => {
    assert.equal(escapeHtml(`<script>alert("x")</script>`), "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;");
    assert.equal(csvEscape("=1+1"), "'=1+1");
    assert.equal(csvEscape("+2+2"), "'+2+2");
    assert.equal(csvEscape("-3"), "'-3");
    assert.equal(csvEscape("@SUM(A1)"), "'@SUM(A1)");
    assert.equal(sanitizeDownloadName("../../etc/passwd.ttml"), "passwd.ttml");
  });

  it("keeps hostile cue text out of executable HTML and CSV formulas", () => {
    const hostile = parseFixture(`<?xml version="1.0"?>
<tt xml:lang="en" ttp:frameRate="25" xmlns="http://www.w3.org/ns/ttml" xmlns:ttp="http://www.w3.org/ns/ttml#parameter">
  <head><metadata><title>&lt;img src=x onerror=alert(1)&gt;</title></metadata></head>
  <body><div>
    <p xml:id="p1" begin="00:00:01.000" end="00:00:03.000">=HYPERLINK("http://evil.example")</p>
    <p xml:id="p2" begin="00:00:04.000" end="00:00:06.000">&lt;script&gt;alert(1)&lt;/script&gt;</p>
  </div></body>
</tt>`);
    const report = runValidation(hostile, { profileId: "default" });
    const bbcReport = runBbcValidator(hostile, { flavour: "bbc" });
    const payload = { document: hostile, report, profileId: "default", bbcReport };

    const simpleHtml = buildReportHtml(payload);
    assert.match(simpleHtml, /Simple summary/);
    assert.match(simpleHtml, /Needs Review|Fail|Pass/);
    assert.equal(simpleHtml.includes("<script"), false);
    assert.equal(simpleHtml.includes("<img src=x"), false);
    assert.equal(simpleHtml.includes("SAFESPACE_"), false);

    const technicalHtml = buildReportHtml({ ...payload, mode: "technical" });
    assert.match(technicalHtml, /Validator checklist/);
    assert.match(technicalHtml, /Cue inventory/);
    assert.equal(technicalHtml.includes("<script"), false);
    assert.equal(technicalHtml.includes("<img src=x"), false);
    assert.match(technicalHtml, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);

    const simpleCsv = buildReportCsv(payload);
    assert.equal(simpleCsv.startsWith("Status,Cue number,Timecode,Problem,Studio limit,How to fix"), true);
    assert.equal(simpleCsv.includes("\n=HYPERLINK"), false);

    const technicalCsv = buildReportCsv({ ...payload, mode: "technical" });
    assert.equal(technicalCsv.startsWith("severity,errorCode"), true);

    const simpleJson = JSON.parse(buildReportJson(payload));
    assert.equal(simpleJson.mode, "simple");
    assert.equal(typeof simpleJson.executiveSummary.takeaway, "string");

    const technicalJson = buildReportJson({ ...payload, mode: "technical" });
    assert.match(technicalJson, /"product": "SubSight"/);
    assert.equal(technicalJson.includes("bbcValidator"), false);
    assert.equal(technicalJson.includes("BBC"), false);
    JSON.parse(technicalJson);
  });

  it("keeps Default and studio SOP exports free of BBC validator results", () => {
    const sample = parseTTML(SAMPLE_TTML, "sample-scan.ttml");
    const bbcReport = runBbcValidator(sample, { flavour: "bbc" });
    assert.ok(bbcReport.summary.fail > 0);

    for (const profileId of ["default", "netflix", "disney", "amazon", "mgm", "bbc"] as const) {
      const report = runValidation(sample, { profileId });
      const payload = { document: sample, report, profileId, bbcReport };
      const simpleHtml = buildReportHtml(payload);
      const technicalHtml = buildReportHtml({ ...payload, mode: "technical" });
      const simpleJson = buildReportJson(payload);
      const technicalJson = buildReportJson({ ...payload, mode: "technical" });
      const simpleCsv = buildReportCsv(payload);
      const technicalCsv = buildReportCsv({ ...payload, mode: "technical" });

      for (const exported of [simpleHtml, technicalHtml, simpleJson, technicalJson, simpleCsv, technicalCsv]) {
        assert.equal(exported.includes("BBC TTML Validator"), false, `${profileId} leaked BBC validator`);
        assert.equal(exported.includes("BbcTtmlValidator"), false, `${profileId} leaked BBC findings`);
        assert.equal(exported.includes("bbcValidator"), false, `${profileId} leaked BBC export`);
        assert.equal(exported.includes("BBC fail"), false, `${profileId} leaked BBC fail count`);
      }

      assert.match(simpleHtml, /Simple summary/);
      assert.match(technicalHtml, /Validator checklist/);
      assert.match(technicalHtml, new RegExp(`<td>${profileId === "disney" ? "Disney\\+" : profileId === "amazon" ? "Amazon MGM" : profileId === "default" ? "Default" : profileId === "netflix" ? "Netflix" : profileId === "bbc" ? "BBC" : "MGM"}</td>`));
      if (profileId === "default") {
        assert.match(technicalHtml, /SAFESPACE_OUTSIDE_TITLE_SAFE/);
      }
    }
  });

  it("exports BBC TTML Validator results only for the BBC validator scope", () => {
    const sample = parseTTML(SAMPLE_TTML, "sample-scan.ttml");
    const report = runValidation(sample, { profileId: "default" });
    const bbcReport = runBbcValidator(sample, { flavour: "bbc" });
    const payload = {
      document: sample,
      report,
      profileId: "default",
      bbcReport,
      scope: "bbc-validator" as const,
    };

    const simpleHtml = buildReportHtml(payload);
    assert.match(simpleHtml, /BBC TTML Validator/);
    assert.match(simpleHtml, /BBC fail/);
    assert.equal(simpleHtml.includes("Studio SOP"), false);
    assert.equal(simpleHtml.includes("SAFESPACE_OUTSIDE_TITLE_SAFE"), false);

    const technicalHtml = buildReportHtml({ ...payload, mode: "technical" });
    assert.match(technicalHtml, /BBC TTML Validator/);
    assert.match(technicalHtml, /BbcTtmlValidator/);
    assert.equal(technicalHtml.includes("Validator checklist"), false);
    assert.equal(technicalHtml.includes("SAFESPACE_OUTSIDE_TITLE_SAFE"), false);

    const technicalJson = buildReportJson({ ...payload, mode: "technical" });
    assert.match(technicalJson, /bbcValidator/);
    assert.equal(technicalJson.includes("SAFESPACE_OUTSIDE_TITLE_SAFE"), false);

    const technicalCsv = buildReportCsv({ ...payload, mode: "technical" });
    assert.match(technicalCsv, /BbcTtmlValidator/);
    assert.equal(technicalCsv.includes("SAFESPACE_OUTSIDE_TITLE_SAFE"), false);
  });

  it("includes manual review status and notes only after an issue is reviewed", () => {
    const sample = parseTTML(SAMPLE_TTML, "sample-scan.ttml");
    const report = runValidation(sample, { profileId: "default" });
    const issue = report.results.flatMap((result) => result.issues)[0];
    assert.ok(issue);
    const payload = { document: sample, report, profileId: "default" };

    assert.equal(buildReportHtml(payload).includes("Manual review"), false);
    assert.equal(buildReportCsv(payload).includes("Manual review"), false);

    const reviews = {
      [issue.id]: { status: "confirmed" as const, note: "Checked on picture <lock>" },
    };
    const reviewed = { ...payload, reviews };
    const simpleHtml = buildReportHtml(reviewed);
    assert.match(simpleHtml, /Manual review: 1 of/);
    assert.match(simpleHtml, /Confirmed/);
    assert.match(simpleHtml, /Checked on picture &lt;lock&gt;/);

    const technicalHtml = buildReportHtml({ ...reviewed, mode: "technical" });
    assert.match(technicalHtml, /Manual review/);
    assert.match(technicalHtml, /Tester note/);
    assert.match(technicalHtml, /Checked on picture &lt;lock&gt;/);

    const simpleCsv = buildReportCsv(reviewed);
    assert.match(simpleCsv, /Manual review,Tester note/);
    assert.match(simpleCsv, /Confirmed/);

    const simpleJson = JSON.parse(buildReportJson(reviewed));
    assert.equal(simpleJson.manualReview.confirmed, 1);
    assert.equal(simpleJson.highlights.some((finding: { testerNote?: string }) => finding.testerNote === "Checked on picture <lock>"), true);
  });
});
