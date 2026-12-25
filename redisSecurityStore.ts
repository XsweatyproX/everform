/**
 * Distributed Security-State Store for Habimora (SERVER-SIDE ONLY).
 *
 * Uses existing Upstash Redis REST configuration (`UPSTASH_REDIS_REST_URL` and
 * `UPSTASH_REDIS_REST_TOKEN`) via native `fetch` — zero additional npm dependencies.
 *
 * Stores ONLY short-lived security and presence state:
 *   - Brute-force login / reset / admin lockout counters (5m window, 15m lockout)
 *   - Admin session records keyed by SHA-256 token hash (12h TTL, no raw tokens)
 *   - Ephemeral live presence entries (24h TTL, non-critical so outages do not block auth)
 *
 * Fail-closed contract:
 *   In strict production / Vercel runtime (or when `RATE_LIMIT_FAIL_CLOSED=true`),
 *   critical security operations (lockout checks and admin sessions) NEVER fall back
 *   silently to process-local memory. They report `unavailable: true` so the API
 *   responds with HTTP 503.
 */

import crypto from 'crypto';
import { getRateLimitConfigDiagnostics, hashBucketKey } from './rateLimit.ts';

export interface LockoutCheckResult {
  locked: boolean;
  retryAfterSec?: number;
  unavailable?: boolean;
  backend: 'redis_rest' | 'memory_fallback';
}

export interface LockoutRecordResult {
  locked: boolean;
  retryAfterSec?: number;
  count: number;
  unavailable?: boolean;
}

export interface DistributedAdminSession {
  tokenHash: string;
  username: string;
  createdAt: number;
  expiresAt: number;
}

export interface DistributedPresenceEntry {
  actorHash: string;
  authProvider: 'google' | 'password' | 'anon';
  lastEvent: string;
  firstSeenAt: number;
  lastSeenAt: number;
  eventsInSession: number;
  durationSec: number;
  featureTag?: string;
}

export interface DistributedSecurityStore {
  readonly backend: 'redis_rest' | 'memory_fallback';
  readonly failClosed: boolean;

  checkLockout(key: string): Promise<LockoutCheckResult>;
  recordFailure(key: string): Promise<LockoutRecordResult>;
  clearFailures(key: string): Promise<void>;

  createAdminSession(username: string): Promise<{ session: DistributedAdminSession; token: string } | { unavailable: true }>;
  getAdminSession(token: string): Promise<{ session: DistributedAdminSession | null; unavailable?: boolean }>;
  deleteAdminSession(token: string): Promise<void>;

  recordPresence(entry: Omit<DistributedPresenceEntry, 'firstSeenAt' | 'eventsInSession' | 'lastSeenAt' | 'durationSec'> & { durationSec?: number }): Promise<void>;
  listLivePresence(cutoffMs: number, maxEntries?: number): Promise<DistributedPresenceEntry[]>;

  cleanupUserSecurityKeys(identifiers: string[]): Promise<void>;
}

const FAIL_WINDOW_SEC = 5 * 60; // 5 minutes
const LOCKOUT_SEC = 15 * 60; // 15 minutes
const MAX_FAILED_ATTEMPTS = 5;
const ADMIN_SESSION_TTL_SEC = 12 * 60 * 60; // 12 hours
const PRESENCE_TTL_SEC = 24 * 60 * 60; // 24 hours
const PRESENCE_INDEX_KEY = 'hbm:pres:index';
const MAX_MEMORY_ENTRIES = 2000;

export function hashAdminToken(token: string): string {
  return crypto.createHash('sha256').update(`adm:${token}`).digest('hex');
}

interface MemoryAttemptRecord {
  count: number;
  firstAttemptAt: number;
  lockedUntil: number;
}

class InMemorySecurityStore implements DistributedSecurityStore {
  readonly backend = 'memory_fallback' as const;
  readonly failClosed = false;

  private attempts = new Map<string, MemoryAttemptRecord>();
  private adminSessions = new Map<string, DistributedAdminSession>();
  private presence = new Map<string, DistributedPresenceEntry>();

  async checkLockout(key: string): Promise<LockoutCheckResult> {
    const rec = this.attempts.get(key);
    if (!rec) return { locked: false, backend: this.backend };
    const now = Date.now();
    if (rec.lockedUntil > now) {
      return {
        locked: true,
        retryAfterSec: Math.max(1, Math.ceil((rec.lockedUntil - now) / 1000)),
        backend: this.backend,
      };
    }
    if (now - rec.firstAttemptAt > FAIL_WINDOW_SEC * 1000) {
      this.attempts.delete(key);
    }
    return { locked: false, backend: this.backend };
  }

