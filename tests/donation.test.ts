import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DONATION_URL } from "../src/constants/donation";

describe("donation link", () => {
  it("points at the hosted Razorpay payment page", () => {
    assert.equal(DONATION_URL, "https://rzp.io/rzp/yDBvd5I");
  });
});
