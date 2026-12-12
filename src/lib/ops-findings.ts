import type { Backups, Certificate, Docker, Hetzner, Host } from "@/lib/machine";
import { daysUntil, level, type Level } from "@/lib/machine-parse";

export type ServerSection = "resources" | "backups" | "docker" | "certificates";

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
