import fs from 'fs';
import path from 'path';
import http from 'http';
import { afterAll, describe, expect, it } from 'vitest';
import { createDistributedSecurityStore } from '../../../redisSecurityStore';
import { createRateLimitStore } from '../../../rateLimit';
import { authStorage } from '../../../serverAuth';

const ROOT = process.cwd();

function readRoot(rel: string): string {
  return fs.readFileSync(path.resolve(ROOT, rel), 'utf-8');
}

function extractCookieValue(setCookieHeader: string | null, name: string): string | null {
  if (!setCookieHeader) return null;
  const match = setCookieHeader.match(new RegExp(`${name}=([^;]*)`));
  return match ? match[1] : null;
}

async function startEphemeralServer(expressApp: import('express').Express): Promise<{
  baseUrl: string;
  close: () => Promise<void>;
}> {
  const server = http.createServer(expressApp);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  if (!addr || typeof addr === 'string') {
    server.close();
    throw new Error('Failed to bind ephemeral HTTP port');
  }
  return {
    baseUrl: `http://127.0.0.1:${addr.port}`,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

describe('Phase 4A Isolated Infrastructure, Auth & Security Verification', () => {
  const createdUids: string[] = [];

  afterAll(async () => {
    for (const uid of createdUids) {
      await authStorage.deleteUserData(uid, null);
      authStorage.clearDeletionStateForTests(uid);
    }
  });

  // ---- Task 3: Preview & Emulator Isolation ----
  it('configures Firebase emulator strictly on loopback for demo-habimora-test (never shared project)', () => {
    const firebaseJson = JSON.parse(readRoot('firebase.json')) as {
      firestore?: { rules?: string; indexes?: string };
      emulators?: {
        firestore?: { host?: string; port?: number };
        auth?: { host?: string; port?: number };
        ui?: { enabled?: boolean };
      };
    };
    expect(firebaseJson.firestore?.rules).toBe('firestore.rules');
    expect(firebaseJson.firestore?.indexes).toBe('firestore.indexes.json');
    expect(firebaseJson.emulators?.firestore?.host).toBe('127.0.0.1');
    expect(firebaseJson.emulators?.firestore?.port).toBe(8080);
    expect(firebaseJson.emulators?.auth?.host).toBe('127.0.0.1');
    expect(firebaseJson.emulators?.auth?.port).toBe(9099);
    expect(firebaseJson.emulators?.ui?.enabled).toBe(false);

    const firebaserc = JSON.parse(readRoot('.firebaserc')) as { projects?: Record<string, string> };
    expect(firebaserc.projects?.default).toBe('demo-habimora-test');
    expect(JSON.stringify(firebaserc)).not.toContain('ageless-pointer-2skhn');
  });

  it('prevents firebase-applet-config.json from overriding env-provided project/database IDs', () => {
    const serverSrc = readRoot('server.ts');
    expect(serverSrc).toContain('const envProjectId = (process.env.FIREBASE_PROJECT_ID || \'\').trim();');
    expect(serverSrc).toContain('const envDatabaseId = (process.env.FIRESTORE_DATABASE_ID || \'\').trim();');
    expect(serverSrc).toContain('if (!envDatabaseId && fileDatabaseId && (!envProjectId || envProjectId === fileProjectId))');
    expect(serverSrc).not.toContain('if (parsed.firestoreDatabaseId) FIRESTORE_DATABASE_ID = String(parsed.firestoreDatabaseId);');
    expect(serverSrc).toContain("process.env.VERCEL_ENV === 'preview' && FIREBASE_PROJECT_ID === 'ageless-pointer-2skhn'");

    const clientFirebaseSrc = readRoot('src/services/firebase.ts');
    expect(clientFirebaseSrc).toContain('VITE_FIREBASE_PROJECT_ID');
    expect(clientFirebaseSrc).toContain('VITE_FIRESTORE_DATABASE_ID');
    expect(clientFirebaseSrc).toContain('sameProjectAsBundled ? bundledFirebaseConfig.firestoreDatabaseId : \'(default)\'');
  });

  it('ensures Workbox SW and Vercel config never cache API responses or private data', () => {
    const viteConfig = readRoot('vite.config.ts');
    expect(viteConfig).toContain('navigateFallbackDenylist: [/^\\/api\\//]');
    const runtimeCachingStart = viteConfig.indexOf('runtimeCaching:');
    const runtimeCachingEnd = viteConfig.indexOf('devOptions:');
    const runtimeBlock = viteConfig.slice(runtimeCachingStart, runtimeCachingEnd);
    expect(runtimeBlock).toContain('fonts\\.googleapis\\.com');
    expect(runtimeBlock).toContain('fonts\\.gstatic\\.com');
    expect(runtimeBlock).not.toContain('firestore');
    expect(runtimeBlock).not.toContain('/api/');
    expect(runtimeBlock).not.toContain('identitytoolkit');

    const vercel = JSON.parse(readRoot('vercel.json')) as {
      headers?: Array<{ source: string; headers: Array<{ key: string; value: string }> }>;
    };
    const apiRule = (vercel.headers || []).find((h) => h.source === '/api/(.*)');
    expect(apiRule).toBeDefined();
    const apiHeaders = new Map(apiRule!.headers.map((h) => [h.key.toLowerCase(), h.value]));
    expect(apiHeaders.get('cache-control')).toContain('no-store');
    expect(apiHeaders.get('pragma')).toBe('no-cache');
    expect(apiHeaders.get('x-content-type-options')).toBe('nosniff');

    const swRule = (vercel.headers || []).find((h) => h.source === '/sw.js');
    expect(swRule).toBeDefined();
    const swHeaders = new Map(swRule!.headers.map((h) => [h.key.toLowerCase(), h.value]));
    expect(swHeaders.get('cache-control')).toContain('no-store');
  });

  // ---- Task 4 & Task 5: Live Isolated Auth, Cookies, CSRF, Reset, Ownership, Deletion, Headers ----
  it('enforces register/login/cookies/CSRF/logout/reset-password revocation and no-store headers over HTTP', async () => {
    const { app } = await import('../../../server');
    const srv = await startEphemeralServer(app);
    const suffix = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const userA = `P4A_A_${suffix}`;
    const userB = `P4A_B_${suffix}`;
    const pass1 = 'StrongInitial!2026';
    const pass2 = 'StrongRotated!2027';

    try {
      // Sensitive API headers on /api/health & unauth /api/auth/session
      const healthRes = await fetch(`${srv.baseUrl}/api/health`);
      expect(healthRes.status).toBe(200);
      expect(healthRes.headers.get('cache-control')).toContain('no-store');
      expect(healthRes.headers.get('pragma')).toBe('no-cache');
      expect(healthRes.headers.get('x-content-type-options')).toBe('nosniff');

      const unauthSessionRes = await fetch(`${srv.baseUrl}/api/auth/session`);
      expect(unauthSessionRes.status).toBe(401);
      expect(unauthSessionRes.headers.get('cache-control')).toContain('no-store');

      // Register Account A
      const regARes = await fetch(`${srv.baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: userA, password: pass1 }),
      });
      expect(regARes.status).toBe(201);
      const regACookie = regARes.headers.get('set-cookie') || '';
      expect(regACookie).toContain('HttpOnly');
      expect(regACookie).toContain('SameSite=');
      expect(regACookie).toContain('Path=/');
      expect(regACookie).toContain('Max-Age=');
      const tokenA = extractCookieValue(regACookie, 'habimora_session');
      expect(tokenA).toBeTruthy();
      const regABody = (await regARes.json()) as {
        ok: boolean;
        user: { uid: string };
        recoveryKey: string;
        token?: string;
      };
      expect(regABody.ok).toBe(true);
      expect(regABody.recoveryKey).toBeTruthy();
      createdUids.push(regABody.user.uid);

      // Register Account B
      const regBRes = await fetch(`${srv.baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: userB, password: pass1 }),
      });
      expect(regBRes.status).toBe(201);
      const tokenB = extractCookieValue(regBRes.headers.get('set-cookie'), 'habimora_session');
      const regBBody = (await regBRes.json()) as { user: { uid: string } };
      createdUids.push(regBBody.user.uid);

      // Login rejects wrong password (401), accepts valid password (200)
      const badLoginRes = await fetch(`${srv.baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: userA, password: 'WrongPassword!123' }),
      });
      expect(badLoginRes.status).toBe(401);

      const goodLoginRes = await fetch(`${srv.baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: userA, password: pass1 }),
      });
      expect(goodLoginRes.status).toBe(200);
      const loginTokenA = extractCookieValue(goodLoginRes.headers.get('set-cookie'), 'habimora_session');
      expect(loginTokenA).toBeTruthy();

      // CSRF protection: cookie-only mutating POST with missing Origin/Referer -> 403
      const csrfMissingOrigin = await fetch(`${srv.baseUrl}/api/data/habits`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: `habimora_session=${loginTokenA}`,
        },
        body: JSON.stringify({ id: 'h_csrf_1', userId: regABody.user.uid, name: 'CSRF Test' }),
      });
      expect(csrfMissingOrigin.status).toBe(403);

      // CSRF protection: cookie-only mutating POST with cross-origin Origin -> 403
      const csrfCrossOrigin = await fetch(`${srv.baseUrl}/api/data/habits`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: `habimora_session=${loginTokenA}`,
          Origin: 'https://attacker.example',
        },
        body: JSON.stringify({ id: 'h_csrf_2', userId: regABody.user.uid, name: 'Evil' }),
      });
      expect(csrfCrossOrigin.status).toBe(403);

      // CSRF allowed: matching Origin + valid payload -> 200
      const csrfSameOrigin = await fetch(`${srv.baseUrl}/api/data/habits`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: `habimora_session=${loginTokenA}`,
          Origin: srv.baseUrl,
        },
        body: JSON.stringify({
          id: 'h_p4a_a1',
          userId: regABody.user.uid,
          name: 'Morning Walk',
          categoryId: 'fitness',
          icon: 'footprints',
          habitType: 'duration',
          targetValue: 20,
          frequencyType: 'daily',
          startDate: '2026-12-25',
          status: 'active',
          sortOrder: 0,
        }),
      });
      expect(csrfSameOrigin.status).toBe(200);

      // Cross-account ownership enforcement: Account B cannot write with Account A's userId -> 403
      const crossWrite = await fetch(`${srv.baseUrl}/api/data/habits`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Habimora-Session': decodeURIComponent(tokenB!),
        },
        body: JSON.stringify({
          id: 'h_p4a_a1',
          userId: regABody.user.uid,
          name: 'Tampered',
        }),
      });
      expect(crossWrite.status).toBe(403);

      // Account B creates its own habit (must survive Account A deletion)
      const saveB = await fetch(`${srv.baseUrl}/api/data/habits`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Habimora-Session': decodeURIComponent(tokenB!),
        },
        body: JSON.stringify({
          id: 'h_p4a_b1',
          userId: regBBody.user.uid,
          name: 'Evening Stretch',
          categoryId: 'fitness',
          icon: 'heart',
          habitType: 'check',
          targetValue: 1,
          frequencyType: 'daily',
          startDate: '2026-12-25',
          status: 'active',
          sortOrder: 0,
        }),
      });
      expect(saveB.status).toBe(200);

      // Logout clears cookie & invalidates loginTokenA
      const logoutRes = await fetch(`${srv.baseUrl}/api/auth/logout`, {
        method: 'POST',
        headers: {
          Cookie: `habimora_session=${loginTokenA}`,
          Origin: srv.baseUrl,
        },
      });
      expect(logoutRes.status).toBe(200);
      expect(logoutRes.headers.get('set-cookie')).toContain('Max-Age=0');

      const postLogoutSession = await fetch(`${srv.baseUrl}/api/auth/session`, {
        headers: { Cookie: `habimora_session=${loginTokenA}` },
      });
      expect(postLogoutSession.status).toBe(401);

      // Password reset rotates recovery key and revokes prior session (tokenA from registration)
      const resetRes = await fetch(`${srv.baseUrl}/api/auth/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: userA,
          recoveryKey: regABody.recoveryKey,
          newPassword: pass2,
        }),
      });
      expect(resetRes.status).toBe(200);
      const resetBody = (await resetRes.json()) as { ok: boolean; newRecoveryKey: string };
      expect(resetBody.ok).toBe(true);
      expect(resetBody.newRecoveryKey).not.toBe(regABody.recoveryKey);
      const postResetTokenA = extractCookieValue(resetRes.headers.get('set-cookie'), 'habimora_session');

      // Earlier registration session must now be revoked (401)
      const revokedRes = await fetch(`${srv.baseUrl}/api/auth/session`, {
        headers: { Cookie: `habimora_session=${tokenA}` },
      });
      expect(revokedRes.status).toBe(401);

      // Old password must fail; new password must succeed
      const oldPwdLogin = await fetch(`${srv.baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: userA, password: pass1 }),
      });
      expect(oldPwdLogin.status).toBe(401);

      const newPwdLogin = await fetch(`${srv.baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: userA, password: pass2 }),
      });
      expect(newPwdLogin.status).toBe(200);

      // Account A deletion isolates Account B completely
      const delARes = await fetch(`${srv.baseUrl}/api/data/account`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          Cookie: `habimora_session=${postResetTokenA}`,
          Origin: srv.baseUrl,
        },
        body: JSON.stringify({ phase: 'complete' }),
      });
      expect(delARes.status).toBe(200);
      expect(delARes.headers.get('set-cookie')).toContain('Max-Age=0');

      const verifyADeleted = await fetch(`${srv.baseUrl}/api/auth/session`, {
        headers: { Cookie: `habimora_session=${postResetTokenA}` },
      });
      expect(verifyADeleted.status).toBe(401);

      // Account B session and habit remain intact
      const verifyBAlive = await fetch(`${srv.baseUrl}/api/data/habits`, {
        headers: { 'X-Habimora-Session': decodeURIComponent(tokenB!) },
      });
      expect(verifyBAlive.status).toBe(200);
      const bHabits = (await verifyBAlive.json()) as { habits: Array<{ id: string }> };
      expect(bHabits.habits.some((h) => h.id === 'h_p4a_b1')).toBe(true);
    } finally {
      await srv.close();
    }
  });

  it('omits bearer token from JSON bodies when COOKIE_ONLY_AUTH=true while setting HttpOnly cookie', async () => {
    const prev = process.env.COOKIE_ONLY_AUTH;
    process.env.COOKIE_ONLY_AUTH = 'true';
    const { vi } = await import('vitest');
    vi.resetModules();
    const { app } = await import('../../../server');
    const srv = await startEphemeralServer(app);
    const suffix = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const username = `P4A_CO_${suffix}`;
    const password = 'CookieOnlyStrong!2026';
    try {
      const regRes = await fetch(`${srv.baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      expect(regRes.status).toBe(201);
      expect(regRes.headers.get('set-cookie')).toContain('HttpOnly');
      const regBody = (await regRes.json()) as { ok: boolean; user: { uid: string }; token?: string };
      expect(regBody.ok).toBe(true);
      expect(regBody.token).toBeUndefined();
      createdUids.push(regBody.user.uid);

      const loginRes = await fetch(`${srv.baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      expect(loginRes.status).toBe(200);
      expect(loginRes.headers.get('set-cookie')).toContain('HttpOnly');
      const loginBody = (await loginRes.json()) as { ok: boolean; token?: string };
      expect(loginBody.ok).toBe(true);
      expect(loginBody.token).toBeUndefined();
    } finally {
      await srv.close();
      if (prev === undefined) {
        delete process.env.COOKIE_ONLY_AUTH;
      } else {
        process.env.COOKIE_ONLY_AUTH = prev;
      }
      vi.resetModules();
    }
  });

  it('verifies rate limiter 429 limit enforcement and Redis outage fail-closed behavior', async () => {
    // 1) In-memory limiter rejects requests past maxRequests (HTTP 429 semantics)
    const memStore = createRateLimitStore(false, { env: {}, quiet: true });
    const first = await memStore.check('p4a:test:ip', 2, 60_000);
    const second = await memStore.check('p4a:test:ip', 2, 60_000);
    const third = await memStore.check('p4a:test:ip', 2, 60_000);
    expect(first.allowed).toBe(true);
    expect(second.allowed).toBe(true);
    expect(third.allowed).toBe(false);
    expect(third.retryAfterSec).toBeGreaterThan(0);

    // 2) Redis outage with RATE_LIMIT_FAIL_CLOSED=true fails closed (degraded + disallowed -> HTTP 503 semantics)
    const failingFetch: typeof fetch = async () => {
      throw new Error('ECONNREFUSED simulated Redis outage');
    };
    const redisStore = createRateLimitStore(true, {
      env: {
        UPSTASH_REDIS_REST_URL: 'https://test-preview.upstash.io',
        UPSTASH_REDIS_REST_TOKEN: 'simulated-non-secret-test-token',
        RATE_LIMIT_FAIL_CLOSED: 'true',
      },
      fetchImpl: failingFetch,
      quiet: true,
    });
    const outageRes = await redisStore.check('p4a:outage:ip', 10, 60_000);
    expect(outageRes.allowed).toBe(false);
    expect(outageRes.degraded).toBe(true);

    // 3) Distributed security store fails closed (unavailable: true -> HTTP 503 semantics) on Redis outage
    const secStore = createDistributedSecurityStore(true, {
      env: {
        UPSTASH_REDIS_REST_URL: 'https://test-preview.upstash.io',
        UPSTASH_REDIS_REST_TOKEN: 'simulated-non-secret-test-token',
        RATE_LIMIT_FAIL_CLOSED: 'true',
      },
      fetchImpl: failingFetch,
    });
    const lockOutage = await secStore.checkLockout('ip:203.0.113.10');
    expect(lockOutage.unavailable).toBe(true);
    const failOutage = await secStore.recordFailure('ip:203.0.113.10');
    expect(failOutage.unavailable).toBe(true);
  });

  it('returns HTTP 503 on POST /api/auth/reset-password when Redis recordFailure() is unavailable under fail-closed config', async () => {
    const serverSrc = readRoot('server.ts');
    // Every recordFailure() call site must handle .unavailable
    const recordFailureLines = serverSrc
      .split('\n')
      .map((line, i) => ({ line: line.trim(), num: i + 1 }))
      .filter((x) => x.line.includes('securityStore.recordFailure('));
    expect(recordFailureLines.length).toBeGreaterThanOrEqual(6);
    for (const entry of recordFailureLines) {
      expect(entry.line.startsWith('const ')).toBe(true);
    }

    // Confirm firestore.rules.test.ts is executable @firebase/rules-unit-testing targeting demo-habimora-test only
    const rulesTestSrc = readRoot('firestore.rules.test.ts');
    expect(rulesTestSrc).toContain("from '@firebase/rules-unit-testing'");
    expect(rulesTestSrc).toContain('initializeTestEnvironment');
    expect(rulesTestSrc).toContain('assertSucceeds');
    expect(rulesTestSrc).toContain('assertFails');
    expect(rulesTestSrc).toContain("const PROJECT_ID = 'demo-habimora-test';");
    expect(rulesTestSrc).not.toMatch(/initializeTestEnvironment[\s\S]*ageless-pointer-2skhn/);

    // Live HTTP test: allow rateLimit pipeline & checkLockout GET, fail only Redis EVAL (recordFailure)
    const prevEnv = {
      url: process.env.UPSTASH_REDIS_REST_URL,
      token: process.env.UPSTASH_REDIS_REST_TOKEN,
      failClosed: process.env.RATE_LIMIT_FAIL_CLOSED,
    };
    const origFetch = globalThis.fetch;
    process.env.UPSTASH_REDIS_REST_URL = 'https://test-preview.upstash.io';
    process.env.UPSTASH_REDIS_REST_TOKEN = 'simulated-non-secret-test-token';
    process.env.RATE_LIMIT_FAIL_CLOSED = 'true';

    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const target = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (target.startsWith('https://test-preview.upstash.io')) {
        const body = typeof init?.body === 'string' ? init.body : '';
        if (target.includes('/pipeline')) {
          return new Response(JSON.stringify([{ result: 1 }, { result: 60000 }]), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        // Fail Lua EVAL used by recordFailure(), allow checkLockout() GET/TTL to return null/unlocked
        if (body.includes('"EVAL"') || target.includes('/eval')) {
          throw new Error('ECONNREFUSED simulated Redis EVAL outage');
        }
        return new Response(JSON.stringify({ result: null }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return origFetch(input, init);
    }) as typeof fetch;

    const { vi } = await import('vitest');
    vi.resetModules();
    const { app } = await import('../../../server');
    const srv = await startEphemeralServer(app);
    try {
      const res = await origFetch(`${srv.baseUrl}/api/auth/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: 'nonexistent_p4a1_user',
          recoveryKey: 'AAAA-BBBB-CCCC-DDDD',
          newPassword: 'StrongNewPassword!2026',
        }),
      });
      expect(res.status).toBe(503);
      const body = (await res.json()) as { error?: string };
      expect(body.error).toContain('temporarily unavailable');
    } finally {
      await srv.close();
      globalThis.fetch = origFetch;
      if (prevEnv.url === undefined) delete process.env.UPSTASH_REDIS_REST_URL;
      else process.env.UPSTASH_REDIS_REST_URL = prevEnv.url;
      if (prevEnv.token === undefined) delete process.env.UPSTASH_REDIS_REST_TOKEN;
      else process.env.UPSTASH_REDIS_REST_TOKEN = prevEnv.token;
      if (prevEnv.failClosed === undefined) delete process.env.RATE_LIMIT_FAIL_CLOSED;
      else process.env.RATE_LIMIT_FAIL_CLOSED = prevEnv.failClosed;
      vi.resetModules();
    }
  });
});
