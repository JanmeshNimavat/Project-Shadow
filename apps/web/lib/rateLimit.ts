type Bucket = {
  count: number;
  resetAt: number;
};

// Lightweight in-memory sliding window limiter (fallback when Redis is not configured).
const buckets = new Map<string, Bucket>();

export function getClientIp(request: Request): string {
  const realIp = request.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp;
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  return 'local';
}

export function checkRateLimit(
  key: string,
  limit = 20,
  windowMs = 60_000,
): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  if (buckets.size > 5000) {
    for (const [k, v] of buckets) {
      if (v.resetAt <= now) buckets.delete(k);
    }
  }
  const current = buckets.get(key);
  if (!current || current.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfterSec: 0 };
  }
  if (current.count >= limit) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((current.resetAt - now) / 1000)),
    };
  }
  current.count += 1;
  return { allowed: true, retryAfterSec: 0 };
}

/**
 * Distributed rate limiter backed by Upstash Redis REST API when
 * UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN are configured.
 * Falls back cleanly to the in-memory limiter in local/single-instance setups.
 */
export async function checkRateLimitAsync(
  key: string,
  limit = 20,
  windowMs = 60_000,
): Promise<{ allowed: boolean; retryAfterSec: number; backend: 'upstash' | 'memory' }> {
  const url = process.env.UPSTASH_REDIS_REST_URL?.replace(/\/+$/, '');
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token || !url.startsWith('https://')) {
    return { ...checkRateLimit(key, limit, windowMs), backend: 'memory' };
  }

  const safeKey = key.replace(/[^a-zA-Z0-9:._-]/g, '_').slice(0, 120);
  const windowSec = Math.max(1, Math.ceil(windowMs / 1000));
  const redisKey = `aegis:rl:${safeKey}:${Math.floor(Date.now() / windowMs)}`;

  try {
    const res = await fetch(`${url}/pipeline`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify([
        ['INCR', redisKey],
        ['EXPIRE', redisKey, windowSec, 'NX'],
      ]),
      signal: AbortSignal.timeout(2500),
      cache: 'no-store',
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as { result?: number }[];
    const count = Number(data?.[0]?.result ?? 1);
    if (count > limit) {
      const remainingMs = windowMs - (Date.now() % windowMs);
      return {
        allowed: false,
        retryAfterSec: Math.max(1, Math.ceil(remainingMs / 1000)),
        backend: 'upstash',
      };
    }
    return { allowed: true, retryAfterSec: 0, backend: 'upstash' };
  } catch {
    return { ...checkRateLimit(key, limit, windowMs), backend: 'memory' };
  }
}
