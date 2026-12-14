import { level, type Level } from "@/lib/machine-parse";

export type UsageService = "anthropic" | "elevenlabs" | "deepgram" | "brevo" | "stripe" | "hetzner" | "storage-box" | "object-storage";

export type Money = { amount: number; currency: string };

export type ClaudeUsage = {
  month: number;
  forecast: number;
  budget: number | null;
  days: Array<{ day: string; amount: number }>;
  keys: Array<{ id: string | null; name: string; amount: number }>;
  models: Array<{ model: string; amount: number }>;
  refreshedAt: string | null;
};

export type VoiceUsage = {
  used: number;
  limit: number;
  resetsAt: string | null;
  tier: string | null;
  voices: { used: number; limit: number } | null;
  cloning: "professional" | "instant" | null;
  overage: number;
  currency: string;
  invoice: { amount: number; at: string | null } | null;
};

export type SpeechUsage = { balances: Array<{ project: string; amount: number; units: string }>; low: number };

export type MailCredits = { plans: Array<{ type: string; credits: number; kind: string | null; endsAt: string | null }>; low: number };

export type Revenue = {
  test: boolean;
  available: Money[];
  pending: Money[];
  active: number;
  monthly: Money[];
  trialing: number;
  pastDue: number;
  canceling: number;
  started: number;
  canceled: number;
  month: { gross: Money[]; fees: Money[]; refunds: Money[]; net: Money[]; payments: number };
  lastMonth: Money[];
  payout: { amount: number; currency: string; arrives: string | null; status: string } | null | "no-access";
};

export type BalanceRow = { type: string; amount: number; fee: number; net: number; currency: string; created: number };

export function summariseBalance(rows: BalanceRow[], start: number) {
  const month = { gross: [] as Money[], fees: [] as Money[], refunds: [] as Money[], net: [] as Money[], payments: 0 };
  const lastMonth: Money[] = [];
  for (const row of rows) {
    if (row.type === "payout" || row.type.startsWith("transfer")) continue;
    if (row.created < start) {
      addMoney(lastMonth, row.net / 100, row.currency);
      continue;
    }
    addMoney(month.net, row.net / 100, row.currency);
    if (row.fee) addMoney(month.fees, row.fee / 100, row.currency);
    if (row.type === "charge" || row.type === "payment") {
      addMoney(month.gross, row.amount / 100, row.currency);
      month.payments += 1;
    } else if (row.type.includes("refund")) addMoney(month.refunds, -row.amount / 100, row.currency);
  }
  return { month, lastMonth };
}

export type Read<T> = { ok: true; data: T } | { ok: false; error: string };

export function cents(value: string | number | null | undefined) {
  const n = typeof value === "number" ? value : Number.parseFloat(value ?? "");
  return Number.isFinite(n) ? n / 100 : 0;
}

export function monthStart(now: Date) {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

export function daysInMonth(now: Date) {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).getUTCDate();
}

export function forecastMonth(spent: number, now: Date) {
  const start = monthStart(now).getTime();
  const elapsed = (now.getTime() - start) / 86_400_000;
  if (elapsed < 1) return spent;
  return (spent / elapsed) * daysInMonth(now);
}

export function claudeTone(usage: Pick<ClaudeUsage, "month" | "forecast" | "budget">): Level {
  if (!usage.budget) return "ok";
  if (usage.month >= usage.budget) return "bad";
  if (usage.month >= usage.budget * 0.8 || usage.forecast > usage.budget) return "warn";
  return "ok";
}

export function voiceTone(usage: VoiceUsage): Level {
  if (usage.limit <= 0) return "ok";
  return level(usage.used / usage.limit, 0.8, 0.95);
}

export function speechTone(usage: SpeechUsage): Level {
  if (usage.balances.length === 0) return "ok";
  const total = usage.balances.reduce((sum, b) => sum + b.amount, 0);
  if (total <= usage.low / 5) return "bad";
  if (total < usage.low) return "warn";
  return "ok";
}

export function mailPlans(plans: MailCredits["plans"]) {
  return plans.filter((p) => p.type !== "sms");
}

export function mailTone(usage: MailCredits): Level {
  const email = mailPlans(usage.plans);
  if (email.length === 0) return "ok";
  const credits = email.reduce((sum, p) => sum + p.credits, 0);
  if (credits <= 0) return "bad";
  if (credits < usage.low) return "warn";
  return "ok";
}

const PER_MONTH: Record<string, number> = { day: 365 / 12, week: 52 / 12, month: 1, year: 1 / 12 };

export function monthlyAmount(unitAmount: number, quantity: number, interval: string, count: number) {
  const factor = PER_MONTH[interval];
  if (!factor || count <= 0) return 0;
  return (unitAmount * quantity * factor) / count;
}

export function addMoney(list: Money[], amount: number, currency: string) {
  const code = currency.toUpperCase();
  const found = list.find((m) => m.currency === code);
  if (found) found.amount += amount;
  else list.push({ amount, currency: code });
  return list;
}

