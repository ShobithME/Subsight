import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  activeCuesAt,
  formatSmpte,
  frameDurationMs,
  longestCueDuration,
  sortTimedCues,
  timelineDurationMs,
} from "../src/utils/playback";
import { hasReviewedIssues, summarizeReviews } from "../src/types/manual-review";

describe("manual QC playback helpers", () => {
  const cues = sortTimedCues([
    { id: "b", beginMs: 2000, endMs: 4000 },
    { id: "a", beginMs: 1000, endMs: 2500 },
    { id: "c", beginMs: 4000, endMs: 5000 },
  ]);

  it("finds overlapping active cues with a bounded binary search", () => {
    assert.deepEqual(
      activeCuesAt(cues, 2200, longestCueDuration(cues)).map((cue) => cue.id),
      ["a", "b"],
    );
    assert.deepEqual(
      activeCuesAt(cues, 4000, longestCueDuration(cues)).map((cue) => cue.id),
      ["c"],
    );
    assert.deepEqual(activeCuesAt(cues, 500, longestCueDuration(cues)), []);
  });

  it("formats SMPTE timecode and timeline duration", () => {
    assert.equal(formatSmpte(1000, 25), "00:00:01:00");
    assert.equal(formatSmpte(1040, 25), "00:00:01:01");
    assert.equal(frameDurationMs(25), 40);
    assert.equal(timelineDurationMs(cues), 5000);
  });

  it("summarizes manual review progress", () => {
    const reviews = {
      one: { status: "confirmed" as const, note: "" },
      two: { status: "dismissed" as const, note: "false positive" },
    };
    assert.deepEqual(summarizeReviews(["one", "two", "three"], reviews), {
      total: 3,
      reviewed: 2,
      confirmed: 1,
      dismissed: 1,
      unreviewed: 1,
    });
    assert.equal(hasReviewedIssues(reviews, ["one", "two", "three"]), true);
    assert.equal(hasReviewedIssues({}, ["one"]), false);
  });
});
