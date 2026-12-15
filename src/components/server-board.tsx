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
import Link from "next/link";
import type { ReactNode } from "react";

import { ListPage, Panel } from "@/components/item-row";
import { Code, Dot, Facts, Gauge, Line, Section } from "@/components/ops-ui";
import { Poll, RefreshButton } from "@/components/refresh-button";
import {
  readBackups,
  readDocker,
  readHetzner,
  readHost,
  readHostStatus,
  type Backups,
  type Docker,
  type Hetzner,
  type Host,
  type HostCheck,
} from "@/lib/machine";
import { formatBytes, formatUptime, worst } from "@/lib/machine-parse";
import {
  backupTone,
  byTone,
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
  type Finding,
} from "@/lib/ops-findings";
import { forecastMonth, formatMoney } from "@/lib/usage-parse";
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

function loadTrend(host: Host) {
  const [one, , fifteen] = host.load;
  if (one > fifteen * 1.25 && one - fifteen > 0.3) return "rising";
  if (one < fifteen * 0.75 && fifteen - one > 0.3) return "easing";
  return "steady";
}

function Resources({
  host,
  hetzner,
  now,
}: {
  host: Host;
  hetzner: Hetzner | null;
  now: number;
}) {
  const mem = 1 - host.memory.available / host.memory.total;
  const dataDisk = host.disks.find((d) => d.label === "Data") ?? host.disks[0];
  const gauges = [
    ...host.disks.map((d) => {
      const used = 1 - d.free / d.total;
      const holdsDatabase = d === dataDisk && host.database !== null;
      return (
        <Gauge
          key={d.path}
          label={host.disks.length > 1 ? `Disk · ${d.label}` : "Disk"}
          icon={HardDriveIcon}
          value={percent(used)}
          fraction={used}
          tone={diskTone(used)}
          detail={[
            `${formatBytes(d.free)} free`,
            d.path,
            host.pressure.io !== null
              ? `waiting on I/O ${Math.round(host.pressure.io)}%`
              : null,
          ]
            .filter(Boolean)
            .join(" · ")}
          stats={[
            {
              label: "Used",
              hint: "taken by files",
              value: formatBytes(d.total - d.free),
            },
            {
              label: "Free",
              hint: "room left to write",
              value: formatBytes(d.free),
              tone: diskTone(used),
            },
            { label: "Size", hint: "whole disk", value: formatBytes(d.total) },
            ...(holdsDatabase
              ? [
                  {
                    label: "Database",
                    hint: "this app's data",
                    value: formatBytes(host.database ?? 0),
                  },
                ]
              : []),
          ]}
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
      detail={
        host.pressure.memory !== null
          ? `Processes waited on memory ${Math.round(host.pressure.memory)}% of the time`
          : `${formatBytes(host.memory.available)} ready for new work`
      }
      stats={[
        {
          label: "Used",
          hint: "held by running apps",
          value: formatBytes(host.memory.total - host.memory.available),
          tone: memTone(mem),
        },
        {
          label: "Available",
          hint: "free or quickly freed",
          value: formatBytes(host.memory.available),
        },
        {
          label: "Total",
          hint: "installed RAM",
          value: formatBytes(host.memory.total),
        },
      ]}
    />,
    <Gauge
      key="cpu"
      label="CPU"
      icon={CpuIcon}
      value={host.cpu === null ? "—" : percent(host.cpu)}
      fraction={host.cpu ?? 0}
      tone={loadTone(host)}
      detail={`Load ${loadTrend(host)} · ${percent(host.load[0] / host.cores)} of ${host.cores} cores`}
      stats={[
        {
          label: "1 min",
          hint: "tasks running or waiting now",
          value: host.load[0].toFixed(2),
          tone: loadTone(host),
        },
        { label: "5 min", hint: "average", value: host.load[1].toFixed(2) },
        {
          label: "15 min",
          hint: "longer average",
          value: host.load[2].toFixed(2),
        },
      ]}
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
        detail={
          swapTone(host) !== "ok"
            ? "Memory is tight too"
            : used >= 0.9
              ? "Full, but memory is fine"
              : used < 0.01
                ? "Not in use"
                : "In use, memory is fine"
        }
        stats={[
          {
            label: "Used",
            hint: "memory moved to disk",
            value: formatBytes(host.swap.total - host.swap.free),
            tone: swapTone(host),
          },
          {
            label: "Free",
            hint: "spare overflow room",
            value: formatBytes(host.swap.free),
          },
          {
            label: "Size",
            hint: "disk set aside for memory",
            value: formatBytes(host.swap.total),
          },
        ]}
      />,
    );
  }
  if (hetzner?.ok && hetzner.traffic) {
    const { included, outgoing, incoming } = hetzner.traffic;
    const pace = forecastMonth(outgoing, new Date(now));
    const over = Math.max(0, pace - included);
    gauges.push(
      <Gauge
        key="traffic"
        label="Traffic this month"
        icon={ArrowDataTransferVerticalIcon}
        value={percent(outgoing / included)}
        fraction={outgoing / included}
        tone={trafficTone(hetzner)}
        detail={
          over > 0
            ? `On pace to go ${formatBytes(over)} over${hetzner.cost?.perTb ? `, about ${formatMoney((over / 1024 ** 4) * hetzner.cost.perTb, "EUR")}` : ""}`
            : `On pace for ${formatBytes(pace)} by the end of the month`
        }
        stats={[
          {
            label: "Out",
            hint: "sent to visitors, counts to the limit",
            value: formatBytes(outgoing),
            tone: trafficTone(hetzner),
          },
          { label: "In", hint: "received, free", value: formatBytes(incoming) },
          {
            label: "Included",
            hint: "monthly allowance",
            value: formatBytes(included),
          },
        ]}
      />,
    );
  }
  return (
    <section
      id="resources"
      aria-label="Resources"
      className="mx-4 grid scroll-mt-24 grid-cols-1 gap-3 sm:grid-cols-2"
    >
      {gauges}
    </section>
  );
}

function BackupSection({
  backups,
  hetzner,
  host,
  now,
}: {
  backups: Backups;
  hetzner: Hetzner | null;
  host: Host;
  now: number;
}) {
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
            value={
              cloud?.latestImage
                ? ago(cloud.latestImage.created, now)
                : cloud?.backups
                  ? "Waiting"
                  : "None"
            }
          />
        )}
      </ul>
      {cloud?.backups && cloud.cost?.backups ? (
        <Link
          href="/usage#hetzner"
          className="self-start px-4 text-[0.8125rem] text-faint transition-colors hover:text-foreground"
        >
          Hetzner backups cost {formatMoney(cloud.cost.backups, "EUR")} a month
          · on Usage
        </Link>
      ) : null}
      {!backups.latest && (
        <p className="px-4 text-[0.8125rem] text-faint">
          Run <Code>npm run backup</Code> nightly from cron, or point BACKUP_DIR
          at where they are.
        </p>
      )}
    </Section>
  );
}

