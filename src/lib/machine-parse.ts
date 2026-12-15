export type Level = "ok" | "warn" | "bad";

export function level(value: number, warn: number, bad: number): Level {
  if (value >= bad) return "bad";
  if (value >= warn) return "warn";
  return "ok";
}

export function worst(levels: Level[]): Level {
  if (levels.includes("bad")) return "bad";
  if (levels.includes("warn")) return "warn";
  return "ok";
}

export function parseMeminfo(text: string): {
  total: number;
  available: number;
  swapTotal: number;
  swapFree: number;
} | null {
  const values = new Map<string, number>();
  for (const line of text.split("\n")) {
    const match = /^(\w+):\s+(\d+)\s*kB/.exec(line);
    if (match) values.set(match[1], Number(match[2]) * 1024);
  }
  const total = values.get("MemTotal");
  const available = values.get("MemAvailable");
  if (total === undefined || available === undefined) return null;
  return {
    total,
    available,
    swapTotal: values.get("SwapTotal") ?? 0,
    swapFree: values.get("SwapFree") ?? 0,
  };
}

export function parseVmStat(text: string, total: number): { total: number; available: number } | null {
  const size = /page size of (\d+) bytes/.exec(text);
  if (!size) return null;
  const pages = new Map<string, number>();
  for (const line of text.split("\n")) {
    const match = /^"?([^":]+)"?:\s+(\d+)\.?$/.exec(line.trim());
    if (match) pages.set(match[1], Number(match[2]));
  }
  const anonymous = pages.get("Anonymous pages");
  const wired = pages.get("Pages wired down");
  if (anonymous === undefined || wired === undefined) return null;
  const app = Math.max(0, anonymous - (pages.get("Pages purgeable") ?? 0));
  const used = (app + wired + (pages.get("Pages occupied by compressor") ?? 0)) * Number(size[1]);
  return { total, available: Math.max(0, total - used) };
}

const SWAP_UNITS: Record<string, number> = { K: 1024, M: 1024 ** 2, G: 1024 ** 3 };

export function parseSwapUsage(text: string): { total: number; free: number } | null {
  const read = (key: string) => {
    const match = new RegExp(`${key} = ([\\d.]+)([KMG])`).exec(text);
    return match ? Number(match[1]) * SWAP_UNITS[match[2]] : null;
  };
  const total = read("total");
  const free = read("free");
  if (total === null || free === null || total === 0) return null;
  return { total, free };
}

export type CpuTimes = { idle: number; total: number };

export function cpuTimes(cpus: Array<{ times: Record<string, number> }>): CpuTimes {
  let idle = 0;
  let total = 0;
  for (const cpu of cpus) {
    for (const [key, value] of Object.entries(cpu.times)) {
      total += value;
      if (key === "idle") idle += value;
    }
  }
  return { idle, total };
}

export function cpuBusy(before: CpuTimes, after: CpuTimes): number | null {
  const total = after.total - before.total;
  if (total <= 0) return null;
  return Math.min(1, Math.max(0, 1 - (after.idle - before.idle) / total));
}

export function exitCode(status: string): number | null {
  const match = /^Exited \((-?\d+)\)/.exec(status);
  return match ? Number(match[1]) : null;
}

export function daysUntil(iso: string, now: number): number {
  return Math.floor((Date.parse(iso) - now) / 86_400_000);
}

export function formatBytes(bytes: number): string {
  const units = ["B", "KB", "MB", "GB", "TB"];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const digits = unit === 0 || value >= 100 ? 0 : 1;
  return `${value.toFixed(digits)} ${units[unit]}`;
}

export function formatUptime(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  if (days > 0) return hours % 24 ? `${days}d ${hours % 24}h` : `${days}d`;
  if (hours > 0) return `${hours}h ${minutes % 60}m`;
  return `${minutes}m`;
}

export function sameDisk(
  a: { total: number; free: number },
  b: { total: number; free: number },
): boolean {
  return a.total === b.total && Math.abs(a.free - b.free) <= a.total * 0.01;
}

const BACKUP_FILE = /^i-(\d{4}-\d{2}-\d{2}-\d{6})\.db\.gz$/;

export function isBackupFile(name: string): boolean {
  return BACKUP_FILE.test(name);
}