export function formatMoney(amount: number, currency = "USD") {
  const small = Math.abs(amount) < 100;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: small ? 2 : 0,
    maximumFractionDigits: small ? 2 : 0,
  }).format(amount);
}

export function formatCount(n: number) {
  return new Intl.NumberFormat("en-US", { notation: n >= 100_000 ? "compact" : "standard", maximumFractionDigits: 1 }).format(n);
}

export function envNumber(value: string | undefined, fallback: number | null) {
  const n = Number.parseFloat(value ?? "");
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export type StorageBoxes = Array<{
  name: string;
  type: string;
  used: number;
  snapshots: number;
  size: number;
  monthly: number | null;
  location: string | null;
}>;

export type BucketUsage = { bucket: string; bytes: number; objects: number; partial: boolean; included: number; location: string | null };

export const OBJECT_STORAGE = { base: 6.49, perTb: 6.47, egressPerTb: 1 };

export function bucketCost(bytes: number, included: number) {
  return OBJECT_STORAGE.base + (Math.max(0, bytes - included) / 1024 ** 4) * OBJECT_STORAGE.perTb;
}

export function fillTone(used: number, size: number): Level {
  return size > 0 ? level(used / size, 0.8, 0.95) : "ok";
}

export type UsageReport = {
  claude: Read<ClaudeUsage> | null;
  voice: Read<VoiceUsage> | null;
  speech: Read<SpeechUsage> | null;
  mail: Read<MailCredits> | null;
  revenue: Read<Revenue> | null;
  storage: Read<StorageBoxes> | null;
  bucket: Read<BucketUsage> | null;
};

export type UsageFinding = { tone: Exclude<Level, "ok">; text: string; service: UsageService };

export function usageFindings(report: UsageReport): UsageFinding[] {
  const found: UsageFinding[] = [];
  const unreachable = (service: UsageService, name: string, read: Read<unknown> | null) => {
    if (read && !read.ok) found.push({ tone: "warn", text: `${name}: ${read.error}`, service });
    return read?.ok ? read.data : null;
  };

  const claude = unreachable("anthropic", "Claude usage", report.claude) as ClaudeUsage | null;
  if (claude?.budget) {
    const tone = claudeTone(claude);
    if (tone === "bad") found.push({ tone, text: `Claude over budget: ${formatMoney(claude.month)} of ${formatMoney(claude.budget)}`, service: "anthropic" });
    else if (tone === "warn")
      found.push({
        tone,
        text: `Claude heading for ${formatMoney(claude.forecast)} this month, budget ${formatMoney(claude.budget)}`,
        service: "anthropic",
      });
  }

  const voice = unreachable("elevenlabs", "ElevenLabs", report.voice) as VoiceUsage | null;
  if (voice) {
    const tone = voiceTone(voice);
    if (tone !== "ok")
      found.push({ tone, text: `ElevenLabs ${Math.round((voice.used / voice.limit) * 100)}% of characters used`, service: "elevenlabs" });
  }

  const speech = unreachable("deepgram", "Deepgram", report.speech) as SpeechUsage | null;
  if (speech) {
    const tone = speechTone(speech);
    const total = speech.balances.reduce((sum, b) => sum + b.amount, 0);
    if (tone !== "ok") found.push({ tone, text: `Deepgram credit low: ${formatMoney(total)} left`, service: "deepgram" });
  }

  const mail = unreachable("brevo", "Brevo", report.mail) as MailCredits | null;
  if (mail) {
    const tone = mailTone(mail);
    const credits = mailPlans(mail.plans).reduce((sum, p) => sum + p.credits, 0);
    if (tone !== "ok") found.push({ tone, text: `Brevo email credits low: ${formatCount(credits)} left`, service: "brevo" });
  }

  const boxes = unreachable("storage-box", "Storage Box", report.storage) as StorageBoxes | null;
  for (const box of boxes ?? []) {
    const tone = fillTone(box.used, box.size);
    if (tone !== "ok") found.push({ tone, text: `Storage Box ${box.name} ${Math.round((box.used / box.size) * 100)}% full`, service: "storage-box" });
  }

  const bucket = unreachable("object-storage", "Object Storage", report.bucket) as BucketUsage | null;
  if (bucket) {
    const tone = fillTone(bucket.bytes, bucket.included);
    if (tone !== "ok")
      found.push({ tone, text: `Object Storage ${bucket.bucket} at ${Math.round((bucket.bytes / bucket.included) * 100)}% of the included space`, service: "object-storage" });
  }

  const revenue = unreachable("stripe", "Stripe", report.revenue) as Revenue | null;
  if (revenue?.pastDue)
    found.push({ tone: "warn", text: `Stripe: ${revenue.pastDue} subscription${revenue.pastDue === 1 ? "" : "s"} past due`, service: "stripe" });
  return found.sort((a, b) => (a.tone === "bad" ? 0 : 1) - (b.tone === "bad" ? 0 : 1));
}
