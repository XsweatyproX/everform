import fs from 'fs';
import path from 'path';
import http from 'http';
import crypto from 'crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { executeGoogleIdentityDeletion } from '../accountDeletion';
import {
  authStorage,
  hashPassword,
  hashRecoveryKey,
  hashSessionToken,
} from '../../../serverAuth';

const ROOT = process.cwd();

function readRootFile(rel: string): string {
  return fs.readFileSync(path.resolve(ROOT, rel), 'utf-8');
}

describe('Phase 2 Security Hardening Regressions', () => {
  const createdUids: string[] = [];

  afterAll(async () => {
    for (const uid of createdUids) {
      await authStorage.deleteUserData(uid, null);
      authStorage.clearDeletionStateForTests(uid);
    }
  });

  // ---- Task 1 (F-04): Public internal documents removed & build guard present ----
  it('removes Paste_December_* internal prompt files and enforces a Vite build guard', () => {
    const aistudioDir = path.resolve(ROOT, 'public/assets/aistudio');
    if (fs.existsSync(aistudioDir)) {
      const entries = fs.readdirSync(aistudioDir);
      const forbidden = entries.filter((f) => /^(Paste_|\..*)|(\.(md|sql|env|txt|prompt))$/i.test(f));
      expect(forbidden).toEqual([]);
    }
    const viteConfig = readRootFile('vite.config.ts');
    expect(viteConfig).toContain('Paste_');
    expect(viteConfig).toContain('closeBundle');
  });

  // ---- Task 2 (F-06): Static security headers in vercel.json ----
  it('configures production security headers on non-API static routes in vercel.json', () => {
    const vercel = JSON.parse(readRootFile('vercel.json')) as {
      headers?: Array<{ source: string; headers: Array<{ key: string; value: string }> }>;
    };
    const rule = (vercel.headers || []).find((h) => h.source === '/((?!api/).*)');
    expect(rule).toBeDefined();

    const map = new Map((rule!.headers || []).map((h) => [h.key.toLowerCase(), h.value]));
    expect(map.get('strict-transport-security')).toContain('max-age=31536000');
    expect(map.get('x-content-type-options')).toBe('nosniff');
    expect(map.get('x-frame-options')).toBe('SAMEORIGIN');
    expect(map.get('referrer-policy')).toBe('strict-origin-when-cross-origin');
    expect(map.get('permissions-policy')).toContain('microphone=()');

    const csp = map.get('content-security-policy') || '';
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("frame-ancestors 'self'");
    expect(csp).toContain('https://identitytoolkit.googleapis.com');
    const scriptDirective = csp.split(';').map((d) => d.trim()).find((d) => d.startsWith('script-src')) || '';
    expect(scriptDirective).not.toContain("'unsafe-inline'");
    expect(scriptDirective).not.toContain("'unsafe-eval'");
  });

  // ---- Task 4 (F-05): Google account deletion lifecycle ----
  it('deletes Google auth identity directly when deleteUser succeeds', async () => {
    const mockUser = { uid: 'google_u1' };
    let deleteCalls = 0;
    const outcome = await executeGoogleIdentityDeletion(mockUser, {
      deleteUser: async () => {
        deleteCalls += 1;
      },
    });
    expect(outcome.status).toBe('deleted');
    expect(outcome.reauthenticated).toBe(false);
    expect(deleteCalls).toBe(1);
  });

  it('re-authenticates and retries once on auth/requires-recent-login', async () => {
    const mockUser = { uid: 'google_u2' };
    let deleteCalls = 0;
    let reauthCalls = 0;
    const outcome = await executeGoogleIdentityDeletion(mockUser, {
      deleteUser: async () => {
        deleteCalls += 1;
        if (deleteCalls === 1) {
          throw { code: 'auth/requires-recent-login' };
        }
      },
      reauthenticate: async () => {
        reauthCalls += 1;
      },
    });
    expect(outcome.status).toBe('deleted');
    expect(outcome.reauthenticated).toBe(true);
    expect(deleteCalls).toBe(2);
    expect(reauthCalls).toBe(1);
  });

  it('never reports completion when re-authentication is cancelled or fails', async () => {
    const mockUser = { uid: 'google_u3' };
    const cancelled = await executeGoogleIdentityDeletion(mockUser, {
      deleteUser: async () => {
        throw { code: 'auth/requires-recent-login' };
      },
      reauthenticate: async () => {
        throw { code: 'auth/popup-closed-by-user' };
      },
    });
    expect(cancelled.status).toBe('cancelled');

    const reauthFailed = await executeGoogleIdentityDeletion(mockUser, {
      deleteUser: async () => {
        throw { code: 'auth/requires-recent-login' };
      },
      reauthenticate: async () => {
        throw { code: 'auth/network-request-failed' };
      },
    });
    expect(reauthFailed.status).toBe('reauth_failed');

    const missingReauth = await executeGoogleIdentityDeletion(mockUser, {
      deleteUser: async () => {
        throw { code: 'auth/requires-recent-login' };
      },
    });
    expect(missingReauth.status).toBe('requires_recent_login');

    const retryFailed = await executeGoogleIdentityDeletion(mockUser, {
      deleteUser: async () => {
        throw { code: 'auth/requires-recent-login' };
      },
      reauthenticate: async () => {},
    });
    expect(retryFailed.status).toBe('failed');
  });

  // ---- Task 6 (F-08/F-10): SHA-256 hashed authSessions & session revocation ----
  it('stores SHA-256 session token hashes in Firestore with no raw token persisted', async () => {
    const storedDocs = new Map<string, Record<string, unknown>>();
    const mockDb = {
      collection: (name: string) => ({
        doc: (id: string) => ({
          set: async (data: Record<string, unknown>) => {
            storedDocs.set(`${name}/${id}`, data);
          },
          get: async () => {
            const found = storedDocs.get(`${name}/${id}`);
            return { exists: Boolean(found), data: () => found };
          },
          delete: async () => {
            storedDocs.delete(`${name}/${id}`);
          },
        }),
        where: (_field: string, _op: string, val: string) => ({
          get: async () => {
            const docs = [...storedDocs.entries()]
              .filter(([k, v]) => k.startsWith(`${name}/`) && v.uid === val)
              .map(([k, v]) => ({
                id: k.slice(name.length + 1),
                data: () => v,
                ref: { delete: async () => { storedDocs.delete(k); } },
              }));
            return { docs };
          },
        }),
      }),
    } as unknown as Parameters<typeof authStorage.createSession>[4];

    const uid = `usr_hash_${Date.now().toString(36)}`;
    createdUids.push(uid);

    const s1 = await authStorage.createSession(uid, 'hash_user', '127.0.0.1', 'vitest', mockDb);
    const s2 = await authStorage.createSession(uid, 'hash_user', '127.0.0.1', 'vitest', mockDb);

    const h1 = hashSessionToken(s1.token);
    expect(h1).toMatch(/^[0-9a-f]{64}$/);
    expect(h1).not.toBe(s1.token);
    expect(h1).toBe(crypto.createHash('sha256').update(s1.token).digest('hex'));

    // Raw token must never be used as Firestore doc ID or stored in doc body
    expect(storedDocs.has(`authSessions/${s1.token}`)).toBe(false);
    const doc1 = storedDocs.get(`authSessions/${h1}`);
    expect(doc1).toBeDefined();
    expect(doc1!.token).toBeUndefined();
    expect(doc1!.tokenHash).toBe(h1);

    // Lookup by raw token succeeds via hash
    expect(await authStorage.getSession(s1.token, mockDb)).not.toBeNull();

    // revokeAllSessionsForUser with exceptToken preserves only current session
    const revokedPartial = await authStorage.revokeAllSessionsForUser(uid, mockDb, s2.token);
    expect(revokedPartial).toBeGreaterThanOrEqual(1);
    expect(await authStorage.getSession(s1.token, mockDb)).toBeNull();
    expect(await authStorage.getSession(s2.token, mockDb)).not.toBeNull();

    // Full revocation removes remaining session
    const revokedAll = await authStorage.revokeAllSessionsForUser(uid, mockDb);
    expect(revokedAll).toBeGreaterThanOrEqual(1);
    expect(await authStorage.getSession(s2.token, mockDb)).toBeNull();
  });

  // ---- Task 7 (F-07): Firestore subscription rules restricted to free release ----
  it('restricts Firestore client-writable subscription state strictly to free release', () => {
    const rules = readRootFile('firestore.rules');
    const subIdx = rules.indexOf('function isValidSubscription(');
    expect(subIdx).toBeGreaterThan(-1);
    const block = rules.slice(subIdx, rules.indexOf('}', subIdx) + 1);
    expect(block).toContain("data.planId == 'free'");
    expect(block).toContain("data.status == 'active'");
    expect(block).toContain('data.priceAmount == 0');
    expect(block).toContain("data.provider == 'free_release'");
    expect(block).toContain('data.cancelAtPeriodEnd == false');
    expect(block).not.toContain('pro_monthly');
    expect(block).not.toContain('pro_yearly');
    expect(block).not.toContain('web_sandbox');
  });

  // ---- Tasks 3, 5, 8: Server route hardening & PII sanitization ----
  it('enforces admin setup prod lockdown, rate limits, emailVerified preservation, and PII log hygiene', () => {
    const serverSrc = readRootFile('server.ts');
    expect(serverSrc).toContain("source: 'disabled_in_prod'");
    expect(serverSrc).toContain('Admin setup is disabled in production.');
    expect(serverSrc).toContain('password.length < 12 || password.length > 128');
    expect(serverSrc).not.toContain('EVERFORM_ADMIN_EMAIL');
    expect(serverSrc).toContain("console.error('Registration error:', err instanceof Error ? err.name : 'unknown');");
    expect(serverSrc).toContain('req.authUser = { uid: user.uid, emailVerified: Boolean(user.emailVerified) };');
    expect(serverSrc).not.toContain('req.authUser = { uid: user.uid, emailVerified: true };');
    expect(serverSrc).toContain("app.use('/api/data', apiIpRateLimit);");
    expect(serverSrc).toContain("app.get('/api/auth/session', apiIpRateLimit");
    expect(serverSrc).toContain("app.post('/api/auth/logout', apiIpRateLimit");
    expect(serverSrc).toContain("app.get('/api/health', apiIpRateLimit");
    expect(serverSrc).toContain("app.get('/api/subscriptions/plans', apiIpRateLimit");
    expect(serverSrc).toContain("app.get('/api/subscriptions/entitlement', apiIpRateLimit");
    expect(serverSrc).toContain("app.post('/api/subscriptions/checkout', apiIpRateLimit");
    expect(serverSrc).toContain("app.get('/api/admin/diagnostics/upstash'");

    const firebaseSrc = readRootFile('src/services/firebase.ts');
    expect(firebaseSrc).toContain('env?.PROD');
    expect(firebaseSrc).toContain('JSON.stringify({ error: errInfo.error, operationType, path })');
  });

  // ---- Task 5 live HTTP regression: malformed, oversized, cross-account, and bad DELETE IDs ----
  it('rejects malformed, oversized, cross-account, prototype-pollution, and invalid DELETE payloads on /api/data/*', async () => {
    const { app } = await import('../../../server');
    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    if (!addr || typeof addr === 'string') {
      server.close();
      throw new Error('Could not bind ephemeral test server port');
    }
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    const suffix = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const pwdHash = await hashPassword('StrongPass!2026');
    const recHash = hashRecoveryKey('AAAA-BBBB-CCCC-DDDD');
    const reg = await authStorage.registerUser(`SecTest_${suffix}`, pwdHash, recHash, null);
    createdUids.push(reg.uid);
    const session = await authStorage.createSession(reg.uid, reg.account.username, '127.0.0.1', 'vitest', null);

    const headers = {
      'Content-Type': 'application/json',
      'X-Habimora-Session': session.token,
    };

    try {
      // Cross-account userId mismatch -> 403
      const crossRes = await fetch(`${baseUrl}/api/data/habits`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ id: 'h_cross_1', userId: 'other_user_uid', name: 'Evil Habit' }),
      });
      expect(crossRes.status).toBe(403);

      // Unexpected field injection -> 400
      const extraFieldRes = await fetch(`${baseUrl}/api/data/habits`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ id: 'h_bad_1', name: 'Test', isAdmin: true }),
      });
      expect(extraFieldRes.status).toBe(400);

      // Prototype-pollution key -> 400
      const protoRes = await fetch(`${baseUrl}/api/data/profile`, {
        method: 'POST',
        headers,
        body: '{"displayName":"Safe","__proto__":{"polluted":true}}',
      });
      expect(protoRes.status).toBe(400);

      // Oversized string field -> 400
      const oversizedRes = await fetch(`${baseUrl}/api/data/habits`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ id: 'h_big_1', name: 'x'.repeat(1000) }),
      });
      expect(oversizedRes.status).toBe(400);

      // Invalid DELETE :id with traversal/special chars -> 400
      const badDeleteRes = await fetch(`${baseUrl}/api/data/habits/${encodeURIComponent('bad..id!')}`, {
        method: 'DELETE',
        headers,
      });
      expect(badDeleteRes.status).toBe(400);

      // Valid habit save & delete still works -> 200
      const okSave = await fetch(`${baseUrl}/api/data/habits`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          id: 'h_valid_1',
          userId: reg.uid,
          name: 'Read 20 pages',
          categoryId: 'reading',
          icon: 'book-open',
          habitType: 'quantity',
          targetValue: 20,
          frequencyType: 'daily',
          startDate: '2026-12-25',
          status: 'active',
          sortOrder: 0,
        }),
      });
      expect(okSave.status).toBe(200);

      const okDel = await fetch(`${baseUrl}/api/data/habits/h_valid_1`, {
        method: 'DELETE',
        headers,
      });
      expect(okDel.status).toBe(200);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
