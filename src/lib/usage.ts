import "server-only";

import Anthropic from "@anthropic-ai/sdk";
import { cacheLife, cacheTag } from "next/cache";

import {
  addMoney,
  cents,
  envNumber,
  forecastMonth,
  monthlyAmount,
  monthStart,
  type ClaudeUsage,
  type MailboxUsage,
  type MailCredits,
  type Money,
  type Read,
  type Revenue,
  type SpeechUsage,
  type UsageReport,
  type VoiceUsage,
} from "@/lib/usage-parse";

export const USAGE_TAG = "usage";

function key(name: string) {
  return process.env[name]?.trim() || null;
}

async function getJson<T>(service: string, url: string, headers: Record<string, string>): Promise<T> {
  const response = await fetch(url, { headers, cache: "no-store", signal: AbortSignal.timeout(8000) });
  if (response.status === 401 || response.status === 403) throw new Error(`${service} refused the key`);
  if (!response.ok) throw new Error(`${service} answered ${response.status}`);
  return (await response.json()) as T;
}

async function settle<T>(run: () => Promise<T>): Promise<Read<T>> {
  try {
    return { ok: true, data: await run() };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Couldn't reach it" };
  }
}

async function fetchClaude(adminKey: string): Promise<ClaudeUsage> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 3600, expire: 86_400 });
  cacheTag(USAGE_TAG);

  const client = new Anthropic({ apiKey: adminKey, maxRetries: 1, timeout: 15_000 });
  const now = new Date();
  const start = monthStart(now);
  const tomorrow = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
  const range = { starting_at: start.toISOString() };
  const cost = client.beta.organization.analytics.cost;

  const [byKey, byModel, byDay, names] = await Promise.all([
    cost.list({ ...range, group_by: ["api_key_id"], limit: 100 }),
    cost.list({ ...range, group_by: ["model"], limit: 100 }),
    cost.list({ ...range, ending_at: tomorrow.toISOString(), time_bucket_width: "1d", order_by: "time", order: "asc", limit: 31 }),
    (async () => {
      const map = new Map<string, string>();
      for await (const k of client.beta.organization.apiKeys.list({ limit: 100 })) map.set(k.id, k.name);
      return map;
    })().catch(() => new Map<string, string>()),
  ]);

  const keys = new Map<string | null, number>();
  for await (const row of byKey) {
    const id = row.group.api_key_id;
    keys.set(id, (keys.get(id) ?? 0) + cents(row.cost.amount));
  }
  const models = new Map<string, number>();
  for await (const row of byModel) {
    const model = row.group.model ?? "Other";
    models.set(model, (models.get(model) ?? 0) + cents(row.cost.amount));
  }
  const days = new Map<string, number>();
  for await (const row of byDay) {
    const day = row.starting_at.slice(0, 10);
    days.set(day, (days.get(day) ?? 0) + cents(row.cost.amount));
  }

  const month = [...keys.values()].reduce((sum, n) => sum + n, 0);
  return {
    month,
    forecast: forecastMonth(month, now),
    budget: envNumber(process.env.CLAUDE_BUDGET, null),
    days: [...days].map(([day, amount]) => ({ day, amount })),
    keys: [...keys]
      .map(([id, amount]) => ({ id, name: id ? (names.get(id) ?? `Key …${id.slice(-6)}`) : "Console and other", amount }))
      .filter((k) => k.amount > 0)
      .sort((a, b) => b.amount - a.amount),
    models: [...models]
      .map(([model, amount]) => ({ model, amount }))
      .filter((m) => m.amount > 0)
      .sort((a, b) => b.amount - a.amount),
    refreshedAt: byKey.data_refreshed_at,
  };
}

type RawVoice = { character_count?: number; character_limit?: number; next_character_count_reset_unix?: number | null; tier?: string };

