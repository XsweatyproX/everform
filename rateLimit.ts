/**
 * Rate-limiting store for Habimora's Express backend.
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

import crypto from 'crypto';

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSec: number;
  backend: 'redis_rest' | 'memory_fallback';
  degraded?: boolean;
}

export interface RateLimitStore {
  readonly backend: 'redis_rest' | 'memory_fallback';
  check(bucketKey: string, maxRequests: number, windowMs: number): Promise<RateLimitResult>;
}

export interface RateLimitPolicy {
  readonly id: string;
  readonly maxRequests: number;
  readonly windowMs: number;
  readonly message: string;
}

export const RATE_LIMIT_POLICIES = {
  authIp: {
    id: 'auth:ip',
    maxRequests: 15,
    windowMs: 60_000,
    message: 'Too many authentication attempts. Please wait a minute and try again.',
  },
  authAccount: {
    id: 'auth:acct',
    maxRequests: 8,
    windowMs: 60_000,
    message: 'Too many attempts for this account. Please wait a minute and try again.',
  },
  apiIp: {
    id: 'api:ip',
    maxRequests: 120,
    windowMs: 60_000,
    message: 'Too many API requests. Please slow down and try again shortly.',
  },
  apiUser: {
    id: 'api:uid',
    maxRequests: 60,
    windowMs: 60_000,
    message: 'Account request limit reached. Please wait a moment and try again.',
  },
  aiIp: {
    id: 'ai:ip',
    maxRequests: 40,
    windowMs: 60_000,
    message: 'Too many requests. Please wait a minute and try again.',
  },
  aiUser: {
    id: 'ai:uid',
    maxRequests: 15,
    windowMs: 60_000,
    message: 'AI rate limit reached for your account. Please wait a minute.',
  },
  joinIp: {
    id: 'join:ip',
    maxRequests: 20,
    windowMs: 60_000,
    message: 'Too many join attempts. Please wait a minute and try again.',
  },
  joinUser: {
    id: 'join:uid',
    maxRequests: 8,
    windowMs: 60_000,
    message: 'Too many invite code attempts. Please wait a minute.',
  },
} as const satisfies Record<string, RateLimitPolicy>;

export interface RateLimitConfigDiagnostics {
  mode: 'redis_rest' | 'memory_fallback' | 'fail_closed';
  configured: boolean;
  failClosed: boolean;
  issues: string[];
}

export interface CreateRateLimitStoreOptions {
  env?: NodeJS.ProcessEnv;
  fetchImpl?: typeof fetch;
  quiet?: boolean;
}

export function validateUpstashRestUrl(raw: string): string | null {
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return 'UPSTASH_REDIS_REST_URL is not a valid URL.';
  }
  if (parsed.protocol !== 'https:') {
    return 'UPSTASH_REDIS_REST_URL must use https://.';
  }
  if (parsed.username || parsed.password || parsed.search || parsed.hash) {
    return 'UPSTASH_REDIS_REST_URL must not contain credentials, query strings, or fragments.';
  }
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  const isPrivateOrLoopback =
    host === 'localhost' ||
    host === '::1' ||
    host === '127.0.0.1' ||
    host.startsWith('127.') ||
    host === '169.254.169.254' ||
    host.startsWith('169.254.') ||
    host.startsWith('10.') ||
    host.startsWith('192.168.') ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
    host.endsWith('.local');
  if (!host || isPrivateOrLoopback) {
    return 'UPSTASH_REDIS_REST_URL must reference a public HTTPS endpoint.';
  }
  return null;
}

export function hashBucketKey(bucketKey: string): string {
  return crypto.createHash('sha256').update(String(bucketKey)).digest('hex').slice(0, 32);
}

/**
 * Inspects server-side rate-limiter env configuration WITHOUT exposing any secrets.
 */