function containerProblem(c: {
  state: string;
  status: string;
  exit: number | null;
}) {
  if (c.state === "restarting")
    return {
      value: "Crash loop",
      detail: "Keeps crashing on start, Docker keeps trying again",
    };
  if (c.status.includes("(unhealthy)"))
    return {
      value: "Unhealthy",
      detail: "Running, but its own health check says it isn't working",
    };
  const when = /\)\s+(.+)$/.exec(c.status)?.[1]?.toLowerCase();
  return {
    value: "Stopped",
    detail: `Stopped with an error${when ? ` ${when}` : ""} and nothing has taken its place · exit code ${c.exit}`,
  };
}

function DockerSection({ docker, now }: { docker: Docker | null; now: number }) {
  if (docker === null) return null;
  if (!docker.ok)
    return (
      <Section id="docker" title="Docker">
        <ul className="flex flex-col">
          <Line
            tone="warn"
            label="Engine"
            detail={docker.error}
            value="Unreachable"
          />
        </ul>
      </Section>
    );
  const unusedImages = docker.images?.reclaimable ?? 0;
  const unusedCache = docker.buildCache?.reclaimable ?? 0;
  return (
    <Section
      id="docker"
      title="Docker"
      note={`Your apps and databases${
        docker.snapshotAt === null
          ? ""
          : ` · checked ${ago(new Date(docker.snapshotAt).toISOString(), now)}`
      }`}
    >
      <ul className="flex flex-col">
        {docker.problems.map((c, i) => {
          const problem = containerProblem(c);
          return (
            <Line
              key={`${c.name}-${i}`}
              tone="bad"
              label={c.name}
              detail={problem.detail}
              value={problem.value}
            />
          );
        })}
        <Line
          label="Containers"
          detail={
            docker.problems.length === 0
              ? "Each app and database runs in its own container, none crashed today"
              : "Each app and database runs in its own container"
          }
          value={`${docker.running} running`}
        />
        {docker.images && (
          <Line
            tone={dockerUnusedTone(docker)}
            label="Images"
            detail={
              unusedImages >= PRUNE_HINT ? (
                <>
                  {formatBytes(unusedImages)} is from old deploys and can go ·{" "}
                  <Code>docker image prune -a</Code>
                </>
              ) : (
                `${plural(docker.images.count, "image")}, ${docker.images.inUse} in use · old deploys show up here as unused`
              )
            }
            value={formatBytes(docker.images.size)}
          />
        )}
        {docker.buildCache && (
          <Line
            label="Build cache"
            detail={
              unusedCache >= PRUNE_HINT ? (
                <>
                  {formatBytes(unusedCache)} left over from builds can go ·{" "}
                  <Code>docker builder prune</Code>
                </>
              ) : (
                "Leftovers from building apps, safe to clear any time"
              )
            }
            value={formatBytes(docker.buildCache.size)}
          />
        )}
      </ul>
    </Section>
  );
}

