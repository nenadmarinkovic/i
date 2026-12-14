import "server-only";

import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { readdir, readFile, stat, statfs } from "node:fs/promises";
import { request } from "node:http";
import os from "node:os";
import { dirname, join, resolve } from "node:path";
import { connect } from "node:tls";
import { promisify } from "node:util";

import { cacheLife } from "next/cache";

import { backupDir } from "@/lib/backup";
import { fetchDokploySnapshot, getDokployConfig, type DokployService } from "@/lib/dokploy";
import {
  cpuBusy,
  cpuTimes,
  exitCode,
  isBackupFile,
  parseHostStatus,
  parseMeminfo,
  parsePressure,
  parseSwapUsage,
  parseVmStat,
  sameDisk,
  type HostStatus,
} from "@/lib/machine-parse";

const run = promisify(execFile);

export type Disk = { label: string; path: string; total: number; free: number };

export type Host = {
  hostname: string;
  kernel: string;
  cpuModel: string | null;
  cores: number;
  load: [number, number, number];
  cpu: number | null;
  memory: { total: number; available: number };
  swap: { total: number; free: number } | null;
  uptime: number;
  disks: Disk[];
  pressure: { memory: number | null; io: number | null };
  checkedAt: number;
  local: { kind: "Mac" | "computer" } | null;
};

export type Container = {
  name: string;
  state: string;
  status: string;
  exit: number | null;
  created: number;
};

export type Docker =
  | {
      ok: true;
      running: number;
      problems: Container[];
      images: { size: number; reclaimable: number; count: number } | null;
      buildCache: { size: number; reclaimable: number } | null;
    }
  | { ok: false; error: string };

export type Certificate = {
  host: string;
  validTo: string | null;
  issuer: string | null;
  trusted: boolean;
  error: string | null;
};

export type Hetzner =
  | {
      ok: true;
      name: string;
      status: string;
      type: { name: string; cores: number; memory: number; disk: number } | null;
      location: string | null;
      ipv4: string | null;
      traffic: { included: number; outgoing: number; incoming: number } | null;
      backups: boolean;
      latestImage: { kind: "backup" | "snapshot"; created: string } | null;
      monthly: number | null;
      cost: { plan: number; backups: number; ipv4: number; perTb: number | null } | null;
    }
  | { ok: false; error: string };

export type Backups = {
  dir: string;
  count: number;
  latest: { name: string; at: string; size: number } | null;
};

const DOCKER_SOCKET = "/var/run/docker.sock";

async function sampleCpu(): Promise<number | null> {
  const before = cpuTimes(os.cpus());
  await new Promise((done) => setTimeout(done, 250));
  return cpuBusy(before, cpuTimes(os.cpus()));
}

async function memory(): Promise<Pick<Host, "memory" | "swap">> {
  try {
    const info = parseMeminfo(await readFile("/proc/meminfo", "utf8"));
    if (info)
      return {
        memory: { total: info.total, available: info.available },
        swap: info.swapTotal > 0 ? { total: info.swapTotal, free: info.swapFree } : null,
      };
  } catch {}
  if (process.platform === "darwin") {
    try {
      const [vm, swap] = await Promise.all([
        run("vm_stat", { timeout: 2000 }),
        run("sysctl", ["-n", "vm.swapusage"], { timeout: 2000 }).catch(() => null),
      ]);
      const mem = parseVmStat(vm.stdout, os.totalmem());
      if (mem) return { memory: mem, swap: swap ? parseSwapUsage(swap.stdout) : null };
    } catch {}
  }
  return { memory: { total: os.totalmem(), available: os.freemem() }, swap: null };
}

async function disk(label: string, path: string): Promise<Disk | null> {
  try {
    const s = await statfs(path);
    return { label, path, total: s.blocks * s.bsize, free: s.bavail * s.bsize };
  } catch {
    return null;
  }
}

function databaseDir() {
  return dirname(resolve(/*turbopackIgnore: true*/ process.env.DATABASE_PATH ?? join(process.cwd(), "data", "i.db")));
}

async function disks(): Promise<Disk[]> {
  const found = await Promise.all([disk("System", "/"), disk("Data", databaseDir())]);
  const list: Disk[] = [];
  for (const d of found) {
    if (d && !list.some((other) => sameDisk(other, d))) list.push(d);
  }
  return list;
}

async function pressure(kind: "memory" | "io"): Promise<number | null> {
  try {
    return parsePressure(await readFile(`/proc/pressure/${kind}`, "utf8"));
  } catch {
    return null;
  }
}

