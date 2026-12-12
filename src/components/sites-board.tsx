import {
  Alert02Icon,
  AnalyticsUpIcon,
  CheckmarkCircle02Icon,
  CloudServerIcon,
  Database01Icon,
  GitBranchIcon,
  LinkSquare02Icon,
  Loading03Icon,
  PackageIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import { format } from "date-fns";

import { CommitMessage } from "@/components/commit-message";
import { Empty, ListPage, Numbers, Panel } from "@/components/item-row";
import { Badge } from "@/components/ui/badge";
import { Poll, RefreshButton } from "@/components/refresh-button";
import {
  fetchDokploySnapshot,
  getDokployConfig,
  type DokployService,
  type DokployServiceType,
  type DokployStatus,
} from "@/lib/dokploy";
import { certificatesFor, type Certificate } from "@/lib/machine";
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

function StatusDot({ state, className }: { state: SiteState; className?: string }) {
  const label = STATE_LABEL[state];
  return (
    <span title={label} className={cn("relative flex size-2 items-center justify-center", className)}>
      <span className="sr-only">{label}</span>
      {state === "deploying" && (
        <span className="absolute -inset-1 animate-ping rounded-full bg-live/40 motion-reduce:animate-none" />
      )}
      <span
        aria-hidden
        className={cn(
          "relative size-2 rounded-full",
          state === "healthy" && "bg-foreground/25",
          state === "deploying" && "bg-live",
          (state === "failed" || state === "alert") && "bg-alert",
          state === "caution" && "bg-caution",
          state === "stopped" && "border-[1.5px] border-foreground/25",
        )}
      />
    </span>
  );
}

function StateTags({ state, issues }: { state: SiteState; issues: Issue[] }) {
  return (
    <>
      {state === "failed" && (
        <Badge variant="alert" className="gap-1">
          <HugeiconsIcon icon={Alert02Icon} strokeWidth={2} />
          Failed
        </Badge>
      )}
      {state === "deploying" && (
        <Badge variant="live" className="gap-1">
          <HugeiconsIcon icon={Loading03Icon} strokeWidth={2} className="animate-spin motion-reduce:animate-none" />
          Deploying
        </Badge>
      )}
      {state === "stopped" && (
        <Badge variant="outline" className="text-muted-foreground">
          Stopped
        </Badge>
      )}
      {issues.map((issue) => (
        <Badge key={issue.text} variant={issue.tone} title={issue.hosts.join(", ")} className="max-w-full">
          <span className="truncate">{issue.text}</span>
        </Badge>
      ))}
    </>
  );
}

function PartItem({ part }: { part: Part }) {
  const content = (
    <>
      <HugeiconsIcon icon={part.icon} size={14} strokeWidth={1.75} className="shrink-0 opacity-70" />
      <span className="truncate">{part.text}</span>
      {part.failed && <span className="shrink-0 font-medium">failed</span>}
      {part.deploying && <span className="shrink-0 font-medium">deploying</span>}
    </>
  );
  const className = cn(
    "inline-flex max-w-full min-w-0 items-center gap-1.5",
    part.failed && "text-alert-ink",
    part.deploying && "text-foreground",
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

function siteIssues(group: ProjectGroup, certs: Map<string, Certificate>, now: number): Issue[] {
  const byText = new Map<string, string[]>();
  for (const s of group.services) {
    for (const d of s.domains) {
      const cert = certs.get(d.host);
      const text = cert ? certIssue(cert, now) : null;
      if (text && !byText.get(text)?.includes(d.host)) byText.set(text, [...(byText.get(text) ?? []), d.host]);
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

function ProjectRow({
  group,
  dokployUrl,
  now,
  issues,
}: {
  group: ProjectGroup;
  dokployUrl: string;
  now: number;
  issues: Issue[];
}) {
  const live = liveSite(group);
  const dokploy = projectUrl(dokployUrl, group);
  const status = projectStatus(group);
  const state = siteState(status, issues);
  const primary = primaryService(group);
  const activity = lastActivity(group);
  const commit = primary?.lastDeploy?.title;
  const parts = group.services.map(servicePart);
  const when = relativeTime(activity, now);

  return (
    <li
      id={siteId(group)}
      className={cn(
        "group/project grid scroll-mt-24 grid-cols-[0.5rem_minmax(0,1fr)_auto] items-baseline gap-x-4 gap-y-1.5 rounded-xl px-4 py-4",
        state === "deploying" && "bg-live-soft/50",
      )}
    >
      <StatusDot state={state} className="-translate-y-px self-center" />
      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
        <h2 className="truncate text-[0.9375rem] font-medium">{group.name}</h2>
        {live && (
          <a
            href={live.url}
            target="_blank"
            rel="noopener noreferrer"
            className={cn(LINK, "truncate text-sm text-muted-foreground")}
          >
            {live.host}
          </a>
        )}
        <StateTags state={state} issues={issues} />
      </div>
      <div className="flex items-center gap-2">
        {when && (
          <span
            className="text-[0.8125rem] text-faint tabular-nums"
            title={activity ? format(new Date(activity), "d MMM yyyy, HH:mm") : undefined}
          >
            {when}
          </span>
        )}
        {dokploy && (
          <a
            href={dokploy}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Open ${group.name} in Dokploy`}
            title="Open in Dokploy"
            className={cn(
              LINK,
              "-my-1 -mr-1.5 flex size-7 items-center justify-center text-faint opacity-0 group-hover/project:opacity-100 focus-visible:opacity-100 max-sm:opacity-100",
            )}
          >
            <HugeiconsIcon icon={LinkSquare02Icon} size={15} strokeWidth={1.75} />
          </a>
        )}
      </div>
      {commit && commit !== "Manual deployment" && (
        <div className="col-start-2 col-end-4 min-w-0">
          <CommitMessage message={commit} className="max-w-full text-sm text-muted-foreground" />
        </div>
      )}
      <div className="col-start-2 col-end-4 flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1 text-[0.8125rem] text-faint">
        {parts.map((part, i) => (
          <PartItem key={i} part={part} />
        ))}
      </div>
    </li>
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
                className="flex items-center gap-3 rounded-lg px-2 py-1.5 text-sm outline-none transition-colors hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring/35"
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
  const certificates = snapshot ? await certificatesFor(services).catch(() => []) : [];
  const certs = new Map(certificates.map((c) => [c.host, c]));
  const now = snapshot ? Date.parse(snapshot.fetchedAt) : 0;
  const sorted = sortProjects(groupByProject(services));
  const issues = new Map(sorted.map((g) => [g.id, siteIssues(g, certs, now)]));
  const flagged = (g: ProjectGroup) => (issues.get(g.id)?.length ? 0 : 1);
  const groups = [...sorted].sort(
    (a, b) => STATUS_RANK[projectStatus(a)] - STATUS_RANK[projectStatus(b)] || flagged(a) - flagged(b),
  );
  const count = (status: DokployStatus) => services.filter((s) => s.status === status).length;
  const errors = count("error");
  const deploying = count("running");
  const withIssues = groups.filter((g) => flagged(g) === 0).length;
  const items = attention(groups, issues);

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
                  { label: "Domains", value: certificates.length },
                ]}
              />
            </Panel>
          </>
        )
      }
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
        <ul className="flex flex-col gap-1">
          {groups.map((group) => (
            <ProjectRow
              key={group.id}
              group={group}
              dokployUrl={snapshot.dokployUrl}
              now={now}
              issues={issues.get(group.id) ?? []}
            />
          ))}
        </ul>
      )}
    </ListPage>
  );
}
