import {
  Alert02Icon,
  CheckmarkCircle02Icon,
  Dollar02Icon,
  CloudServerIcon,
  HardDriveIcon,
  Link04Icon,
  ServerStack01Icon,
  VoiceIcon,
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
import { readHetzner, type Hetzner } from "@/lib/machine";
import { formatBytes, type Level } from "@/lib/machine-parse";
import { trafficTone } from "@/lib/ops-findings";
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

function ClaudeSection({ read, now }: { read: Read<ClaudeUsage> | null; now: Date }) {
  if (!read)
    return (
      <Missing id="anthropic" title="Claude" env="ANTHROPIC_ADMIN_KEY">
        spending per project and model. It needs an Admin API key from the Claude Console, not a normal one
      </Missing>
    );
  if (!read.ok) return <Failed id="anthropic" title="Claude" error={read.error} href="https://platform.claude.com" />;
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
      <div className="mx-4 grid gap-3 sm:grid-cols-2">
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
      <div className="px-4">
        <SpendChart data={spendPoints(usage, now)} />
      </div>
      {usage.keys.length > 0 && (
        <>
          <ul className="flex flex-col">
            {usage.keys.map((k) => (
              <Line
                key={k.id ?? "none"}
                label={k.name}
                detail={usage.month > 0 ? `${percent(k.amount / usage.month)} of the month` : undefined}
                value={formatMoney(k.amount)}
              />
            ))}
          </ul>
          <p className="px-4 text-[0.8125rem] text-faint">One row per API key. Name keys after the project in the Console to tell them apart.</p>
        </>
      )}
    </Section>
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

function VoiceGauge({ read }: { read: Read<VoiceUsage> | null }) {
  if (!read)
    return (
      <Note title="Characters">
        Set <Code>ELEVENLABS_API_KEY</Code> to show characters left this period.
      </Note>
    );
  if (!read.ok)
    return (
      <Note title="Characters">
        <span className="font-medium text-caution-ink">{read.error}</span>
      </Note>
    );
  const usage = read.data;
  const fraction = usage.limit ? usage.used / usage.limit : 0;
  return (
    <Gauge
      label="Characters"
      icon={VoiceIcon}
      value={percent(fraction)}
      fraction={fraction}
      tone={voiceTone(usage)}
      detail={[
        `${formatCount(usage.used)} of ${formatCount(usage.limit)} characters`,
        usage.resetsAt ? `resets ${format(new Date(usage.resetsAt), "d MMM")}` : null,
      ]
        .filter(Boolean)
        .join(" · ")}
    />
  );
}

type CostRow = { label: ReactNode; value: ReactNode; tone?: Level };

function CostCard({
  icon,
  title,
  subtitle,
  price,
  href,
  meter,
  rows,
}: {
  icon: IconSvgElement;
  title: string;
  subtitle?: string | null;
  price: number | null;
  href?: string;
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
        <span className="figure text-2xl">{price === null ? "—" : formatMoney(price, "EUR")}</span>
        {price !== null && <span className="text-[0.8125rem] text-faint">/mo</span>}
      </span>
    </div>
  );
  return (
    <div className="surface-soft flex flex-col gap-4 p-5">
      {href ? (
        <Link href={href} className="-m-2 rounded-xl p-2 outline-none transition-colors hover:bg-tint/60 focus-visible:ring-2 focus-visible:ring-ring/35">
          {head}
        </Link>
      ) : (
        head
      )}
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
    </div>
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
  const { cost, traffic, type } = hetzner;
  const tone = trafficTone(hetzner);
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
      price={hetzner.monthly}
      href="/server"
      meter={
        traffic
          ? { fraction: traffic.outgoing / traffic.included, tone, caption: `${formatBytes(traffic.outgoing)} of ${formatBytes(traffic.included)} traffic out this month` }
          : undefined
      }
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
      price={box.monthly}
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
      price={bucketCost(usage.bytes, usage.included)}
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
      <a
        href="https://console.hetzner.com"
        target="_blank"
        rel="noopener noreferrer"
        className="mt-auto text-[0.8125rem] text-faint transition-colors hover:text-foreground"
      >
        Invoices in the Hetzner console
      </a>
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
      <div className="mx-4 grid gap-3 sm:grid-cols-2">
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

function CreditsSection({ speech, mail }: { speech: Read<SpeechUsage> | null; mail: Read<MailCredits> | null }) {
  const lines: ReactNode[] = [];
  if (speech?.ok) {
    const tone = speechTone(speech.data);
    if (speech.data.balances.length === 0) lines.push(<Line key="dg" label="Deepgram" detail="No balance on any project" value="—" href="https://console.deepgram.com" />);
    for (const b of speech.data.balances)
      lines.push(
        <Line
          key={`dg-${b.project}-${b.units}`}
          tone={tone}
          label="Deepgram"
          detail={`${b.project} · warns under ${formatMoney(speech.data.low)}`}
          value={`${formatMoney(b.amount, b.units.length === 3 ? b.units : "USD")} left`}
          href="https://console.deepgram.com"
        />,
      );
  } else if (speech) lines.push(<Line key="dg" tone="warn" label="Deepgram" detail={speech.error} value="Unreachable" href="https://console.deepgram.com" />);

  if (mail?.ok) {
    const tone = mailTone(mail.data);
    for (const p of mail.data.plans)
      lines.push(
        <Line
          key={`brevo-${p.type}`}
          tone={mailPlans([p]).length ? tone : "ok"}
          label="Brevo"
          detail={[
            p.type === "sms" ? "SMS credits" : p.type === "payAsYouGo" ? "Pay as you go" : `${p.type[0].toUpperCase()}${p.type.slice(1)} plan`,
            p.endsAt ? `until ${format(new Date(p.endsAt), "d MMM")}` : null,
          ]
            .filter(Boolean)
            .join(" · ")}
          value={`${formatCount(p.credits)} left`}
          href="https://app.brevo.com"
        />,
      );
  } else if (mail) lines.push(<Line key="brevo" tone="warn" label="Brevo" detail={mail.error} value="Unreachable" href="https://app.brevo.com" />);

  const missing = [!speech && "DEEPGRAM_API_KEY", !mail && "BREVO_API_KEY"].filter(Boolean) as string[];
  if (lines.length === 0 && missing.length === 2)
    return <Missing id="deepgram" title="Credits" env="DEEPGRAM_API_KEY">Deepgram balance, and <Code>BREVO_API_KEY</Code> for Brevo email credits</Missing>;
  return (
    <Section id="deepgram" title="Credits">
      <span id="brevo" className="-mt-4 scroll-mt-24" />
      <ul className="flex flex-col">{lines}</ul>
      {missing.length > 0 && (
        <p className="px-4 text-[0.8125rem] text-faint">
          Set {missing.map((m, i) => <span key={m}>{i > 0 && " and "}<Code>{m}</Code></span>)} to add {missing.length === 1 ? "it" : "them"}.
        </p>
      )}
    </Section>
  );
}

function RevenueSection({ read }: { read: Read<Revenue> | null }) {
  if (!read)
    return (
      <Missing id="stripe" title="Stripe" env="STRIPE_API_KEY">
        sprachenwald&apos;s balance and subscriptions. A restricted key with read access is enough
      </Missing>
    );
  if (!read.ok) return <Failed id="stripe" title="Stripe" error={read.error} href="https://dashboard.stripe.com" />;
  const r = read.data;
  return (
    <Section id="stripe" title="Stripe" note="sprachenwald · income">
      <ul className="flex flex-col">
        <Line label="Subscriptions" detail="Active right now" value={String(r.active)} href="https://dashboard.stripe.com/subscriptions" />
        <Line label="Monthly recurring" detail="Before discounts and fees" value={money(r.monthly)} href="https://dashboard.stripe.com" />
        <Line label="Balance" detail={r.pending.some((m) => m.amount) ? `${money(r.pending)} on the way` : "Available to pay out"} value={money(r.available)} href="https://dashboard.stripe.com/balance" />
      </ul>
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
  const connected = Object.values(report).filter(Boolean).length + (hetzner ? 1 : 0);

  const summary = [
    claude ? `${formatMoney(claude.month)} on Claude this month` : null,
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
        <Section id="elevenlabs" title="ElevenLabs" note={report.voice?.ok && report.voice.data.tier ? `${report.voice.data.tier} plan` : undefined}>
          <div className="mx-4 grid gap-3 sm:grid-cols-2">
            <VoiceGauge read={report.voice} />
          </div>
        </Section>
        <HetznerSection hetzner={hetzner} storage={report.storage} bucket={report.bucket} />
        <CreditsSection speech={report.speech} mail={report.mail} />
        <RevenueSection read={report.revenue} />
      </>
    </ListPage>
  );
}