export async function readHost({ cpu: measure = true }: { cpu?: boolean } = {}): Promise<Host> {
  const [cpu, mem, diskList, memoryPressure, ioPressure] = await Promise.all([
    measure ? sampleCpu() : null,
    memory(),
    disks(),
    pressure("memory"),
    pressure("io"),
  ]);
  const cpus = os.cpus();
  const [one, five, fifteen] = os.loadavg();
  return {
    hostname: os.hostname(),
    kernel: `${os.type()} ${os.release()}`,
    cpuModel: cpus[0]?.model.trim() || null,
    cores: os.availableParallelism(),
    load: [one, five, fifteen],
    cpu,
    ...mem,
    uptime: os.uptime(),
    disks: diskList,
    pressure: { memory: memoryPressure, io: ioPressure },
    checkedAt: Date.now(),
    local:
      process.env.NODE_ENV === "production"
        ? null
        : { kind: process.platform === "darwin" ? "Mac" : "computer" },
  };
}

function dockerSocket(): string | null {
  const configured = process.env.DOCKER_SOCKET?.trim();
  if (configured) return configured;
  return existsSync(DOCKER_SOCKET) ? DOCKER_SOCKET : null;
}

function dockerGet<T>(socketPath: string, path: string): Promise<T> {
  return new Promise((done, fail) => {
    const req = request({ socketPath, path, method: "GET", timeout: 8000 }, (res) => {
      let body = "";
      res.setEncoding("utf8");
      res.on("data", (chunk) => (body += chunk));
      res.on("end", () => {
        if ((res.statusCode ?? 500) >= 300) return fail(new Error(`Docker answered ${res.statusCode}`));
        try {
          done(JSON.parse(body) as T);
        } catch {
          fail(new Error("Docker sent something that isn't JSON"));
        }
      });
    });
    req.on("timeout", () => req.destroy(new Error("Docker took too long to answer")));
    req.on("error", fail);
    req.end();
  });
}

type RawContainer = {
  Names?: string[];
  State?: string;
  Status?: string;
  Created?: number;
  Labels?: Record<string, string>;
};