export function backupName(date: Date): string {
  const two = (n: number) => String(n).padStart(2, "0");
  const day = `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
  const time = `${two(date.getHours())}${two(date.getMinutes())}${two(date.getSeconds())}`;
  return `i-${day}-${time}.db.gz`;
}

export function backupsToPrune(names: string[], keep: number): string[] {
  return names
    .filter(isBackupFile)
    .sort()
    .reverse()
    .slice(Math.max(0, keep));
}

export function backupDue(latest: number | null, now: number, everyHours = 24): boolean {
  return latest === null || now - latest >= everyHours * 3_600_000 - 5 * 60_000;
}

export function parsePressure(text: string): number | null {
  const match = /^some\b.*?\bavg60=([\d.]+)/m.exec(text);
  return match ? Number(match[1]) : null;
}

export type HostStatus = {
  checkedAt: string;
  rebootRequired: boolean;
  rebootPackages: string[];
  updates: number;
  security: number;
  journalBytes: number | null;
};

export function parseHostStatus(text: string): HostStatus | null {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (!raw || typeof raw !== "object") return null;
  const value = raw as Record<string, unknown>;
  const count = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.round(v) : 0);
  const at = typeof value.checkedAt === "string" && !Number.isNaN(Date.parse(value.checkedAt)) ? value.checkedAt : null;
  if (!at) return null;
  return {
    checkedAt: new Date(at).toISOString(),
    rebootRequired: value.rebootRequired === true,
    rebootPackages: Array.isArray(value.rebootPackages) ? value.rebootPackages.filter((p): p is string => typeof p === "string").slice(0, 20) : [],
    updates: count(value.updates),
    security: count(value.security),
    journalBytes: typeof value.journalBytes === "number" && value.journalBytes >= 0 ? value.journalBytes : null,
  };
}

export function siteDown(status: number | null): boolean {
  return status === null || status >= 500;
}

export type Container = {
  name: string;
  state: string;
  status: string;
  exit: number | null;
  created: number;
  image: string | null;
};

export type Docker =
  | {
      ok: true;
      running: number;
      problems: Container[];
      images: { size: number; reclaimable: number; count: number; inUse: number } | null;
      buildCache: { size: number; reclaimable: number } | null;
      snapshotAt: number | null;
    }
  | { ok: false; error: string };

export type RawContainer = {
  Names?: string[];
  State?: string;
  Status?: string;
  Created?: number;
  ImageID?: string;
  Labels?: Record<string, string>;
};

export type RawDf = {
  LayersSize?: number;
  Images?: Array<{ Size?: number; SharedSize?: number; Containers?: number }>;
  BuildCache?: Array<{ Size?: number; InUse?: boolean; Shared?: boolean }>;
};

function containerName(c: RawContainer): string {
  const labels = c.Labels ?? {};
  return (
    labels["com.docker.swarm.service.name"] ??
    labels["com.docker.compose.service"] ??
    c.Names?.[0]?.replace(/^\//, "") ??
    "container"
  );
}

const STOPPED_ON_PURPOSE = new Set([0, 137, 143]);

export function summarizeDocker(
  containers: RawContainer[],
  df: RawDf | null,
  now: number,
  snapshotAt: number | null = null,
): Docker {
  const list: Container[] = containers.map((c) => ({
    name: containerName(c),
    state: c.State ?? "unknown",
    status: c.Status ?? "",
    exit: exitCode(c.Status ?? ""),
    created: (c.Created ?? 0) * 1000,
    image: c.ImageID ?? null,
  }));
  const replaced = (c: Container) =>
    c.image !== null &&
    list.some(
      (other) =>
        other.name === c.name &&
        other.state === "running" &&
        other.created > c.created &&
        other.image !== null &&
        other.image !== c.image,
    );
  const problems = list.filter(
    (c) =>
      c.state === "restarting" ||
      c.status.includes("(unhealthy)") ||
      (c.state === "exited" &&
        c.exit !== null &&
        !STOPPED_ON_PURPOSE.has(c.exit) &&
        now - c.created < 86_400_000 &&
        !replaced(c)),
  );
  const images = df?.Images
    ? {
        count: df.Images.length,
        inUse: df.Images.filter((i) => (i.Containers ?? 0) > 0).length,
        size: df.LayersSize ?? df.Images.reduce((sum, i) => sum + (i.Size ?? 0), 0),
        reclaimable: df.Images.filter((i) => (i.Containers ?? 0) === 0).reduce(
          (sum, i) => sum + Math.max(0, (i.Size ?? 0) - Math.max(0, i.SharedSize ?? 0)),
          0,
        ),
      }
    : null;
  const buildCache = df?.BuildCache
    ? {
        size: df.BuildCache.reduce((sum, b) => sum + (b.Size ?? 0), 0),
        reclaimable: df.BuildCache.filter((b) => !b.InUse && !b.Shared).reduce(
          (sum, b) => sum + (b.Size ?? 0),
          0,
        ),
      }
    : null;
  return {
    ok: true,
    running: list.filter((c) => c.state === "running").length,
    problems,
    images,
    buildCache,
    snapshotAt,
  };
}

export type DockerSnapshot = { checkedAt: number; containers: RawContainer[]; df: RawDf | null };

export function parseDockerSnapshot(text: string): DockerSnapshot | null {
  try {
    const data = JSON.parse(text) as { checkedAt?: unknown; containers?: unknown; df?: unknown };
    const checkedAt = typeof data.checkedAt === "string" ? Date.parse(data.checkedAt) : NaN;
    if (!Number.isFinite(checkedAt) || !Array.isArray(data.containers)) return null;
    const df = data.df && typeof data.df === "object" && !Array.isArray(data.df) ? (data.df as RawDf) : null;
    return { checkedAt, containers: data.containers as RawContainer[], df };
  } catch {
    return null;
  }
}
