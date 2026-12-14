import "server-only";

import Anthropic from "@anthropic-ai/sdk";
import { createHash, createHmac } from "node:crypto";

import { cacheLife, cacheTag } from "next/cache";

import {
  addMoney,
  cents,
  envNumber,
  summariseBalance,
  forecastMonth,
  monthlyAmount,
  monthStart,
  type BucketUsage,
  type ClaudeUsage,
  type MailCredits,
  type BalanceRow,
  type Money,
  type Read,
  type Revenue,
  type SpeechUsage,
  type StorageBoxes,
  type UsageReport,
  type VoiceUsage,
} from "@/lib/usage-parse";

export const USAGE_TAG = "usage";

const FAILED = { stale: 60, revalidate: 300, expire: 3600 };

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
    if (!(error instanceof Error)) return { ok: false, error: "Couldn't reach it" };
    if (error.name === "TimeoutError" || error.name === "AbortError") return { ok: false, error: "Timed out" };
    if (error.message === "fetch failed") return { ok: false, error: "Couldn't connect" };
    return { ok: false, error: error.message.slice(0, 80) };
  }
}

async function loadClaude(adminKey: string): Promise<ClaudeUsage> {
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

type RawVoice = {
  character_count?: number;
  character_limit?: number;
  next_character_count_reset_unix?: number | null;
  tier?: string;
  voice_slots_used?: number;
  voice_limit?: number;
  can_use_instant_voice_cloning?: boolean;
  can_use_professional_voice_cloning?: boolean;
  currency?: string;
  current_overage?: { amount?: string } | null;
  next_invoice?: { amount_due_cents?: number; next_payment_attempt_unix?: number | null } | null;
};

async function loadVoice(apiKey: string): Promise<VoiceUsage> {
  const raw = await getJson<RawVoice>("ElevenLabs", "https://api.elevenlabs.io/v1/user/subscription", { "xi-api-key": apiKey });
  return {
    used: raw.character_count ?? 0,
    limit: raw.character_limit ?? 0,
    resetsAt: raw.next_character_count_reset_unix && raw.next_character_count_reset_unix * 1000 > Date.now() ? new Date(raw.next_character_count_reset_unix * 1000).toISOString() : null,
    tier: raw.tier ?? null,
    voices: raw.voice_limit ? { used: raw.voice_slots_used ?? 0, limit: raw.voice_limit } : null,
    cloning: raw.can_use_professional_voice_cloning ? "professional" : raw.can_use_instant_voice_cloning ? "instant" : null,
    overage: Number.parseFloat(raw.current_overage?.amount ?? "0") || 0,
    currency: (raw.currency ?? "usd").toUpperCase(),
    invoice:
      typeof raw.next_invoice?.amount_due_cents === "number"
        ? {
            amount: raw.next_invoice.amount_due_cents / 100,
            at: raw.next_invoice.next_payment_attempt_unix ? new Date(raw.next_invoice.next_payment_attempt_unix * 1000).toISOString() : null,
          }
        : null,
  };
}

async function loadSpeech(apiKey: string): Promise<SpeechUsage> {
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

type RawAccount = { plan?: Array<{ type?: string; credits?: number; creditsType?: string; endDate?: string }> };

async function loadMail(apiKey: string): Promise<MailCredits> {
  const raw = await getJson<RawAccount>("Brevo", "https://api.brevo.com/v3/account", { "api-key": apiKey, accept: "application/json" });
  return {
    plans: (raw.plan ?? []).map((p) => ({ type: p.type ?? "unknown", credits: p.credits ?? 0, kind: p.creditsType ?? null, endsAt: endDate(p.endDate) })),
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
  status?: string;
  created?: number;
  canceled_at?: number | null;
  cancel_at_period_end?: boolean;
  items?: {
    data?: Array<{
      quantity?: number;
      price?: { unit_amount?: number | null; currency?: string; recurring?: { interval?: string; interval_count?: number } | null };
    }>;
  };
};

async function loadRevenue(apiKey: string): Promise<Revenue> {
  const headers = { authorization: `Bearer ${apiKey}` };
  const balance = await getJson<{ available?: Array<{ amount: number; currency: string }>; pending?: Array<{ amount: number; currency: string }> }>(
    "Stripe",
    "https://api.stripe.com/v1/balance",
    headers,
  );
  const toMoney = (list: Array<{ amount: number; currency: string }> = []) =>
    list.reduce<Money[]>((all, b) => addMoney(all, b.amount / 100, b.currency), []);

  const now = new Date();
  const start = Math.floor(monthStart(now).getTime() / 1000);
  const previous = Math.floor(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1) / 1000);

  async function pages<T extends { id: string }>(path: string, max: number) {
    const all: T[] = [];
    let after: string | null = null;
    for (let page = 0; page < max; page++) {
      const sep = path.includes("?") ? "&" : "?";
      const url: string = `https://api.stripe.com/v1/${path}${sep}limit=100${after ? `&starting_after=${encodeURIComponent(after)}` : ""}`;
      const list: { data: T[]; has_more: boolean } = await getJson("Stripe", url, headers);
      all.push(...list.data);
      if (!list.has_more || list.data.length === 0) break;
      after = list.data[list.data.length - 1].id;
    }
    return all;
  }

  const [subs, rows, payout] = await Promise.all([
    pages<RawSubscription>("subscriptions?status=all", 10),
    pages<BalanceRow & { id: string }>(`balance_transactions?created[gte]=${previous}`, 10),
    getJson<{ data: Array<{ amount: number; currency: string; arrival_date?: number; status?: string }> }>(
      "Stripe",
      "https://api.stripe.com/v1/payouts?limit=1",
      headers,
    ).then(
      (list) => {
        const p = list.data[0];
        return p ? { amount: p.amount / 100, currency: p.currency.toUpperCase(), arrives: p.arrival_date ? new Date(p.arrival_date * 1000).toISOString() : null, status: p.status ?? "" } : null;
      },
      () => "no-access" as const,
    ),
  ]);

  let active = 0;
  let trialing = 0;
  let pastDue = 0;
  let canceling = 0;
  let started = 0;
  let canceled = 0;
  const monthly: Money[] = [];
  for (const sub of subs) {
    if ((sub.created ?? 0) >= start) started++;
    if (sub.canceled_at && sub.canceled_at >= start && sub.status === "canceled") canceled++;
    if (sub.status === "trialing") trialing++;
    if (sub.status === "past_due" || sub.status === "unpaid") pastDue++;
    if (sub.status !== "active") continue;
    active++;
    if (sub.cancel_at_period_end) canceling++;
    for (const item of sub.items?.data ?? []) {
      const price = item.price;
      if (!price?.recurring?.interval || !price.unit_amount || !price.currency) continue;
      const amount = monthlyAmount(price.unit_amount / 100, item.quantity ?? 1, price.recurring.interval, price.recurring.interval_count ?? 1);
      addMoney(monthly, amount, price.currency);
    }
  }
  const { month, lastMonth } = summariseBalance(rows, start);
  return {
    test: apiKey.includes("_test_"),
    available: toMoney(balance.available),
    pending: toMoney(balance.pending),
    active,
    monthly,
    trialing,
    pastDue,
    canceling,
    started,
    canceled,
    month,
    lastMonth,
    payout,
  };
}

type RawBox = {
  name?: string;
  location?: { name?: string; city?: string } | null;
  stats?: { size?: number; size_snapshots?: number };
  storage_box_type?: { name?: string; size?: number; prices?: Array<{ location?: string; price_monthly?: { gross?: string } }> };
};

async function loadStorageBoxes(token: string): Promise<StorageBoxes> {
  const data = await getJson<{ storage_boxes?: RawBox[] }>("Hetzner", "https://api.hetzner.com/v1/storage_boxes", { authorization: `Bearer ${token}` });
  return (data.storage_boxes ?? []).map((box) => {
    const prices = box.storage_box_type?.prices ?? [];
    const price = prices.find((p) => p.location === box.location?.name) ?? prices[0];
    const monthly = Number.parseFloat(price?.price_monthly?.gross ?? "");
    return {
      name: box.name || "Storage Box",
      type: (box.storage_box_type?.name ?? "").toUpperCase(),
      used: box.stats?.size ?? 0,
      snapshots: box.stats?.size_snapshots ?? 0,
      size: box.storage_box_type?.size ?? 0,
      monthly: Number.isFinite(monthly) ? monthly : null,
      location: box.location?.city ?? null,
    };
  });
}

const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");
const hmac = (secret: string | Buffer, value: string) => createHmac("sha256", secret).update(value).digest();

async function listPage(host: string, bucket: string, access: string, secret: string, token: string | undefined) {
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const day = stamp.slice(0, 8);
  const region = host.split(".")[0];
  const params: Record<string, string> = { "list-type": "2", "max-keys": "1000", ...(token ? { "continuation-token": token } : {}) };
  const query = Object.keys(params)
    .sort()
    .map((k) => `${encodeURIComponent(k)}=${encodeURIComponent(params[k])}`)
    .join("&");
  const path = `/${encodeURIComponent(bucket)}`;
  const payload = sha256("");
  const signed = "host;x-amz-content-sha256;x-amz-date";
  const request = ["GET", path, query, `host:${host}\nx-amz-content-sha256:${payload}\nx-amz-date:${stamp}\n`, signed, payload].join("\n");
  const scope = `${day}/${region}/s3/aws4_request`;
  const key = hmac(hmac(hmac(hmac(`AWS4${secret}`, day), region), "s3"), "aws4_request");
  const signature = createHmac("sha256", key).update(["AWS4-HMAC-SHA256", stamp, scope, sha256(request)].join("\n")).digest("hex");
  const response = await fetch(`https://${host}${path}?${query}`, {
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
    headers: {
      "x-amz-date": stamp,
      "x-amz-content-sha256": payload,
      authorization: `AWS4-HMAC-SHA256 Credential=${access}/${scope}, SignedHeaders=${signed}, Signature=${signature}`,
    },
  });
  if (response.status === 401 || response.status === 403) throw new Error("Object Storage refused the key");
  if (!response.ok) throw new Error(`Object Storage answered ${response.status}`);
  return response.text();
}

async function loadBucket(host: string, bucket: string, access: string, secret: string): Promise<BucketUsage> {
  let token: string | undefined;
  let bytes = 0;
  let objects = 0;
  let pages = 0;
  do {
    const xml = await listPage(host, bucket, access, secret, token);
    for (const match of xml.matchAll(/<Size>(\d+)<\/Size>/g)) {
      bytes += Number(match[1]);
      objects += 1;
    }
    pages += 1;
    token = xml.includes("<IsTruncated>true</IsTruncated>") ? xml.match(/<NextContinuationToken>([^<]+)</)?.[1] : undefined;
  } while (token && pages < 100);
  const places: Record<string, string> = { nbg1: "Nuremberg", fsn1: "Falkenstein", hel1: "Helsinki" };
  return { bucket, bytes, objects, partial: Boolean(token), included: 1024 ** 4, location: places[host.split(".")[0]] ?? null };
}

function readBucket(): Promise<Read<BucketUsage> | null> {
  const host = key("OBJECT_STORAGE_ENDPOINT")?.replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  const bucket = key("OBJECT_STORAGE_BUCKET");
  const access = key("OBJECT_STORAGE_ACCESS_KEY");
  const secret = key("OBJECT_STORAGE_SECRET_KEY");
  if (!host || !bucket || !access || !secret) return Promise.resolve(null);
  return fetchBucket(host, bucket, access, secret);
}

async function fetchClaude(adminKey: string): Promise<Read<ClaudeUsage>> {
  "use cache";
  cacheTag(USAGE_TAG);
  const read = await settle(() => loadClaude(adminKey));
  cacheLife(read.ok ? { stale: 300, revalidate: 3600, expire: 86_400 } : FAILED);
  return read;
}

async function fetchVoice(apiKey: string): Promise<Read<VoiceUsage>> {
  "use cache";
  cacheTag(USAGE_TAG);
  const read = await settle(() => loadVoice(apiKey));
  cacheLife(read.ok ? { stale: 300, revalidate: 3600, expire: 86_400 } : FAILED);
  return read;
}

async function fetchSpeech(apiKey: string): Promise<Read<SpeechUsage>> {
  "use cache";
  cacheTag(USAGE_TAG);
  const read = await settle(() => loadSpeech(apiKey));
  cacheLife(read.ok ? { stale: 300, revalidate: 3600, expire: 86_400 } : FAILED);
  return read;
}

async function fetchMail(apiKey: string): Promise<Read<MailCredits>> {
  "use cache";
  cacheTag(USAGE_TAG);
  const read = await settle(() => loadMail(apiKey));
  cacheLife(read.ok ? { stale: 300, revalidate: 3600, expire: 86_400 } : FAILED);
  return read;
}

async function fetchRevenue(apiKey: string): Promise<Read<Revenue>> {
  "use cache";
  cacheTag(USAGE_TAG);
  const read = await settle(() => loadRevenue(apiKey));
  cacheLife(read.ok ? { stale: 300, revalidate: 3600, expire: 86_400 } : FAILED);
  return read;
}

async function fetchStorageBoxes(token: string): Promise<Read<StorageBoxes>> {
  "use cache";
  cacheTag(USAGE_TAG);
  const read = await settle(() => loadStorageBoxes(token));
  cacheLife(read.ok ? { stale: 300, revalidate: 3600, expire: 86_400 } : FAILED);
  return read;
}

async function fetchBucket(host: string, bucket: string, access: string, secret: string): Promise<Read<BucketUsage>> {
  "use cache";
  cacheTag(USAGE_TAG);
  const read = await settle(() => loadBucket(host, bucket, access, secret));
  cacheLife(read.ok ? { stale: 900, revalidate: 6 * 3600, expire: 86_400 } : FAILED);
  return read;
}

function maybe<T>(name: string, run: (apiKey: string) => Promise<Read<T>>): Promise<Read<T> | null> {
  const value = key(name);
  return value ? run(value) : Promise.resolve(null);
}

export async function readUsage(): Promise<UsageReport> {
  const [claude, voice, speech, mail, revenue, storage, bucket] = await Promise.all([
    maybe("ANTHROPIC_ADMIN_KEY", fetchClaude),
    maybe("ELEVENLABS_API_KEY", fetchVoice),
    maybe("DEEPGRAM_API_KEY", fetchSpeech),
    maybe("BREVO_API_KEY", fetchMail),
    maybe("STRIPE_API_KEY", fetchRevenue),
    maybe("HETZNER_API_TOKEN", fetchStorageBoxes),
    readBucket(),
  ]);
  return { claude, voice, speech, mail, revenue, storage, bucket };
}

export const DASHBOARDS = [
  {
    name: "Mistral",
    what: "Text and speech models",
    uses: "mistral-small, mistral-large, voxtral",
    projects: "home, bim, hof, nomos",
    url: "https://admin.mistral.ai/organization/usage",
  },
  {
    name: "Groq",
    what: "Transcription",
    uses: "whisper-large-v3",
    projects: "audio, lessons, interviews",
    url: "https://console.groq.com/dashboard/usage",
  },
  {
    name: "Gladia",
    what: "Transcription",
    uses: "pre-recorded audio",
    projects: "audio, lessons, interviews",
    url: "https://app.gladia.io",
  },
  {
    name: "fal",
    what: "Generative media",
    uses: "key set, not called in code",
    projects: "lessons",
    url: "https://fal.ai/dashboard/usage-billing",
  },
  {
    name: "Bunny Stream",
    what: "Video hosting",
    uses: "storage and streaming",
    projects: "sprachenwald",
    url: "https://dash.bunny.net/account/billing",
  },
  {
    name: "Google Maps",
    what: "Places API",
    uses: "place details",
    projects: "flickschuh.wien",
    url: "https://console.cloud.google.com/google/maps-apis/metrics",
  },
  {
    name: "Mapbox",
    what: "Maps and search",
    uses: "map loads, search",
    projects: "bim, hof",
    url: "https://console.mapbox.com/account/statistics/",
  },
  {
    name: "Migadu",
    what: "Email hosting",
    uses: "plan and daily limits",
    projects: "nenadmarinkovic.com",
    url: "https://admin.migadu.com/billing",
  },
] as const;
