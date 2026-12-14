import "server-only";

import { cacheLife } from "next/cache";

import { fetchDokploySnapshot, getDokployConfig } from "@/lib/dokploy";
import { certificatesFor, readBackups, readDocker, readHetzner, readHost, readHostStatus, uptimeFor } from "@/lib/machine";
import { siteDown, type Level } from "@/lib/machine-parse";
import { byTone, certIssue, machineFindings } from "@/lib/ops-findings";
import { readUsage } from "@/lib/usage";
import { usageFindings } from "@/lib/usage-parse";

export type OpsAlert = { tone: Level; text: string; href: string; count: number };

export type OpsAlerts = { server: OpsAlert[]; sites: OpsAlert[]; usage: OpsAlert[] };

async function sitesAlerts(): Promise<OpsAlert[]> {
  if (!getDokployConfig()) return [];
  const result = await fetchDokploySnapshot();
  if (!result.ok) return [{ tone: "warn", text: "Dokploy unreachable", href: "/sites", count: 1 }];
  const { services } = result.snapshot;
  const now = Date.parse(result.snapshot.fetchedAt);
  const alerts: OpsAlert[] = [];

  const failed = [...new Set(services.filter((s) => s.status === "error").map((s) => s.projectName))];
  for (const project of failed) alerts.push({ tone: "bad", text: `${project} deploy failed`, href: "/sites", count: 1 });

  const projectOf = new Map(services.flatMap((s) => s.domains.map((d) => [d.host, s.projectName] as const)));
  const down = new Set<string>();
  for (const site of await uptimeFor(services).catch(() => [])) {
    if (siteDown(site.status)) down.add(projectOf.get(site.host) ?? site.host);
  }
  if (down.size) alerts.push({ tone: "bad", text: `Not answering: ${[...down].join(", ")}`, href: "/server#certificates", count: down.size });
  const byReason = new Map<string, Set<string>>();
  for (const cert of await certificatesFor(services).catch(() => [])) {
    const reason = certIssue(cert, now);
    if (!reason) continue;
    const project = projectOf.get(cert.host) ?? cert.host;
    byReason.set(reason, (byReason.get(reason) ?? new Set()).add(project));
  }
  for (const [reason, projects] of byReason) {
    alerts.push({
      tone: reason.startsWith("Certificate ends") ? "warn" : "bad",
      text: `${reason}: ${[...projects].join(", ")}`,
      href: "/sites",
      count: projects.size,
    });
  }
  return byTone(alerts);
}

async function serverAlerts(): Promise<OpsAlert[]> {
  const [host, docker, hetzner, backups, check] = await Promise.all([
    readHost({ cpu: false }),
    readDocker(),
    readHetzner(),
    readBackups(),
    readHostStatus(),
  ]);
  return machineFindings(host, docker, hetzner, backups, host.checkedAt, check).map((f) => ({
    tone: f.tone,
    text: f.text,
    href: `/server#${f.section}`,
    count: f.count,
  }));
}

async function usageAlerts(): Promise<OpsAlert[]> {
  return usageFindings(await readUsage()).map((f) => ({ tone: f.tone, text: f.text, href: `/usage#${f.service}`, count: 1 }));
}

export async function opsAlerts(): Promise<OpsAlerts> {
  "use cache";
  cacheLife({ stale: 60, revalidate: 300, expire: 3600 });

  const [server, sites, usage] = await Promise.all([
    serverAlerts().catch(() => []),
    sitesAlerts().catch(() => []),
    usageAlerts().catch(() => []),
  ]);
  return { server, sites, usage };
}

export function opsAlertsWithin(ms: number): Promise<OpsAlerts | null> {
  return Promise.race([
    opsAlerts().catch(() => null),
    new Promise<null>((done) => setTimeout(() => done(null), ms)),
  ]);
}