  async recordFailure(key: string): Promise<LockoutRecordResult> {
    const now = Date.now();
    const rec = this.attempts.get(key);
    if (rec && rec.lockedUntil > now) {
      // Do not extend an existing active lockout on repeated attempts
      return {
        locked: true,
        retryAfterSec: Math.max(1, Math.ceil((rec.lockedUntil - now) / 1000)),
        count: rec.count,
      };
    }
    if (!rec || now - rec.firstAttemptAt > FAIL_WINDOW_SEC * 1000) {
      this.attempts.set(key, { count: 1, firstAttemptAt: now, lockedUntil: 0 });
      if (this.attempts.size > MAX_MEMORY_ENTRIES) {
        for (const [k, v] of this.attempts.entries()) {
          if (v.lockedUntil <= now && now - v.firstAttemptAt > FAIL_WINDOW_SEC * 1000) {
            this.attempts.delete(k);
          }
        }
        while (this.attempts.size > MAX_MEMORY_ENTRIES) {
          const oldest = this.attempts.keys().next().value;
          if (oldest === undefined) break;
          this.attempts.delete(oldest);
        }
      }
      return { locked: false, count: 1 };
    }
    rec.count += 1;
    if (rec.count >= MAX_FAILED_ATTEMPTS) {
      rec.lockedUntil = now + LOCKOUT_SEC * 1000;
      return { locked: true, retryAfterSec: LOCKOUT_SEC, count: rec.count };
    }
    return { locked: false, count: rec.count };
  }

  async clearFailures(key: string): Promise<void> {
    this.attempts.delete(key);
  }

  async createAdminSession(username: string): Promise<{ session: DistributedAdminSession; token: string }> {
    const token = `hbm_adm_${crypto.randomBytes(32).toString('hex')}`;
    const tokenHash = hashAdminToken(token);
    const now = Date.now();
    const session: DistributedAdminSession = {
      tokenHash,
      username,
      createdAt: now,
      expiresAt: now + ADMIN_SESSION_TTL_SEC * 1000,
    };
    this.adminSessions.set(tokenHash, session);
    if (this.adminSessions.size > 200) {
      for (const [k, v] of this.adminSessions.entries()) {
        if (v.expiresAt <= now) this.adminSessions.delete(k);
      }
    }
    return { session, token };
  }

  async getAdminSession(token: string): Promise<{ session: DistributedAdminSession | null }> {
    if (!token || !token.startsWith('hbm_adm_')) return { session: null };
    const tokenHash = hashAdminToken(token);
    const rec = this.adminSessions.get(tokenHash);
    if (!rec) return { session: null };
    if (rec.expiresAt <= Date.now()) {
      this.adminSessions.delete(tokenHash);
      return { session: null };
    }
    return { session: rec };
  }

  async deleteAdminSession(token: string): Promise<void> {
    if (!token) return;
    this.adminSessions.delete(hashAdminToken(token));
  }

  async recordPresence(
    entry: Omit<DistributedPresenceEntry, 'firstSeenAt' | 'eventsInSession' | 'lastSeenAt' | 'durationSec'> & { durationSec?: number }
  ): Promise<void> {
    const now = Date.now();
    const prev = this.presence.get(entry.actorHash);
    const firstSeenAt = prev && now - prev.lastSeenAt < 30 * 60 * 1000 ? prev.firstSeenAt : now;
    const elapsedSec = Math.max(0, Math.round((now - firstSeenAt) / 1000));
    const bestDuration = Math.max(prev?.durationSec ?? 0, entry.durationSec ?? 0, elapsedSec);
    this.presence.set(entry.actorHash, {
      actorHash: entry.actorHash,
      authProvider: entry.authProvider,
      lastEvent: entry.lastEvent,
      firstSeenAt,
      lastSeenAt: now,
      eventsInSession: (prev?.eventsInSession ?? 0) + (entry.lastEvent === 'session_heartbeat' ? 0 : 1),
      durationSec: Math.min(bestDuration, PRESENCE_TTL_SEC),
      featureTag: entry.featureTag || prev?.featureTag,
    });
    if (this.presence.size > MAX_MEMORY_ENTRIES) {
      const cutoff = now - PRESENCE_TTL_SEC * 1000;
      for (const [k, v] of this.presence.entries()) {
        if (v.lastSeenAt < cutoff) this.presence.delete(k);
      }
    }
  }