async function fetchVoice(apiKey: string): Promise<VoiceUsage> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 3600, expire: 86_400 });
  cacheTag(USAGE_TAG);

  const raw = await getJson<RawVoice>("ElevenLabs", "https://api.elevenlabs.io/v1/user/subscription", { "xi-api-key": apiKey });
  return {
    used: raw.character_count ?? 0,
    limit: raw.character_limit ?? 0,
    resetsAt: raw.next_character_count_reset_unix ? new Date(raw.next_character_count_reset_unix * 1000).toISOString() : null,
    tier: raw.tier ?? null,
  };
}

async function fetchSpeech(apiKey: string): Promise<SpeechUsage> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 3600, expire: 86_400 });
  cacheTag(USAGE_TAG);

  const headers = { authorization: `Token ${apiKey}` };
  const { projects = [] } = await getJson<{ projects?: Array<{ project_id: string; name?: string }> }>(
    "Deepgram",
    "https://api.deepgram.com/v1/projects",
    headers,
  );
  const balances = await Promise.all(
    projects.slice(0, 10).map(async (p) => {
      const { balances = [] } = await getJson<{ balances?: Array<{ amount?: number; units?: string }> }>(
        "Deepgram",
        `https://api.deepgram.com/v1/projects/${encodeURIComponent(p.project_id)}/balances`,
        headers,
      );
      return balances.map((b) => ({ project: p.name || p.project_id, amount: b.amount ?? 0, units: (b.units ?? "USD").toUpperCase() }));
    }),
  );
  return { balances: balances.flat(), low: envNumber(process.env.DEEPGRAM_LOW, 5)! };
}

type RawAccount = { plan?: Array<{ type?: string; credits?: number; endDate?: string }> };

async function fetchMail(apiKey: string): Promise<MailCredits> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 3600, expire: 86_400 });
  cacheTag(USAGE_TAG);

  const raw = await getJson<RawAccount>("Brevo", "https://api.brevo.com/v3/account", { "api-key": apiKey, accept: "application/json" });
  return {
    plans: (raw.plan ?? []).map((p) => ({ type: p.type ?? "unknown", credits: p.credits ?? 0, endsAt: endDate(p.endDate) })),
    low: envNumber(process.env.BREVO_LOW, 100)!,
  };
}

function endDate(value: string | undefined) {
  if (!value) return null;
  const n = Number(value);
  const date = Number.isFinite(n) ? new Date(n < 1e12 ? n * 1000 : n) : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

type RawSubscription = {
  id: string;
  items?: {
    data?: Array<{
      quantity?: number;
      price?: { unit_amount?: number | null; currency?: string; recurring?: { interval?: string; interval_count?: number } | null };
    }>;
  };
};

async function fetchRevenue(apiKey: string): Promise<Revenue> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 3600, expire: 86_400 });
  cacheTag(USAGE_TAG);

  const headers = { authorization: `Bearer ${apiKey}` };
  const balance = await getJson<{ available?: Array<{ amount: number; currency: string }>; pending?: Array<{ amount: number; currency: string }> }>(
    "Stripe",
    "https://api.stripe.com/v1/balance",
    headers,
  );
  const toMoney = (list: Array<{ amount: number; currency: string }> = []) =>
    list.reduce<Money[]>((all, b) => addMoney(all, b.amount / 100, b.currency), []);

  let active = 0;
  const monthly: Money[] = [];
  let after: string | null = null;
  for (let page = 0; page < 10; page++) {
    const query: string = `status=active&limit=100${after ? `&starting_after=${encodeURIComponent(after)}` : ""}`;
    const list: { data: RawSubscription[]; has_more: boolean } = await getJson("Stripe", `https://api.stripe.com/v1/subscriptions?${query}`, headers);
    for (const sub of list.data) {
      active++;
      for (const item of sub.items?.data ?? []) {
        const price = item.price;
        if (!price?.recurring?.interval || !price.unit_amount || !price.currency) continue;
        const amount = monthlyAmount(price.unit_amount / 100, item.quantity ?? 1, price.recurring.interval, price.recurring.interval_count ?? 1);
        addMoney(monthly, amount, price.currency);
      }
    }
    if (!list.has_more || list.data.length === 0) break;
    after = list.data[list.data.length - 1].id;
  }
  return { available: toMoney(balance.available), pending: toMoney(balance.pending), active, monthly };
}

