import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  backupDue,
  backupName,
  backupsToPrune,
  cpuBusy,
  cpuTimes,
  daysUntil,
  exitCode,
  formatBytes,
  formatUptime,
  isBackupFile,
  level,
  parseMeminfo,
  parseSwapUsage,
  parseVmStat,
  parseDockerSnapshot,
  sameDisk,
  summarizeDocker,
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

describe("backups", () => {
  it("names files so they sort by time", () => {
    assert.equal(backupName(new Date(2026, 11, 12, 3, 5, 9)), "i-2026-12-12-030509.db.gz");
    assert.ok(isBackupFile("i-2026-12-12-030509.db.gz"));
    assert.ok(!isBackupFile("i-2026-12-12-030509.db.gz.part"));
    assert.ok(!isBackupFile("notes.txt"));
  });

  it("prunes the oldest beyond the limit and ignores other files", () => {
    const names = ["i-2026-12-10-030000.db.gz", "i-2026-12-12-030000.db.gz", "x.txt", "i-2026-12-11-030000.db.gz"];
    assert.deepEqual(backupsToPrune(names, 2), ["i-2026-12-10-030000.db.gz"]);
    assert.deepEqual(backupsToPrune(names, 5), []);
  });

  it("is due daily, or right away without any backup", () => {
    const now = Date.parse("2026-12-12T12:00:00Z");
    assert.ok(backupDue(null, now));
    assert.ok(!backupDue(now - 3 * 3_600_000, now));
    assert.ok(backupDue(now - 24 * 3_600_000, now));
  });
});

describe("docker", () => {
  const now = Date.parse("2026-12-15T09:00:00Z");
  const created = (hoursAgo: number) => Math.floor((now - hoursAgo * 3_600_000) / 1000);

  it("reads the host check snapshot", () => {
    const snap = parseDockerSnapshot(
      JSON.stringify({ checkedAt: "2026-12-15T08:30:00Z", containers: [{ State: "running" }], df: null }),
    );
    assert.equal(snap?.checkedAt, Date.parse("2026-12-15T08:30:00Z"));
    assert.equal(snap?.containers.length, 1);
    assert.equal(snap?.df, null);
    assert.equal(parseDockerSnapshot("{"), null);
    assert.equal(parseDockerSnapshot(JSON.stringify({ checkedAt: "x", containers: [] })), null);
    assert.equal(parseDockerSnapshot(JSON.stringify({ checkedAt: "2026-12-15T08:30:00Z", containers: {} })), null);
  });

  it("flags crashes from today but not old or deliberate stops", () => {
    const docker = summarizeDocker(
      [
        { Names: ["/web"], State: "running", Status: "Up 2 days", Created: created(48) },
        { Labels: { "com.docker.swarm.service.name": "nomos" }, State: "exited", Status: "Exited (1) 3 hours ago", Created: created(4) },
        { Names: ["/old"], State: "exited", Status: "Exited (1) 3 days ago", Created: created(80) },
        { Names: ["/stopped"], State: "exited", Status: "Exited (137) 1 hour ago", Created: created(2) },
        { Names: ["/loop"], State: "restarting", Status: "Restarting (1) 5 seconds ago", Created: created(1) },
        { Names: ["/sick"], State: "running", Status: "Up 1 hour (unhealthy)", Created: created(1) },
      ],
      null,
      now,
      now - 1_800_000,
    );
    assert.ok(docker.ok);
    if (!docker.ok) return;
    assert.equal(docker.running, 2);
    assert.deepEqual(
      docker.problems.map((c) => c.name),
      ["nomos", "loop", "sick"],
    );
    assert.equal(docker.snapshotAt, now - 1_800_000);
    assert.equal(docker.images, null);
  });

  it("ignores containers replaced by a deploy but not crashes on the same image", () => {
    const app = (state: string, status: string, hoursAgo: number, image: string) => ({
      Labels: { "com.docker.swarm.service.name": "app" },
      State: state,
      Status: status,
      Created: created(hoursAgo),
      ImageID: image,
    });
    const deployed = summarizeDocker(
      [
        app("running", "Up 1 hour", 1, "sha256:new"),
        app("exited", "Exited (1) 1 hour ago", 3, "sha256:old"),
        app("exited", "Exited (1) 3 hours ago", 4, "sha256:older"),
      ],
      null,
      now,
    );
    assert.ok(deployed.ok && deployed.problems.length === 0);
    const crashed = summarizeDocker(
      [
        app("running", "Up 5 minutes", 0.1, "sha256:same"),
        app("exited", "Exited (1) 5 minutes ago", 2, "sha256:same"),
      ],
      null,
      now,
    );
    assert.ok(crashed.ok && crashed.problems.length === 1);
    const down = summarizeDocker([app("exited", "Exited (1) 1 hour ago", 2, "sha256:old")], null, now);
    assert.ok(down.ok && down.problems.length === 1);
  });

  it("counts unused images and build cache", () => {
    const docker = summarizeDocker(
      [],
      {
        LayersSize: 900,
        Images: [
          { Size: 500, SharedSize: 100, Containers: 0 },
          { Size: 400, SharedSize: 0, Containers: 1 },
        ],
        BuildCache: [
          { Size: 50, InUse: false, Shared: false },
          { Size: 70, InUse: true, Shared: false },
        ],
      },
      now,
    );
    assert.ok(docker.ok);
    if (!docker.ok) return;
    assert.deepEqual(docker.images, { count: 2, inUse: 1, size: 900, reclaimable: 400 });
    assert.deepEqual(docker.buildCache, { size: 120, reclaimable: 50 });
    assert.equal(docker.snapshotAt, null);
  });
});
