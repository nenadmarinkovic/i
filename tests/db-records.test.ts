import assert from "node:assert/strict";
import { describe as group, it } from "node:test";

import { describe, recordTime } from "@/lib/db-records";

group("describe", () => {
  it("reads a completed focus session", () => {
    const entry = describe("focus_sessions", {
      id: "a",
      start: "2026-12-10T14:20:00.000Z",
      end: "2026-12-10T14:45:00.000Z",
      planned_minutes: 25,
      completed: 1,
      running: 0,
      received_at: "2026-12-10T14:45:01.000Z",
    });
    assert.equal(entry.title, "25 min focus");
    assert.deepEqual(entry.details, ["Completed", "planned 25 min"]);
    assert.equal(entry.tone, undefined);
  });

  it("flags a focus session stopped early", () => {
    const entry = describe("focus_sessions", {
      start: "2026-12-10T14:20:00.000Z",
      end: "2026-12-10T14:32:00.000Z",
      planned_minutes: 25,
      completed: 0,
      running: 0,
    });
    assert.equal(entry.title, "12 min focus");
    assert.equal(entry.details[0], "Stopped early");
    assert.equal(entry.tone, "signal");
  });

  it("names the scrolled site", () => {
    const entry = describe("scroll_sessions", {
      site: "reddit.com",
      start: "2026-12-10T21:05:00.000Z",
      end: "2026-12-10T21:23:00.000Z",
      running: 0,
    });
    assert.equal(entry.title, "Reddit");
    assert.deepEqual(entry.details, ["18 min", null]);
  });

  it("dates a done task by when it was done", () => {
    const row = {
      text: "Call the bank",
      due_day: null,
      due_time: null,
      repeat: null,
      priority: 2,
      project: "Home",
      created_at: "2026-12-01T09:00:00.000Z",
      done_at: "2026-12-09T10:00:00.000Z",
    };
    const entry = describe("tasks", row);
    assert.equal(entry.title, "Call the bank");
    assert.equal(entry.tone, "done");
    assert.deepEqual(entry.details.filter(Boolean), ["Done", "Home", "Priority 2"]);
    assert.equal(recordTime("tasks", row), "2026-12-09T10:00:00.000Z");
  });

  it("uses the note title and preview", () => {
    const entry = describe("notes", {
      body: "Groceries\n\nmilk\neggs",
      created_at: "2026-12-01T09:00:00.000Z",
      updated_at: "2026-12-02T09:00:00.000Z",
    });
    assert.equal(entry.title, "Groceries");
    assert.deepEqual(entry.details, ["Edited", "milk eggs"]);
  });

  it("says how long the Mac took to pick up a command", () => {
    const entry = describe("commands", {
      kind: "start",
      minutes: 25,
      created_at: "2026-12-10T14:20:00.000Z",
      taken_at: "2026-12-10T14:20:03.000Z",
    });
    assert.equal(entry.title, "Start focus · 25 min");
    assert.deepEqual(entry.details, ["Picked up by the Mac after 3 s"]);
  });

  it("shows when a sign-in was last seen only once the clock is known", () => {
    const row = { created_at: "2026-12-10T08:00:00.000Z", seen_at: "2026-12-10T10:00:00.000Z" };
    assert.deepEqual(describe("sessions", row).details, [null]);
    assert.deepEqual(describe("sessions", row, Date.parse("2026-12-10T12:00:00.000Z")).details, ["Last seen 2 hours ago"]);
  });

  it("falls back to the first text and date of an unknown table", () => {
    const entry = describe("other", { id: "x", label: "Hello", at: "2026-12-10T08:00:00.000Z" });
    assert.equal(entry.title, "Hello");
    assert.equal(entry.time, "2026-12-10T08:00:00.000Z");
  });
});