function maybe<T>(name: string, run: (apiKey: string) => Promise<T>): Promise<Read<T> | null> {
  const value = key(name);
  return value ? settle(() => run(value)) : Promise.resolve(null);
}

type RawDomainUsage = { incoming?: number; outgoing?: number; storage?: number };

async function fetchMailbox(user: string, apiKey: string, domains: string[]): Promise<MailboxUsage> {
  "use cache";
  cacheLife({ stale: 60, revalidate: 900, expire: 86_400 });
  cacheTag(USAGE_TAG);

  const headers = { authorization: `Basic ${Buffer.from(`${user}:${apiKey}`).toString("base64")}` };
  const base = "https://api.migadu.com/v1/domains";
  let names = domains;
  if (names.length === 0) {
    const list = await getJson<{ domains?: Array<{ name?: string }> } | Array<{ name?: string }>>("Migadu", `${base}/`, headers);
    names = (Array.isArray(list) ? list : (list.domains ?? [])).map((d) => d.name).filter((n): n is string => Boolean(n));
  }
  const usage = await Promise.all(
    names.slice(0, 20).map(async (domain) => {
      const raw = await getJson<RawDomainUsage>("Migadu", `${base}/${encodeURIComponent(domain)}/usage`, headers);
      return { domain, incoming: raw.incoming ?? 0, outgoing: raw.outgoing ?? 0, storage: raw.storage ?? 0 };
    }),
  );
  return {
    domains: usage,
    outLimit: envNumber(process.env.MIGADU_DAILY_OUT, null),
    inLimit: envNumber(process.env.MIGADU_DAILY_IN, null),
  };
}

function readMailbox(): Promise<Read<MailboxUsage> | null> {
  const apiKey = key("MIGADU_API_KEY");
  const user = key("MIGADU_USER") ?? key("MAIL_USER");
  if (!apiKey || !user) return Promise.resolve(null);
  const domains = (process.env.MIGADU_DOMAINS ?? "")
    .split(",")
    .map((d) => d.trim().toLowerCase())
    .filter(Boolean);
  return settle(() => fetchMailbox(user, apiKey, domains));
}

export async function readUsage(): Promise<UsageReport> {
  const [claude, voice, speech, mail, revenue, mailbox] = await Promise.all([
    maybe("ANTHROPIC_ADMIN_KEY", fetchClaude),
    maybe("ELEVENLABS_API_KEY", fetchVoice),
    maybe("DEEPGRAM_API_KEY", fetchSpeech),
    maybe("BREVO_API_KEY", fetchMail),
    maybe("STRIPE_API_KEY", fetchRevenue),
    readMailbox(),
  ]);
  return { claude, voice, speech, mail, revenue, mailbox };
}

export const DASHBOARDS = [
  { name: "Mistral", url: "https://console.mistral.ai", projects: "bim, hof, home, nomos" },
  { name: "Groq", url: "https://console.groq.com", projects: "audio, interviews, lessons" },
  { name: "Gladia", url: "https://app.gladia.io", projects: "audio, interviews, lessons" },
  { name: "fal", url: "https://fal.ai/dashboard", projects: "lessons" },
  { name: "Bunny Stream", url: "https://dash.bunny.net", projects: "sprachenwald" },
  { name: "Google Maps", url: "https://console.cloud.google.com/billing", projects: "flickschuh.wien" },
  { name: "Mapbox", url: "https://console.mapbox.com", projects: "bim, hof" },
] as const;
