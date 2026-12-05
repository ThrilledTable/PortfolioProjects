/**
 * A per-instance limiter for endpoints that cost money per call.
 *
 * Deliberately NOT the Postgres limiter in `rateLimit.ts`: label scanning has
 * to work before a database is attached, which is the whole point of the app
 * being offline-first. The tradeoff is real and worth stating -- this counts
 * only within one warm serverless instance, so it resets on a cold start and
 * does not see other instances. It blunts a hammering client; it is not a
 * defence against a determined one. The hard cap on spend is the budget you
 * set on the API key.
 */
interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();

export interface MemoryLimit {
  max: number;
  windowSeconds: number;
}

/** True when the call is allowed; false when the caller is over its limit. */
export function takeToken(limit: MemoryLimit, subject: string): boolean {
  const now = Date.now();

  // Opportunistic sweep so a long-lived instance does not grow without bound.
  if (buckets.size > 500) {
    for (const [key, bucket] of buckets) if (bucket.resetAt <= now) buckets.delete(key);
  }

  const existing = buckets.get(subject);
  if (!existing || existing.resetAt <= now) {
    buckets.set(subject, { count: 1, resetAt: now + limit.windowSeconds * 1000 });
    return true;
  }
  if (existing.count >= limit.max) return false;
  existing.count += 1;
  return true;
}

export function clientIp(headers: Record<string, string | string[] | undefined>): string {
  const forwarded = headers['x-forwarded-for'];
  const raw = Array.isArray(forwarded) ? forwarded[0] : forwarded;
  return raw?.split(',')[0]?.trim() || 'unknown';
}

export const LABEL_SCAN_BY_IP: MemoryLimit = { max: 20, windowSeconds: 3600 };
