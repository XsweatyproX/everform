import { describe, expect, it } from 'vitest';
import {
  createRateLimitStore,
  getRateLimitConfigDiagnostics,
  RATE_LIMIT_POLICIES,
  runUpstashConnectionDiagnostic,
} from '../../../rateLimit';

describe('Upstash-ready rate limiter (mocked REST — zero live Redis calls)', () => {
  it('defines separate stricter limits for auth than general API routes', () => {
    expect(RATE_LIMIT_POLICIES.authIp.maxRequests).toBeLessThan(RATE_LIMIT_POLICIES.apiIp.maxRequests);
    expect(RATE_LIMIT_POLICIES.authAccount.maxRequests).toBeLessThan(RATE_LIMIT_POLICIES.apiUser.maxRequests);
    expect(RATE_LIMIT_POLICIES.authIp.id).not.toBe(RATE_LIMIT_POLICIES.apiIp.id);
  });

  it('reports clear config diagnostics without leaking secret values', () => {
    const devMissing = getRateLimitConfigDiagnostics(false, {});
    expect(devMissing.mode).toBe('memory_fallback');
    expect(devMissing.configured).toBe(false);
    expect(devMissing.issues.length).toBeGreaterThan(0);

    const prodVercelMissing = getRateLimitConfigDiagnostics(true, { VERCEL: '1' });
    expect(prodVercelMissing.mode).toBe('fail_closed');
    expect(prodVercelMissing.failClosed).toBe(true);

    const fakeToken = 'TEST_ONLY_TOKEN_VALUE_DO_NOT_LEAK';
    const insecureUrl = getRateLimitConfigDiagnostics(true, {
      VERCEL: '1',
      UPSTASH_REDIS_REST_URL: 'http://insecure.example.invalid',
      UPSTASH_REDIS_REST_TOKEN: fakeToken,
    });
    expect(insecureUrl.mode).toBe('fail_closed');
    expect(insecureUrl.issues.join(' ')).toContain('https://');
    expect(JSON.stringify(insecureUrl)).not.toContain(fakeToken);

    const ready = getRateLimitConfigDiagnostics(true, {
      VERCEL: '1',
      UPSTASH_REDIS_REST_URL: 'https://redis.example.invalid',
      UPSTASH_REDIS_REST_TOKEN: fakeToken,
    });
    expect(ready.mode).toBe('redis_rest');
    expect(ready.configured).toBe(true);
    expect(ready.issues).toEqual([]);
  });

  it('enforces distributed counters across independent instances via Upstash REST pipeline', async () => {
    const sharedCounters = new Map<string, number>();
    const mockFetch: typeof fetch = async (_url, init) => {
      const body = JSON.parse(String(init?.body ?? '[]')) as Array<[string, string]>;
      const key = body[0]?.[1] ?? '';
      const next = (sharedCounters.get(key) ?? 0) + 1;
      sharedCounters.set(key, next);
      return new Response(JSON.stringify([{ result: next }, { result: 1 }]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    const env = {
      UPSTASH_REDIS_REST_URL: 'https://redis.example.invalid',
      UPSTASH_REDIS_REST_TOKEN: 'mock_token',
    };
    const instanceA = createRateLimitStore(true, { env, fetchImpl: mockFetch, quiet: true });
    const instanceB = createRateLimitStore(true, { env, fetchImpl: mockFetch, quiet: true });

    expect((await instanceA.check('auth:ip:1.2.3.4', 2, 60_000)).allowed).toBe(true);
    expect((await instanceB.check('auth:ip:1.2.3.4', 2, 60_000)).allowed).toBe(true);
    const blocked = await instanceA.check('auth:ip:1.2.3.4', 2, 60_000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.backend).toBe('redis_rest');
    expect(blocked.retryAfterSec).toBeGreaterThanOrEqual(1);
    expect(blocked.degraded).toBeUndefined();

    // Separate bucket for general API must remain unaffected
    expect((await instanceB.check('api:ip:1.2.3.4', 2, 60_000)).allowed).toBe(true);
  });

  it('keeps rate limiting active via memory fallback when Redis fails outside fail-closed mode', async () => {
    const failingFetch: typeof fetch = async () => {
      throw new Error('Simulated Redis outage');
    };
    const store = createRateLimitStore(false, {
      env: {
        UPSTASH_REDIS_REST_URL: 'https://redis.example.invalid',
        UPSTASH_REDIS_REST_TOKEN: 'mock_token',
      },
      fetchImpl: failingFetch,
      quiet: true,
    });

    expect((await store.check('auth:ip:9.9.9.9', 1, 60_000)).allowed).toBe(true);
    const second = await store.check('auth:ip:9.9.9.9', 1, 60_000);
    expect(second.allowed).toBe(false);
    expect(second.backend).toBe('memory_fallback');
  });

  it('fails closed (degraded HTTP 503 signal) on Redis HTTP error or malformed response when fail-closed is enabled', async () => {
    const errorFetch: typeof fetch = async () => new Response('Unavailable', { status: 503 });
    const storeHttpErr = createRateLimitStore(true, {
      env: {
        VERCEL: '1',
        UPSTASH_REDIS_REST_URL: 'https://redis.example.invalid',
        UPSTASH_REDIS_REST_TOKEN: 'mock_token',
      },
      fetchImpl: errorFetch,
      quiet: true,
    });
    const res1 = await storeHttpErr.check('auth:ip:5.5.5.5', 5, 60_000);
    expect(res1.allowed).toBe(false);
    expect(res1.degraded).toBe(true);

    const malformedFetch: typeof fetch = async () =>
      new Response(JSON.stringify([{ error: 'ERR max daily request limit' }]), { status: 200 });
    const storeMalformed = createRateLimitStore(true, {
      env: {
        RATE_LIMIT_FAIL_CLOSED: 'true',
        UPSTASH_REDIS_REST_URL: 'https://redis.example.invalid',
        UPSTASH_REDIS_REST_TOKEN: 'mock_token',
      },
      fetchImpl: malformedFetch,
      quiet: true,
    });
    const res2 = await storeMalformed.check('api:ip:5.5.5.5', 5, 60_000);
    expect(res2.allowed).toBe(false);
    expect(res2.degraded).toBe(true);

    const missingCfgStore = createRateLimitStore(true, { env: { VERCEL: '1' }, quiet: true });
    const res3 = await missingCfgStore.check('api:ip:5.5.5.5', 5, 60_000);
    expect(res3.allowed).toBe(false);
    expect(res3.degraded).toBe(true);
  });

  it('diagnostic skips network when unconfigured or non-HTTPS', async () => {
    let calls = 0;
    const spyFetch: typeof fetch = async () => {
      calls++;
      throw new Error('Should not be called');
    };
    const missing = await runUpstashConnectionDiagnostic(true, {
      env: { VERCEL: '1' },
      fetchImpl: spyFetch,
    });
    expect(missing.temporary).toBe(true);
    expect(missing.configured).toBe(false);
    expect(missing.connected).toBe(false);
    expect(missing.rateLimitMode).toBe('fail_closed');
    expect(missing.failClosed).toBe(true);
    expect(missing.errorCode).toBe('not_configured');
    expect(calls).toBe(0);

    const insecure = await runUpstashConnectionDiagnostic(true, {
      env: {
        UPSTASH_REDIS_REST_URL: 'http://insecure.example.invalid',
        UPSTASH_REDIS_REST_TOKEN: 'TEST_TOKEN_DO_NOT_LEAK',
      },
      fetchImpl: spyFetch,
    });
    expect(insecure.configured).toBe(false);
    expect(insecure.errorCode).toBe('not_configured');
    expect(JSON.stringify(insecure)).not.toContain('TEST_TOKEN_DO_NOT_LEAK');
    expect(calls).toBe(0);
  });

  it('diagnostic sets short-TTL namespaced key, checks round-trip and TTL, cleans up, and hides values/secrets', async () => {
    const storeMap = new Map<string, { value: string; ttl: number }>();
    const recordedCmds: string[][] = [];
    const fakeToken = 'DIAG_SECRET_TOKEN_NEVER_EXPOSE';
    const fakeUrl = 'https://diag-redis.example.invalid';

    const mockFetch: typeof fetch = async (_url, init) => {
      const cmds = JSON.parse(String(init?.body ?? '[]')) as Array<Array<string | number>>;
      const out = cmds.map((c) => {
        recordedCmds.push(c.map(String));
        const op = String(c[0]);
        const key = String(c[1]);
        if (op === 'SET') {
          storeMap.set(key, { value: String(c[2]), ttl: Number(c[4]) });
          return { result: 'OK' };
        }
        if (op === 'GET') {
          return { result: storeMap.get(key)?.value ?? null };
        }
        if (op === 'TTL') {
          return { result: storeMap.get(key)?.ttl ?? -2 };
        }
        if (op === 'DEL') {
          const deleted = storeMap.delete(key) ? 1 : 0;
          return { result: deleted };
        }
        return { error: 'unsupported' };
      });
      return new Response(JSON.stringify(out), { status: 200 });
    };

    const res = await runUpstashConnectionDiagnostic(true, {
      env: {
        VERCEL: '1',
        RATE_LIMIT_FAIL_CLOSED: 'true',
        UPSTASH_REDIS_REST_URL: fakeUrl,
        UPSTASH_REDIS_REST_TOKEN: fakeToken,
      },
      fetchImpl: mockFetch,
    });

    expect(res.configured).toBe(true);
    expect(res.connected).toBe(true);
    expect(res.rateLimitMode).toBe('redis_rest');
    expect(res.failClosed).toBe(true);
    expect(res.roundTripMatched).toBe(true);
    expect(res.ttlVerified).toBe(true);
    expect(res.cleanedUp).toBe(true);
    expect(res.errorCode).toBeNull();
    expect(storeMap.size).toBe(0);

    const setCmd = recordedCmds.find((c) => c[0] === 'SET');
    expect(setCmd?.[1]).toMatch(/^hbm:diag:upstash:[0-9a-f]{24}$/);
    expect(setCmd?.[3]).toBe('EX');
    expect(Number(setCmd?.[4])).toBe(15);

    const serialized = JSON.stringify(res);
    expect(serialized).not.toContain(fakeToken);
    expect(serialized).not.toContain(fakeUrl);
    expect(serialized).not.toContain('hbm:diag:upstash:');
    expect(serialized).not.toContain(setCmd?.[2] ?? 'never');
  });

  it('diagnostic returns safe error codes without leaking secrets on HTTP or network failures', async () => {
    const fakeToken = 'FAIL_SECRET_TOKEN_NEVER_EXPOSE';
    const httpErrRes = await runUpstashConnectionDiagnostic(true, {
      env: {
        UPSTASH_REDIS_REST_URL: 'https://diag-redis.example.invalid',
        UPSTASH_REDIS_REST_TOKEN: fakeToken,
      },
      fetchImpl: async () => new Response('Internal Redis details', { status: 500 }),
    });
    expect(httpErrRes.connected).toBe(false);
    expect(httpErrRes.errorCode).toBe('http_error');
    expect(httpErrRes.cleanedUp).toBe(false);
    expect(JSON.stringify(httpErrRes)).not.toContain(fakeToken);
    expect(JSON.stringify(httpErrRes)).not.toContain('Internal Redis details');

    const netErrRes = await runUpstashConnectionDiagnostic(true, {
      env: {
        UPSTASH_REDIS_REST_URL: 'https://diag-redis.example.invalid',
        UPSTASH_REDIS_REST_TOKEN: fakeToken,
      },
      fetchImpl: async () => {
        throw new Error('ECONNREFUSED secret host');
      },
    });
    expect(netErrRes.connected).toBe(false);
    expect(netErrRes.errorCode).toBe('network_error');
    expect(JSON.stringify(netErrRes)).not.toContain('ECONNREFUSED');
  });

  it('never falls back to memory when RATE_LIMIT_FAIL_CLOSED=true across timeout, EXPIRE error, invalid count, or partial env', async () => {
    const baseEnv = {
      RATE_LIMIT_FAIL_CLOSED: 'true',
      UPSTASH_REDIS_REST_URL: 'https://redis.example.invalid',
      UPSTASH_REDIS_REST_TOKEN: 'mock_token',
    };

    const timeoutStore = createRateLimitStore(true, {
      env: baseEnv,
      fetchImpl: async () => {
        const err = new Error('Timed out');
        err.name = 'TimeoutError';
        throw err;
      },
      quiet: true,
    });
    const tRes = await timeoutStore.check('auth:ip:1.1.1.1', 100, 60_000);
    expect(tRes.allowed).toBe(false);
    expect(tRes.degraded).toBe(true);
    expect(tRes.backend).toBe('redis_rest');

    const expireErrStore = createRateLimitStore(true, {
      env: baseEnv,
      fetchImpl: async () =>
        new Response(JSON.stringify([{ result: 1 }, { error: 'ERR expire failed' }]), { status: 200 }),
      quiet: true,
    });
    const eRes = await expireErrStore.check('auth:ip:1.1.1.1', 100, 60_000);
    expect(eRes.allowed).toBe(false);
    expect(eRes.degraded).toBe(true);

    const zeroCountStore = createRateLimitStore(true, {
      env: baseEnv,
      fetchImpl: async () =>
        new Response(JSON.stringify([{ result: 0 }, { result: 1 }]), { status: 200 }),
      quiet: true,
    });
    const zRes = await zeroCountStore.check('auth:ip:1.1.1.1', 100, 60_000);
    expect(zRes.allowed).toBe(false);
    expect(zRes.degraded).toBe(true);

    const partialEnvStore = createRateLimitStore(true, {
      env: {
        RATE_LIMIT_FAIL_CLOSED: 'true',
        UPSTASH_REDIS_REST_URL: 'https://redis.example.invalid',
      },
      quiet: true,
    });
    const pRes = await partialEnvStore.check('api:ip:1.1.1.1', 100, 60_000);
    expect(pRes.allowed).toBe(false);
    expect(pRes.degraded).toBe(true);
  });

  it('rejects private, loopback, metadata, credentialed, or query-bearing Upstash URLs and hashes Redis keys', async () => {
    const badUrls = [
      'https://127.0.0.1',
      'https://localhost',
      'https://169.254.169.254/latest/meta-data/',
      'https://10.0.0.5',
      'https://192.168.1.10',
      'https://172.16.0.1',
      'https://user:pass@redis.example.invalid',
      'https://redis.example.invalid?foo=bar',
      'https://redis.example.invalid#frag',
      'not-a-url',
    ];
    for (const bad of badUrls) {
      const diag = getRateLimitConfigDiagnostics(true, {
        UPSTASH_REDIS_REST_URL: bad,
        UPSTASH_REDIS_REST_TOKEN: 'mock_token',
      });
      expect(diag.configured, `expected rejected URL: ${bad}`).toBe(false);
      expect(diag.issues.length).toBeGreaterThan(0);
    }

    const seenKeys: string[] = [];
    const store = createRateLimitStore(true, {
      env: {
        RATE_LIMIT_FAIL_CLOSED: 'true',
        UPSTASH_REDIS_REST_URL: 'https://redis.example.invalid',
        UPSTASH_REDIS_REST_TOKEN: 'mock_token',
      },
      fetchImpl: async (_url, init) => {
        const body = JSON.parse(String(init?.body ?? '[]')) as Array<[string, string]>;
        seenKeys.push(body[0]?.[1] ?? '');
        return new Response(JSON.stringify([{ result: 1 }, { result: 1 }]), { status: 200 });
      },
      quiet: true,
    });

    const rawInput = 'auth:ip:203.0.113.42\r\nFLUSHALL:*';
    await store.check(rawInput, 10, 60_000);
    expect(seenKeys[0]).toMatch(/^hbm:rl:[0-9a-f]{32}:\d+$/);
    expect(seenKeys[0]).not.toContain('203.0.113.42');
    expect(seenKeys[0]).not.toContain('FLUSHALL');
    expect(seenKeys[0]).not.toContain('\n');
  });
});
