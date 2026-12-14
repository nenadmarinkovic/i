import "server-only";

import { readHetzner } from "@/lib/machine";
import { formatBytes } from "@/lib/machine-parse";
import { DASHBOARDS, readUsage } from "@/lib/usage";
import { bucketCost, formatCount, formatMoney, mailPlans, OBJECT_STORAGE, usageFindings, type Money, type Read } from "@/lib/usage-parse";

const money = (list: Money[]) => (list.length ? list.map((m) => formatMoney(m.amount, m.currency)).join(" + ") : "0");
const eur = (n: number) => formatMoney(n, "EUR");
const pct = (fraction: number) => `${Math.round(fraction * 100)}%`;
const date = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

function state<T>(name: string, read: Read<T> | null, missing: string[], failed: string[]): T | null {
  if (!read) {
    missing.push(name);
    return null;
  }
  if (!read.ok) {
    failed.push(`${name}: ${read.error}`);
    return null;
  }
  return read.data;
}

export async function usageStatus(): Promise<string> {
  const [report, hetzner] = await Promise.all([readUsage(), readHetzner()]);
  const missing: string[] = [];
  const failed: string[] = [];
  const lines: string[] = [`Usage and costs as of ${new Date().toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}.`];

  const claude = state("Claude API", report.claude, missing, failed);
  if (claude) {
    lines.push(
      "",
      `Claude API (pay-as-you-go API usage, not their Claude Code subscription): ${formatMoney(claude.month)} this month, heading for ${formatMoney(claude.forecast)} by month end.${claude.budget ? ` Budget ${formatMoney(claude.budget)}, ${pct(claude.month / claude.budget)} used.` : " No budget set."}`,
    );
    if (claude.models.length) lines.push(`By model: ${claude.models.map((m) => `${m.model} ${formatMoney(m.amount)}`).join(", ")}.`);
    if (claude.keys.length) lines.push(`By API key (named after projects): ${claude.keys.map((k) => `${k.name} ${formatMoney(k.amount)}`).join(", ")}.`);
    if (claude.refreshedAt) lines.push(`Anthropic's data runs until ${new Date(claude.refreshedAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}.`);
  }

  const costs: string[] = [];
  let total = 0;
  if (hetzner?.ok) {
    const c = hetzner.cost;
    const parts = c ? [`plan ${hetzner.type?.name ?? ""} ${eur(c.plan)}`, c.backups ? `backups ${eur(c.backups)}` : null, c.ipv4 ? `IPv4 ${eur(c.ipv4)}` : null].filter(Boolean) : [];
    const traffic = hetzner.traffic ? `; traffic out ${formatBytes(hetzner.traffic.outgoing)} of ${formatBytes(hetzner.traffic.included)} included this month${c?.perTb ? `, then ${eur(c.perTb)} per TB` : ""}` : "";
    if (hetzner.monthly) total += hetzner.monthly;
    costs.push(`- Server: ${hetzner.monthly ? `${eur(hetzner.monthly)} a month` : "price unknown"}${parts.length ? ` (${parts.join(", ")})` : ""}${traffic}.`);
  } else if (hetzner) failed.push(`Hetzner server: ${hetzner.error}`);
  else missing.push("Hetzner");
  const boxes = report.storage?.ok ? report.storage.data : null;
  if (report.storage && !report.storage.ok) failed.push(`Storage Box: ${report.storage.error}`);
  for (const box of boxes ?? []) {
    if (box.monthly) total += box.monthly;
    costs.push(
      `- Storage Box ${box.type}${box.location ? ` in ${box.location}` : ""}: ${box.monthly ? `${eur(box.monthly)} a month` : "price unknown"}; ${formatBytes(box.used)} of ${formatBytes(box.size)} used (${pct(box.size ? box.used / box.size : 0)}), snapshots ${formatBytes(box.snapshots)}.`,
    );
  }
  const bucket = state("Object Storage", report.bucket, missing, failed);
  if (bucket) {
    const cost = bucketCost(bucket.bytes, bucket.included);
    total += cost;
    costs.push(
      `- Object Storage bucket ${bucket.bucket}: ${eur(cost)} a month (base ${eur(OBJECT_STORAGE.base)} includes ${formatBytes(bucket.included)} stored and 1 TB out); holds ${formatBytes(bucket.bytes)} in ${bucket.partial ? "over " : ""}${formatCount(bucket.objects)} files.`,
    );
  }
  if (costs.length) lines.push("", `Hetzner, ${eur(total)} a month in total, excl. VAT:`, ...costs);

  const r = state("Stripe", report.revenue, missing, failed);
  if (r) {
    lines.push(
      "",
      `Stripe (sprachenwald's income${r.test ? "; TEST MODE key, so these are sandbox numbers, not real money" : ""}):`,
      `- This month: ${money(r.month.net)} net from ${r.month.payments} payments; paid in ${money(r.month.gross)}, fees ${money(r.month.fees)}, refunds ${money(r.month.refunds)}. Last month net ${money(r.lastMonth)}.`,
      `- Subscriptions: ${r.active} active, ${money(r.monthly)} a month recurring; ${r.started} new and ${r.canceled} canceled this month, ${r.canceling} ending at period end, ${r.trialing} in trial, ${r.pastDue} past due.`,
      `- Balance: ${money(r.available)} ready to pay out, ${money(r.pending)} on the way.${
        r.payout === "no-access"
          ? " Payouts are not readable with this key."
          : r.payout
            ? ` ${r.payout.status === "paid" ? "Last" : "Next"} payout ${formatMoney(r.payout.amount, r.payout.currency)}${r.payout.arrives ? ` on ${date(r.payout.arrives)}` : ""}.`
            : " No payouts yet."
      }`,
    );
  }

  const credits: string[] = [];
  const voice = state("ElevenLabs", report.voice, missing, failed);
  if (voice)
    credits.push(
      `- ElevenLabs ${voice.tier ?? ""} plan: ${formatCount(voice.used)} of ${formatCount(voice.limit)} characters used${voice.resetsAt ? `, resets ${date(voice.resetsAt)}` : ""}${voice.voices ? `; custom voices ${voice.voices.used} of ${voice.voices.limit}` : ""}; overage ${formatMoney(voice.overage, voice.currency)}${voice.invoice ? `; next invoice ${formatMoney(voice.invoice.amount, voice.currency)}${voice.invoice.at ? ` on ${date(voice.invoice.at)}` : ""}` : ""}.`,
    );
  const speech = state("Deepgram", report.speech, missing, failed);
  if (speech)
    credits.push(
      `- Deepgram prepaid credit: ${speech.balances.map((b) => formatMoney(b.amount, b.units.length === 3 ? b.units : "USD")).join(" + ") || "no balance"} left (warns under ${formatMoney(speech.low)}).`,
    );
  const mail = state("Brevo", report.mail, missing, failed);
  if (mail)
    credits.push(
      `- Brevo: ${mailPlans(mail.plans)
        .map((p) => `${p.type} plan, ${formatCount(p.credits)} ${p.kind === "sendLimit" ? "emails a day" : "email credits left"}${p.endsAt ? ` until ${date(p.endsAt)}` : ""}`)
        .join("; ") || "no email plan"}.`,
    );
  if (credits.length) lines.push("", "Credits:", ...credits);

  const findings = usageFindings(report);
  lines.push("", findings.length ? `Needs attention: ${findings.map((f) => f.text).join("; ")}.` : "Needs attention: nothing, every service is within its limits.");
  if (failed.length) lines.push(`Could not read: ${failed.join("; ")}.`);
  if (missing.length) lines.push(`Not connected in i: ${missing.join(", ")}.`);
  lines.push(
    "",
    `Services without a usage API, which i only links to: ${DASHBOARDS.map((d) => `${d.name} (${d.what.toLowerCase()}, used by ${d.projects}) ${d.url}`).join("; ")}. Their costs are not known here.`,
    "Claude Code subscription limits are only on claude.ai/settings/usage, not in this data.",
  );
  return lines.join("\n");
}