  async listLivePresence(cutoffMs: number, maxEntries = 25): Promise<DistributedPresenceEntry[]> {
    return [...this.presence.values()]
      .filter((e) => e.lastSeenAt >= cutoffMs)
      .sort((a, b) => b.lastSeenAt - a.lastSeenAt)
      .slice(0, maxEntries);
  }

  async cleanupUserSecurityKeys(identifiers: string[]): Promise<void> {
    for (const id of identifiers) {
      this.attempts.delete(id);
    }
  }
}

class FailClosedSecurityStore implements DistributedSecurityStore {
  readonly backend = 'redis_rest' as const;
  readonly failClosed = true;

  async checkLockout(): Promise<LockoutCheckResult> {
    return { locked: false, unavailable: true, retryAfterSec: 15, backend: this.backend };
  }

  async recordFailure(): Promise<LockoutRecordResult> {
    return { locked: false, count: 0, unavailable: true, retryAfterSec: 15 };
  }

  async clearFailures(): Promise<void> {
    // No-op when Redis unavailable
  }

  async createAdminSession(): Promise<{ unavailable: true }> {
    return { unavailable: true };
  }

  async getAdminSession(): Promise<{ session: null; unavailable: true }> {
    return { session: null, unavailable: true };
  }

  async deleteAdminSession(): Promise<void> {
    // No-op when Redis unavailable
  }

  async recordPresence(): Promise<void> {
    // Presence is non-critical
  }

  async listLivePresence(): Promise<DistributedPresenceEntry[]> {
    return [];
  }

  async cleanupUserSecurityKeys(): Promise<void> {
    // No-op when Redis unavailable
  }
}

class UpstashRedisSecurityStore implements DistributedSecurityStore {
  readonly backend = 'redis_rest' as const;
  readonly failClosed: boolean;

  private readonly baseUrl: string;
  private readonly token: string;
  private readonly fetchImpl: typeof fetch;
  private readonly fallback: InMemorySecurityStore | null;

  constructor(baseUrl: string, token: string, failClosed: boolean, fetchImpl: typeof fetch) {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
    this.token = token;
    this.failClosed = failClosed;
    this.fetchImpl = fetchImpl;
    // Structurally guarantee no silent memory fallback when fail-closed is enabled.
    this.fallback = failClosed ? null : new InMemorySecurityStore();
  }

