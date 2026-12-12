import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { parseHostStatus, parsePressure, siteDown } from "@/lib/machine-parse";

describe("parsePressure", () => {
  it("reads the one-minute average of some", () => {
    const text = "some avg10=1.50 avg60=12.25 avg300=3.00 total=123\nfull avg10=0.00 avg60=4.00 avg300=0.00 total=0\n";
    assert.equal(parsePressure(text), 12.25);
  });

  it("returns null for anything else", () => {
    assert.equal(parsePressure(""), null);
    assert.equal(parsePressure("full avg10=0.00 avg60=4.00"), null);
  });
});

describe("parseHostStatus", () => {
  it("reads a status file", () => {
    const status = parseHostStatus(
      JSON.stringify({ checkedAt: "2026-12-12T15:00:00Z", rebootRequired: true, rebootPackages: ["linux-base"], updates: 65, security: 1, journalBytes: 512 }),
    );
    assert.deepEqual(status, {
      checkedAt: "2026-12-12T15:00:00.000Z",
      rebootRequired: true,
      rebootPackages: ["linux-base"],
      updates: 65,
      security: 1,
      journalBytes: 512,
    });
  });

  it("rejects broken files and fills gaps", () => {
    assert.equal(parseHostStatus("not json"), null);
    assert.equal(parseHostStatus("{}"), null);
    const status = parseHostStatus(JSON.stringify({ checkedAt: "2026-12-12T15:00:00Z", updates: "x" }));
    assert.equal(status?.updates, 0);
    assert.equal(status?.rebootRequired, false);
    assert.equal(status?.journalBytes, null);
  });
});

describe("siteDown", () => {
  it("counts server errors and no answer as down", () => {
    assert.equal(siteDown(null), true);
    assert.equal(siteDown(502), true);
    assert.equal(siteDown(200), false);
    assert.equal(siteDown(301), false);
    assert.equal(siteDown(404), false);
  });
});
