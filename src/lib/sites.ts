import type { DokployService, DokployServiceType, DokployStatus } from "@/lib/dokploy";
import type { Certificate, Uptime } from "@/lib/machine";
import { siteDown } from "@/lib/machine-parse";
import { certIssue } from "@/lib/ops-findings";

export type Issue = { text: string; hosts: string[]; tone: "alert" | "caution" };

export type SiteState = "failed" | "deploying" | "alert" | "caution" | "stopped" | "healthy";

export type ProjectGroup = {
  id: string;
  name: string;
  projectId: string;
  environmentId: string | null;
  services: DokployService[];
};

const TYPE_ORDER: Record<DokployServiceType, number> = {
  application: 0,
  compose: 1,
  postgres: 2,
  mysql: 3,
  mariadb: 4,
  mongo: 5,
  redis: 6,
};

export const STATUS_RANK: Record<DokployStatus, number> = { error: 0, running: 1, done: 2, idle: 3 };

export const STATE_LABEL: Record<SiteState, string> = {
  failed: "Deploy failed",
  deploying: "Deploying",
  alert: "Deployed, but a domain has a problem",
  caution: "Deployed, a certificate ends soon",
  stopped: "Stopped",
  healthy: "Healthy",
};

export function isDatabase(s: DokployService) {
  return s.type !== "application" && s.type !== "compose";
}

export function groupByProject(list: DokployService[]): ProjectGroup[] {
  const map = new Map<string, ProjectGroup>();
  for (const s of list) {
    const key = s.projectId || `__${s.projectName}`;
    let group = map.get(key);
    if (!group) {
      group = {
        id: key,
        name: s.projectName,
        projectId: s.projectId,
        environmentId: s.environmentId,
        services: [],
      };
      map.set(key, group);
    }
    group.services.push(s);
    group.environmentId ??= s.environmentId;
  }
  for (const group of map.values()) {
    group.services.sort(
      (a, b) => TYPE_ORDER[a.type] - TYPE_ORDER[b.type] || a.name.localeCompare(b.name),
    );
  }
  return Array.from(map.values());
}

export function projectUrl(base: string, group: ProjectGroup): string | null {
  if (!group.projectId) return null;
  const project = `${base}/dashboard/project/${group.projectId}`;
  return group.environmentId ? `${project}/environment/${group.environmentId}` : project;
}

export function domainUrl(d: DokployService["domains"][number]) {
  return `${d.https ? "https" : "http"}://${d.host}${d.path && d.path !== "/" ? d.path : ""}`;
}

export function bareHost(host: string) {
  return host.replace(/^www\./, "");
}

export function liveSite(group: ProjectGroup): { host: string; url: string } | null {
  const domains = group.services.filter((s) => !isDatabase(s)).flatMap((s) => s.domains);
  const pick =
    domains.find((d) => d.https && !d.host.startsWith("www.")) ??
    domains.find((d) => d.https) ??
    domains[0];
  return pick ? { host: bareHost(pick.host), url: domainUrl(pick) } : null;
}

export function primaryService(group: ProjectGroup): DokployService | null {
  const apps = group.services.filter((s) => !isDatabase(s));
  return apps.find((s) => s.domains.length > 0) ?? apps[0] ?? null;
}

export function projectStatus(group: ProjectGroup): DokployStatus {
  const statuses = new Set(group.services.map((s) => s.status));
  if (statuses.has("error")) return "error";
  if (statuses.has("running")) return "running";
  const apps = group.services.filter((s) => !isDatabase(s));
  if (apps.length > 0 && apps.every((s) => s.status === "idle")) return "idle";
  return "done";
}

export function siteState(status: DokployStatus, issues: Issue[]): SiteState {
  if (status === "error") return "failed";
  if (status === "running") return "deploying";
  if (issues.some((i) => i.tone === "alert")) return "alert";
  if (issues.length > 0) return "caution";
  if (status === "idle") return "stopped";
  return "healthy";
}

export function lastActivity(group: ProjectGroup) {
  const primary = primaryService(group);
  return primary?.updatedAt ?? group.services.map((s) => s.updatedAt).filter(Boolean).sort().at(-1) ?? null;
}

export function sortProjects(groups: ProjectGroup[]) {
  return [...groups].sort(
    (a, b) =>
      STATUS_RANK[projectStatus(a)] - STATUS_RANK[projectStatus(b)] ||
      Date.parse(lastActivity(b) ?? "") - Date.parse(lastActivity(a) ?? "") ||
      a.name.localeCompare(b.name),
  );
}

export function daysLeft(cert: Certificate, now: number) {
  if (!cert.validTo) return null;
  const end = Date.parse(cert.validTo);
  return Number.isFinite(end) ? Math.floor((end - now) / 86_400_000) : null;
}

export function siteCert(group: ProjectGroup, certs: Map<string, Certificate>, now: number) {
  const days = group.services
    .flatMap((s) => s.domains)
    .map((d) => certs.get(d.host))
    .filter((c): c is Certificate => !!c)
    .map((c) => daysLeft(c, now))
    .filter((d): d is number => d !== null);
  return days.length > 0 ? Math.min(...days) : null;
}

export function siteIssues(
  group: ProjectGroup,
  certs: Map<string, Certificate>,
  uptime: Map<string, Uptime>,
  now: number,
): Issue[] {
  const byText = new Map<string, string[]>();
  const add = (text: string, host: string) => {
    if (!byText.get(text)?.includes(host)) byText.set(text, [...(byText.get(text) ?? []), host]);
  };
  for (const s of group.services) {
    for (const d of s.domains) {
      const probe = uptime.get(d.host);
      if (probe && siteDown(probe.status)) add("Not answering", d.host);
      const cert = certs.get(d.host);
      const text = cert ? certIssue(cert, now) : null;
      if (text) add(text, d.host);
    }
  }
  return [...byText].map(([text, hosts]) => ({
    text,
    hosts,
    tone: text.startsWith("Certificate ends") ? "caution" : "alert",
  }));
}