function SystemSection({
  check,
  now,
}: {
  check: HostCheck | null;
  now: number;
}) {
  if (!check) return null;
  const status = check.status;
  const hours = hostCheckAge(check, now);
  return (
    <Section
      id="system"
      title="System"
      note={
        status
          ? `Ubuntu on the server · checked ${ago(status.checkedAt, now)}`
          : undefined
      }
    >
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
                  {status.security > 0
                    ? `${status.security} of them ${status.security === 1 ? "fixes a security issue" : "fix security issues"} · `
                    : ""}
                  Install with <Code>apt upgrade</Code>
                </>
              )
            }
            value={
              status.updates === 0 ? "Up to date" : `${status.updates} waiting`
            }
          />
          {status.journalBytes !== null && (
            <Line
              tone={status.journalBytes >= JOURNAL_WARN ? "warn" : "ok"}
              label="System logs"
              detail={
                status.journalBytes >= JOURNAL_WARN ? (
                  <>
                    Ubuntu&apos;s own logs are taking a lot of disk ·{" "}
                    <Code>journalctl --vacuum-size=500M</Code>
                  </>
                ) : (
                  "Disk space used by Ubuntu's own logs, warns past 2 GB"
                )
              }
              value={formatBytes(status.journalBytes)}
            />
          )}
          {hours !== null && hours > 48 && (
            <Line
              tone="warn"
              label="Host check"
              detail={check.path}
              value={`${Math.round(hours / 24)} days old`}
            />
          )}
        </ul>
      ) : (
        <>
          <ul className="flex flex-col">
            <Line
              tone={check.error === "Not set up" ? "ok" : "warn"}
              label="Host check"
              detail={check.path}
              value={check.error ?? "Unknown"}
            />
          </ul>
          <p className="px-4 text-[0.8125rem] text-faint">
            Restarts, updates and log size come from{" "}
            <Code>scripts/host-status.sh</Code> running on the server. The
            README explains the setup.
          </p>
        </>
      )}
    </Section>
  );
}

