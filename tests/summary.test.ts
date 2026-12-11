import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { summaryOf } from "@/lib/summary";

describe("summaryOf", () => {
  it("returns only the tagged sentence", () => {
    assert.equal(summaryOf("<summary>You got things done today.</summary>"), "You got things done today.");
  });

  it("ignores drafts around the answer and keeps the last summary", () => {
    const reply = "Draft: <summary>Two tasks done.</summary> Wait, no numbers. <summary>You got things done today.</summary>";
    assert.equal(summaryOf(reply), "You got things done today.");
  });

  it("rejects replies without tags or that run long", () => {
    assert.equal(summaryOf("Two tasks done today. Wait, that uses a number."), null);
    assert.equal(summaryOf(`<summary>${"word ".repeat(40)}</summary>`), null);
  });
});
