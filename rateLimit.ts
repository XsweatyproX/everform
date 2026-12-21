/**
 * Rate-limiting store for Everform's Express backend.
 *
 * Current mode (single-server closed beta):
 *   Operates out of the box with NO Upstash credentials required using a
 *   bounded in-memory sliding window. Rate limiting is NEVER disabled when
 *   Redis configuration is missing or incomplete.
 *
 * Important single-server limitations:
 *   - In-memory counters RESET whenever the server restarts.
 *   - In-memory counters are NOT shared across multiple server instances.
 *
 * Multi-instance production scaling:
 *   Set both UPSTASH_REDIS_REST_URL (https://...) and UPSTASH_REDIS_REST_TOKEN
 *   to switch automatically to shared atomic Redis REST rate limiting with
 *   zero code changes or extra npm dependencies.
 */

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSec: number;
  backend: 'redis_rest' | 'memory_fallback';
}

export interface RateLimitStore {
  readonly backend: 'redis_rest' | 'memory_fallback';
  check(bucketKey: string, maxRequests: number, windowMs: number): Promise<RateLimitResult>;
}

const MAX_MEMORY_BUCKETS = 2000;

class MemorySlidingWindowStore implements RateLimitStore {
  readonly backend = 'memory_fallback' as const;
  private buckets = new Map<string, number[]>();

  async check(bucketKey: string, maxRequests: number, windowMs: number): Promise<RateLimitResult> {
    const safeLimit = Math.max(1, Math.floor(maxRequests));
    const safeWindow = Math.max(1000, Math.floor(windowMs));
    const now = Date.now();

    const hits = (this.buckets.get(bucketKey) ?? []).filter((ts) => now - ts < safeWindow);
    if (hits.length >= safeLimit) {
      const oldest = hits[0] ?? now;
      const retryAfterSec = Math.max(1, Math.ceil((safeWindow - (now - oldest)) / 1000));
      return { allowed: false, retryAfterSec, backend: this.backend };
    }

    hits.push(now);
    // Refresh insertion order so eviction drops least-recently-used keys first
    this.buckets.delete(bucketKey);
    this.buckets.set(bucketKey, hits);

    if (this.buckets.size > MAX_MEMORY_BUCKETS) {
      for (const [k, v] of this.buckets.entries()) {
        if (v.every((ts) => now - ts >= safeWindow)) this.buckets.delete(k);
      }
      while (this.buckets.size > MAX_MEMORY_BUCKETS) {
        const oldestKey = this.buckets.keys().next().value;
        if (oldestKey === undefined) break;
        this.buckets.delete(oldestKey);
      }
    }

    return { allowed: true, retryAfterSec: 0, backend: this.backend };
  }
}

class UpstashRedisRestStore implements RateLimitStore {
  readonly backend = 'redis_rest' as const;
  private readonly baseUrl: string;
  private readonly token: string;
  private readonly fallback = new MemorySlidingWindowStore();
  private warnedFallback = false;

  constructor(baseUrl: string, token: string) {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
    this.token = token;
  }

  private fallBack(bucketKey: string, maxRequests: number, windowMs: number): Promise<RateLimitResult> {
    if (!this.warnedFallback) {
      this.warnedFallback = true;
      console.warn(
        '[rateLimit] Upstash Redis REST request failed; keeping rate limiting active via in-memory fallback (resets on restart, single-instance only).'
      );
    }
    return this.fallback.check(bucketKey, maxRequests, windowMs);
  }

  async check(bucketKey: string, maxRequests: number, windowMs: number): Promise<RateLimitResult> {
    const safeLimit = Math.max(1, Math.floor(maxRequests));
    const safeWindow = Math.max(1000, Math.floor(windowMs));
    const windowSec = Math.max(1, Math.ceil(safeWindow / 1000));
    const slot = Math.floor(Date.now() / safeWindow);
    const redisKey = `ef:rl:${bucketKey}:${slot}`;

    try {
      const resp = await fetch(`${this.baseUrl}/pipeline`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify([
          ['INCR', redisKey],
          ['EXPIRE', redisKey, windowSec + 1, 'NX'],
        ]),
        signal: AbortSignal.timeout(2500),
      });

      if (!resp.ok) {
        return this.fallBack(bucketKey, safeLimit, safeWindow);
      }

      const data = (await resp.json()) as Array<{ result?: number }>;
      const count = Number(data?.[0]?.result ?? 0);
      if (count > safeLimit) {
        const retryAfterSec = Math.max(1, windowSec - (Math.floor(Date.now() / 1000) % windowSec));
        return { allowed: false, retryAfterSec, backend: this.backend };
      }
      return { allowed: true, retryAfterSec: 0, backend: this.backend };
    } catch {
      // Never disable rate limiting on transient Redis errors
      return this.fallBack(bucketKey, safeLimit, safeWindow);
    }
  }
}

let warnedStartupMode = false;

export function createRateLimitStore(_isProd: boolean): RateLimitStore {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim() || '';
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim() || '';

  if (url && token) {
    if (url.startsWith('https://')) {
      return new UpstashRedisRestStore(url, token);
    }
    if (!warnedStartupMode) {
      warnedStartupMode = true;
      console.warn(
        '[rateLimit] UPSTASH_REDIS_REST_URL must use https://. Rate limiting remains ACTIVE using single-instance in-memory storage (resets on restart, not shared across instances).'
      );
    }
    return new MemorySlidingWindowStore();
  }

  if (url || token) {
    if (!warnedStartupMode) {
      warnedStartupMode = true;
      console.warn(
        '[rateLimit] Incomplete Upstash configuration. Shared rate limiting is unavailable; rate limiting remains ACTIVE using single-instance in-memory storage (resets on restart, not shared across instances).'
      );
    }
    return new MemorySlidingWindowStore();
  }

  if (!warnedStartupMode) {
    warnedStartupMode = true;
    console.warn(
      '[rateLimit] Shared rate limiting unavailable (Upstash not configured). Active in-memory rate limiting is enabled for single-instance beta (resets on restart, NOT shared across multiple instances).'
    );
  }
  return new MemorySlidingWindowStore();
}
