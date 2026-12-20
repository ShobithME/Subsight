import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { PORTFOLIO_URL } from "../src/constants/portfolio";

describe("portfolio link", () => {
  it("points at Shobith's public portfolio", () => {
    assert.equal(PORTFOLIO_URL, "https://shobith-lark.vercel.app");
  });
});