  private async pipeline(commands: Array<Array<string | number>>): Promise<Array<{ result?: unknown; error?: string }> | null> {
    try {
      const resp = await this.fetchImpl(`${this.baseUrl}/pipeline`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(commands),
        signal: AbortSignal.timeout(2500),
      });
      if (!resp.ok) return null;
      const data = (await resp.json()) as Array<{ result?: unknown; error?: string }>;
      if (!Array.isArray(data) || data.length !== commands.length) return null;
      return data;
    } catch {
      return null;
    }
  }

  private failureKey(key: string): string {
    return `hbm:fl:${hashBucketKey(key)}`;
  }

  private lockKey(key: string): string {
    return `hbm:lk:${hashBucketKey(key)}`;
  }

  private adminSessionKey(tokenHash: string): string {
    return `hbm:adm:${tokenHash}`;
  }

  private presenceKey(actorHash: string): string {
    return `hbm:pres:${actorHash}`;
  }

  async checkLockout(key: string): Promise<LockoutCheckResult> {
    const lk = this.lockKey(key);
    const data = await this.pipeline([['TTL', lk]]);
    if (!data || data[0]?.error) {
      if (this.failClosed || !this.fallback) {
        return { locked: false, unavailable: true, retryAfterSec: 15, backend: this.backend };
      }
      return this.fallback.checkLockout(key);
    }
    const ttl = Number(data[0]?.result);
    if (Number.isFinite(ttl) && ttl > 0) {
      return { locked: true, retryAfterSec: Math.ceil(ttl), backend: this.backend };
    }
    return { locked: false, backend: this.backend };
  }

  async recordFailure(key: string): Promise<LockoutRecordResult> {
    const fk = this.failureKey(key);
    const lk = this.lockKey(key);
    // Single atomic Lua script:
    // - Never extends an active lockout TTL
    // - Atomically increments failure count, sets 5m window once (NX), and creates 15m lock (NX) on threshold
    const luaScript = [
      'local lockTtl = redis.call("TTL", KEYS[2])',
      'if lockTtl and lockTtl > 0 then',
      '  local cur = tonumber(redis.call("GET", KEYS[1]) or "0")',
      '  return {cur, lockTtl, 1}',
      'end',
      'local count = redis.call("INCR", KEYS[1])',
      'redis.call("EXPIRE", KEYS[1], tonumber(ARGV[1]), "NX")',
      'if count >= tonumber(ARGV[2]) then',
      '  redis.call("SET", KEYS[2], "1", "EX", tonumber(ARGV[3]), "NX")',
      '  local ttl = redis.call("TTL", KEYS[2])',
      '  if ttl < 1 then ttl = tonumber(ARGV[3]) end',
      '  return {count, ttl, 1}',
      'end',
      'return {count, 0, 0}',
    ].join('\n');
    const data = await this.pipeline([
      ['EVAL', luaScript, 2, fk, lk, FAIL_WINDOW_SEC, MAX_FAILED_ATTEMPTS, LOCKOUT_SEC],
    ]);
    if (!data || data[0]?.error || !Array.isArray(data[0]?.result)) {
      if (this.failClosed || !this.fallback) {
        return { locked: false, count: 0, unavailable: true, retryAfterSec: 15 };
      }
      return this.fallback.recordFailure(key);
    }
    const tuple = data[0].result as unknown[];
    const count = Number(tuple[0]);
    const ttl = Number(tuple[1]);
    const isLocked = Number(tuple[2]) === 1;
    if (!Number.isFinite(count) || count < 0) {
      if (this.failClosed || !this.fallback) {
        return { locked: false, count: 0, unavailable: true, retryAfterSec: 15 };
      }
      return this.fallback.recordFailure(key);
    }
    if (isLocked) {
      return {
        locked: true,
        retryAfterSec: Number.isFinite(ttl) && ttl > 0 ? Math.ceil(ttl) : LOCKOUT_SEC,
        count,
      };
    }
    return { locked: false, count };
  }

  async clearFailures(key: string): Promise<void> {
    await this.pipeline([
      ['DEL', this.failureKey(key)],
      ['DEL', this.lockKey(key)],
    ]);
    if (this.fallback) {
      await this.fallback.clearFailures(key);
    }
  }

  async createAdminSession(
    username: string
  ): Promise<{ session: DistributedAdminSession; token: string } | { unavailable: true }> {
    const token = `hbm_adm_${crypto.randomBytes(32).toString('hex')}`;
    const tokenHash = hashAdminToken(token);
    const now = Date.now();
    const session: DistributedAdminSession = {
      tokenHash,
      username,
      createdAt: now,
      expiresAt: now + ADMIN_SESSION_TTL_SEC * 1000,
    };
    const data = await this.pipeline([
      ['SET', this.adminSessionKey(tokenHash), JSON.stringify(session), 'EX', ADMIN_SESSION_TTL_SEC],
    ]);
    if (!data || data[0]?.error) {
      if (this.failClosed || !this.fallback) {
        return { unavailable: true };
      }
      return this.fallback.createAdminSession(username);
    }
    return { session, token };
  }

  async getAdminSession(
    token: string
  ): Promise<{ session: DistributedAdminSession | null; unavailable?: boolean }> {
    if (!token || !token.startsWith('hbm_adm_')) return { session: null };
    const tokenHash = hashAdminToken(token);
    const data = await this.pipeline([['GET', this.adminSessionKey(tokenHash)]]);
    if (!data || data[0]?.error) {
      if (this.failClosed || !this.fallback) {
        return { session: null, unavailable: true };
      }
      return this.fallback.getAdminSession(token);
    }
    const raw = data[0]?.result;
    if (typeof raw !== 'string' || !raw) return { session: null };
    try {
      const parsed = JSON.parse(raw) as DistributedAdminSession;
      if (!parsed || typeof parsed.username !== 'string' || typeof parsed.expiresAt !== 'number') {
        return { session: null };
      }
      if (parsed.expiresAt <= Date.now()) {
        await this.deleteAdminSession(token);
        return { session: null };
      }
      return { session: parsed };
    } catch {
      return { session: null };
    }
  }

  async deleteAdminSession(token: string): Promise<void> {
    if (!token) return;
    await this.pipeline([['DEL', this.adminSessionKey(hashAdminToken(token))]]);
    if (this.fallback) {
      await this.fallback.deleteAdminSession(token);
    }
  }

  async recordPresence(
    entry: Omit<DistributedPresenceEntry, 'firstSeenAt' | 'eventsInSession' | 'lastSeenAt' | 'durationSec'> & { durationSec?: number }
  ): Promise<void> {
    // Non-critical: never block auth or analytics when Redis is unreachable
    try {
      const now = Date.now();
      const pk = this.presenceKey(entry.actorHash);
      const prevRes = await this.pipeline([['GET', pk]]);
      let prev: DistributedPresenceEntry | null = null;
      if (prevRes && !prevRes[0]?.error && typeof prevRes[0]?.result === 'string') {
        prev = JSON.parse(prevRes[0].result) as DistributedPresenceEntry;
      }
      const firstSeenAt = prev && now - prev.lastSeenAt < 30 * 60 * 1000 ? prev.firstSeenAt : now;
      const elapsedSec = Math.max(0, Math.round((now - firstSeenAt) / 1000));
      const bestDuration = Math.max(prev?.durationSec ?? 0, entry.durationSec ?? 0, elapsedSec);
      const next: DistributedPresenceEntry = {
        actorHash: entry.actorHash,
        authProvider: entry.authProvider,
        lastEvent: entry.lastEvent,
        firstSeenAt,
        lastSeenAt: now,
        eventsInSession: (prev?.eventsInSession ?? 0) + (entry.lastEvent === 'session_heartbeat' ? 0 : 1),
        durationSec: Math.min(bestDuration, PRESENCE_TTL_SEC),
        featureTag: entry.featureTag || prev?.featureTag,
      };
      await this.pipeline([
        ['SET', pk, JSON.stringify(next), 'EX', PRESENCE_TTL_SEC],
        ['ZADD', PRESENCE_INDEX_KEY, now, entry.actorHash],
        ['ZREMRANGEBYSCORE', PRESENCE_INDEX_KEY, '-inf', now - PRESENCE_TTL_SEC * 1000],
        ['EXPIRE', PRESENCE_INDEX_KEY, PRESENCE_TTL_SEC],
      ]);
    } catch {
      // Presence degradation is intentionally silent
    }
  }

  async listLivePresence(cutoffMs: number, maxEntries = 25): Promise<DistributedPresenceEntry[]> {
    try {
      const safeMax = Math.max(1, Math.min(100, Math.floor(maxEntries)));
      const idxRes = await this.pipeline([
        ['ZREVRANGEBYSCORE', PRESENCE_INDEX_KEY, '+inf', cutoffMs, 'LIMIT', 0, safeMax],
      ]);
      if (!idxRes || idxRes[0]?.error || !Array.isArray(idxRes[0]?.result)) {
        return [];
      }
      const hashes = (idxRes[0].result as unknown[]).filter((h): h is string => typeof h === 'string' && h.length > 0);
      if (hashes.length === 0) return [];
      const gets = await this.pipeline(hashes.map((h) => ['GET', this.presenceKey(h)]));
      if (!gets) return [];
      const out: DistributedPresenceEntry[] = [];
      for (const item of gets) {
        if (!item || item.error || typeof item.result !== 'string') continue;
        try {
          const parsed = JSON.parse(item.result) as DistributedPresenceEntry;
          if (parsed && typeof parsed.lastSeenAt === 'number' && parsed.lastSeenAt >= cutoffMs) {
            out.push(parsed);
          }
        } catch {
          // Skip malformed presence record
        }
      }
      return out.sort((a, b) => b.lastSeenAt - a.lastSeenAt).slice(0, safeMax);
    } catch {
      return [];
    }
  }

  async cleanupUserSecurityKeys(identifiers: string[]): Promise<void> {
    if (identifiers.length === 0) return;
    const cmds: Array<Array<string | number>> = [];
    for (const id of identifiers.slice(0, 20)) {
      cmds.push(['DEL', this.failureKey(id)]);
      cmds.push(['DEL', this.lockKey(id)]);
    }
    await this.pipeline(cmds);
  }
}

export function createInMemorySecurityStore(): DistributedSecurityStore {
  return new InMemorySecurityStore();
}

export function createDistributedSecurityStore(
  isProd: boolean,
  options: { env?: NodeJS.ProcessEnv; fetchImpl?: typeof fetch } = {}
): DistributedSecurityStore {
  const env = options.env ?? process.env;
  const fetchImpl = options.fetchImpl ?? fetch;
  const diag = getRateLimitConfigDiagnostics(isProd, env);

  if (diag.mode === 'redis_rest') {
    const url = env.UPSTASH_REDIS_REST_URL?.trim() || '';
    const token = env.UPSTASH_REDIS_REST_TOKEN?.trim() || '';
    return new UpstashRedisSecurityStore(url, token, diag.failClosed, fetchImpl);
  }
  if (diag.mode === 'fail_closed') {
    return new FailClosedSecurityStore();
  }
  return new InMemorySecurityStore();
}
