import "server-only";

import { lookup } from "node:dns/promises";
import { BlockList, isIP } from "node:net";

import { db } from "@/lib/db";

export type Favicon = { type: string; data: Uint8Array } | null;

const MAX_ICON = 200_000;
const MAX_HTML = 300_000;
const FOUND_FOR = 30 * 24 * 60 * 60 * 1000;
const MISSING_FOR = 24 * 60 * 60 * 1000;

const read = db.prepare(
  "SELECT type, data, fetched_at AS fetchedAt FROM favicons WHERE host = ?",
);
const write = db.prepare(
  "INSERT INTO favicons (host, type, data, fetched_at) VALUES (?, ?, ?, ?) ON CONFLICT(host) DO UPDATE SET type = excluded.type, data = excluded.data, fetched_at = excluded.fetched_at",
);
const known = db.prepare(
  "SELECT 1 FROM bookmarks WHERE url LIKE 'http://' || ? || '/%' OR url LIKE 'https://' || ? || '/%' OR url LIKE 'http://' || ? || ':%' OR url LIKE 'https://' || ? || ':%' LIMIT 1",
);

const pending = new Map<string, Promise<Favicon>>();

const siteHosts: Set<string> = ((globalThis as { __siteHosts?: Set<string> }).__siteHosts ??= new Set());

export function allowSiteHosts(hosts: string[]) {
  for (const host of hosts) siteHosts.add(host.toLowerCase());
}

export function isAllowedHost(host: string) {
  if (!/^[a-z0-9.-]+$/i.test(host) || isIP(host) || !host.includes("."))
    return false;
  if (/(^|\.)(localhost|local|internal|lan|home|arpa)$/i.test(host))
    return false;
  return siteHosts.has(host) || Boolean(known.get(host, host, host, host));
}

async function readCapped(response: Response, cap: number, truncate = false) {
  const length = Number(response.headers.get("content-length") ?? 0);
  if ((!truncate && length > cap) || !response.body) return null;
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    chunks.push(value);
    if (size > cap) {
      await reader.cancel();
      if (!truncate) return null;
      break;
    }
  }
  return Buffer.concat(chunks);
}

const BLOCKED = new BlockList();
for (const [net, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["224.0.0.0", 3],
] as const)
  BLOCKED.addSubnet(net, prefix, "ipv4");
for (const [net, prefix] of [
  ["::", 127],
  ["64:ff9b::", 96],
  ["fc00::", 7],
  ["fe80::", 10],
  ["ff00::", 8],
] as const)
  BLOCKED.addSubnet(net, prefix, "ipv6");

async function reachable(url: URL) {
  if (url.protocol !== "https:" && url.protocol !== "http:") return false;
  if (url.port && url.port !== "80" && url.port !== "443") return false;
  if (url.username || url.password || isIP(url.hostname) || !url.hostname.includes(".")) return false;
  try {
    const found = await lookup(url.hostname, { all: true, verbatim: true });
    return found.length > 0 && found.every(({ address, family }) => {
      const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address)?.[1];
      return mapped ? !BLOCKED.check(mapped, "ipv4") : !BLOCKED.check(address, family === 6 ? "ipv6" : "ipv4");
    });
  } catch {
    return false;
  }
}

async function get(url: string) {
  const signal = AbortSignal.timeout(5000);
  let next = new URL(url);
  for (let hop = 0; hop < 5; hop++) {
    if (!(await reachable(next))) throw new Error("Blocked address");
    const response = await fetch(next, {
      redirect: "manual",
      signal,
      headers: {
        "user-agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        accept: "text/html,image/*;q=0.9,*/*;q=0.8",
      },
    });
    const location = response.headers.get("location");
    if (response.status < 300 || response.status >= 400 || !location) return response;
    await response.body?.cancel().catch(() => {});
    next = new URL(location, next);
  }
  throw new Error("Too many redirects");
}

async function icon(url: string): Promise<Favicon> {
  try {
    const response = await get(url);
    const type = (response.headers.get("content-type") ?? "")
      .split(";")[0]
      .trim()
      .toLowerCase();
    if (!response.ok || !type.startsWith("image/")) return null;
    const data = await readCapped(response, MAX_ICON);
    return data && data.byteLength > 0 ? { type, data } : null;
  } catch {
    return null;
  }
}

function declared(html: string, base: string) {
  const tags = html.match(/<link\b[^>]*>/gi) ?? [];
  const ranked = tags
    .map((tag) => {
      const rel =
        /\brel\s*=\s*["']?([^"'>]+)/i.exec(tag)?.[1]?.toLowerCase() ?? "";
      const href = /\bhref\s*=\s*["']?([^"'\s>]+)/i.exec(tag)?.[1];
      if (!href || !rel.includes("icon") || rel.includes("mask")) return null;
      const rank = rel.includes("apple-touch") ? 1 : 0;
      try {
        return { url: new URL(href.replace(/&amp;/g, "&"), base).href, rank };
      } catch {
        return null;
      }
    })
    .filter((item): item is { url: string; rank: number } => item !== null)
    .filter(
      (item) =>
        item.url.startsWith("https://") || item.url.startsWith("http://"),
    );
  return ranked.sort((a, b) => a.rank - b.rank).map((item) => item.url);
}

async function discover(host: string): Promise<Favicon> {
  const origin = `https://${host}`;
  try {
    const page = await get(`${origin}/`);
    if (page.ok && (page.headers.get("content-type") ?? "").includes("html")) {
      const body = await readCapped(page, MAX_HTML, true);
      if (body) {
        for (const url of declared(
          body.toString("utf8"),
          page.url || origin,
        ).slice(0, 3)) {
          const found = await icon(url);
          if (found) return found;
        }
      }
    }
  } catch {}
  return icon(`${origin}/favicon.ico`);
}

export async function favicon(host: string): Promise<Favicon> {
  const cached = read.get(host) as
    | { type: string | null; data: Uint8Array | null; fetchedAt: string }
    | undefined;
  if (cached) {
    const age = Date.now() - Date.parse(cached.fetchedAt);
    if (cached.data && cached.type && age < FOUND_FOR)
      return { type: cached.type, data: cached.data };
    if (!cached.data && age < MISSING_FOR) return null;
  }
  const running = pending.get(host);
  if (running) return running;
  const task = discover(host)
    .then((found) => {
      write.run(
        host,
        found?.type ?? null,
        found ? found.data : null,
        new Date().toISOString(),
      );
      return found;
    })
    .finally(() => pending.delete(host));
  pending.set(host, task);
  return task;
}
