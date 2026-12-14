import {
  Alert02Icon,
  AnalyticsUpIcon,
  ArrowUpRight01Icon,
  CheckmarkCircle02Icon,
  Clock01Icon,
  CloudServerIcon,
  Database01Icon,
  GitBranchIcon,
  GitCommitIcon,
  LinkSquare02Icon,
  Loading03Icon,
  PackageIcon,
  SquareLock02Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import { format } from "date-fns";
import type { ReactNode } from "react";

import { CommitMessage } from "@/components/commit-message";
import { Empty, ListPage, Numbers, Panel } from "@/components/item-row";
import { Badge } from "@/components/ui/badge";
import { Poll, RefreshButton } from "@/components/refresh-button";
import { SiteFavicon } from "@/components/site-favicon";
import {
  fetchDokploySnapshot,
  getDokployConfig,
  type DokployService,
  type DokployServiceType,
  type DokployStatus,
} from "@/lib/dokploy";
import { allowSiteHosts } from "@/lib/favicons";
import { certificatesFor, uptimeFor, type Certificate, type Uptime } from "@/lib/machine";
import { siteDown } from "@/lib/machine-parse";
import { certIssue } from "@/lib/ops-findings";
import { cn } from "@/lib/utils";

type Issue = { text: string; hosts: string[]; tone: "alert" | "caution" };

type SiteState = "failed" | "deploying" | "alert" | "caution" | "stopped" | "healthy";

type ProjectGroup = {
  id: string;
  name: string;
  projectId: string;
  environmentId: string | null;
  services: DokployService[];
};

type Text = { text: string; href?: string; title?: string };

const TYPE_ORDER: Record<DokployServiceType, number> = {
  application: 0,
  compose: 1,
  postgres: 2,
  mysql: 3,
  mariadb: 4,
  mongo: 5,
  redis: 6,
};

const TYPE_LABEL: Record<DokployServiceType, string> = {
  application: "App",
  compose: "Compose",
  postgres: "Postgres",
  mysql: "MySQL",
  mariadb: "MariaDB",
  mongo: "Mongo",
  redis: "Redis",
};

const LINK =
  "rounded-md outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/35";

function isDatabase(s: DokployService) {
  return s.type !== "application" && s.type !== "compose";
}

function groupByProject(list: DokployService[]): ProjectGroup[] {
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

function projectUrl(base: string, group: ProjectGroup): string | null {
  if (!group.projectId) return null;
  const project = `${base}/dashboard/project/${group.projectId}`;
  return group.environmentId ? `${project}/environment/${group.environmentId}` : project;
}

function domainUrl(d: DokployService["domains"][number]) {
  return `${d.https ? "https" : "http"}://${d.host}${d.path && d.path !== "/" ? d.path : ""}`;
}

function bareHost(host: string) {
  return host.replace(/^www\./, "");
}

function liveSite(group: ProjectGroup): { host: string; url: string } | null {
  const domains = group.services.filter((s) => !isDatabase(s)).flatMap((s) => s.domains);
  const pick =
    domains.find((d) => d.https && !d.host.startsWith("www.")) ??
    domains.find((d) => d.https) ??
    domains[0];
  return pick ? { host: bareHost(pick.host), url: domainUrl(pick) } : null;
}

function relativeTime(iso: string | null, now: number): string | null {
  if (!iso) return null;
  const then = Date.parse(iso);
  if (!Number.isFinite(then)) return null;
  const mins = Math.round((now - then) / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.round(days / 30);
  if (months < 12) return `${months}mo ago`;
  return `${Math.round(months / 12)}y ago`;
}

function plural(n: number, word: string) {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

function primaryService(group: ProjectGroup): DokployService | null {
  const apps = group.services.filter((s) => !isDatabase(s));
  return apps.find((s) => s.domains.length > 0) ?? apps[0] ?? null;
}

function projectStatus(group: ProjectGroup): DokployStatus {
  const statuses = new Set(group.services.map((s) => s.status));
  if (statuses.has("error")) return "error";
  if (statuses.has("running")) return "running";
  const apps = group.services.filter((s) => !isDatabase(s));
  if (apps.length > 0 && apps.every((s) => s.status === "idle")) return "idle";
  return "done";
}

function siteState(status: DokployStatus, issues: Issue[]): SiteState {
  if (status === "error") return "failed";
  if (status === "running") return "deploying";
  if (issues.some((i) => i.tone === "alert")) return "alert";
  if (issues.length > 0) return "caution";
  if (status === "idle") return "stopped";
  return "healthy";
}

const STATE_LABEL: Record<SiteState, string> = {
  failed: "Deploy failed",
  deploying: "Deploying",
  alert: "Deployed, but a domain has a problem",
  caution: "Deployed, a certificate ends soon",
  stopped: "Stopped",
  healthy: "Healthy",
};

function lastActivity(group: ProjectGroup) {
  const primary = primaryService(group);
  return primary?.updatedAt ?? group.services.map((s) => s.updatedAt).filter(Boolean).sort().at(-1) ?? null;
}

const STATUS_RANK: Record<DokployStatus, number> = { error: 0, running: 1, done: 2, idle: 3 };

function sortProjects(groups: ProjectGroup[]) {
  return [...groups].sort(
    (a, b) =>
      STATUS_RANK[projectStatus(a)] - STATUS_RANK[projectStatus(b)] ||
      Date.parse(lastActivity(b) ?? "") - Date.parse(lastActivity(a) ?? "") ||
      a.name.localeCompare(b.name),
  );
}

type Part = Text & { icon: IconSvgElement; failed: boolean; deploying: boolean };

function servicePart(s: DokployService): Part {
  const failed = s.status === "error";
  const deploying = s.status === "running";
  if (isDatabase(s)) {
    const version = s.image?.split(":")[1]?.split("-")[0];
    const name = version ? `${TYPE_LABEL[s.type]} ${version}` : TYPE_LABEL[s.type];
    const port = s.database?.externalPort;
    return {
      icon: Database01Icon,
      text: port ? `${name} on :${port}` : name,
      title: [s.image, s.database?.user && `user ${s.database.user}`, port ? `public port ${port}` : "internal only"]
        .filter(Boolean)
        .join(" · "),
      failed,
      deploying,
    };
  }
  const repo =
    s.source?.kind && s.source.kind !== "docker" && s.source.kind !== "raw" ? s.source.label : null;
  const replicas = s.replicas !== null && s.replicas > 1 ? ` ×${s.replicas}` : "";
  if (repo) {
    const [path, branch] = repo.split("@");
    const name = path.split("/").pop() || s.name;
    const onBranch = branch && branch !== "main" && branch !== "master" ? ` @${branch}` : "";
    return {
      icon: GitBranchIcon,
      text: `${name}${onBranch}${replicas}`,
      href: s.source?.url ?? undefined,
      title: repo,
      failed,
      deploying,
    };
  }
  const domain = s.domains[0];
  return {
    icon: PackageIcon,
    text: `${s.name}${replicas}`,
    href: domain ? domainUrl(domain) : undefined,
    title: domain ? domain.host : s.image ?? undefined,
    failed,
    deploying,
  };
}

const STATE_PILL: Record<SiteState, { text: string; variant: "positive" | "live" | "alert" | "caution" | "outline" }> = {
  healthy: { text: "Live", variant: "positive" },
  deploying: { text: "Deploying", variant: "live" },
  failed: { text: "Failed", variant: "alert" },
  alert: { text: "Domain issue", variant: "alert" },
  caution: { text: "Renew soon", variant: "caution" },
  stopped: { text: "Stopped", variant: "outline" },
};

function StatePill({ state }: { state: SiteState }) {
  const pill = STATE_PILL[state];
  return (
    <Badge variant={pill.variant} title={STATE_LABEL[state]} className={cn("shrink-0 gap-1.5", state === "stopped" && "text-muted-foreground")}>
      {state === "deploying" ? (
        <HugeiconsIcon icon={Loading03Icon} strokeWidth={2} className="animate-spin motion-reduce:animate-none" />
      ) : state === "failed" ? (
        <HugeiconsIcon icon={Alert02Icon} strokeWidth={2} />
      ) : (
        <span aria-hidden className="relative flex size-1.5">
          {state === "healthy" && (
            <span className="absolute inset-0 animate-ping rounded-full bg-positive/60 [animation-duration:2.4s] motion-reduce:animate-none" />
          )}
          <span className="relative size-1.5 rounded-full bg-current" />
        </span>
      )}
      {pill.text}
    </Badge>
  );
}

const CHIP = "inline-flex max-w-full min-w-0 items-center gap-1.5";

function Chip({
  icon,
  children,
  title,
  className,
}: {
  icon: IconSvgElement;
  children: ReactNode;
  title?: string;
  className?: string;
}) {
  return (
    <span title={title} className={cn(CHIP, className)}>
      <HugeiconsIcon icon={icon} size={13} strokeWidth={1.75} className="shrink-0 opacity-70" />
      <span className="truncate">{children}</span>
    </span>
  );
}

function PartItem({ part }: { part: Part }) {
  const content = (
    <>
      <HugeiconsIcon icon={part.icon} size={13} strokeWidth={1.75} className="shrink-0 opacity-70" />
      <span className="truncate">{part.text}</span>
      {part.failed && <span className="shrink-0 font-medium">failed</span>}
      {part.deploying && <span className="shrink-0 font-medium">deploying</span>}
    </>
  );
  const className = cn(
    CHIP,
    part.failed && "text-alert-ink",
    part.deploying && "text-live-ink",
  );
  if (part.href)
    return (
      <a
        href={part.href}
        target="_blank"
        rel="noopener noreferrer"
        title={part.title ?? part.href}
        className={cn(LINK, className)}
      >
        {content}
      </a>
    );
  return (
    <span title={part.title} className={className}>
      {content}
    </span>
  );
}

function daysLeft(cert: Certificate, now: number) {
  if (!cert.validTo) return null;
  const end = Date.parse(cert.validTo);
  return Number.isFinite(end) ? Math.floor((end - now) / 86_400_000) : null;
}

function siteCert(group: ProjectGroup, certs: Map<string, Certificate>, now: number) {
  const days = group.services
    .flatMap((s) => s.domains)
    .map((d) => certs.get(d.host))
    .filter((c): c is Certificate => !!c)
    .map((c) => daysLeft(c, now))
    .filter((d): d is number => d !== null);
  return days.length > 0 ? Math.min(...days) : null;
}

function siteIssues(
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

function siteId(group: ProjectGroup) {
  return `site-${group.id.replace(/[^\w-]/g, "")}`;
}

function SiteCard({
  group,
  dokployUrl,
  now,
  issues,
  certDays,
}: {
  group: ProjectGroup;
  dokployUrl: string;
  now: number;
  issues: Issue[];
  certDays: number | null;
}) {
  const live = liveSite(group);
  const dokploy = projectUrl(dokployUrl, group);
  const state = siteState(projectStatus(group), issues);
  const primary = primaryService(group);
  const activity = lastActivity(group);
  const commit = primary?.lastDeploy?.title;
  const parts = group.services.map(servicePart);
  const when = relativeTime(activity, now);

  return (
    <li
      id={siteId(group)}
      className={cn(
        "group/site surface-soft flex min-w-0 scroll-mt-24 flex-col gap-4 p-5 transition-shadow",
        state === "failed" && "shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--alert)_35%,transparent)]",
        state === "deploying" && "shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--live)_35%,transparent)]",
      )}
    >
      <div className="flex items-start gap-3.5">
        <SiteFavicon host={live?.host ?? null} />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5 pt-0.5">
          <h2 className="truncate text-base font-medium">{group.name}</h2>
          {live ? (
            <a
              href={live.url}
              target="_blank"
              rel="noopener noreferrer"
              className={cn(LINK, "group/host inline-flex min-w-0 items-center gap-1 self-start text-sm text-live-ink hover:text-live-ink")}
            >
              <span className="truncate">{live.host}</span>
              <HugeiconsIcon
                icon={ArrowUpRight01Icon}
                size={14}
                strokeWidth={2}
                className="shrink-0 transition-transform group-hover/host:translate-x-0.5 group-hover/host:-translate-y-0.5"
              />
            </a>
          ) : (
            <span className="text-sm text-faint">No public domain</span>
          )}
        </div>
        <StatePill state={state} />
      </div>
      {commit && commit !== "Manual deployment" ? (
        <div className="flex min-w-0 items-center gap-2 text-sm">
          <HugeiconsIcon icon={GitCommitIcon} size={15} strokeWidth={1.75} className="shrink-0 text-faint" />
          <CommitMessage message={commit} className="min-w-0 text-foreground/80" />
        </div>
      ) : null}
      {issues.length > 0 && (
        <ul className="flex flex-col gap-1 text-sm">
          {issues.map((issue) => (
            <li
              key={issue.text}
              title={issue.hosts.join(", ")}
              className={cn("flex items-center gap-2", issue.tone === "alert" ? "text-alert-ink" : "text-caution-ink")}
            >
              <HugeiconsIcon icon={Alert02Icon} size={15} strokeWidth={1.75} className="shrink-0" />
              <span className="truncate">
                {issue.text} · {issue.hosts.join(", ")}
              </span>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-auto flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1.5 text-[0.8125rem] text-faint">
        {when && (
          <Chip icon={Clock01Icon} title={activity ? `Deployed ${format(new Date(activity), "d MMM yyyy, HH:mm")}` : undefined}>
            {when}
          </Chip>
        )}
        {certDays !== null && (
          <Chip
            icon={SquareLock02Icon}
            title="Days until the certificate ends"
            className={cn(certDays < 14 && "text-caution-ink", certDays < 0 && "text-alert-ink")}
          >
            {certDays < 0 ? "Expired" : `${certDays}d`}
          </Chip>
        )}
        {parts.map((part, i) => (
          <PartItem key={i} part={part} />
        ))}
        {dokploy && (
          <a
            href={dokploy}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Open ${group.name} in Dokploy`}
            title="Open in Dokploy"
            className={cn(
              LINK,
              "-my-1.5 ml-auto flex size-7 items-center justify-center rounded-full text-faint opacity-0 group-hover/site:opacity-100 hover:bg-tint focus-visible:opacity-100 max-sm:opacity-100",
            )}
          >
            <HugeiconsIcon icon={LinkSquare02Icon} size={15} strokeWidth={1.75} />
          </a>
        )}
      </div>
    </li>
  );
}

function uptimeDetail(site: Uptime | undefined) {
  if (!site) return null;
  if (site.status === null) return site.error ?? "No answer";
  if (siteDown(site.status)) return `Answers ${site.status}`;
  return `Up · ${site.ms} ms`;
}

function DomainsPanel({
  certificates,
  uptime,
  now,
}: {
  certificates: Certificate[];
  uptime: Map<string, Uptime>;
  now: number;
}) {
  const certs = new Map(certificates.map((c) => [c.host, c]));
  const rows = [...new Set([...certs.keys(), ...uptime.keys()])]
    .map((full) => {
      const cert = certs.get(full);
      const site = uptime.get(full);
      return {
        host: bareHost(full),
        full,
        days: cert ? daysLeft(cert, now) : null,
        https: !!cert,
        trusted: cert?.trusted ?? true,
        down: site ? siteDown(site.status) : false,
        detail: uptimeDetail(site),
      };
    })
    .filter((r, i, all) => all.findIndex((o) => o.host === r.host) === i)
    .sort(
      (a, b) =>
        Number(b.down) - Number(a.down) ||
        (a.https ? (a.days ?? -1) : Infinity) - (b.https ? (b.days ?? -1) : Infinity) ||
        a.host.localeCompare(b.host),
    );
  return (
    <Panel title="Domains" icon={SquareLock02Icon}>
      <ul className="flex flex-col gap-3.5">
        {rows.map((r) => {
          const bad = r.down || (r.https && (r.days === null || r.days < 0 || !r.trusted));
          const warn = !bad && r.days !== null && r.days < 14;
          const color = bad ? "var(--alert)" : warn ? "var(--caution)" : "var(--live)";
          const fill = r.days === null ? 0 : Math.max(0.03, Math.min(1, r.days / 90));
          return (
            <li key={r.full} className="flex flex-col gap-1.5" title={r.full}>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="truncate">{r.host}</span>
                <span
                  className={cn(
                    "shrink-0 text-[0.8125rem] text-muted-foreground tabular-nums",
                    bad && "text-alert-ink",
                    warn && "text-caution-ink",
                  )}
                >
                  {!r.https ? "no HTTPS" : r.days === null ? "none" : r.days < 0 ? "expired" : `${r.days} days`}
                </span>
              </div>
              {r.https && (
                <div
                  className="h-1.5 overflow-hidden rounded-full"
                  style={{ backgroundColor: `color-mix(in oklab, ${color} 14%, transparent)` }}
                >
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${fill * 100}%`,
                      backgroundImage: `linear-gradient(to right, color-mix(in oklab, ${color} 55%, transparent), ${color})`,
                    }}
                  />
                </div>
              )}
              {r.detail && (
                <span className={cn("text-xs tabular-nums text-faint", r.down && "text-alert-ink")}>{r.detail}</span>
              )}
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

type Attention = { text: string; href: string; tone: "bad" | "warn" | "busy" };

function attention(groups: ProjectGroup[], issues: Map<string, Issue[]>): Attention[] {
  const list: Attention[] = [];
  for (const group of groups) {
    for (const s of group.services) {
      if (s.status === "error")
        list.push({ text: `${group.name}: ${s.name} failed to deploy`, href: `#${siteId(group)}`, tone: "bad" });
    }
  }
  const byText = new Map<string, { tone: Issue["tone"]; sites: ProjectGroup[] }>();
  for (const group of groups) {
    for (const issue of issues.get(group.id) ?? []) {
      const entry = byText.get(issue.text) ?? { tone: issue.tone, sites: [] };
      entry.sites.push(group);
      byText.set(issue.text, entry);
    }
  }
  for (const [text, { tone, sites }] of byText) {
    list.push({
      text: `${text}: ${sites.map((g) => g.name).join(", ")}`,
      href: `#${siteId(sites[0])}`,
      tone: tone === "alert" ? "bad" : "warn",
    });
  }
  for (const group of groups) {
    if (projectStatus(group) === "running")
      list.push({ text: `${group.name} is deploying`, href: `#${siteId(group)}`, tone: "busy" });
  }
  return list;
}

function AttentionPanel({ items }: { items: Attention[] }) {
  return (
    <Panel
      title="Needs attention"
      icon={items.length > 0 ? Alert02Icon : CheckmarkCircle02Icon}
      tone={
        items.length === 0
          ? "positive"
          : items.some((i) => i.tone === "bad")
            ? "alert"
            : items.some((i) => i.tone === "warn")
              ? "caution"
              : "live"
      }
    >
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nothing. Every site deployed and its domains answer.</p>
      ) : (
        <ul className="-mx-2 flex flex-col">
          {items.map((item, i) => (
            <li key={i}>
              <a
                href={item.href}
                className="flex items-center gap-3 rounded-lg px-2 py-1.5 text-sm outline-none transition-colors hover:bg-tint focus-visible:ring-2 focus-visible:ring-ring/35"
              >
                <span
                  aria-hidden
                  className={cn(
                    "size-2 shrink-0 rounded-full",
                    item.tone === "bad" ? "bg-alert" : item.tone === "warn" ? "bg-caution" : "bg-live",
                  )}
                />
                <span className={cn("min-w-0 truncate", item.tone === "bad" && "text-alert-ink")} title={item.text}>
                  {item.text}
                </span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

export async function SitesBoard() {
  const configured = getDokployConfig() !== null;
  const result = configured ? await fetchDokploySnapshot() : null;
  const snapshot = result?.ok ? result.snapshot : null;
  const services = snapshot?.services ?? [];
  const [certificates, probes] = snapshot
    ? await Promise.all([certificatesFor(services).catch(() => []), uptimeFor(services).catch(() => [])])
    : [[], []];
  const certs = new Map(certificates.map((c) => [c.host, c]));
  const uptime = new Map(probes.map((p) => [p.host, p]));
  const domains = new Set([...certs.keys(), ...uptime.keys()].map(bareHost)).size;
  const now = snapshot ? Date.parse(snapshot.fetchedAt) : 0;
  const sorted = sortProjects(groupByProject(services));
  const issues = new Map(sorted.map((g) => [g.id, siteIssues(g, certs, uptime, now)]));
  const flagged = (g: ProjectGroup) => (issues.get(g.id)?.length ? 0 : 1);
  const groups = [...sorted].sort(
    (a, b) => STATUS_RANK[projectStatus(a)] - STATUS_RANK[projectStatus(b)] || flagged(a) - flagged(b),
  );
  const count = (status: DokployStatus) => services.filter((s) => s.status === status).length;
  const errors = count("error");
  const deploying = count("running");
  const withIssues = groups.filter((g) => flagged(g) === 0).length;
  const items = attention(groups, issues);
  allowSiteHosts(groups.flatMap((g) => liveSite(g)?.host ?? []));

  const summary = !configured
    ? "Dokploy isn't connected"
    : !snapshot
      ? "Couldn't reach Dokploy"
      : [
          plural(groups.length, "site"),
          errors === 0 && deploying === 0 && withIssues === 0 ? "all healthy" : null,
          deploying > 0 ? `${deploying} deploying` : null,
          errors > 0 ? `${errors} failing` : null,
          withIssues > 0 ? `${withIssues} with domain problems` : null,
          `checked ${format(now, "HH:mm")}`,
        ]
          .filter(Boolean)
          .join(" · ");

  return (
    <ListPage
      title="Sites"
      summary={summary}
      action={
        configured ? (
          <>
            {deploying > 0 && <Poll every={5000} />}
            <RefreshButton />
          </>
        ) : null
      }
      aside={
        snapshot && (
          <>
            <AttentionPanel items={items} />
            <Panel title="Overview" icon={AnalyticsUpIcon}>
              <Numbers
                items={[
                  { label: "Sites", value: groups.length },
                  { label: "Services", value: services.length },
                  { label: "Domains", value: domains },
                ]}
              />
            </Panel>
          </>
        )
      }
      extra={snapshot && domains > 0 && <DomainsPanel certificates={certificates} uptime={uptime} now={now} />}
    >
      {!configured ? (
        <Empty icon={CloudServerIcon} title="Dokploy isn't connected">
          Set DOKPLOY_URL and DOKPLOY_API_KEY in the server environment, then redeploy.
        </Empty>
      ) : result && !result.ok ? (
        <Empty icon={CloudServerIcon} title="Couldn't reach Dokploy">
          {result.error}
        </Empty>
      ) : !snapshot || groups.length === 0 ? (
        <Empty icon={CloudServerIcon} title="Nothing deployed">
          Dokploy is reachable, but no projects came back.
        </Empty>
      ) : (
        <ul className="mx-4 grid grid-cols-1 gap-3 md:grid-cols-2">
          {groups.map((group) => (
            <SiteCard
              key={group.id}
              group={group}
              dokployUrl={snapshot.dokployUrl}
              now={now}
              issues={issues.get(group.id) ?? []}
              certDays={siteCert(group, certs, now)}
            />
          ))}
        </ul>
      )}
    </ListPage>
  );
}
