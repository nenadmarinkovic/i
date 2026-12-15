import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { anchorOf, isOverdue, nextDue, parseWhen, repeatLabel } from "@/lib/when";

const at = (iso: string) => new Date(iso);

describe("nextDue", () => {
  it("steps daily, weekly and weekdays", () => {
    assert.equal(nextDue("2026-12-10", "day", "2026-12-10"), "2026-12-11");
    assert.equal(nextDue("2026-12-10", "week", "2026-12-10"), "2026-12-17");
    assert.equal(nextDue("2026-12-11", "weekdays", "2026-12-11"), "2026-12-14");
    assert.equal(nextDue("2026-12-12", "weekdays", "2026-12-12"), "2026-12-14");
  });

  it("skips past occurrences up to today", () => {
    assert.equal(nextDue("2026-12-01", "day", "2026-12-10"), "2026-12-11");
  });

  it("keeps the 31st across short months", () => {
    const anchor = anchorOf("2027-01-31");
    const feb = nextDue("2027-01-31", "month", "2027-01-31", anchor);
    assert.equal(feb, "2027-02-28");
    const mar = nextDue(feb, "month", feb, anchor);
    assert.equal(mar, "2027-03-31");
    assert.equal(nextDue(mar, "month", mar, anchor), "2027-04-30");
  });

  it("keeps Feb 29 for yearly repeats", () => {
    const anchor = anchorOf("2028-02-29");
    const next = nextDue("2028-02-29", "year", "2028-02-29", anchor);
    assert.equal(next, "2029-02-28");
    assert.equal(nextDue("2031-02-28", "year", "2031-02-28", anchor), "2032-02-29");
  });

  it("crosses year ends", () => {
    assert.equal(nextDue("2026-12-15", "month", "2026-12-15"), "2027-01-15");
  });
});

describe("parseWhen", () => {
  const now = at("2026-12-11T10:00:00");

  it("reads relative days and times", () => {
    assert.deepEqual(parseWhen("Call bank tomorrow 9:30", now), { text: "Call bank", day: "2026-12-12", time: "09:30", repeat: null });
    assert.deepEqual(parseWhen("Pay rent in 2 days", now), { text: "Pay rent", day: "2026-12-13", time: null, repeat: null });
    assert.deepEqual(parseWhen("Stretch in 30m", now), { text: "Stretch", day: "2026-12-11", time: "10:30", repeat: null });
  });

  it("puts a time already passed on tomorrow", () => {
    assert.equal(parseWhen("Coffee 8:00", now).day, "2026-12-12");
    assert.equal(parseWhen("Lunch at 12", now).day, "2026-12-11");
  });

  it("uses the fallback day when the text names no date", () => {
    assert.equal(parseWhen("Coffee 8:00", now, "2026-12-20").day, "2026-12-20");
    assert.equal(parseWhen("Stretch daily", now, "2026-12-20").day, "2026-12-20");
    assert.equal(parseWhen("Call bank tomorrow 9:30", now, "2026-12-20").day, "2026-12-12");
    assert.equal(parseWhen("Call bank", now, "2026-12-20").day, null);
  });

  it("reads am/pm and noon", () => {
    assert.equal(parseWhen("Meet 3pm", now).time, "15:00");
    assert.equal(parseWhen("Meet 12am", now).time, "00:00");
    assert.equal(parseWhen("Lunch noon", now).time, "12:00");
  });

  it("reads dates in several formats", () => {
    assert.equal(parseWhen("Trip 24.12.", now).day, "2026-12-24");
    assert.equal(parseWhen("Trip 3 jan", now).day, "2027-01-03");
    assert.equal(parseWhen("Trip march 5th", now).day, "2027-03-05");
    assert.equal(parseWhen("Trip 2027-06-01", now).day, "2027-06-01");
    assert.equal(parseWhen("Trip 31.2.", now).day, null);
  });

  it("reads weekdays as the next one", () => {
    assert.equal(parseWhen("Gym fri", now).day, "2026-12-18");
    assert.equal(parseWhen("Gym mon", now).day, "2026-12-14");
  });

  it("reads repeats", () => {
    assert.deepEqual(parseWhen("Standup every weekday 9:00", now), { text: "Standup", day: "2026-12-14", time: "09:00", repeat: "weekdays" });
    assert.deepEqual(parseWhen("Plants every mon", now), { text: "Plants", day: "2026-12-14", time: null, repeat: "week" });
    assert.deepEqual(parseWhen("Rent every 1st", now), { text: "Rent", day: "2027-01-01", time: null, repeat: "month" });
    assert.equal(parseWhen("Review monthly", now).repeat, "month");
  });

  it("leaves plain text alone", () => {
    assert.deepEqual(parseWhen("Buy milk", now), { text: "Buy milk", day: null, time: null, repeat: null });
  });
});

describe("isOverdue", () => {
  it("compares day and time", () => {
    const task = { day: "2026-12-11", time: "09:00", done: false };
    assert.equal(isOverdue(task, "2026-12-11", "10:00"), true);
    assert.equal(isOverdue(task, "2026-12-11", "08:59"), false);
    assert.equal(isOverdue({ ...task, time: null }, "2026-12-11", "23:00"), false);
    assert.equal(isOverdue({ ...task, done: true }, "2026-12-12", "00:00"), false);
    assert.equal(isOverdue({ day: null, time: null, done: false }, "2026-12-12", "00:00"), false);
  });
});

describe("repeatLabel", () => {
  it("names the weekday for weekly repeats", () => {
    assert.equal(repeatLabel("week", "2026-12-14"), "Every Mon");
    assert.equal(repeatLabel("weekdays", "2026-12-14"), "Weekdays");
  });
});
