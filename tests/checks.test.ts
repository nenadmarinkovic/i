import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { DAY, TIME, UUID, isoDate } from "@/lib/checks";

describe("checks", () => {
  it("validates days, times and ids", () => {
    assert.ok(DAY.test("2026-12-11"));
    assert.ok(!DAY.test("2026-13-01"));
    assert.ok(TIME.test("23:59"));
    assert.ok(!TIME.test("24:00"));
    assert.ok(UUID.test(crypto.randomUUID()));
    assert.ok(!UUID.test("not-a-uuid"));
  });

  it("parses ISO dates", () => {
    assert.equal(isoDate("2026-12-11T10:00:00Z")?.toISOString(), "2026-12-11T10:00:00.000Z");
    assert.equal(isoDate("nope"), null);
    assert.equal(isoDate(42), null);
  });
});
