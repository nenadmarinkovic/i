import {
  AnalyticsUpIcon,
  CloudServerIcon,
  Database01Icon,
  GitBranchIcon,
  LinkSquare02Icon,
  Loading03Icon,
  PackageIcon,
  Rocket01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import { format } from "date-fns";

import { CommitMessage } from "@/components/commit-message";
import { Empty, ListPage, Numbers, Panel } from "@/components/item-row";
import { Poll, RefreshButton } from "@/components/refresh-button";
import {
  fetchDokploySnapshot,
  getDokployConfig,
  type DokployService,
  type DokployServiceType,
  type DokployStatus,
} from "@/lib/dokploy";
import { cn } from "@/lib/utils";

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

const STATUS_LABEL: Record<DokployStatus, string> = {
  done: "Healthy",
  running: "Deploying",
  error: "Failed",
  idle: "Idle",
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
  return "done";
}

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

function StatusDot({ status, className }: { status: DokployStatus; className?: string }) {
  return (
    <span title={STATUS_LABEL[status]} className={cn("relative flex size-2 items-center justify-center", className)}>
      <span className="sr-only">{STATUS_LABEL[status]}</span>
      {status === "running" && (
        <span className="absolute -inset-1 animate-ping rounded-full bg-foreground/30 motion-reduce:animate-none" />
      )}
      <span
        aria-hidden
        className={cn(
          "relative size-2 rounded-full",
          status === "done" && "bg-foreground/25",
          status === "running" && "bg-foreground",
          status === "error" && "bg-signal",
          status === "idle" && "border-[1.5px] border-foreground/25",
        )}
      />
    </span>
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
    part.failed && "text-signal-ink",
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

function ProjectRow({ group, dokployUrl, now }: { group: ProjectGroup; dokployUrl: string; now: number }) {
  const live = liveSite(group);
  const dokploy = projectUrl(dokployUrl, group);
  const status = projectStatus(group);
  const primary = primaryService(group);
  const activity = lastActivity(group);
  const commit = primary?.lastDeploy?.title;
  const parts = group.services.map(servicePart);
  const when =
    status === "error"
      ? "Failed"
      : status === "running"
        ? "Deploying"
        : relativeTime(activity, now);

  return (
    <li
      className={cn(
        "group/project grid grid-cols-[0.5rem_minmax(0,1fr)_auto] items-baseline gap-x-4 gap-y-1.5 rounded-xl px-4 py-4",
        status === "running" && "bg-muted/60",
      )}
    >
      <StatusDot status={status} className="-translate-y-px self-center" />
      <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-0.5">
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
      </div>
      <div className="flex items-center gap-2">
        {when && (
          <span
            className={cn(
              "inline-flex items-center gap-1.5 text-[0.8125rem] tabular-nums",
              status === "error"
                ? "font-medium text-signal-ink"
                : status === "running"
                  ? "font-medium text-foreground"
                  : "text-faint",
            )}
            title={activity ? format(new Date(activity), "d MMM yyyy, HH:mm") : undefined}
          >
            {status === "running" && (
              <HugeiconsIcon
                icon={Loading03Icon}
                size={14}
                strokeWidth={2}
                className="animate-spin motion-reduce:animate-none"
              />
            )}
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

function RecentDeploys({ services, now }: { services: DokployService[]; now: number }) {
  const recent = services
    .flatMap((s) => (s.lastDeploy?.at ? [{ service: s, deploy: s.lastDeploy, at: s.lastDeploy.at }] : []))
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
    .slice(0, 5);
  if (recent.length === 0) return null;
  return (
    <Panel title="Recent deploys" icon={Rocket01Icon}>
      <ul className="flex flex-col gap-3.5">
        {recent.map(({ service: s, deploy, at }) => (
          <li key={`${s.projectId}:${s.id}`} className="flex min-w-0 flex-col gap-0.5">
            <span className="flex items-baseline justify-between gap-3 text-sm">
              <span className="truncate">{s.projectName}</span>
              <span
                className={cn(
                  "shrink-0 text-[0.8125rem] tabular-nums",
                  deploy.status === "error"
                    ? "font-medium text-signal-ink"
                    : deploy.status === "running"
                      ? "font-medium text-foreground"
                      : "text-faint",
                )}
              >
                {deploy.status === "error"
                  ? "Failed"
                  : deploy.status === "running"
                    ? "Deploying"
                    : relativeTime(at, now)}
              </span>
            </span>
            <CommitMessage message={deploy.title} className="text-[0.8125rem] text-muted-foreground" />
          </li>
        ))}
      </ul>
    </Panel>
  );
}

export async function DokployLog() {
  const configured = getDokployConfig() !== null;
  const result = configured ? await fetchDokploySnapshot() : null;
  const snapshot = result?.ok ? result.snapshot : null;
  const services = snapshot?.services ?? [];
  const groups = sortProjects(groupByProject(services));
  const count = (status: DokployStatus) => services.filter((s) => s.status === status).length;
  const errors = count("error");
  const deploying = count("running");
  const now = snapshot ? Date.parse(snapshot.fetchedAt) : 0;

  const summary = !configured
    ? "Dokploy isn't connected"
    : !snapshot
      ? "Couldn't reach Dokploy"
      : [
          plural(groups.length, "project"),
          errors === 0 && deploying === 0 ? "all healthy" : null,
          deploying > 0 ? `${deploying} deploying` : null,
          errors > 0 ? `${errors} failing` : null,
          `checked ${format(now, "HH:mm")}`,
        ]
          .filter(Boolean)
          .join(", ");

  return (
    <ListPage
      title="Log"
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
            <Panel title="Overview" icon={AnalyticsUpIcon}>
              <Numbers
                items={[
                  { label: "Projects", value: groups.length },
                  { label: "Services", value: services.length },
                  { label: "Failing", value: errors, tone: "signal" },
                ]}
              />
            </Panel>
            <RecentDeploys services={services} now={now} />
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
            <ProjectRow key={group.id} group={group} dokployUrl={snapshot.dokployUrl} now={now} />
          ))}
        </ul>
      )}
    </ListPage>
  );
}
