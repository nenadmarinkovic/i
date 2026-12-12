import type { Backups, Certificate, Docker, Hetzner, Host, HostCheck, Uptime } from "@/lib/machine";
import { daysUntil, formatBytes, level, siteDown, type Level } from "@/lib/machine-parse";

export type ServerSection = "resources" | "system" | "backups" | "docker" | "certificates";

export type Finding = { tone: Level; text: string; section: ServerSection; count: number };

const percent = (fraction: number) => `${Math.round(fraction * 100)}%`;

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

function age(iso: string, now: number) {
  const hours = Math.round((now - Date.parse(iso)) / 3_600_000);
  return hours < 48 ? `${hours} hours ago` : `${Math.round(hours / 24)} days ago`;
}

export function diskTone(fraction: number) {
  return level(fraction, 0.8, 0.9);
}

export function memTone(fraction: number) {
  return level(fraction, 0.85, 0.95);
}

export function loadTone(host: Host) {
  return level(host.load[1] / host.cores, 1, 2);
}

export function swapTone(host: Host): Level {
  if (!host.swap || host.swap.total === 0) return "ok";
  const used = 1 - host.swap.free / host.swap.total;
  const mem = 1 - host.memory.available / host.memory.total;
  if (used < 0.9) return "ok";
  return (host.pressure.memory ?? 0) >= 5 || mem >= 0.85 ? "warn" : "ok";
}

export function memPressureTone(host: Host): Level {
  return host.pressure.memory === null ? "ok" : level(host.pressure.memory, 10, 30);
}

export function ioPressureTone(host: Host): Level {
  return host.pressure.io === null ? "ok" : level(host.pressure.io, 25, 50);
}

export const UNUSED_DOCKER_WARN = 10 * 1024 ** 3;

export function unusedDocker(docker: Docker | null): number {
  if (!docker?.ok) return 0;
  return (docker.images?.reclaimable ?? 0) + (docker.buildCache?.reclaimable ?? 0);
}

export function dockerUnusedTone(docker: Docker | null): Level {
  return unusedDocker(docker) >= UNUSED_DOCKER_WARN ? "warn" : "ok";
}

export const JOURNAL_WARN = 2 * 1024 ** 3;

export function hostCheckAge(check: HostCheck | null, now: number): number | null {
  return check?.status ? (now - Date.parse(check.status.checkedAt)) / 3_600_000 : null;
}

export function offsiteTone(hetzner: Hetzner | null, host: Host, now: number): Level {
  if (host.local) return "ok";
  if (!hetzner?.ok) return "warn";
  if (!hetzner.backups) return "warn";
  const latest = hetzner.latestImage ? Date.parse(hetzner.latestImage.created) : null;
  if (latest === null) return "warn";
  return level((now - latest) / 86_400_000, 8, 15);
}

export function uptimeTone(site: Uptime): Level {
  return siteDown(site.status) ? "bad" : "ok";
}

export function trafficTone(hetzner: Hetzner | null): Level {
  if (!hetzner?.ok || !hetzner.traffic) return "ok";
  return level(hetzner.traffic.outgoing / hetzner.traffic.included, 0.8, 0.95);
}

export function backupTone(backups: Backups, now: number): Level {
  if (!backups.latest) return "warn";
  return level((now - Date.parse(backups.latest.at)) / 3_600_000, 36, 72);
}

export function certTone(cert: Certificate, now: number): Level {
  if (!cert.validTo || !cert.trusted) return "bad";
  const days = daysUntil(cert.validTo, now);
  if (days < 7) return "bad";
  if (days < 14) return "warn";
  return "ok";
}

export function certIssue(cert: Certificate, now: number): string | null {
  if (!cert.validTo) return cert.error ?? "No certificate";
  const days = daysUntil(cert.validTo, now);
  if (days < 0) return "Certificate expired";
  if (!cert.trusted) return "Certificate not trusted";
  if (days < 14) return `Certificate ends in ${plural(days, "day")}`;
  return null;
}

export function byTone<T extends { tone: Level }>(list: T[]): T[] {
  const rank: Record<Level, number> = { bad: 0, warn: 1, ok: 2 };
  return [...list].sort((a, b) => rank[a.tone] - rank[b.tone]);
}

