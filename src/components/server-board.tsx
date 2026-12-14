import {
  Alert02Icon,
  ArrowDataTransferVerticalIcon,
  CheckmarkCircle02Icon,
  ComputerIcon,
  CpuIcon,
  HardDriveIcon,
  RamMemoryIcon,
  ServerStack02Icon,
} from "@hugeicons/core-free-icons";
import { format, formatDistanceStrict } from "date-fns";
import type { ReactNode } from "react";

import { ListPage, Panel } from "@/components/item-row";
import { Code, Dot, Facts, Gauge, Line, Section } from "@/components/ops-ui";
import { Poll, RefreshButton } from "@/components/refresh-button";
import {
  readBackups,
  readCertificates,
  readDocker,
  readHetzner,
  readHost,
  readHostStatus,
  readUptime,
  type Backups,
  type Certificate,
  type Docker,
  type Hetzner,
  type Host,
  type HostCheck,
  type Uptime,
} from "@/lib/machine";
import {
  daysUntil,
  formatBytes,
  formatUptime,
  worst,
  type Level,
} from "@/lib/machine-parse";
import {
  backupTone,
  byTone,
  certificateFindings,
  certTone,
  diskTone,
  dockerUnusedTone,
  hostCheckAge,
  JOURNAL_WARN,
  loadTone,
  machineFindings,
  memPressureTone,
  memTone,
  offsiteTone,
  swapTone,
  trafficTone,
  unusedDocker,
  uptimeFindings,
  uptimeTone,
  type Finding,
} from "@/lib/ops-findings";
import { cn } from "@/lib/utils";

const PRUNE_HINT = 1024 ** 3;

function percent(fraction: number) {
  return `${Math.round(fraction * 100)}%`;
}

function ago(iso: string, now: number) {
  return `${formatDistanceStrict(new Date(iso), now)} ago`;
}