type RawDf = {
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

export async function readDocker(): Promise<Docker | null> {
  const socket = dockerSocket();
  if (!socket) return null;
  try {
    const [containers, df] = await Promise.all([
      dockerGet<RawContainer[]>(socket, "/containers/json?all=1"),
      dockerGet<RawDf>(socket, "/system/df?type=image&type=build-cache").catch(() => null),
    ]);
    const now = Date.now() / 1000;
    const list: Container[] = containers.map((c) => ({
      name: containerName(c),
      state: c.State ?? "unknown",
      status: c.Status ?? "",
      exit: exitCode(c.Status ?? ""),
      created: (c.Created ?? 0) * 1000,
    }));
    const problems = list.filter(
      (c) =>
        c.state === "restarting" ||
        c.status.includes("(unhealthy)") ||
        (c.state === "exited" &&
          c.exit !== null &&
          !STOPPED_ON_PURPOSE.has(c.exit) &&
          now * 1000 - c.created < 86_400_000),
    );
    const images = df?.Images
      ? {
          count: df.Images.length,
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
    };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Couldn't reach Docker" };
  }
}

function connectError(error: NodeJS.ErrnoException): string {
  if (error.code === "ENOTFOUND") return "No DNS record";
  if (error.code === "ECONNREFUSED") return "Nothing answers on port 443";
  if (error.code === "ECONNRESET") return "Connection was reset";
  return error.message;
}

async function certificate(host: string): Promise<Certificate> {
  "use cache";

  const cert = await probeCertificate(host);
  if (cert.validTo && cert.trusted) cacheLife({ stale: 3600, revalidate: 6 * 3600, expire: 24 * 3600 });
  else cacheLife({ stale: 60, revalidate: 300, expire: 900 });
  return cert;
}

function probeCertificate(host: string): Promise<Certificate> {
  return new Promise((done) => {
    const finish = (cert: Certificate) => {
      socket.destroy();
      done(cert);
    };
    const socket = connect({ host, port: 443, servername: host, rejectUnauthorized: false, timeout: 5000 }, () => {
      const peer = socket.getPeerCertificate();
      const validTo = peer?.valid_to ? new Date(peer.valid_to).toISOString() : null;
      const issuer = peer?.issuer?.O ?? peer?.issuer?.CN ?? null;
      finish({
        host,
        validTo,
        issuer: Array.isArray(issuer) ? issuer[0] : issuer,
        trusted: socket.authorized,
        error: socket.authorized ? null : String(socket.authorizationError ?? "not trusted"),
      });
    });
    socket.on("timeout", () =>
      finish({ host, validTo: null, issuer: null, trusted: false, error: "timed out" }),
    );
    socket.on("error", (error: NodeJS.ErrnoException) =>
      finish({ host, validTo: null, issuer: null, trusted: false, error: connectError(error) }),
    );
  });
}

export async function readCertificates(): Promise<Certificate[] | null> {
  if (!getDokployConfig()) return null;
  const result = await fetchDokploySnapshot();
  if (!result.ok) return null;
  return certificatesFor(result.snapshot.services);
}

export function certificatesFor(services: DokployService[]): Promise<Certificate[]> {
  const hosts = [
    ...new Set(services.flatMap((s) => s.domains.filter((d) => d.https).map((d) => d.host))),
  ].slice(0, 40);
  return Promise.all(hosts.map(certificate));
}

type RawServer = {
  id: number;
  name?: string;
  status?: string;
  server_type?: {
    name?: string;
    cores?: number;
    memory?: number;
    disk?: number;
    prices?: Array<{ location?: string; price_monthly?: { gross?: string }; price_per_tb_traffic?: { gross?: string } }>;
  };
  location?: { name?: string; city?: string; country?: string };
  datacenter?: { location?: { name?: string; city?: string; country?: string } };
  public_net?: { ipv4?: { ip?: string } | null };
  included_traffic?: number | null;
  outgoing_traffic?: number | null;
  ingoing_traffic?: number | null;
  backup_window?: string | null;
};

type RawImage = { type?: string; created?: string; created_from?: { id?: number } | null };

async function hetznerGet<T>(token: string, path: string): Promise<T> {
  const response = await fetch(`https://api.hetzner.cloud/v1${path}`, {
    headers: { authorization: `Bearer ${token}` },
    cache: "no-store",
    signal: AbortSignal.timeout(6000),
  });
  if (response.status === 401) throw new Error("Hetzner refused the token");
  if (!response.ok) throw new Error(`Hetzner answered ${response.status}`);
  return (await response.json()) as T;
}

async function findServer(token: string): Promise<RawServer> {
  const id = process.env.HETZNER_SERVER_ID?.trim();
  if (id) return (await hetznerGet<{ server: RawServer }>(token, `/servers/${encodeURIComponent(id)}`)).server;
  const { servers } = await hetznerGet<{ servers: RawServer[] }>(token, "/servers?per_page=50");
  if (servers.length === 1) return servers[0];
  const named = servers.find((s) => s.name === os.hostname());
  if (named) return named;
  throw new Error(
    servers.length === 0
      ? "The project has no servers"
      : `The project has ${servers.length} servers; set HETZNER_SERVER_ID`,
  );
}

type RawPricing = { pricing?: { primary_ips?: Array<{ type?: string; prices?: Array<{ location?: string; price_monthly?: { gross?: string } }> }> } };

function euros(value: string | undefined) {
  const n = Number.parseFloat(value ?? "");
  return Number.isFinite(n) ? n : null;
}

function serverCost(server: RawServer, location: string | undefined, pricing: RawPricing) {
  const prices = server.server_type?.prices;
  const entry = prices?.find((p) => p.location === location) ?? prices?.[0];
  const plan = euros(entry?.price_monthly?.gross);
  if (plan === null) return null;
  const ipPrices = pricing.pricing?.primary_ips?.find((p) => p.type === "ipv4")?.prices;
  const ip = ipPrices?.find((p) => p.location === location) ?? ipPrices?.[0];
  return {
    plan,
    backups: server.backup_window ? plan * 0.2 : 0,
    ipv4: server.public_net?.ipv4?.ip ? (euros(ip?.price_monthly?.gross) ?? 0) : 0,
    perTb: euros(entry?.price_per_tb_traffic?.gross),
  };
}

export async function readHetzner(): Promise<Hetzner | null> {
  const token = process.env.HETZNER_API_TOKEN?.trim();
  if (!token) return null;
  try {
    const server = await findServer(token);
    const [{ images }, pricing] = await Promise.all([
      hetznerGet<{ images: RawImage[] }>(token, "/images?type=backup&type=snapshot&sort=created:desc&per_page=50").catch(() => ({
        images: [] as RawImage[],
      })),
      hetznerGet<RawPricing>(token, "/pricing").catch(() => ({}) as RawPricing),
    ]);
    const latest = images.find((i) => i.created_from?.id === server.id && i.created);
    const place = server.location ?? server.datacenter?.location;
    const type = server.server_type;
    const cost = serverCost(server, place?.name, pricing);
    return {
      ok: true,
      name: server.name ?? String(server.id),
      status: server.status ?? "unknown",
      type: type?.name
        ? { name: type.name, cores: type.cores ?? 0, memory: type.memory ?? 0, disk: type.disk ?? 0 }
        : null,
      location: place?.city ? [place.city, place.country].filter(Boolean).join(", ") : null,
      ipv4: server.public_net?.ipv4?.ip ?? null,
      traffic: server.included_traffic
        ? {
            included: server.included_traffic,
            outgoing: server.outgoing_traffic ?? 0,
            incoming: server.ingoing_traffic ?? 0,
          }
        : null,
      backups: Boolean(server.backup_window),
      latestImage: latest?.created
        ? { kind: latest.type === "backup" ? "backup" : "snapshot", created: latest.created }
        : null,
      monthly: cost ? cost.plan + cost.backups + cost.ipv4 : null,
      cost,
    };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Couldn't reach Hetzner" };
  }
}

export async function readBackups(): Promise<Backups> {
  const dir = backupDir();
  try {
    const names = (await readdir(/*turbopackIgnore: true*/ dir)).filter(isBackupFile);
    const files = await Promise.all(
      names.map(async (name) => {
        const s = await stat(/*turbopackIgnore: true*/ join(/*turbopackIgnore: true*/ dir, name));
        return { name, at: s.mtime.toISOString(), size: s.size };
      }),
    );
    files.sort((a, b) => b.at.localeCompare(a.at));
    return { dir, count: files.length, latest: files[0] ?? null };
  } catch {
    return { dir, count: 0, latest: null };
  }
}

export type HostCheck = { status: HostStatus | null; path: string; error: string | null };

export async function readHostStatus(): Promise<HostCheck | null> {
  const path = process.env.HOST_STATUS_FILE?.trim() || "/host/status.json";
  if (process.env.NODE_ENV !== "production" && !process.env.HOST_STATUS_FILE) return null;
  try {
    const status = parseHostStatus(await readFile(/*turbopackIgnore: true*/ path, "utf8"));
    return { status, path, error: status ? null : "The file isn't valid" };
  } catch (error) {
    const missing = (error as NodeJS.ErrnoException).code === "ENOENT";
    return { status: null, path, error: missing ? "Not set up" : "Can't read the file" };
  }
}

export type Uptime = { host: string; url: string; status: number | null; ms: number | null; error: string | null };

async function probeSite(url: string): Promise<Uptime> {
  "use cache";
  cacheLife({ stale: 60, revalidate: 120, expire: 600 });

  const host = new URL(url).host;
  const started = performance.now();
  try {
    const response = await fetch(url, {
      method: "GET",
      redirect: "manual",
      cache: "no-store",
      headers: { "user-agent": "i-uptime" },
      signal: AbortSignal.timeout(8000),
    });
    await response.body?.cancel().catch(() => {});
    return { host, url, status: response.status, ms: Math.round(performance.now() - started), error: null };
  } catch (error) {
    const cause = (error as { cause?: { code?: string } }).cause?.code;
    const reason =
      error instanceof Error && error.name === "TimeoutError"
        ? "No answer in 8 seconds"
        : cause === "ENOTFOUND"
          ? "No DNS record"
          : cause === "ECONNREFUSED"
            ? "Connection refused"
            : "Can't connect";
    return { host, url, status: null, ms: null, error: reason };
  }
}

export function uptimeFor(services: DokployService[]): Promise<Uptime[]> {
  const urls = new Map<string, string>();
  for (const domain of services.flatMap((s) => s.domains)) {
    if (!urls.has(domain.host)) urls.set(domain.host, `${domain.https ? "https" : "http"}://${domain.host}/`);
  }
  return Promise.all([...urls.values()].slice(0, 40).map(probeSite));
}

export async function readUptime(): Promise<Uptime[] | null> {
  if (!getDokployConfig()) return null;
  const result = await fetchDokploySnapshot();
  if (!result.ok) return null;
  return uptimeFor(result.snapshot.services);
}
