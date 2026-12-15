import "server-only";

import { fetchDokploySnapshot, getDokployConfig } from "@/lib/dokploy";
import {
  certificatesFor,
  readBackups,
  readDocker,
  readHetzner,
  readHost,
  type Certificate,
} from "@/lib/machine";
import { daysUntil, formatBytes, formatUptime } from "@/lib/machine-parse";

const pct = (fraction: number) => `${Math.round(fraction * 100)}%`;

const age = (iso: string, now: number) => {
  const hours = Math.round((now - Date.parse(iso)) / 3_600_000);
  return hours < 48 ? `${hours}h ago` : `${Math.round(hours / 24)} days ago`;
};

export async function serverStatus(): Promise<string> {
  const [host, docker, hetzner, backups] = await Promise.all([readHost(), readDocker(), readHetzner(), readBackups()]);
  const now = host.checkedAt;
  const lines: string[] = [];

  lines.push(
    host.local
      ? `Note: i is running in development on their ${host.local.kind}, so the machine numbers below are that ${host.local.kind}'s, not the Hetzner server's.`
      : "Machine numbers are from the production server i runs on.",
  );
  lines.push(`Host ${host.hostname}, ${host.kernel}, ${host.cores} cores${host.cpuModel ? ` (${host.cpuModel})` : ""}, up ${formatUptime(host.uptime)}.`);
  for (const d of host.disks) {
    lines.push(`Disk ${d.label} (${d.path}): ${pct(1 - d.free / d.total)} used, ${formatBytes(d.total - d.free)} of ${formatBytes(d.total)}, ${formatBytes(d.free)} free.`);
  }
  const used = host.memory.total - host.memory.available;
  lines.push(`Memory: ${pct(used / host.memory.total)} used, ${formatBytes(used)} of ${formatBytes(host.memory.total)}.`);
  lines.push(
    host.swap
      ? `Swap: ${pct(1 - host.swap.free / host.swap.total)} used, ${formatBytes(host.swap.total - host.swap.free)} of ${formatBytes(host.swap.total)}. Linux leaves idle pages in swap until they are needed, so full swap on its own is normal; it only matters when memory is also nearly full or the machine is constantly swapping, which these numbers can't show.`
      : "Swap: none configured or not readable.",
  );
  lines.push(
    `CPU: ${host.cpu === null ? "unknown" : pct(host.cpu)} busy right now; load average ${host.load.map((n) => n.toFixed(2)).join(" / ")} over 1 / 5 / 15 minutes.`,
  );

  lines.push(
    backups.latest
      ? `Database backups: newest ${age(backups.latest.at, now)} (${formatBytes(backups.latest.size)}), ${backups.count} kept in ${backups.dir}.`
      : `Database backups: none found in ${backups.dir}.`,
  );

  if (docker === null) lines.push("Docker: not connected (no host check snapshot or socket).");
  else if (!docker.ok) lines.push(`Docker: unreachable (${docker.error}).`);
  else {
    lines.push(`Docker: ${docker.running} containers running.`);
    for (const c of docker.problems) lines.push(`Docker problem: ${c.name} is ${c.state}, ${c.status}.`);
    if (docker.images) lines.push(`Docker images: ${formatBytes(docker.images.size)} in ${docker.images.count} images, about ${formatBytes(docker.images.reclaimable)} unused.`);
    if (docker.buildCache) lines.push(`Docker build cache: ${formatBytes(docker.buildCache.size)}, ${formatBytes(docker.buildCache.reclaimable)} reclaimable.`);
  }

  if (hetzner === null) lines.push("Hetzner: not connected.");
  else if (!hetzner.ok) lines.push(`Hetzner: ${hetzner.error}.`);
  else {
    const type = hetzner.type ? `${hetzner.type.name.toUpperCase()} (${hetzner.type.cores} vCPU, ${hetzner.type.memory} GB RAM, ${hetzner.type.disk} GB disk)` : "unknown plan";
    lines.push(`Hetzner server ${hetzner.name}: ${hetzner.status}, ${type}${hetzner.location ? `, in ${hetzner.location}` : ""}${hetzner.ipv4 ? `, IPv4 ${hetzner.ipv4}` : ""}.`);
    if (hetzner.traffic)
      lines.push(`Traffic this month: ${formatBytes(hetzner.traffic.outgoing)} out of ${formatBytes(hetzner.traffic.included)} included, ${formatBytes(hetzner.traffic.incoming)} in.`);
    lines.push(`Hetzner backups: ${hetzner.backups ? "on" : "off"}${hetzner.latestImage ? `; latest ${hetzner.latestImage.kind} ${age(hetzner.latestImage.created, now)}` : ""}.`);
  }

  lines.push("The Server page flags disk over 80%, memory over 85%, load above 1 per core, backups older than 36 hours. Swap usage is shown but never flagged.");
  return lines.join("\n");
}

function certLine(cert: Certificate, now: number) {
  if (!cert.validTo) return `${cert.host}: ${cert.error ?? "no certificate"}`;
  const days = daysUntil(cert.validTo, now);
  return `${cert.host}: certificate ${days < 0 ? "expired" : `valid ${days} more days`} (${cert.issuer ?? "unknown issuer"})${cert.trusted ? "" : `, not trusted: ${cert.error}`}`;
}

export async function sitesStatus(): Promise<string> {
  if (!getDokployConfig()) return "Dokploy is not connected, so there is no data about their sites.";
  const result = await fetchDokploySnapshot();
  if (!result.ok) return `Couldn't reach Dokploy: ${result.error}`;
  const { services } = result.snapshot;
  const now = Date.parse(result.snapshot.fetchedAt);
  const certs = new Map((await certificatesFor(services).catch(() => [])).map((c) => [c.host, c]));

  const projects = new Map<string, typeof services>();
  for (const s of services) projects.set(s.projectName, [...(projects.get(s.projectName) ?? []), s]);

  const blocks = [...projects].map(([name, list]) => {
    const lines = [`Site "${name}":`];
    for (const s of list) {
      const deploy = s.lastDeploy
        ? `last deploy ${s.lastDeploy.status === "error" ? "FAILED" : s.lastDeploy.status === "running" ? "in progress" : "ok"}${s.lastDeploy.at ? ` ${age(s.lastDeploy.at, now)}` : ""}: "${s.lastDeploy.title}"`
        : "no deploys";
      const what = s.type === "application" || s.type === "compose" ? s.type : `${s.type} database${s.image ? ` (${s.image})` : ""}`;
      lines.push(`- ${s.name}, ${what}, status ${s.status}, ${deploy}`);
      for (const d of s.domains) {
        const cert = certs.get(d.host);
        lines.push(`  domain ${d.https ? "https" : "http"}://${d.host}${cert ? ` — ${certLine(cert, now)}` : ""}`);
      }
    }
    return lines.join("\n");
  });

  return [`${projects.size} sites in Dokploy, checked just now.`, ...blocks].join("\n\n");
}
