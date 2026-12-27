/**
 * Lightweight sliding-window rate limiter for public student endpoints.
 * Note: In-memory storage works great for single-instance demos/tests.
 * For high-traffic multi-instance Vercel production, swap this store for
 * Upstash Redis or a Postgres counter table.
 */

interface Bucket {
  timestamps: number[];
}

const buckets = new Map<string, Bucket>();

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export function checkRateLimit(
  key: string,
  limit = 10,
  windowMs = 60_000
): RateLimitResult {
  const now = Date.now();
  const cutoff = now - windowMs;

  const existing = buckets.get(key) ?? { timestamps: [] };
  existing.timestamps = existing.timestamps.filter((ts) => ts > cutoff);

  if (existing.timestamps.length >= limit) {
    const oldest = existing.timestamps[0] ?? now;
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oldest + windowMs - now) / 1000)
    );
    buckets.set(key, existing);
    return { allowed: false, remaining: 0, retryAfterSeconds };
  }

  existing.timestamps.push(now);
  buckets.set(key, existing);

  return {
    allowed: true,
    remaining: Math.max(0, limit - existing.timestamps.length),
    retryAfterSeconds: 0,
  };
}

/** Test helper to clear buckets between test cases. */
export function _resetRateLimitBuckets() {
  buckets.clear();
}
