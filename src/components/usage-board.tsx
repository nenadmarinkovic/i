import {
  Alert02Icon,
  ArrowUpRight01Icon,
  AudioWave01Icon,
  CheckmarkCircle02Icon,
  Dollar02Icon,
  CloudServerIcon,
  HardDriveIcon,
  Link04Icon,
  Mail01Icon,
  RepeatIcon,
  ServerStack01Icon,
  VoiceIcon,
  Wallet01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import { format } from "date-fns";
import Link from "next/link";
import type { ReactNode } from "react";

import { refreshUsage } from "@/app/actions";
import { ListPage, Panel } from "@/components/item-row";
import { Code, Dot, Gauge, Line, Meter, Section, toneColor } from "@/components/ops-ui";
import { Poll, RefreshButton } from "@/components/refresh-button";
import { SpendChart, type SpendPoint } from "@/components/spend-chart";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { readHetzner, type Hetzner } from "@/lib/machine";
import { formatBytes, type Level } from "@/lib/machine-parse";
import { DASHBOARDS, readUsage } from "@/lib/usage";
import {
  claudeTone,
  fillTone,
  formatCount,
  formatMoney,
  mailPlans,
  mailTone,
  speechTone,
  usageFindings,
  voiceTone,
  bucketCost,
  OBJECT_STORAGE,
  type BucketUsage,
  type ClaudeUsage,
  type MailCredits,
  type Money,
  type Read,
  type Revenue,
  type SpeechUsage,
  type StorageBoxes,
  type UsageReport,
  type UsageFinding,
  type VoiceUsage,
} from "@/lib/usage-parse";
import { cn } from "@/lib/utils";

function percent(fraction: number) {
  return `${Math.round(fraction * 100)}%`;
}

function money(list: Money[]) {
  return list.length ? list.map((m) => formatMoney(m.amount, m.currency)).join(" + ") : formatMoney(0, "EUR");
}

function Missing({ id, title, env, children }: { id: string; title: string; env: string; children: ReactNode }) {
  return (
    <Section id={id} title={title}>
      <p className="px-4 text-[0.8125rem] text-faint">
        Set <Code>{env}</Code> to show {children}.
      </p>
    </Section>
  );
}

function Failed({ id, title, error, href }: { id: string; title: string; error: string; href: string }) {
  return (
    <Section id={id} title={title}>
      <ul className="flex flex-col">
        <Line tone="warn" label="Unreachable" detail={error} value="Open dashboard" href={href} />
      </ul>
    </Section>
  );
}

function shortModel(model: string) {
  return model.replace(/^claude-/, "").replace(/-/g, " ").replace(/\b(\d+) (\d+)\b/, "$1.$2");
}

function spendPoints(usage: ClaudeUsage, now: Date): SpendPoint[] {
  const amounts = new Map(usage.days.map((d) => [d.day, d.amount]));
  const points: SpendPoint[] = [];
  for (let d = 1; d <= now.getUTCDate(); d++) {
    const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), d));
    const day = date.toISOString().slice(0, 10);
    points.push({ day, label: String(d), name: format(date, "EEE d MMM"), amount: amounts.get(day) ?? 0 });
  }
  return points;
}

const CLAUDE_LINKS = [
  {
    href: "https://platform.claude.com/spending/cost",
    title: "Claude Console",
    what: "API cost by key and model, invoices and spend limits",
  },
  {
    href: "https://claude.ai/settings/usage",
    title: "claude.ai usage",
    what: "Claude Code plan limits, billed apart from the API",
  },
];

