type Bucket = { count: number; resetAt: number };

type RateResult = { allowed: boolean; retryAfterMs: number };

export function createLimiter(config: { windowMs: number; max: number; globalMax: number }) {
  const buckets = new Map<string, Bucket>();
  const global: Bucket = { count: 0, resetAt: 0 };

  const current = (bucket: Bucket | undefined, now: number) => (bucket && bucket.resetAt > now ? bucket : null);

  const check = (key: string): RateResult => {
    const now = Date.now();
    const all = current(global, now);
    if (all && all.count >= config.globalMax) return { allowed: false, retryAfterMs: all.resetAt - now };
    const own = current(buckets.get(key), now);
    if (own && own.count >= config.max) return { allowed: false, retryAfterMs: own.resetAt - now };
    return { allowed: true, retryAfterMs: 0 };
  };

  const hit = (key: string) => {
    const now = Date.now();
    if (global.resetAt <= now) Object.assign(global, { count: 0, resetAt: now + config.windowMs });
    global.count += 1;
    const own = current(buckets.get(key), now) ?? { count: 0, resetAt: now + config.windowMs };
    own.count += 1;
    buckets.set(key, own);
    if (buckets.size > 1000) for (const [k, b] of buckets) if (b.resetAt <= now) buckets.delete(k);
  };

  return { check, hit };
}

export const loginFailures = createLimiter({ windowMs: 15 * 60_000, max: 10, globalMax: 100 });

export const chatRequests = createLimiter({ windowMs: 60_000, max: 20, globalMax: 20 });

export function clientIp(headers: Headers) {
  const forwarded = headers.get("x-forwarded-for")?.split(",").map((part) => part.trim()).filter(Boolean);
  return headers.get("x-real-ip") || forwarded?.at(-1) || "unknown";
}

export const cheerRequests = createLimiter({ windowMs: 60_000, max: 12, globalMax: 12 });