export function machineFindings(
  host: Host,
  docker: Docker | null,
  hetzner: Hetzner | null,
  backups: Backups,
  now: number,
  check: HostCheck | null = null,
): Finding[] {
  const found: Finding[] = [];
  for (const d of host.disks) {
    const used = 1 - d.free / d.total;
    const tone = diskTone(used);
    if (tone !== "ok")
      found.push({
        tone,
        text: `${host.disks.length > 1 ? `${d.label} disk` : "Disk"} ${percent(used)} full`,
        section: "resources",
        count: 1,
      });
  }
  const mem = 1 - host.memory.available / host.memory.total;
  if (memTone(mem) !== "ok") found.push({ tone: memTone(mem), text: `Memory ${percent(mem)} used`, section: "resources", count: 1 });
  if (loadTone(host) !== "ok")
    found.push({ tone: loadTone(host), text: `Load ${host.load[1].toFixed(1)} on ${host.cores} cores`, section: "resources", count: 1 });
  if (memPressureTone(host) !== "ok")
    found.push({
      tone: memPressureTone(host),
      text: `Short of memory ${Math.round(host.pressure.memory ?? 0)}% of the time`,
      section: "resources",
      count: 1,
    });
  else if (swapTone(host) !== "ok") found.push({ tone: "warn", text: "Swap full and memory tight", section: "resources", count: 1 });
  if (ioPressureTone(host) !== "ok")
    found.push({
      tone: ioPressureTone(host),
      text: `Disk busy, work waits ${Math.round(host.pressure.io ?? 0)}% of the time`,
      section: "resources",
      count: 1,
    });
  if (check?.status) {
    if (check.status.rebootRequired) found.push({ tone: "warn", text: "Restart needed after updates", section: "system", count: 1 });
    if (check.status.security > 0)
      found.push({ tone: "warn", text: `${plural(check.status.security, "security update")} waiting`, section: "system", count: check.status.security });
    if ((check.status.journalBytes ?? 0) >= JOURNAL_WARN)
      found.push({ tone: "warn", text: `System logs take ${formatBytes(check.status.journalBytes ?? 0)}`, section: "system", count: 1 });
    const hours = hostCheckAge(check, now) ?? 0;
    if (hours > 48) found.push({ tone: "warn", text: `Host check last ran ${age(check.status.checkedAt, now)}`, section: "system", count: 1 });
  } else if (check?.error && check.error !== "Not set up") {
    found.push({ tone: "warn", text: `Host check: ${check.error.toLowerCase()}`, section: "system", count: 1 });
  }
  const offsite = offsiteTone(hetzner, host, now);
  if (offsite !== "ok")
    found.push({
      tone: offsite,
      text: !hetzner?.ok
        ? "No off-site backup known"
        : !hetzner.backups
          ? "Hetzner backups are off"
          : hetzner.latestImage
            ? `Last off-site backup ${age(hetzner.latestImage.created, now)}`
            : "No Hetzner backup yet",
      section: "backups",
      count: 1,
    });
  if (dockerUnusedTone(docker) !== "ok")
    found.push({ tone: "warn", text: `${formatBytes(unusedDocker(docker))} of unused Docker images`, section: "docker", count: 1 });
  if (trafficTone(hetzner) !== "ok")
    found.push({ tone: trafficTone(hetzner), text: "Traffic near the limit", section: "resources", count: 1 });
  const backup = backupTone(backups, now);
  if (backup !== "ok")
    found.push({
      tone: backup,
      text: backups.latest ? `Last backup ${age(backups.latest.at, now)}` : "No backups found",
      section: "backups",
      count: 1,
    });
  if (docker?.ok === false) found.push({ tone: "warn", text: "Docker unreachable", section: "docker", count: 1 });
  if (docker?.ok && docker.problems.length > 0)
    found.push({
      tone: "bad",
      text: `${plural(docker.problems.length, "container")} in trouble`,
      section: "docker",
      count: docker.problems.length,
    });
  return byTone(found);
}

export function certificateFindings(certificates: Certificate[], now: number): Finding[] {
  const found: Finding[] = [];
  const broken = new Map<string, string[]>();
  for (const cert of certificates) {
    const tone = certTone(cert, now);
    if (tone === "ok") continue;
    if (!cert.validTo) {
      const reason = cert.error ?? "No certificate";
      broken.set(reason, [...(broken.get(reason) ?? []), cert.host]);
      continue;
    }
    const days = daysUntil(cert.validTo, now);
    found.push({
      tone,
      text:
        days < 0
          ? `${cert.host} expired`
          : !cert.trusted
            ? `${cert.host} isn't trusted`
            : `${cert.host} expires in ${plural(days, "day")}`,
      section: "certificates",
      count: 1,
    });
  }
  for (const [reason, hosts] of broken) {
    found.push({
      tone: "bad",
      text: hosts.length === 1 ? `${reason}: ${hosts[0]}` : `${reason} for ${plural(hosts.length, "domain")}`,
      section: "certificates",
      count: hosts.length,
    });
  }
  return byTone(found);
}

export function uptimeFindings(sites: Uptime[]): Finding[] {
  const down = sites.filter((site) => siteDown(site.status));
  if (down.length === 0) return [];
  if (down.length > 3)
    return [{ tone: "bad", text: `${plural(down.length, "site")} not answering`, section: "certificates", count: down.length }];
  return down.map((site) => ({
    tone: "bad" as const,
    text: `${site.host} ${site.status ? `answers ${site.status}` : "is down"}`,
    section: "certificates" as const,
    count: 1,
  }));
}