function plural(n: number, word: string) {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

function Resources({ host, hetzner }: { host: Host; hetzner: Hetzner | null }) {
  const mem = 1 - host.memory.available / host.memory.total;
  const gauges = [
    ...host.disks.map((d) => {
      const used = 1 - d.free / d.total;
      return (
        <Gauge
          key={d.path}
          label={host.disks.length > 1 ? `Disk · ${d.label}` : "Disk"}
          icon={HardDriveIcon}
          value={percent(used)}
          fraction={used}
          tone={diskTone(used)}
          detail={`${formatBytes(d.free)} free of ${formatBytes(d.total)}`}
        />
      );
    }),
    <Gauge
      key="memory"
      label="Memory"
      icon={RamMemoryIcon}
      value={percent(mem)}
      fraction={mem}
      tone={worst([memTone(mem), memPressureTone(host)])}
      detail={[
        `${formatBytes(host.memory.total - host.memory.available)} of ${formatBytes(host.memory.total)}`,
        host.pressure.memory !== null ? `waiting ${Math.round(host.pressure.memory)}% of the time` : null,
      ]
        .filter(Boolean)
        .join(" · ")}
    />,
    <Gauge
      key="cpu"
      label="CPU"
      icon={CpuIcon}
      value={host.cpu === null ? "—" : percent(host.cpu)}
      fraction={host.cpu ?? 0}
      tone={loadTone(host)}
      detail={`Load ${host.load.map((n) => n.toFixed(1)).join(" · ")} on ${host.cores} cores`}
    />,
  ];
  if (host.swap) {
    const used = 1 - host.swap.free / host.swap.total;
    gauges.push(
      <Gauge
        key="swap"
        label="Swap"
        icon={ServerStack02Icon}
        value={percent(used)}
        fraction={used}
        tone={swapTone(host)}
        detail={`${formatBytes(host.swap.total - host.swap.free)} of ${formatBytes(host.swap.total)} · ${
          swapTone(host) !== "ok" ? "memory is tight too" : used >= 0.9 ? "full but memory is fine" : used < 0.01 ? "not in use" : "in use"
        }`}
      />,
    );
  }
  if (hetzner?.ok && hetzner.traffic) {
    const { included, outgoing, incoming } = hetzner.traffic;
    gauges.push(
      <Gauge
        key="traffic"
        label="Traffic this month"
        icon={ArrowDataTransferVerticalIcon}
        value={percent(outgoing / included)}
        fraction={outgoing / included}
        tone={trafficTone(hetzner)}
        detail={`${formatBytes(outgoing)} out of ${formatBytes(included)}, ${formatBytes(incoming)} in`}
      />,
    );
  }
  return (
    <section id="resources" aria-label="Resources" className="mx-4 grid scroll-mt-24 gap-3 sm:grid-cols-2">
      {gauges}
    </section>
  );
}

function BackupSection({ backups, hetzner, host, now }: { backups: Backups; hetzner: Hetzner | null; host: Host; now: number }) {
  const tone = backupTone(backups, now);
  const offsite = offsiteTone(hetzner, host, now);
  const cloud = hetzner?.ok ? hetzner : null;
  return (
    <Section id="backups" title="Backups">
      <ul className="flex flex-col">
        <Line
          tone={tone}
          label="Database"
          detail={
            backups.latest
              ? `${backups.count} kept · ${formatBytes(backups.latest.size)} · ${format(new Date(backups.latest.at), "d MMM, HH:mm")}`
              : `Nothing in ${backups.dir}`
          }
          value={backups.latest ? ago(backups.latest.at, now) : "None"}
        />
        {!host.local && (
          <Line
            tone={offsite}
            label="Off-site"
            detail={
              !cloud
                ? "Only on this server · set HETZNER_API_TOKEN to check Hetzner backups"
                : !cloud.backups
                  ? "Hetzner backups are off, so a lost disk loses the backups too"
                  : cloud.latestImage
                    ? `Hetzner ${cloud.latestImage.kind} · ${format(new Date(cloud.latestImage.created), "d MMM, HH:mm")}`
                    : "Hetzner backups are on, none made yet"
            }
            value={cloud?.latestImage ? ago(cloud.latestImage.created, now) : cloud?.backups ? "Waiting" : "None"}
          />
        )}
      </ul>
      {!backups.latest && (
        <p className="px-4 text-[0.8125rem] text-faint">
          Run <Code>npm run backup</Code> nightly from cron, or point BACKUP_DIR at where they are.
        </p>
      )}
    </Section>
  );
}

function containerProblem(c: { state: string; status: string; exit: number | null }) {
  if (c.state === "restarting") return "Restarting";
  if (c.status.includes("(unhealthy)")) return "Unhealthy";
  return `Exit ${c.exit}`;
}

function DockerSection({ docker }: { docker: Docker | null }) {
  if (docker === null) return null;
  if (!docker.ok)
    return (
      <Section id="docker" title="Docker">
        <ul className="flex flex-col">
          <Line tone="warn" label="Engine" detail={docker.error} value="Unreachable" />
        </ul>
      </Section>
    );
  return (
    <Section id="docker" title="Docker" note={`${docker.running} running`}>
      <ul className="flex flex-col">
        {docker.problems.map((c, i) => (
          <Line key={`${c.name}-${i}`} tone="bad" label={c.name} detail={c.status} value={containerProblem(c)} />
        ))}
        {docker.problems.length === 0 && (
          <Line label="Containers" detail="None restarting, unhealthy or crashed today" value={`${docker.running} running`} />
        )}
        {docker.images && (
          <Line
            tone={dockerUnusedTone(docker)}
            label="Images"
            detail={
              docker.images.reclaimable >= PRUNE_HINT ? (
                <>
                  {formatBytes(unusedDocker(docker))} unused · <Code>docker image prune -a</Code>
                </>
              ) : (
                plural(docker.images.count, "image")
              )
            }
            value={formatBytes(docker.images.size)}
          />
        )}
        {docker.buildCache && (
          <Line
            label="Build cache"
            detail={
              docker.buildCache.reclaimable >= PRUNE_HINT ? (
                <>
                  {formatBytes(docker.buildCache.reclaimable)} can go · <Code>docker builder prune</Code>
                </>
              ) : undefined
            }
            value={formatBytes(docker.buildCache.size)}
          />
        )}
      </ul>
    </Section>
  );
}

function certRank(cert: Certificate, now: number) {
  return cert.validTo ? daysUntil(cert.validTo, now) : -Infinity;
}

type DomainRow = { host: string; cert: Certificate | null; site: Uptime | null };

function siteDetail(site: Uptime | null) {
  if (!site) return null;
  if (site.status === null) return site.error ?? "No answer";
  if (site.status >= 500) return `Answers ${site.status}`;
  return `Up · ${site.ms} ms`;
}

function DomainSection({ certificates, uptime, now }: { certificates: Certificate[] | null; uptime: Uptime[] | null; now: number }) {
  const rows = new Map<string, DomainRow>();
  for (const cert of certificates ?? []) rows.set(cert.host, { host: cert.host, cert, site: null });
  for (const site of uptime ?? []) rows.set(site.host, { host: site.host, cert: rows.get(site.host)?.cert ?? null, site });
  if (rows.size === 0) return null;
  const tone = (row: DomainRow) => worst([row.cert ? certTone(row.cert, now) : "ok", row.site ? uptimeTone(row.site) : "ok"]);
  const rank: Record<Level, number> = { bad: 0, warn: 1, ok: 2 };
  const sorted = [...rows.values()].sort(
    (a, b) =>
      rank[tone(a)] - rank[tone(b)] ||
      (a.cert ? certRank(a.cert, now) : Infinity) - (b.cert ? certRank(b.cert, now) : Infinity) ||
      a.host.localeCompare(b.host),
  );
  const down = (uptime ?? []).filter((site) => uptimeTone(site) !== "ok").length;
  return (
    <Section
      id="certificates"
      title="Domains"
      note={[plural(rows.size, "domain"), uptime ? (down ? `${down} down` : "all up") : null].filter(Boolean).join(" · ")}
      aside="Certificate expires in"
    >
      <ul className="flex flex-col">
        {sorted.map((row) => {
          const days = row.cert?.validTo ? daysUntil(row.cert.validTo, now) : null;
          return (
            <Line
              key={row.host}
              tone={tone(row)}
              href={row.site?.url ?? `https://${row.host}`}
              label={row.host}
              detail={[
                siteDetail(row.site),
                row.cert?.validTo ? row.cert.issuer : null,
                row.cert?.error,
              ]
                .filter(Boolean)
                .join(" · ")}
              value={!row.cert ? "No HTTPS" : days === null ? "None" : days < 0 ? "Expired" : `${days} days`}
            />
          );
        })}
      </ul>
    </Section>
  );
}

function SystemSection({ check, now }: { check: HostCheck | null; now: number }) {
  if (!check) return null;
  const status = check.status;
  const hours = hostCheckAge(check, now);
  return (
    <Section id="system" title="System" note={status ? `Ubuntu on the server · checked ${ago(status.checkedAt, now)}` : undefined}>
      {status ? (
        <ul className="flex flex-col">
          <Line
            tone={status.rebootRequired ? "warn" : "ok"}
            label="Restart"
            detail={
              status.rebootRequired
                ? "Updates are installed but only take effect after a reboot"
                : "Everything installed is already running, no reboot needed"
            }
            value={status.rebootRequired ? "Needed" : "Not needed"}
          />
          <Line
            tone={status.security > 0 ? "warn" : "ok"}
            label="Updates"
            detail={
              status.updates === 0 ? (
                "Ubuntu and its programs are on the latest versions"
              ) : (
                <>
                  {status.security > 0 ? `${status.security} of them ${status.security === 1 ? "fixes a security issue" : "fix security issues"} · ` : ""}
                  Install with <Code>apt upgrade</Code>
                </>
              )
            }
            value={status.updates === 0 ? "Up to date" : `${status.updates} waiting`}
          />
          {status.journalBytes !== null && (
            <Line
              tone={status.journalBytes >= JOURNAL_WARN ? "warn" : "ok"}
              label="System logs"
              detail={
                status.journalBytes >= JOURNAL_WARN ? (
                  <>
                    Ubuntu&apos;s own logs are taking a lot of disk · <Code>journalctl --vacuum-size=500M</Code>
                  </>
                ) : (
                  "Disk space used by Ubuntu's own logs, warns past 2 GB"
                )
              }
              value={formatBytes(status.journalBytes)}
            />
          )}
          {hours !== null && hours > 48 && (
            <Line tone="warn" label="Host check" detail={check.path} value={`${Math.round(hours / 24)} days old`} />
          )}
        </ul>
      ) : (
        <>
          <ul className="flex flex-col">
            <Line tone={check.error === "Not set up" ? "ok" : "warn"} label="Host check" detail={check.path} value={check.error ?? "Unknown"} />
          </ul>
          <p className="px-4 text-[0.8125rem] text-faint">
            Restarts, updates and log size come from <Code>scripts/host-status.sh</Code> running on the server. The README explains the setup.
          </p>
        </>
      )}
    </Section>
  );
}

function Attention({ items }: { items: Finding[] }) {
  return (
    <Panel title="Needs attention" icon={items.length ? Alert02Icon : CheckmarkCircle02Icon} tone={items.length === 0 ? "positive" : items.some((i) => i.tone === "bad") ? "alert" : "caution"}>
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nothing. Everything is within limits.</p>
      ) : (
        <ul className="-mx-2 flex flex-col">
          {items.map((f, i) => (
            <li key={i}>
              <a
                href={`#${f.section}`}
                className="flex items-center gap-3 rounded-lg px-2 py-1.5 text-sm outline-none transition-colors hover:bg-tint focus-visible:ring-2 focus-visible:ring-ring/35"
              >
                <Dot tone={f.tone} />
                <span className={cn("min-w-0 truncate", f.tone === "bad" && "text-alert-ink")}>{f.text}</span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function MachinePanel({ host, hetzner, now }: { host: Host; hetzner: Hetzner | null; now: number }) {
  const cloud = hetzner?.ok ? hetzner : null;
  const items: Array<[string, ReactNode]> = [["Name", <span key="name" title={cloud?.name ?? host.hostname}>{cloud?.name ?? host.hostname}</span>]];
  if (cloud?.type)
    items.push(["Plan", `${cloud.type.name.toUpperCase()} · ${cloud.type.cores} vCPU · ${cloud.type.memory} GB`]);
  if (cloud?.location) items.push(["Location", cloud.location]);
  if (cloud?.ipv4) items.push(["IPv4", cloud.ipv4]);
  if (cloud && cloud.status !== "running")
    items.push(["Status", <span key="status" className="font-medium text-alert-ink">{cloud.status}</span>]);
  items.push(["Up", formatUptime(host.uptime)]);
  items.push(["Kernel", host.kernel]);
  if (host.cpuModel) items.push(["CPU", <span key="cpu" title={host.cpuModel}>{host.cpuModel}</span>]);
  if (cloud) {
    items.push(["Backups", cloud.backups ? "On" : <span key="b" className="font-medium text-alert-ink">Off</span>]);
    if (cloud.latestImage) items.push([`Last ${cloud.latestImage.kind}`, ago(cloud.latestImage.created, now)]);
  }
  return (
    <Panel title={host.local ? `This ${host.local.kind}` : "Machine"} icon={ComputerIcon}>
      <Facts items={items} />
      {host.local && (
        <p className="text-[0.8125rem] text-faint">
          Running in dev, so these are this {host.local.kind}&apos;s numbers. In production they&apos;re the server&apos;s.
        </p>
      )}
      {hetzner && !hetzner.ok && <p className="text-[0.8125rem] text-faint">Hetzner: {hetzner.error}</p>}
    </Panel>
  );
}

export async function ServerBoard() {
  const [host, docker, certificates, hetzner, backups, check, uptime] = await Promise.all([
    readHost(),
    readDocker(),
    readCertificates().catch(() => null),
    readHetzner(),
    readBackups(),
    readHostStatus(),
    readUptime().catch(() => null),
  ]);
  const now = host.checkedAt;
  const issues = byTone([
    ...machineFindings(host, docker, hetzner, backups, now, check),
    ...certificateFindings(certificates ?? [], now),
    ...uptimeFindings(uptime ?? []),
  ]);

  const summary = [
    host.local ? `Dev on this ${host.local.kind}` : null,
    issues.length === 0 ? "All fine" : `${plural(issues.length, "thing")} to look at`,
    `up ${formatUptime(host.uptime)}`,
    `checked ${format(now, "HH:mm")}`,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <ListPage
      bare
      title="Server"
      summary={summary}
      action={
        <>
          <Poll every={60_000} />
          <RefreshButton />
        </>
      }
      aside={
        <>
          <Attention items={issues} />
          <MachinePanel host={host} hetzner={hetzner} now={now} />
        </>
      }
    >
      <>
        <Resources host={host} hetzner={hetzner} />
        <SystemSection check={check} now={now} />
        <BackupSection backups={backups} hetzner={hetzner} host={host} now={now} />
        <DockerSection docker={docker} />
        <DomainSection certificates={certificates} uptime={uptime} now={now} />
        {docker === null && !hetzner && certificates === null && (
          <p className="px-4 text-[0.8125rem] text-faint">
            More appears when Docker is reachable (mount /var/run/docker.sock), Dokploy is connected (certificates) or
            HETZNER_API_TOKEN is set.
          </p>
        )}
      </>
    </ListPage>
  );
}
