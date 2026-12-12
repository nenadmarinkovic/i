import {
  Alert02Icon,
  CheckmarkCircle02Icon,
  ComputerIcon,
  CpuIcon,
  CubeIcon,
  DatabaseRestoreIcon,
  SecurityLockIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import { format, formatDistanceStrict } from "date-fns";
import type { ReactNode } from "react";

import { ListPage, Panel } from "@/components/item-row";
import { Poll, RefreshButton } from "@/components/refresh-button";
import {
  readBackups,
  readCertificates,
  readDocker,
  readHetzner,
  readHost,
  type Backups,
  type Certificate,
  type Docker,
  type Hetzner,
  type Host,
} from "@/lib/machine";
import {
  daysUntil,
  formatBytes,
  formatUptime,
  level,
  type Level,
} from "@/lib/machine-parse";
import { cn } from "@/lib/utils";

const PRUNE_HINT = 1024 ** 3;

const LINK =
  "rounded-md outline-none transition-colors hover:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring/35";

type SectionId = "resources" | "backups" | "docker" | "certificates";

type Finding = { tone: Level; text: string; section: SectionId };

function percent(fraction: number) {
  return `${Math.round(fraction * 100)}%`;
}

function ago(iso: string, now: number) {
  return `${formatDistanceStrict(new Date(iso), now)} ago`;
}

function plural(n: number, word: string) {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

function toneText(tone: Level) {
  return tone === "bad" ? "font-medium text-signal-ink" : tone === "warn" ? "font-medium text-foreground" : "text-muted-foreground";
}

function Dot({ tone }: { tone: Level }) {
  return (
    <span
      aria-hidden
      className={cn(
        "size-2 shrink-0 rounded-full",
        tone === "ok" && "bg-foreground/20",
        tone === "warn" && "bg-signal/60",
        tone === "bad" && "bg-signal",
      )}
    />
  );
}

function Meter({ value, tone }: { value: number; tone: Level }) {
  return (
    <div className="h-1.5 overflow-hidden rounded-full bg-muted">
      <div
        className={cn(
          "h-full rounded-full transition-[width] duration-500 ease-out",
          tone === "ok" && "bg-foreground/55",
          tone === "warn" && "bg-signal/60",
          tone === "bad" && "bg-signal",
        )}
        style={{ width: `${Math.min(100, Math.max(0, value * 100))}%` }}
      />
    </div>
  );
}

function Section({
  id,
  title,
  icon,
  note,
  children,
}: {
  id: SectionId;
  title: string;
  icon: IconSvgElement;
  note?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section id={id} className="flex scroll-mt-24 flex-col gap-4">
      <h2 className="flex items-baseline gap-2.5 px-4 text-[0.9375rem] font-medium">
        <HugeiconsIcon
          icon={icon}
          size={18}
          strokeWidth={1.75}
          className="shrink-0 translate-y-[3px] text-muted-foreground"
        />
        {title}
        {note && <span className="font-normal text-faint">{note}</span>}
      </h2>
      {children}
    </section>
  );
}

function Gauge({
  label,
  value,
  fraction,
  tone,
  detail,
}: {
  label: string;
  value: string;
  fraction: number;
  tone: Level;
  detail: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2.5 px-4 py-3">
      <div className="flex items-baseline justify-between gap-4">
        <span className="text-[0.9375rem]">{label}</span>
        <span className={cn("figure text-xl", tone === "bad" && "text-signal-ink")}>{value}</span>
      </div>
      <Meter value={fraction} tone={tone} />
      <div className="truncate text-[0.8125rem] text-faint">{detail}</div>
    </div>
  );
}

function Line({
  tone = "ok",
  label,
  detail,
  value,
}: {
  tone?: Level;
  label: ReactNode;
  detail?: ReactNode;
  value: ReactNode;
}) {
  return (
    <li className="grid grid-cols-[0.5rem_minmax(0,1fr)_auto] items-baseline gap-x-4 gap-y-0.5 rounded-xl px-4 py-2.5 transition-colors hover:bg-muted/50 sm:grid-cols-[0.5rem_minmax(0,auto)_minmax(0,1fr)_auto]">
      <span className="flex -translate-y-px self-center">
        <Dot tone={tone} />
      </span>
      <span className="min-w-0 truncate text-[0.9375rem]">{label}</span>
      <span className="col-start-2 row-start-2 min-w-0 truncate text-[0.8125rem] text-faint sm:col-start-3 sm:row-start-1">
        {detail}
      </span>
      <span className={cn("col-start-3 row-start-1 shrink-0 text-sm tabular-nums sm:col-start-4", toneText(tone))}>
        {value}
      </span>
    </li>
  );
}

function Code({ children }: { children: ReactNode }) {
  return <code className="rounded bg-muted px-1 py-0.5 font-mono text-[0.75rem]">{children}</code>;
}

function diskTone(fraction: number) {
  return level(fraction, 0.8, 0.9);
}

function memTone(fraction: number) {
  return level(fraction, 0.85, 0.95);
}

function loadTone(host: Host) {
  return level(host.load[1] / host.cores, 1, 2);
}

function trafficTone(hetzner: Hetzner | null): Level {
  if (!hetzner?.ok || !hetzner.traffic) return "ok";
  return level(hetzner.traffic.outgoing / hetzner.traffic.included, 0.8, 0.95);
}

function backupTone(backups: Backups, now: number): Level {
  if (!backups.latest) return "warn";
  return level((now - Date.parse(backups.latest.at)) / 3_600_000, 36, 72);
}

function certTone(cert: Certificate, now: number): Level {
  if (!cert.validTo || !cert.trusted) return "bad";
  const days = daysUntil(cert.validTo, now);
  if (days < 7) return "bad";
  if (days < 14) return "warn";
  return "ok";
}

function findings(
  host: Host,
  docker: Docker | null,
  hetzner: Hetzner | null,
  backups: Backups,
  certificates: Certificate[] | null,
  now: number,
): Finding[] {
  const found: Finding[] = [];
  for (const d of host.disks) {
    const used = 1 - d.free / d.total;
    const tone = diskTone(used);
    if (tone !== "ok")
      found.push({ tone, text: `${host.disks.length > 1 ? `${d.label} disk` : "Disk"} ${percent(used)} full`, section: "resources" });
  }
  const mem = 1 - host.memory.available / host.memory.total;
  if (memTone(mem) !== "ok") found.push({ tone: memTone(mem), text: `Memory ${percent(mem)} used`, section: "resources" });
  if (loadTone(host) !== "ok")
    found.push({ tone: loadTone(host), text: `Load ${host.load[1].toFixed(1)} on ${host.cores} cores`, section: "resources" });
  if (trafficTone(hetzner) !== "ok") found.push({ tone: trafficTone(hetzner), text: "Traffic near the limit", section: "resources" });
  const backup = backupTone(backups, now);
  if (backup !== "ok")
    found.push({
      tone: backup,
      text: backups.latest ? `Last backup ${ago(backups.latest.at, now)}` : "No backups found",
      section: "backups",
    });
  if (docker?.ok === false) found.push({ tone: "warn", text: "Docker unreachable", section: "docker" });
  if (docker?.ok && docker.problems.length > 0)
    found.push({ tone: "bad", text: `${plural(docker.problems.length, "container")} in trouble`, section: "docker" });
  const broken = new Map<string, string[]>();
  for (const cert of certificates ?? []) {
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
      text: days < 0 ? `${cert.host} expired` : !cert.trusted ? `${cert.host} isn't trusted` : `${cert.host} expires in ${plural(days, "day")}`,
      section: "certificates",
    });
  }
  for (const [reason, hosts] of broken) {
    found.push({
      tone: "bad",
      text: hosts.length === 1 ? `${reason}: ${hosts[0]}` : `${reason} for ${plural(hosts.length, "domain")}`,
      section: "certificates",
    });
  }
  return found.sort((a, b) => (a.tone === b.tone ? 0 : a.tone === "bad" ? -1 : 1));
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
      value={percent(mem)}
      fraction={mem}
      tone={memTone(mem)}
      detail={`${formatBytes(host.memory.total - host.memory.available)} of ${formatBytes(host.memory.total)}`}
    />,
    <Gauge
      key="cpu"
      label="CPU"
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
        value={percent(used)}
        fraction={used}
        tone="ok"
        detail={`${formatBytes(host.swap.total - host.swap.free)} of ${formatBytes(host.swap.total)} · staying full is normal`}
      />,
    );
  }
  if (hetzner?.ok && hetzner.traffic) {
    const { included, outgoing, incoming } = hetzner.traffic;
    gauges.push(
      <Gauge
        key="traffic"
        label="Traffic this month"
        value={percent(outgoing / included)}
        fraction={outgoing / included}
        tone={trafficTone(hetzner)}
        detail={`${formatBytes(outgoing)} out of ${formatBytes(included)}, ${formatBytes(incoming)} in`}
      />,
    );
  }
  return (
    <Section
      id="resources"
      title="Resources"
      icon={CpuIcon}
      note={host.local ? `this ${host.local.kind}` : `up ${formatUptime(host.uptime)}`}
    >
      <div className="grid gap-x-6 gap-y-2 sm:grid-cols-2">{gauges}</div>
    </Section>
  );
}