function ClaudeSection({ read, now }: { read: Read<ClaudeUsage> | null; now: Date }) {
  if (!read)
    return (
      <Missing id="anthropic" title="Claude" env="ANTHROPIC_ADMIN_KEY">
        spending per project and model. It needs an Admin API key from the Claude Console, not a normal one
      </Missing>
    );
  if (!read.ok) return <Failed id="anthropic" title="Claude" error={read.error} href="https://platform.claude.com/spending/cost" />;
  const usage = read.data;
  const tone = claudeTone(usage);
  const fraction = usage.budget ? usage.month / usage.budget : 0;
  return (
    <Section
      id="anthropic"
      title="Claude"
      note={format(now, "MMMM")}
      aside={usage.refreshedAt ? `Data until ${format(new Date(usage.refreshedAt), "d MMM, HH:mm")}` : "No data yet"}
    >
      <div className="mx-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Gauge
          label="Spent this month"
          icon={Dollar02Icon}
          value={formatMoney(usage.month)}
          fraction={fraction}
          tone={tone}
          detail={
            usage.budget
              ? `${percent(fraction)} of ${formatMoney(usage.budget)} · heading for ${formatMoney(usage.forecast)}`
              : `Heading for ${formatMoney(usage.forecast)} · set CLAUDE_BUDGET for a limit`
          }
        />
        <div className="surface-soft flex flex-col gap-3 p-5">
          <span className="text-[0.9375rem] font-medium">By model</span>
          {usage.models.length === 0 ? (
            <span className="text-[0.8125rem] text-faint">Nothing spent yet</span>
          ) : (
            <ul className="flex flex-col gap-1.5 text-sm">
              {usage.models.slice(0, 4).map((m) => (
                <li key={m.model} className="flex items-baseline justify-between gap-4">
                  <span className="truncate text-muted-foreground capitalize">{shortModel(m.model)}</span>
                  <span className="tabular-nums">{formatMoney(m.amount)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      <div className="mx-4 grid gap-1 sm:grid-cols-2">
        {CLAUDE_LINKS.map((link) => (
          <a
            key={link.href}
            href={link.href}
            target="_blank"
            rel="noopener noreferrer"
            className="group/claude -mx-1 flex flex-col gap-0.5 rounded-xl px-3 py-2.5 outline-none transition-colors hover:bg-tint focus-visible:ring-2 focus-visible:ring-ring/35"
          >
            <span className="flex items-center gap-1.5 text-sm font-medium">
              {link.title}
              <HugeiconsIcon
                icon={ArrowUpRight01Icon}
                size={14}
                strokeWidth={2}
                aria-hidden
                className="text-faint transition-transform duration-200 group-hover/claude:translate-x-0.5 group-hover/claude:-translate-y-0.5"
              />
            </span>
            <span className="text-[0.8125rem] text-faint">{link.what}</span>
          </a>
        ))}
      </div>
      <div className="px-4">
        <SpendChart data={spendPoints(usage, now)} />
      </div>
      {usage.keys.length > 0 && <KeysList usage={usage} />}
    </Section>
  );
}

function KeysList({ usage }: { usage: ClaudeUsage }) {
  return (
    <div className="flex flex-col gap-2 px-2">
      <Table>
        <TableHeader className="[&_tr]:border-0">
          <TableRow className="hover:bg-transparent">
            <TableHead className="h-8 px-2 text-[0.8125rem] font-normal text-faint">API key</TableHead>
            <TableHead className="h-8 px-2 text-right text-[0.8125rem] font-normal text-faint">Share</TableHead>
            <TableHead className="h-8 px-2 text-right text-[0.8125rem] font-normal text-faint">Spend</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {usage.keys.map((k) => (
            <TableRow key={k.id ?? "none"} className="border-0 hover:bg-tint">
              <TableCell className="max-w-0 truncate rounded-l-lg px-2 py-2 font-medium">{k.name}</TableCell>
              <TableCell className="w-24 px-2 py-2 text-right text-faint tabular-nums">
                {usage.month > 0 ? percent(k.amount / usage.month) : "—"}
              </TableCell>
              <TableCell className="w-28 rounded-r-lg px-2 py-2 text-right tabular-nums">{formatMoney(k.amount)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {usage.keys.some((k) => k.id && k.name.startsWith("Key …")) && (
        <p className="px-2 text-[0.8125rem] text-faint">Unnamed keys show as Key …id. Name them after their project in the Console.</p>
      )}
    </div>
  );
}

function Note({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="surface-soft flex flex-col gap-2 p-5">
      <span className="text-[0.9375rem] font-medium">{title}</span>
      <span className="text-[0.8125rem] text-faint">{children}</span>
    </div>
  );
}

type CostRow = { label: ReactNode; value: ReactNode; tone?: Level };

function CostCard({
  icon,
  title,
  subtitle,
  figure,
  unit,
  tone = "ok",
  link,
  meter,
  rows,
}: {
  icon: IconSvgElement;
  title: string;
  subtitle?: string | null;
  figure: string;
  unit?: string;
  tone?: Level;
  link?: { href: string; label: string };
  meter?: { fraction: number; tone: Level; caption: ReactNode };
  rows: CostRow[];
}) {
  const head = (
    <div className="flex items-center gap-3">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-tint text-muted-foreground">
        <HugeiconsIcon icon={icon} size={18} strokeWidth={1.8} aria-hidden />
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="truncate text-[0.9375rem] font-medium">{title}</span>
        {subtitle && <span className="truncate text-[0.8125rem] text-faint">{subtitle}</span>}
      </span>
      <span className="ml-auto flex shrink-0 items-baseline gap-1">
        <span className={cn("figure text-2xl", tone === "warn" && "text-caution-ink", tone === "bad" && "text-alert-ink")}>{figure}</span>
        {unit && <span className="text-[0.8125rem] text-faint">{unit}</span>}
      </span>
    </div>
  );
  return (
    <div className="surface-soft flex flex-col gap-4 p-5">
      {head}
      {meter && (
        <div className="flex flex-col gap-2">
          <Meter value={meter.fraction} color={toneColor(meter.tone)} />
          <span
            className={cn(
              "text-[0.8125rem] text-faint",
              meter.tone === "warn" && "font-medium text-caution-ink",
              meter.tone === "bad" && "font-medium text-alert-ink",
            )}
          >
            {meter.caption}
          </span>
        </div>
      )}
      <dl className="flex flex-col gap-1.5 text-[0.8125rem]">
        {rows.map((row, i) => (
          <div key={i} className="flex items-baseline justify-between gap-4">
            <dt className="min-w-0 truncate text-faint">{row.label}</dt>
            <dd
              className={cn(
                "shrink-0 tabular-nums",
                row.tone === "warn" && "text-caution-ink",
                row.tone === "bad" && "text-alert-ink",
              )}
            >
              {row.value}
            </dd>
          </div>
        ))}
      </dl>
      {link && <CardLink {...link} />}
    </div>
  );
}

function CardLink({ href, label }: { href: string; label: string }) {
  const className = "mt-auto self-start text-[0.8125rem] text-faint transition-colors hover:text-foreground";
  if (href.startsWith("/"))
    return (
      <Link href={href} className={className}>
        {label}
      </Link>
    );
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={className}>
      {label}
    </a>
  );
}

function Problem({ title, error }: { title: string; error: string }) {
  return (
    <Note title={title}>
      <span className="font-medium text-caution-ink">{error}</span>
    </Note>
  );
}

const eur = (n: number) => formatMoney(n, "EUR");

function ServerCard({ hetzner }: { hetzner: Hetzner }) {
  if (!hetzner.ok) return <Problem title="Server" error={hetzner.error} />;
  const { cost, type } = hetzner;
  const rows: CostRow[] = [];
  if (cost) {
    rows.push({ label: `Plan ${type?.name ?? ""}`.trim(), value: eur(cost.plan) });
    if (cost.backups) rows.push({ label: "Backups, +20%", value: eur(cost.backups) });
    if (cost.ipv4) rows.push({ label: "IPv4 address", value: eur(cost.ipv4) });
  }
  if (cost?.perTb) rows.push({ label: "Traffic over the limit", value: `${eur(cost.perTb)} per TB` });
  return (
    <CostCard
      icon={ServerStack01Icon}
      title="Server"
      subtitle={[type ? `${type.cores} vCPU · ${type.memory} GB · ${type.disk} GB` : null, hetzner.location?.split(",")[0]].filter(Boolean).join(" · ")}
      figure={hetzner.monthly ? eur(hetzner.monthly) : "—"}
      unit="/mo"
      link={{ href: "/server#resources", label: "Traffic and details on Server" }}
      rows={rows}
    />
  );
}

function StorageBoxCards({ read }: { read: Read<StorageBoxes> }) {
  if (!read.ok) return <Problem title="Storage Box" error={read.error} />;
  return read.data.map((box) => (
    <CostCard
      key={box.name}
      icon={HardDriveIcon}
      title="Storage Box"
      subtitle={[box.type, formatBytes(box.size), box.location].filter(Boolean).join(" · ")}
      figure={box.monthly ? eur(box.monthly) : "—"}
      unit="/mo"
      link={{ href: "https://console.hetzner.com", label: "Hetzner console" }}
      meter={{
        fraction: box.size ? box.used / box.size : 0,
        tone: fillTone(box.used, box.size),
        caption: `${formatBytes(box.used)} of ${formatBytes(box.size)} used · ${percent(box.size ? box.used / box.size : 0)}`,
      }}
      rows={[
        { label: "Files", value: formatBytes(Math.max(0, box.used - box.snapshots)) },
        { label: "Snapshots", value: formatBytes(box.snapshots) },
        { label: "Free", value: formatBytes(Math.max(0, box.size - box.used)) },
        ...(box.monthly ? [{ label: `Plan ${box.type}`, value: eur(box.monthly) }] : []),
      ]}
    />
  ));
}

function BucketCard({ read }: { read: Read<BucketUsage> | null }) {
  if (!read)
    return (
      <Note title="Object Storage">
        Set <Code>OBJECT_STORAGE_ENDPOINT</Code>, <Code>OBJECT_STORAGE_BUCKET</Code>, <Code>OBJECT_STORAGE_ACCESS_KEY</Code> and{" "}
        <Code>OBJECT_STORAGE_SECRET_KEY</Code> to see how much the bucket holds.
      </Note>
    );
  if (!read.ok) return <Problem title="Object Storage" error={read.error} />;
  const usage = read.data;
  const extra = Math.max(0, usage.bytes - usage.included);
  return (
    <CostCard
      icon={CloudServerIcon}
      title="Object Storage"
      subtitle={[usage.bucket, usage.location].filter(Boolean).join(" · ")}
      figure={eur(bucketCost(usage.bytes, usage.included))}
      unit="/mo"
      link={{ href: "https://console.hetzner.com", label: "Hetzner console" }}
      meter={{
        fraction: usage.bytes / usage.included,
        tone: fillTone(usage.bytes, usage.included),
        caption: `${formatBytes(usage.bytes)} of ${formatBytes(usage.included)} included · ${usage.partial ? "over " : ""}${formatCount(usage.objects)} files`,
      }}
      rows={[
        { label: "Base, 1 TB stored and 1 TB out", value: eur(OBJECT_STORAGE.base) },
        { label: "Over 1 TB stored", value: extra > 0 ? eur((extra / 1024 ** 4) * OBJECT_STORAGE.perTb) : `${eur(OBJECT_STORAGE.perTb)} per TB` },
        { label: "Over 1 TB out", value: `${eur(OBJECT_STORAGE.egressPerTb)} per TB` },
      ]}
    />
  );
}

function TotalCard({ items }: { items: Array<{ label: string; amount: number }> }) {
  const total = items.reduce((sum, item) => sum + item.amount, 0);
  return (
    <div className="surface-soft flex flex-col gap-4 p-5">
      <div className="flex items-center gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-tint text-muted-foreground">
          <HugeiconsIcon icon={Dollar02Icon} size={18} strokeWidth={1.8} aria-hidden />
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="truncate text-[0.9375rem] font-medium">Total</span>
          <span className="truncate text-[0.8125rem] text-faint">excl. VAT · about {eur(total * 12)} a year</span>
        </span>
        <span className="ml-auto flex shrink-0 items-baseline gap-1">
          <span className="figure text-2xl">{eur(total)}</span>
          <span className="text-[0.8125rem] text-faint">/mo</span>
        </span>
      </div>
      <dl className="flex flex-col gap-1.5 text-[0.8125rem]">
        {items.map((item) => (
          <div key={item.label} className="flex items-baseline justify-between gap-4">
            <dt className="truncate text-faint">{item.label}</dt>
            <dd className="shrink-0 tabular-nums">{eur(item.amount)}</dd>
          </div>
        ))}
      </dl>
      <CardLink href="https://console.hetzner.com" label="Invoices in the Hetzner console" />
    </div>
  );
}

function HetznerSection({
  hetzner,
  storage,
  bucket,
}: {
  hetzner: Hetzner | null;
  storage: Read<StorageBoxes> | null;
  bucket: Read<BucketUsage> | null;
}) {
  if (!hetzner && !storage) return null;
  const items: Array<{ label: string; amount: number }> = [];
  if (hetzner?.ok && hetzner.monthly) items.push({ label: "Server", amount: hetzner.monthly });
  if (storage?.ok) for (const box of storage.data) if (box.monthly) items.push({ label: `Storage Box ${box.type}`, amount: box.monthly });
  if (bucket?.ok) items.push({ label: "Object Storage", amount: bucketCost(bucket.data.bytes, bucket.data.included) });
  const total = items.reduce((sum, item) => sum + item.amount, 0);
  return (
    <Section id="hetzner" title="Hetzner" note={total > 0 ? `${eur(total)} a month` : undefined}>
      <div className="mx-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {hetzner && <ServerCard hetzner={hetzner} />}
        <span id="storage-box" className="sr-only" />
        {storage && <StorageBoxCards read={storage} />}
        <span id="object-storage" className="sr-only" />
        <BucketCard read={bucket} />
        {items.length > 1 && <TotalCard items={items} />}
      </div>
    </Section>
  );
}

function VoiceCard({ read }: { read: Read<VoiceUsage> | null }) {
  if (!read)
    return (
      <Note title="ElevenLabs">
        Set <Code>ELEVENLABS_API_KEY</Code> to show characters left this period.
      </Note>
    );
  if (!read.ok) return <Problem title="ElevenLabs" error={read.error} />;
  const usage = read.data;
  const fraction = usage.limit ? usage.used / usage.limit : 0;
  const money = (n: number) => formatMoney(n, usage.currency);
  return (
    <CostCard
      icon={VoiceIcon}
      title="ElevenLabs"
      subtitle={usage.tier ? `${usage.tier[0].toUpperCase()}${usage.tier.slice(1)} plan` : null}
      figure={formatCount(Math.max(0, usage.limit - usage.used))}
      unit="left"
      tone={voiceTone(usage)}
      link={{ href: "https://elevenlabs.io/app/subscription", label: "Subscription in ElevenLabs" }}
      meter={{
        fraction,
        tone: voiceTone(usage),
        caption: [`${formatCount(usage.used)} of ${formatCount(usage.limit)} characters`, usage.resetsAt ? `resets ${format(new Date(usage.resetsAt), "d MMM")}` : null]
          .filter(Boolean)
          .join(" · "),
      }}
      rows={[
        ...(usage.voices ? [{ label: "Custom voices", value: `${usage.voices.used} of ${usage.voices.limit}` }] : []),
        { label: "Voice cloning", value: usage.cloning === "professional" ? "Professional" : usage.cloning === "instant" ? "Instant" : "Not on this plan" },
        { label: "Overage", value: money(usage.overage), tone: usage.overage > 0 ? ("warn" as const) : undefined },
        { label: "Next invoice", value: usage.invoice ? [money(usage.invoice.amount), usage.invoice.at ? format(new Date(usage.invoice.at), "d MMM") : null].filter(Boolean).join(" · ") : "None" },
      ]}
    />
  );
}

function SpeechCard({ read }: { read: Read<SpeechUsage> | null }) {
  if (!read)
    return (
      <Note title="Deepgram">
        Set <Code>DEEPGRAM_API_KEY</Code> with an Admin key to show the balance.
      </Note>
    );
  if (!read.ok) return <Problem title="Deepgram" error={read.error} />;
  const usage = read.data;
  const tone = speechTone(usage);
  const currency = usage.balances[0]?.units.length === 3 ? usage.balances[0].units : "USD";
  const total = usage.balances.reduce((sum, b) => sum + b.amount, 0);
  return (
    <CostCard
      icon={AudioWave01Icon}
      title="Deepgram"
      subtitle={usage.balances.length > 1 ? `Prepaid credit · ${usage.balances.length} projects` : "Prepaid credit"}
      figure={formatMoney(total, currency)}
      unit="left"
      tone={tone}
      link={{ href: "https://console.deepgram.com", label: "Billing in Deepgram" }}
      rows={[
        ...(usage.balances.length > 1
          ? usage.balances.map((b) => ({ label: b.project, value: formatMoney(b.amount, b.units.length === 3 ? b.units : "USD") }))
          : []),
        { label: "Warns under", value: formatMoney(usage.low, currency) },
        { label: "Turns red under", value: formatMoney(usage.low / 5, currency) },
      ]}
    />
  );
}

function MailCard({ read }: { read: Read<MailCredits> | null }) {
  if (!read)
    return (
      <Note title="Brevo">
        Set <Code>BREVO_API_KEY</Code> to show email credits.
      </Note>
    );
  if (!read.ok) return <Problem title="Brevo" error={read.error} />;
  const usage = read.data;
  const tone = mailTone(usage);
  const email = mailPlans(usage.plans);
  const main = email[0];
  const daily = main?.kind === "sendLimit";
  const name = (type: string) => (type === "sms" ? "SMS" : type === "payAsYouGo" ? "Pay as you go" : `${type[0].toUpperCase()}${type.slice(1)}`);
  return (
    <CostCard
      icon={Mail01Icon}
      title="Brevo"
      subtitle={main ? `${name(main.type)} plan` : null}
      figure={formatCount(email.reduce((sum, p) => sum + p.credits, 0))}
      unit={daily ? "a day" : "left"}
      tone={tone}
      link={{ href: "https://app.brevo.com/billing/account/plans", label: "Plan in Brevo" }}
      rows={[
        ...usage.plans.map((p) => ({
          label: p.type === "sms" ? "SMS credits" : p.kind === "sendLimit" ? "Emails a day" : "Email credits",
          value: [formatCount(p.credits), p.endsAt ? `until ${format(new Date(p.endsAt), "d MMM")}` : null].filter(Boolean).join(" · "),
        })),
        { label: "Warns under", value: formatCount(usage.low) },
      ]}
    />
  );
}

function CreditsSection({ report }: { report: UsageReport }) {
  if (!report.voice && !report.speech && !report.mail) return null;
  return (
    <Section id="credits" title="Credits">
      <span id="elevenlabs" className="-mt-4 scroll-mt-24" />
      <span id="deepgram" className="-mt-4 scroll-mt-24" />
      <span id="brevo" className="-mt-4 scroll-mt-24" />
      <div className="mx-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <VoiceCard read={report.voice} />
        <SpeechCard read={report.speech} />
        <MailCard read={report.mail} />
      </div>
    </Section>
  );
}

function RevenueSection({ read }: { read: Read<Revenue> | null }) {
  if (!read)
    return (
      <Missing id="stripe" title="Stripe" env="STRIPE_API_KEY">
        payments, subscriptions and balance. A restricted key with read access is enough
      </Missing>
    );
  if (!read.ok) return <Failed id="stripe" title="Stripe" error={read.error} href="https://dashboard.stripe.com" />;
  const r = read.data;
  const base = r.test ? "https://dashboard.stripe.com/test" : "https://dashboard.stripe.com";
  const payout =
    r.payout === "no-access"
      ? { label: "Payouts", value: "Add Payouts: Read to the key" }
      : r.payout
        ? {
            label: r.payout.status === "paid" ? "Last payout" : "Next payout",
            value: [formatMoney(r.payout.amount, r.payout.currency), r.payout.arrives ? format(new Date(r.payout.arrives), "d MMM") : null].filter(Boolean).join(" · "),
          }
        : { label: "Payouts", value: "None yet" };
  return (
    <Section id="stripe" title="Stripe" note={r.test ? "Test mode · sandbox data" : "sprachenwald · income"}>
      <div className="mx-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <CostCard
          icon={Dollar02Icon}
          title="This month"
          subtitle={`${r.month.payments} payment${r.month.payments === 1 ? "" : "s"}`}
          figure={money(r.month.net)}
          unit="net"
          link={{ href: `${base}/payments`, label: "Payments in Stripe" }}
          rows={[
            { label: "Paid in", value: money(r.month.gross) },
            { label: "Stripe fees", value: money(r.month.fees.map((m) => ({ ...m, amount: -m.amount }))) },
            { label: "Refunds", value: money(r.month.refunds), tone: r.month.refunds.some((m) => m.amount > 0) ? ("warn" as const) : undefined },
            { label: "Last month", value: r.lastMonth.length ? money(r.lastMonth) : "—" },
          ]}
        />
        <CostCard
          icon={RepeatIcon}
          title="Subscriptions"
          subtitle={`${money(r.monthly)} a month recurring`}
          figure={String(r.active)}
          unit="active"
          tone={r.pastDue ? "warn" : "ok"}
          link={{ href: `${base}/subscriptions`, label: "Subscriptions in Stripe" }}
          rows={[
            { label: "New this month", value: String(r.started) },
            { label: "Canceled this month", value: String(r.canceled) },
            { label: "Ending at period end", value: String(r.canceling) },
            { label: "In trial", value: String(r.trialing) },
            { label: "Past due", value: String(r.pastDue), tone: r.pastDue ? ("warn" as const) : undefined },
          ]}
        />
        <CostCard
          icon={Wallet01Icon}
          title="Balance"
          subtitle="Ready to pay out"
          figure={money(r.available)}
          link={{ href: `${base}/balance`, label: "Balance in Stripe" }}
          rows={[{ label: "On the way", value: money(r.pending) }, payout]}
        />
      </div>
    </Section>
  );
}

function Attention({ items }: { items: UsageFinding[] }) {
  const tone: Level = items.some((i) => i.tone === "bad") ? "bad" : items.length ? "warn" : "ok";
  return (
    <Panel title="Needs attention" icon={items.length ? Alert02Icon : CheckmarkCircle02Icon} tone={tone === "ok" ? "positive" : tone === "bad" ? "alert" : "caution"}>
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nothing. Every service is within its limits.</p>
      ) : (
        <ul className="-mx-2 flex flex-col">
          {items.map((f, i) => (
            <li key={i}>
              <a
                href={`#${f.service}`}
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

function Dashboards() {
  return (
    <Panel title="Check on their site" icon={Link04Icon}>
      <ul className="-mx-2 flex flex-col">
        {DASHBOARDS.map((d) => (
          <li key={d.name}>
            <a
              href={d.url}
              target="_blank"
              rel="noopener noreferrer"
              className="group flex flex-col gap-0.5 rounded-lg px-2 py-2 outline-none transition-colors hover:bg-tint focus-visible:ring-2 focus-visible:ring-ring/35"
            >
              <span className="flex items-baseline justify-between gap-3 text-sm">
                <span className="shrink-0 font-medium">{d.name}</span>
                <span className="min-w-0 truncate text-[0.8125rem] text-faint">{d.what}</span>
              </span>
              <span className="truncate text-[0.8125rem] text-faint">{d.projects}</span>
              <span className="truncate text-xs text-faint/80">{d.uses}</span>
            </a>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

export async function UsageBoard() {
  const [report, hetzner] = await Promise.all([readUsage(), readHetzner()]);
  const now = new Date();
  const issues = usageFindings(report);
  const claude = report.claude?.ok ? report.claude.data : null;
  const connected = Object.values(report).filter((read) => read?.ok).length + (hetzner?.ok ? 1 : 0);

  const summary = [
    claude ? `${formatMoney(claude.month)} on the Claude API this month` : null,
    issues.length === 0 ? "All within limits" : `${issues.length} to look at`,
    `${connected} connected`,
    `checked ${format(now, "HH:mm")}`,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <ListPage
      bare
      title="Usage"
      summary={summary}
      action={
        <>
          <Poll every={15 * 60_000} />
          <RefreshButton action={refreshUsage} />
        </>
      }
      aside={
        <>
          <Attention items={issues} />
          <Dashboards />
        </>
      }
    >
      <>
        <ClaudeSection read={report.claude} now={now} />
        <HetznerSection hetzner={hetzner} storage={report.storage} bucket={report.bucket} />
        <RevenueSection read={report.revenue} />
        <CreditsSection report={report} />
      </>
    </ListPage>
  );
}