export function getRateLimitConfigDiagnostics(
  isProd: boolean,
  env: NodeJS.ProcessEnv = process.env
): RateLimitConfigDiagnostics {
  const url = env.UPSTASH_REDIS_REST_URL?.trim() || '';
  const token = env.UPSTASH_REDIS_REST_TOKEN?.trim() || '';
  const isVercel = env.VERCEL === '1' || env.VERCEL === 'true';
  const failClosed =
    env.RATE_LIMIT_FAIL_CLOSED?.trim().toLowerCase() === 'true' ||
    (isProd && isVercel);

  const issues: string[] = [];
  if (!url && !token) {
    issues.push('UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN are not configured.');
    return {
      mode: failClosed ? 'fail_closed' : 'memory_fallback',
      configured: false,
      failClosed,
      issues,
    };
  }
  if (!url) issues.push('UPSTASH_REDIS_REST_URL is missing.');
  if (!token) issues.push('UPSTASH_REDIS_REST_TOKEN is missing.');
  if (url) {
    const urlIssue = validateUpstashRestUrl(url);
    if (urlIssue) issues.push(urlIssue);
  }

  if (issues.length > 0) {
    return {
      mode: failClosed ? 'fail_closed' : 'memory_fallback',
      configured: false,
      failClosed,
      issues,
    };
  }

  return {
    mode: 'redis_rest',
    configured: true,
    failClosed,
    issues: [],
  };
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
  private readonly failClosed: boolean;
  private readonly fetchImpl: typeof fetch;
  private readonly quiet: boolean;
  private readonly fallback: MemorySlidingWindowStore | null;
  private warnedFallback = false;

  constructor(
    baseUrl: string,
    token: string,
    failClosed: boolean,
    fetchImpl: typeof fetch,
    quiet: boolean
  ) {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
    this.token = token;
    this.failClosed = failClosed;
    this.fetchImpl = fetchImpl;
    this.quiet = quiet;
    // Structurally guarantee no in-memory limiter exists when fail-closed is enabled.
    this.fallback = failClosed ? null : new MemorySlidingWindowStore();
  }

  private handleRedisFailure(bucketKey: string, maxRequests: number, windowMs: number): Promise<RateLimitResult> {
    if (!this.warnedFallback && !this.quiet) {
      this.warnedFallback = true;
      console.warn(
        this.failClosed
          ? '[rateLimit] Upstash Redis REST request failed; failing closed (HTTP 503) because fail-closed mode is enabled.'
          : '[rateLimit] Upstash Redis REST request failed; keeping rate limiting active via in-memory fallback (resets on restart, single-instance only).'
      );
    }
    if (this.failClosed || !this.fallback) {
      return Promise.resolve({
        allowed: false,
        retryAfterSec: 10,
        backend: this.backend,
        degraded: true,
      });
    }
    return this.fallback.check(bucketKey, maxRequests, windowMs);
  }

  async check(bucketKey: string, maxRequests: number, windowMs: number): Promise<RateLimitResult> {
    const safeLimit = Math.max(1, Math.floor(maxRequests));
    const safeWindow = Math.max(1000, Math.floor(windowMs));
    const windowSec = Math.max(1, Math.ceil(safeWindow / 1000));
    const slot = Math.floor(Date.now() / safeWindow);
    const redisKey = `hbm:rl:${hashBucketKey(bucketKey)}:${slot}`;

    try {
      const resp = await this.fetchImpl(`${this.baseUrl}/pipeline`, {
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
        return this.handleRedisFailure(bucketKey, safeLimit, safeWindow);
      }

      const data = (await resp.json()) as Array<{ result?: number; error?: string }>;
      const count = typeof data?.[0]?.result === 'number' ? data[0].result : Number.NaN;
      if (
        !Array.isArray(data) ||
        data.length < 2 ||
        Boolean(data[0]?.error) ||
        Boolean(data[1]?.error) ||
        !Number.isFinite(count) ||
        count < 1
      ) {
        return this.handleRedisFailure(bucketKey, safeLimit, safeWindow);
      }
      if (count > safeLimit) {
        const retryAfterSec = Math.max(1, windowSec - (Math.floor(Date.now() / 1000) % windowSec));
        return { allowed: false, retryAfterSec, backend: this.backend };
      }
      return { allowed: true, retryAfterSec: 0, backend: this.backend };
    } catch {
      // Never disable rate limiting on transient Redis errors
      return this.handleRedisFailure(bucketKey, safeLimit, safeWindow);
    }
  }
}

class FailClosedStore implements RateLimitStore {
  readonly backend = 'redis_rest' as const;
  private readonly reason: string;
  private readonly quiet: boolean;
  private warned = false;

  constructor(reason: string, quiet: boolean) {
    this.reason = reason;
    this.quiet = quiet;
  }

  async check(): Promise<RateLimitResult> {
    if (!this.warned && !this.quiet) {
      this.warned = true;
      console.error(`[rateLimit] Failing closed (HTTP 503): ${this.reason}`);
    }
    return { allowed: false, retryAfterSec: 15, backend: this.backend, degraded: true };
  }
}

let warnedStartupMode = false;

export function createRateLimitStore(
  isProd: boolean,
  options: CreateRateLimitStoreOptions = {}
): RateLimitStore {
  const env = options.env ?? process.env;
  const fetchImpl = options.fetchImpl ?? fetch;
  const quiet = Boolean(options.quiet);
  const url = env.UPSTASH_REDIS_REST_URL?.trim() || '';
  const token = env.UPSTASH_REDIS_REST_TOKEN?.trim() || '';
  const diag = getRateLimitConfigDiagnostics(isProd, env);

  if (diag.mode === 'redis_rest') {
    return new UpstashRedisRestStore(url, token, diag.failClosed, fetchImpl, quiet);
  }

  if (diag.mode === 'fail_closed') {
    return new FailClosedStore(
      `${diag.issues.join(' ')} Set UPSTASH_REDIS_REST_URL (https://...) and UPSTASH_REDIS_REST_TOKEN in server-only environment variables.`,
      quiet
    );
  }

  if (!quiet && !warnedStartupMode) {
    warnedStartupMode = true;
    console.warn(
      `[rateLimit] Shared rate limiting unavailable (${diag.issues.join(' ')}). Active in-memory rate limiting is enabled for single-instance beta (resets on restart, NOT shared across multiple instances).`
    );
  }
  return new MemorySlidingWindowStore();
}

export interface UpstashDiagnosticResult {
  temporary: true;
  configured: boolean;
  connected: boolean;
  rateLimitMode: 'redis_rest' | 'memory_fallback' | 'fail_closed';
  failClosed: boolean;
  roundTripMatched: boolean;
  ttlVerified: boolean;
  cleanedUp: boolean;
  latencyMs: number | null;
  issues: string[];
  errorCode:
    | 'not_configured'
    | 'http_error'
    | 'timeout'
    | 'network_error'
    | 'invalid_response'
    | 'round_trip_mismatch'
    | null;
  checkedAt: string;
}

export function createLocalMemoryRateLimiter(): RateLimitStore {
  return new MemorySlidingWindowStore();
}

/**
 * TEMPORARY server-side Upstash readiness probe.
 *
 * Writes a single randomly namespaced key (`hbm:diag:upstash:<24 hex>`) with a
 * 15-second TTL, verifies round-trip equality and TTL in memory (never returning
 * the key or value), and deletes the key unconditionally in a finally block.
 * Never exposes URLs, tokens, headers, or upstream error bodies.
 */
export async function runUpstashConnectionDiagnostic(
  isProd: boolean,
  options: CreateRateLimitStoreOptions = {}
): Promise<UpstashDiagnosticResult> {
  const env = options.env ?? process.env;
  const fetchImpl = options.fetchImpl ?? fetch;
  const diag = getRateLimitConfigDiagnostics(isProd, env);
  const checkedAt = new Date().toISOString();

  if (!diag.configured) {
    return {
      temporary: true,
      configured: false,
      connected: false,
      rateLimitMode: diag.mode,
      failClosed: diag.failClosed,
      roundTripMatched: false,
      ttlVerified: false,
      cleanedUp: false,
      latencyMs: null,
      issues: diag.issues,
      errorCode: 'not_configured',
      checkedAt,
    };
  }

  const baseUrl = (env.UPSTASH_REDIS_REST_URL?.trim() || '').replace(/\/+$/, '');
  const token = env.UPSTASH_REDIS_REST_TOKEN?.trim() || '';
  const tempKey = `hbm:diag:upstash:${crypto.randomBytes(12).toString('hex')}`;
  const marker = crypto.randomBytes(12).toString('hex');
  const ttlSec = 15;
  const startMs = Date.now();

  let connected = false;
  let roundTripMatched = false;
  let ttlVerified = false;
  let cleanedUp = false;
  let errorCode: UpstashDiagnosticResult['errorCode'] = null;
  let latencyMs: number | null = null;

  try {
    const resp = await fetchImpl(`${baseUrl}/pipeline`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify([
        ['SET', tempKey, marker, 'EX', ttlSec],
        ['GET', tempKey],
        ['TTL', tempKey],
      ]),
      signal: AbortSignal.timeout(3000),
    });

    latencyMs = Date.now() - startMs;

    if (!resp.ok) {
      errorCode = 'http_error';
    } else {
      const data = (await resp.json()) as Array<{ result?: unknown; error?: string }>;
      if (!Array.isArray(data) || data.length < 3 || data.some((entry) => Boolean(entry?.error))) {
        errorCode = 'invalid_response';
      } else {
        connected = true;
        const echoed = data[1]?.result;
        const ttlRaw = Number(data[2]?.result);
        roundTripMatched = typeof echoed === 'string' && echoed === marker;
        ttlVerified = Number.isFinite(ttlRaw) && ttlRaw > 0 && ttlRaw <= ttlSec;
        if (!roundTripMatched || !ttlVerified) {
          errorCode = 'round_trip_mismatch';
        }
      }
    }
  } catch (err) {
    latencyMs = Date.now() - startMs;
    const isTimeout =
      err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError');
    errorCode = isTimeout ? 'timeout' : 'network_error';
  } finally {
    // Always attempt best-effort cleanup of the temporary diagnostic key
    try {
      const delResp = await fetchImpl(`${baseUrl}/pipeline`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify([['DEL', tempKey]]),
        signal: AbortSignal.timeout(2500),
      });
      if (delResp.ok) {
        const delData = (await delResp.json()) as Array<{ result?: unknown; error?: string }>;
        cleanedUp =
          Array.isArray(delData) &&
          !delData[0]?.error &&
          Number(delData[0]?.result) >= 0;
      }
    } catch {
      cleanedUp = false;
    }
  }

  return {
    temporary: true,
    configured: true,
    connected,
    rateLimitMode: diag.mode,
    failClosed: diag.failClosed,
    roundTripMatched,
    ttlVerified,
    cleanedUp,
    latencyMs,
    issues: diag.issues,
    errorCode,
    checkedAt,
  };
}
