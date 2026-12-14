import {
  Alert02Icon,
  ArrowDataTransferVerticalIcon,
  CheckmarkCircle02Icon,
  Dollar02Icon,
  Link04Icon,
  VoiceIcon,
} from "@hugeicons/core-free-icons";
import { format } from "date-fns";
import type { ReactNode } from "react";

import { refreshUsage } from "@/app/actions";
import { ListPage, Panel } from "@/components/item-row";
import { Code, Dot, Gauge, Line, Section } from "@/components/ops-ui";
import { Poll, RefreshButton } from "@/components/refresh-button";
import { SpendChart, type SpendPoint } from "@/components/spend-chart";
import { readHetzner, type Hetzner } from "@/lib/machine";
import { formatBytes, type Level } from "@/lib/machine-parse";
import { trafficTone } from "@/lib/ops-findings";
import { DASHBOARDS, readUsage } from "@/lib/usage";
import {
  claudeTone,
  formatCount,
  formatMoney,
  mailboxTone,
  mailboxTotals,
  mailPlans,
  mailTone,
  speechTone,
  usageFindings,
  voiceTone,
  type ClaudeUsage,
  type MailboxUsage,
  type MailCredits,
  type Money,
  type Read,
  type Revenue,
  type SpeechUsage,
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
      <Note title="ElevenLabs">
        Set <Code>ELEVENLABS_API_KEY</Code> to show characters left this period.
      </Note>
    );
  if (!read.ok)
    return (
      <Note title="ElevenLabs">
        <span className="font-medium text-caution-ink">{read.error}</span>
      </Note>
    );
  const usage = read.data;
  const fraction = usage.limit ? usage.used / usage.limit : 0;
  return (
    <Gauge
      label="ElevenLabs"
      icon={VoiceIcon}
      value={percent(fraction)}
      fraction={fraction}
      tone={voiceTone(usage)}
      detail={[
        `${formatCount(usage.used)} of ${formatCount(usage.limit)} characters`,
        usage.resetsAt ? `resets ${format(new Date(usage.resetsAt), "d MMM")}` : null,
        usage.tier,
      ]
        .filter(Boolean)
        .join(" · ")}
    />
  );
}

function TrafficGauge({ hetzner }: { hetzner: Hetzner | null }) {
  if (!hetzner) return null;
  if (!hetzner.ok)
    return (
      <Note title="Hetzner">
        <span className="font-medium text-caution-ink">{hetzner.error}</span>
      </Note>
    );
  if (!hetzner.traffic) return null;
  const { included, outgoing } = hetzner.traffic;
  return (
    <Gauge
      label="Hetzner traffic"
      icon={ArrowDataTransferVerticalIcon}
      value={percent(outgoing / included)}
      fraction={outgoing / included}
      tone={trafficTone(hetzner)}
      detail={[`${formatBytes(outgoing)} of ${formatBytes(included)} out`, hetzner.monthly ? `server ${formatMoney(hetzner.monthly, "EUR")} a month` : null]
        .filter(Boolean)
        .join(" · ")}
    />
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

function MailboxSection({ read }: { read: Read<MailboxUsage> | null }) {
  if (!read)
    return (
      <Missing id="migadu" title="Migadu" env="MIGADU_API_KEY">
        mail sent and received today per domain. It uses <Code>MAIL_USER</Code> as the account email unless <Code>MIGADU_USER</Code> is set
      </Missing>
    );
  if (!read.ok) return <Failed id="migadu" title="Migadu" error={read.error} href="https://admin.migadu.com" />;
  const usage = read.data;
  const total = mailboxTotals(usage);
  const tone = mailboxTone(usage);
  const limits = [usage.outLimit ? `${usage.outLimit} out` : null, usage.inLimit ? `${usage.inLimit} in` : null].filter(Boolean);
  return (
    <Section
      id="migadu"
      title="Migadu"
      note={`Today · ${total.outgoing} sent, ${total.incoming} received`}
      aside={limits.length ? `Plan limit ${limits.join(", ")} a day` : undefined}
    >
      <ul className="flex flex-col">
        {usage.domains.map((d) => (
          <Line
            key={d.domain}
            tone={tone === "ok" ? "ok" : d.outgoing || d.incoming ? tone : "ok"}
            label={d.domain}
            detail={`${d.storage.toFixed(2)} GB stored`}
            value={`${d.outgoing} out · ${d.incoming} in`}
            href="https://admin.migadu.com"
          />
        ))}
      </ul>
      {limits.length === 0 && (
        <p className="px-4 text-[0.8125rem] text-faint">
          The API doesn&apos;t tell the plan. Set <Code>MIGADU_DAILY_OUT</Code> and <Code>MIGADU_DAILY_IN</Code> to your plan&apos;s daily limits to get warnings.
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
    <Panel title="No usage API" icon={Link04Icon}>
      <ul className="-mx-2 flex flex-col">
        {DASHBOARDS.map((d) => (
          <li key={d.name}>
            <a
              href={d.url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-baseline justify-between gap-4 rounded-lg px-2 py-1.5 text-sm outline-none transition-colors hover:bg-tint focus-visible:ring-2 focus-visible:ring-ring/35"
            >
              <span className="shrink-0">{d.name}</span>
              <span className="min-w-0 truncate text-[0.8125rem] text-faint">{d.projects}</span>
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
        <section id="elevenlabs" aria-label="Limits" className="mx-4 grid scroll-mt-24 gap-3 sm:grid-cols-2">
          <span id="hetzner" className="sr-only" />
          <VoiceGauge read={report.voice} />
          <TrafficGauge hetzner={hetzner} />
        </section>
        <CreditsSection speech={report.speech} mail={report.mail} />
        <MailboxSection read={report.mailbox} />
        <RevenueSection read={report.revenue} />
      </>
    </ListPage>
  );
}