function Attention({ items }: { items: Finding[] }) {
  return (
    <Panel
      title="Needs attention"
      icon={items.length ? Alert02Icon : CheckmarkCircle02Icon}
      tone={
        items.length === 0
          ? "positive"
          : items.some((i) => i.tone === "bad")
            ? "alert"
            : "caution"
      }
    >
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Nothing. Everything is within limits.
        </p>
      ) : (
        <ul className="-mx-2 flex flex-col">
          {items.map((f, i) => (
            <li key={i}>
              <a
                href={`#${f.section}`}
                className="flex items-center gap-3 rounded-lg px-2 py-1.5 text-sm outline-none transition-colors hover:bg-tint focus-visible:ring-2 focus-visible:ring-ring/35"
              >
                <Dot tone={f.tone} />
                <span
                  className={cn(
                    "min-w-0 truncate",
                    f.tone === "bad" && "text-alert-ink",
                  )}
                >
                  {f.text}
                </span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function MachinePanel({
  host,
  hetzner,
  now,
}: {
  host: Host;
  hetzner: Hetzner | null;
  now: number;
}) {
  const cloud = hetzner?.ok ? hetzner : null;
  const items: Array<[string, ReactNode]> = [
    [
      "Name",
      <span key="name" title={cloud?.name ?? host.hostname}>
        {cloud?.name ?? host.hostname}
      </span>,
    ],
  ];
  if (cloud?.type)
    items.push([
      "Plan",
      `${cloud.type.name.toUpperCase()} · ${cloud.type.cores} vCPU · ${cloud.type.memory} GB`,
    ]);
  if (cloud?.location) items.push(["Location", cloud.location]);
  if (cloud?.ipv4) items.push(["IPv4", cloud.ipv4]);
  if (cloud && cloud.status !== "running")
    items.push([
      "Status",
      <span key="status" className="font-medium text-alert-ink">
        {cloud.status}
      </span>,
    ]);
  items.push(["Up", formatUptime(host.uptime)]);
  items.push(["Kernel", host.kernel]);
  if (host.cpuModel)
    items.push([
      "CPU",
      <span key="cpu" title={host.cpuModel}>
        {host.cpuModel}
      </span>,
    ]);
  if (cloud) {
    items.push([
      "Backups",
      cloud.backups ? (
        "On"
      ) : (
        <span key="b" className="font-medium text-alert-ink">
          Off
        </span>
      ),
    ]);
    if (cloud.latestImage)
      items.push([
        `Last ${cloud.latestImage.kind}`,
        ago(cloud.latestImage.created, now),
      ]);
  }
  return (
    <Panel
      title={host.local ? `This ${host.local.kind}` : "Machine"}
      icon={ComputerIcon}
    >
      <Facts items={items} />
      {host.local && (
        <p className="text-[0.8125rem] text-faint">
          Running in dev, so these are this {host.local.kind}&apos;s numbers. In
          production they&apos;re the server&apos;s.
        </p>
      )}
      {hetzner && !hetzner.ok && (
        <p className="text-[0.8125rem] text-faint">Hetzner: {hetzner.error}</p>
      )}
    </Panel>
  );
}

export async function ServerBoard() {
  const [host, docker, hetzner, backups, check] = await Promise.all([
    readHost(),
    readDocker(),
    readHetzner(),
    readBackups(),
    readHostStatus(),
  ]);
  const now = host.checkedAt;
  const issues = byTone(
    machineFindings(host, docker, hetzner, backups, now, check),
  );

  const summary = [
    host.local ? `Dev on this ${host.local.kind}` : null,
    issues.length === 0
      ? "All fine"
      : `${plural(issues.length, "thing")} to look at`,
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
        <Resources host={host} hetzner={hetzner} now={now} />
        <SystemSection check={check} now={now} />
        <BackupSection
          backups={backups}
          hetzner={hetzner}
          host={host}
          now={now}
        />
        <DockerSection docker={docker} now={now} />
        {docker === null && !hetzner && (
          <p className="px-4 text-[0.8125rem] text-faint">
            More appears when the host check runs on the server or
            HETZNER_API_TOKEN is set.
          </p>
        )}
      </>
    </ListPage>
  );
}