function BackupSection({ backups, now }: { backups: Backups; now: number }) {
  const tone = backupTone(backups, now);
  return (
    <Section id="backups" title="Backups" icon={DatabaseRestoreIcon}>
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
      <Section id="docker" title="Docker" icon={CubeIcon}>
        <ul className="flex flex-col">
          <Line tone="warn" label="Engine" detail={docker.error} value="Unreachable" />
        </ul>
      </Section>
    );
  return (
    <Section id="docker" title="Docker" icon={CubeIcon} note={`${docker.running} running`}>
      <ul className="flex flex-col">
        {docker.problems.map((c, i) => (
          <Line key={`${c.name}-${i}`} tone="bad" label={c.name} detail={c.status} value={containerProblem(c)} />
        ))}
        {docker.problems.length === 0 && (
          <Line label="Containers" detail="None restarting, unhealthy or crashed today" value={`${docker.running} running`} />
        )}
        {docker.images && (
          <Line
            label="Images"
            detail={
              docker.images.reclaimable >= PRUNE_HINT ? (
                <>
                  {formatBytes(docker.images.reclaimable)} unused · <Code>docker image prune -a</Code>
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

function CertificateSection({ certificates, now }: { certificates: Certificate[] | null; now: number }) {
  if (!certificates || certificates.length === 0) return null;
  const sorted = [...certificates].sort(
    (a, b) => certRank(a, now) - certRank(b, now) || a.host.localeCompare(b.host),
  );
  return (
    <Section id="certificates" title="Certificates" icon={SecurityLockIcon} note={plural(certificates.length, "domain")}>
      <ul className="flex flex-col">
        {sorted.map((cert) => {
          const days = cert.validTo ? daysUntil(cert.validTo, now) : null;
          return (
            <Line
              key={cert.host}
              tone={certTone(cert, now)}
              label={
                <a href={`https://${cert.host}`} target="_blank" rel="noopener noreferrer" className={LINK}>
                  {cert.host}
                </a>
              }
              detail={
                cert.validTo
                  ? [cert.issuer, format(new Date(cert.validTo), "d MMM yyyy"), cert.error].filter(Boolean).join(" · ")
                  : cert.error
              }
              value={days === null ? "None" : days < 0 ? "Expired" : `${days} days`}
            />
          );
        })}
      </ul>
    </Section>
  );
}

function Attention({ items }: { items: Finding[] }) {
  return (
    <Panel title="Needs attention" icon={items.length ? Alert02Icon : CheckmarkCircle02Icon}>
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nothing. Everything is within limits.</p>
      ) : (
        <ul className="-mx-2 flex flex-col">
          {items.map((f, i) => (
            <li key={i}>
              <a
                href={`#${f.section}`}
                className="flex items-center gap-3 rounded-lg px-2 py-1.5 text-sm outline-none transition-colors hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring/35"
              >
                <Dot tone={f.tone} />
                <span className={cn("min-w-0 truncate", f.tone === "bad" && "text-signal-ink")}>{f.text}</span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function Facts({ items }: { items: Array<[string, ReactNode]> }) {
  return (
    <dl className="flex flex-col gap-3 text-sm">
      {items.map(([label, value]) => (
        <div key={label} className="flex items-baseline justify-between gap-4">
          <dt className="shrink-0 text-muted-foreground">{label}</dt>
          <dd className="min-w-0 truncate text-right tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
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
    items.push(["Status", <span key="status" className="font-medium text-signal-ink">{cloud.status}</span>]);
  items.push(["Up", formatUptime(host.uptime)]);
  items.push(["Kernel", host.kernel]);
  if (host.cpuModel) items.push(["CPU", <span key="cpu" title={host.cpuModel}>{host.cpuModel}</span>]);
  if (cloud) {
    items.push(["Backups", cloud.backups ? "On" : <span key="b" className="font-medium text-signal-ink">Off</span>]);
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
  const [host, docker, certificates, hetzner, backups] = await Promise.all([
    readHost(),
    readDocker(),
    readCertificates().catch(() => null),
    readHetzner(),
    readBackups(),
  ]);
  const now = host.checkedAt;
  const issues = findings(host, docker, hetzner, backups, certificates, now);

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
      <div className="flex flex-col gap-12">
        <Resources host={host} hetzner={hetzner} />
        <BackupSection backups={backups} now={now} />
        <DockerSection docker={docker} />
        <CertificateSection certificates={certificates} now={now} />
        {docker === null && !hetzner && certificates === null && (
          <p className="px-4 text-[0.8125rem] text-faint">
            More appears when Docker is reachable (mount /var/run/docker.sock), Dokploy is connected (certificates) or
            HETZNER_API_TOKEN is set.
          </p>
        )}
      </div>
    </ListPage>
  );
}
