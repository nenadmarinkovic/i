import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  cpuBusy,
  cpuTimes,
  daysUntil,
  exitCode,
  formatBytes,
  formatUptime,
  level,
  parseMeminfo,
  parseSwapUsage,
  parseVmStat,
  sameDisk,
  worst,
} from "@/lib/machine-parse";

describe("machine", () => {
  it("reads /proc/meminfo", () => {
    const info = parseMeminfo(
      "MemTotal:        8000000 kB\nMemFree:  100 kB\nMemAvailable:    6000000 kB\nSwapTotal:       1000 kB\nSwapFree:         500 kB\n",
    );
    assert.deepEqual(info, {
      total: 8000000 * 1024,
      available: 6000000 * 1024,
      swapTotal: 1000 * 1024,
      swapFree: 500 * 1024,
    });
    assert.equal(parseMeminfo("nothing here"), null);
  });

  it("measures CPU between two samples", () => {
    const before = cpuTimes([{ times: { user: 100, sys: 0, idle: 900 } }]);
    const after = cpuTimes([{ times: { user: 150, sys: 0, idle: 950 } }]);
    assert.equal(cpuBusy(before, after), 0.5);
    assert.equal(cpuBusy(after, after), null);
  });

  it("reads exit codes from docker status", () => {
    assert.equal(exitCode("Exited (1) 2 hours ago"), 1);
    assert.equal(exitCode("Up 3 days (healthy)"), null);
  });

  it("grades values", () => {
    assert.equal(level(0.5, 0.8, 0.9), "ok");
    assert.equal(level(0.85, 0.8, 0.9), "warn");
    assert.equal(level(0.9, 0.8, 0.9), "bad");
    assert.equal(worst(["ok", "warn"]), "warn");
    assert.equal(worst([]), "ok");
  });

  it("formats sizes, uptime and days", () => {
    assert.equal(formatBytes(512), "512 B");
    assert.equal(formatBytes(1.5 * 1024 ** 3), "1.5 GB");
    assert.equal(formatBytes(150 * 1024 ** 3), "150 GB");
    assert.equal(formatUptime(23 * 86400 + 4 * 3600), "23d 4h");
    assert.equal(formatUptime(3 * 3600 + 120), "3h 2m");
    assert.equal(daysUntil("2026-12-22T12:00:00Z", Date.parse("2026-12-12T12:00:00Z")), 10);
  });

  it("treats near-identical statfs results as one disk", () => {
    assert.ok(sameDisk({ total: 1000, free: 400 }, { total: 1000, free: 405 }));
    assert.ok(!sameDisk({ total: 1000, free: 400 }, { total: 2000, free: 400 }));
  });
});

describe("machine on macOS", () => {
  it("counts app, wired and compressed memory like Activity Monitor", () => {
    const text = [
      "Mach Virtual Memory Statistics: (page size of 16384 bytes)",
      "Pages free:                                    18392.",
      "Pages wired down:                             252305.",
      "Pages purgeable:                                9422.",
      '"Translation faults":                    12131092882.',
      "Anonymous pages:                              729019.",
      "Pages occupied by compressor:                 118121.",
    ].join("\n");
    const total = 24 * 1024 ** 3;
    const used = (729019 - 9422 + 252305 + 118121) * 16384;
    assert.deepEqual(parseVmStat(text, total), { total, available: total - used });
    assert.equal(parseVmStat("nothing", total), null);
  });

  it("reads swap usage", () => {
    assert.deepEqual(parseSwapUsage("total = 3072.00M  used = 1711.75M  free = 1360.25M  (encrypted)"), {
      total: 3072 * 1024 ** 2,
      free: 1360.25 * 1024 ** 2,
    });
    assert.equal(parseSwapUsage("total = 0.00M  used = 0.00M  free = 0.00M"), null);
  });
});
