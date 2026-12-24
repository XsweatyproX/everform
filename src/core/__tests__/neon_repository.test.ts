import { describe, expect, it } from 'vitest';
import type { Firestore } from 'firebase-admin/firestore';
import {
  buildSecureSessionCookieHeader,
  hashSessionToken,
  isNeonAuthEnabled,
  NeonHabimoraRepository,
  type SqlClient,
  type SqlPool,
  type SqlQueryResult,
} from '../../../neonRepository';
import { authStorage, hashPassword, hashRecoveryKey, verifyPassword } from '../../../serverAuth';

interface MockDbState {
  auth_accounts: Map<string, Record<string, unknown>>;
  usernames: Map<string, Record<string, unknown>>;
  auth_sessions: Map<string, Record<string, unknown>>;
  user_data: Map<string, Record<string, unknown>>;
  user_reviews: Map<string, Record<string, unknown>>;
  account_deletions: Map<string, Record<string, unknown>>;
  admin_credentials: Map<number, Record<string, unknown>>;
  admin_sessions: Map<string, Record<string, unknown>>;
  admin_audit_logs: Map<string, Record<string, unknown>>;
}

function cloneState(s: MockDbState): MockDbState {
  return {
    auth_accounts: new Map(Array.from(s.auth_accounts.entries()).map(([k, v]) => [k, { ...v }])),
    usernames: new Map(Array.from(s.usernames.entries()).map(([k, v]) => [k, { ...v }])),
    auth_sessions: new Map(Array.from(s.auth_sessions.entries()).map(([k, v]) => [k, { ...v }])),
    user_data: new Map(Array.from(s.user_data.entries()).map(([k, v]) => [k, { ...v }])),
    user_reviews: new Map(Array.from(s.user_reviews.entries()).map(([k, v]) => [k, { ...v }])),
    account_deletions: new Map(Array.from(s.account_deletions.entries()).map(([k, v]) => [k, { ...v }])),
    admin_credentials: new Map(Array.from(s.admin_credentials.entries()).map(([k, v]) => [k, { ...v }])),
    admin_sessions: new Map(Array.from(s.admin_sessions.entries()).map(([k, v]) => [k, { ...v }])),
    admin_audit_logs: new Map(Array.from(s.admin_audit_logs.entries()).map(([k, v]) => [k, { ...v }])),
  };
}

function createUniqueError(constraint: string): Error & { code: string; constraint: string } {
  const err = new Error(`duplicate key value violates unique constraint "${constraint}"`) as Error & {
    code: string;
    constraint: string;
  };
  err.code = '23505';
  err.constraint = constraint;
  return err;
}

/**
 * Isolated transactional mock Postgres pool matching Migration 0001 constraints.
 * Captures every executed SQL query so tests can verify strict parameterization.
 */
function createMockNeonPool(options: { failOnDeleteUserData?: boolean } = {}) {
  let committed: MockDbState = {
    auth_accounts: new Map(),
    usernames: new Map(),
    auth_sessions: new Map(),
    user_data: new Map(),
    user_reviews: new Map(),
    account_deletions: new Map(),
    admin_credentials: new Map(),
    admin_sessions: new Map(),
    admin_audit_logs: new Map(),
  };

  const recordedQueries: Array<{ text: string; params: readonly unknown[] }> = [];
  let txChain = Promise.resolve();

  const exec = (state: MockDbState, rawText: string, params: readonly unknown[] = []): SqlQueryResult<Record<string, unknown>> => {
    const sql = rawText.replace(/\s+/g, ' ').trim();
    recordedQueries.push({ text: sql, params });
    const nowIso = new Date().toISOString();

    if (/^SELECT 1 AS exists_flag FROM public\.usernames WHERE normalized_username = \$1/i.test(sql)) {
      return state.usernames.has(String(params[0]))
        ? { rows: [{ exists_flag: 1 }], rowCount: 1 }
        : { rows: [], rowCount: 0 };
    }

    if (/^SELECT state FROM public\.account_deletions WHERE uid = \$1/i.test(sql)) {
      const rec = state.account_deletions.get(String(params[0]));
      return rec ? { rows: [{ state: rec.state }], rowCount: 1 } : { rows: [], rowCount: 0 };
    }

    if (/^SELECT \* FROM public\.account_deletions WHERE uid = \$1/i.test(sql)) {
      const rec = state.account_deletions.get(String(params[0]));
      return rec ? { rows: [rec], rowCount: 1 } : { rows: [], rowCount: 0 };
    }

    if (/^SELECT status FROM public\.auth_accounts WHERE uid = \$1/i.test(sql)) {
      const acc = state.auth_accounts.get(String(params[0]));
      return acc ? { rows: [{ status: acc.status }], rowCount: 1 } : { rows: [], rowCount: 0 };
    }

    if (/^INSERT INTO public\.auth_accounts/i.test(sql)) {
      const [uid, username, normalized_username, password_hash, recovery_key_hash, origin_provider] = params;
      if (state.auth_accounts.has(String(uid))) throw createUniqueError('auth_accounts_pkey');
      for (const acc of state.auth_accounts.values()) {
        if (acc.normalized_username === normalized_username) {
          throw createUniqueError('auth_accounts_normalized_username_key');
        }
      }
      const row = {
        uid,
        username,
        normalized_username,
        password_hash,
        recovery_key_hash,
        origin_provider,
        status: 'active',
        deletion_requested_at: null,
        created_at: nowIso,
        updated_at: nowIso,
      };
      state.auth_accounts.set(String(uid), row);
      return { rows: [row], rowCount: 1 };
    }

    if (/^INSERT INTO public\.usernames/i.test(sql)) {
      const [normalized_username, uid, username] = params;
      if (state.usernames.has(String(normalized_username))) {
        throw createUniqueError('usernames_pkey');
      }
      const row = { normalized_username, uid, username, created_at: nowIso };
      state.usernames.set(String(normalized_username), row);
      return { rows: [row], rowCount: 1 };
    }

    if (/^SELECT a\.uid, a\.username.*FROM public\.usernames u JOIN public\.auth_accounts a/i.test(sql)) {
      const u = state.usernames.get(String(params[0]));
      if (!u) return { rows: [], rowCount: 0 };
      const a = state.auth_accounts.get(String(u.uid));
      if (!a || a.normalized_username !== u.normalized_username) return { rows: [], rowCount: 0 };
      return { rows: [a], rowCount: 1 };
    }

    if (/^SELECT uid, username, normalized_username, password_hash, recovery_key_hash.*FROM public\.auth_accounts WHERE uid = \$1/i.test(sql)) {
      const a = state.auth_accounts.get(String(params[0]));
      return a ? { rows: [a], rowCount: 1 } : { rows: [], rowCount: 0 };
    }

    if (/^SELECT uid, username, recovery_key_hash, status FROM public\.auth_accounts WHERE normalized_username = \$1/i.test(sql)) {
      const target = String(params[0]);
      for (const a of state.auth_accounts.values()) {
        if (a.normalized_username === target) return { rows: [a], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    }

    if (/^UPDATE public\.auth_accounts SET username = \$2, normalized_username = \$3/i.test(sql)) {
      const [uid, username, newNorm] = params;
      const acc = state.auth_accounts.get(String(uid));
      if (!acc) return { rows: [], rowCount: 0 };
      for (const other of state.auth_accounts.values()) {
        if (other.uid !== uid && other.normalized_username === newNorm) {
          throw createUniqueError('auth_accounts_normalized_username_key');
        }
      }
      const oldNorm = String(acc.normalized_username);
      acc.username = username;
      acc.normalized_username = newNorm;
      acc.updated_at = nowIso;
      // Simulate composite FK ON UPDATE CASCADE
      const uRow = state.usernames.get(oldNorm);
      if (uRow) {
        state.usernames.delete(oldNorm);
        uRow.normalized_username = newNorm;
        state.usernames.set(String(newNorm), uRow);
      }
      return { rows: [{ uid }], rowCount: 1 };
    }

    if (/^UPDATE public\.usernames SET username = \$2/i.test(sql)) {
      const [, username, norm] = params;
      const uRow = state.usernames.get(String(norm));
      if (uRow) uRow.username = username;
      return { rows: [], rowCount: uRow ? 1 : 0 };
    }

    if (/^UPDATE public\.auth_accounts SET password_hash = \$2, recovery_key_hash = \$3/i.test(sql)) {
      const [uid, password_hash, recovery_key_hash] = params;
      const acc = state.auth_accounts.get(String(uid));
      if (!acc) return { rows: [], rowCount: 0 };
      acc.password_hash = password_hash;
      acc.recovery_key_hash = recovery_key_hash;
      acc.updated_at = nowIso;
      return { rows: [], rowCount: 1 };
    }

    if (/^UPDATE public\.auth_accounts SET password_hash = \$2, updated_at/i.test(sql)) {
      const [uid, password_hash] = params;
      const acc = state.auth_accounts.get(String(uid));
      if (!acc) return { rows: [], rowCount: 0 };
      acc.password_hash = password_hash;
      acc.updated_at = nowIso;
      return { rows: [], rowCount: 1 };
    }

    if (/^UPDATE public\.auth_accounts SET status = 'pending_deletion'/i.test(sql)) {
      const acc = state.auth_accounts.get(String(params[0]));
      if (acc) {
        acc.status = 'pending_deletion';
        acc.deletion_requested_at = acc.deletion_requested_at ?? nowIso;
        acc.updated_at = nowIso;
      }
      return { rows: [], rowCount: acc ? 1 : 0 };
    }

    if (/^INSERT INTO public\.auth_sessions/i.test(sql)) {
      const [token_hash, uid, username, created_at, expires_at, ip, user_agent] = params;
      const row = { token_hash, uid, username, created_at, expires_at, revoked_at: null, ip, user_agent };
      state.auth_sessions.set(String(token_hash), row);
      return { rows: [row], rowCount: 1 };
    }

    if (/^SELECT s\.token_hash.*FROM public\.auth_sessions s/i.test(sql)) {
      const sess = state.auth_sessions.get(String(params[0]));
      if (!sess) return { rows: [], rowCount: 0 };
      const acc = state.auth_accounts.get(String(sess.uid));
      const del = state.account_deletions.get(String(sess.uid));
      return {
        rows: [
          {
            ...sess,
            account_status: acc?.status ?? null,
            deletion_state: del?.state ?? null,
          },
        ],
        rowCount: 1,
      };
    }

    if (/^UPDATE public\.auth_sessions SET revoked_at = NOW\(\) WHERE token_hash = \$1/i.test(sql)) {
      const sess = state.auth_sessions.get(String(params[0]));
      if (sess && !sess.revoked_at) {
        sess.revoked_at = nowIso;
        return { rows: [], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    }

    if (/^UPDATE public\.auth_sessions SET revoked_at = NOW\(\) WHERE uid = \$1/i.test(sql)) {
      let count = 0;
      for (const sess of state.auth_sessions.values()) {
        if (sess.uid === params[0] && !sess.revoked_at) {
          sess.revoked_at = nowIso;
          count += 1;
        }
      }
      return { rows: [], rowCount: count };
    }

    if (/^INSERT INTO public\.user_data/i.test(sql)) {
      const [uid, data_key, payloadJson] = params;
      const key = `${String(uid)}::${String(data_key)}`;
      state.user_data.set(key, { uid, data_key, payload: JSON.parse(String(payloadJson)), updated_at: nowIso });
      return { rows: [], rowCount: 1 };
    }

    if (/^SELECT data_key, payload FROM public\.user_data WHERE uid = \$1/i.test(sql)) {
      const rows = Array.from(state.user_data.values()).filter((r) => r.uid === params[0]);
      return { rows, rowCount: rows.length };
    }

    if (/^DELETE FROM public\.user_data WHERE uid = \$1 AND data_key = \$2/i.test(sql)) {
      const ok = state.user_data.delete(`${String(params[0])}::${String(params[1])}`);
      return { rows: [], rowCount: ok ? 1 : 0 };
    }

    if (/^DELETE FROM public\.user_data WHERE uid = \$1$/i.test(sql)) {
      if (options.failOnDeleteUserData) {
        throw new Error('simulated neon write failure');
      }
      let n = 0;
      for (const [k, v] of state.user_data.entries()) {
        if (v.uid === params[0]) {
          state.user_data.delete(k);
          n += 1;
        }
      }
      return { rows: [], rowCount: n };
    }

    if (/^INSERT INTO public\.user_reviews/i.test(sql)) {
      const [id, uid, rating, category, comment, display_label, auth_provider] = params;
      const row = { id, uid, rating, category, comment, display_label, auth_provider, created_at: nowIso };
      state.user_reviews.set(String(id), row);
      return { rows: [{ created_at: nowIso }], rowCount: 1 };
    }

    if (/^SELECT id, uid, rating.*FROM public\.user_reviews/i.test(sql)) {
      const rows = Array.from(state.user_reviews.values());
      return { rows, rowCount: rows.length };
    }

    if (/^DELETE FROM public\.user_reviews WHERE uid = \$1/i.test(sql)) {
      let n = 0;
      for (const [k, v] of state.user_reviews.entries()) {
        if (v.uid === params[0]) {
          state.user_reviews.delete(k);
          n += 1;
        }
      }
      return { rows: [], rowCount: n };
    }

    if (/^DELETE FROM public\.auth_sessions WHERE uid = \$1/i.test(sql)) {
      let n = 0;
      for (const [k, v] of state.auth_sessions.entries()) {
        if (v.uid === params[0]) {
          state.auth_sessions.delete(k);
          n += 1;
        }
      }
      return { rows: [], rowCount: n };
    }

    if (/^DELETE FROM public\.usernames WHERE uid = \$1/i.test(sql)) {
      let n = 0;
      for (const [k, v] of state.usernames.entries()) {
        if (v.uid === params[0]) {
          state.usernames.delete(k);
          n += 1;
        }
      }
      return { rows: [], rowCount: n };
    }

    if (/^DELETE FROM public\.auth_accounts WHERE uid = \$1/i.test(sql)) {
      const ok = state.auth_accounts.delete(String(params[0]));
      return { rows: [], rowCount: ok ? 1 : 0 };
    }

    if (/^INSERT INTO public\.account_deletions/i.test(sql)) {
      const [uid, provider, delState, last_error] = params;
      const existing = state.account_deletions.get(String(uid));
      const row = {
        uid,
        provider,
        state: delState,
        attempt_count: existing ? Number(existing.attempt_count) + (delState === 'completed' ? 0 : 1) : 1,
        last_error,
        requested_at: existing?.requested_at ?? nowIso,
        updated_at: nowIso,
        completed_at: delState === 'completed' ? nowIso : existing?.completed_at ?? null,
      };
      state.account_deletions.set(String(uid), row);
      return { rows: [row], rowCount: 1 };
    }

    if (/^SELECT username, normalized_username, password_hash, claimed_at FROM public\.admin_credentials/i.test(sql)) {
      const row = state.admin_credentials.get(1);
      return row ? { rows: [row], rowCount: 1 } : { rows: [], rowCount: 0 };
    }

    if (/^INSERT INTO public\.admin_credentials/i.test(sql)) {
      if (state.admin_credentials.has(1)) throw createUniqueError('admin_credentials_pkey');
      const [username, normalized_username, password_hash] = params;
      const row = { id: 1, username, normalized_username, password_hash, claimed_at: nowIso, updated_at: nowIso };
      state.admin_credentials.set(1, row);
      return { rows: [{ claimed_at: nowIso }], rowCount: 1 };
    }

    if (/^INSERT INTO public\.admin_sessions/i.test(sql)) {
      const [token_hash, username, created_at, expires_at] = params;
      const row = { token_hash, username, created_at, expires_at, revoked_at: null };
      state.admin_sessions.set(String(token_hash), row);
      return { rows: [row], rowCount: 1 };
    }

    if (/^SELECT username, expires_at, revoked_at FROM public\.admin_sessions WHERE token_hash = \$1/i.test(sql)) {
      const row = state.admin_sessions.get(String(params[0]));
      return row ? { rows: [row], rowCount: 1 } : { rows: [], rowCount: 0 };
    }

    if (/^UPDATE public\.admin_sessions SET revoked_at = NOW\(\) WHERE token_hash = \$1/i.test(sql)) {
      const row = state.admin_sessions.get(String(params[0]));
      if (row && !row.revoked_at) row.revoked_at = nowIso;
      return { rows: [], rowCount: row ? 1 : 0 };
    }

    if (/^INSERT INTO public\.admin_audit_logs/i.test(sql)) {
      const [id, actor, action, target_id, detailsJson] = params;
      const row = { id, actor, action, target_id, details: JSON.parse(String(detailsJson)), created_at: nowIso };
      state.admin_audit_logs.set(String(id), row);
      return { rows: [{ created_at: nowIso }], rowCount: 1 };
    }

    throw new Error(`Unhandled SQL in mock pool: ${sql}`);
  };

  const pool: SqlPool = {
    async query<T = Record<string, unknown>>(text: string, params?: readonly unknown[]) {
      return exec(committed, text, params) as SqlQueryResult<T>;
    },
    async connect(): Promise<SqlClient> {
      let releaseLock: () => void = () => {};
      const prev = txChain;
      txChain = new Promise<void>((resolve) => {
        releaseLock = resolve;
      });
      await prev;

      let working: MockDbState | null = null;
      return {
        async query<T = Record<string, unknown>>(text: string, params?: readonly unknown[]) {
          const trimmed = text.trim().toUpperCase();
          if (trimmed === 'BEGIN') {
            working = cloneState(committed);
            return { rows: [], rowCount: 0 } as SqlQueryResult<T>;
          }
          if (trimmed === 'COMMIT') {
            if (working) committed = working;
            working = null;
            return { rows: [], rowCount: 0 } as SqlQueryResult<T>;
          }
          if (trimmed === 'ROLLBACK') {
            working = null;
            return { rows: [], rowCount: 0 } as SqlQueryResult<T>;
          }
          return exec(working ?? committed, text, params) as SqlQueryResult<T>;
        },
        release() {
          working = null;
          releaseLock();
        },
      };
    },
  };

  return {
    pool,
    getState: () => committed,
    recordedQueries,
  };
}

describe('NeonHabimoraRepository (isolated mock DB — zero production DDL)', () => {
  it('stays disabled by default unless USE_NEON_AUTH=true AND DATABASE_URL is set', () => {
    expect(isNeonAuthEnabled({})).toBe(false);
    expect(isNeonAuthEnabled({ DATABASE_URL: 'postgres://placeholder' })).toBe(false);
    expect(isNeonAuthEnabled({ USE_NEON_AUTH: 'true' })).toBe(false);
    expect(isNeonAuthEnabled({ USE_NEON_AUTH: 'true', DATABASE_URL: 'postgres://placeholder' })).toBe(true);
  });

  it('builds HttpOnly Secure SameSite=None Partitioned cookies for HTTPS requests', () => {
    const cookie = buildSecureSessionCookieHeader('habimora_session', 'hbm_ses_abc', {
      maxAgeSec: 3600,
      isHttps: true,
    });
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('Secure');
    expect(cookie).toContain('SameSite=None');
    expect(cookie).toContain('Partitioned');
  });

  it('handles concurrent registration race conditions atomically with zero orphan rows', async () => {
    const mock = createMockNeonPool();
    const repo = new NeonHabimoraRepository(mock.pool);
    const pwdHash = await hashPassword('StrongPass!2026');
    const recHash = hashRecoveryKey('AAAA-BBBB-CCCC-DDDD');

    const [r1, r2] = await Promise.allSettled([
      repo.registerUser('ConcurrentUser', pwdHash, recHash),
      repo.registerUser('concurrentuser', pwdHash, recHash),
    ]);

    const fulfilled = [r1, r2].filter((r) => r.status === 'fulfilled');
    const rejected = [r1, r2].filter((r) => r.status === 'rejected');
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect((rejected[0] as PromiseRejectedResult).reason.code).toBe('USERNAME_TAKEN');
    expect(mock.getState().auth_accounts.size).toBe(1);
    expect(mock.getState().usernames.size).toBe(1);
  });

  it('supports Google-linked accounts, scrypt preservation, atomic rename, hashed sessions, expiry, revocation, and recovery', async () => {
    const mock = createMockNeonPool();
    const repo = new NeonHabimoraRepository(mock.pool);
    const pwdHash = await hashPassword('InitialPass!2026');
    const recRaw = '1111-2222-3333-4444';
    const recHash = hashRecoveryKey(recRaw);

    const googleUid = 'firebase_google_uid_01';
    await repo.registerUserWithExistingUid(googleUid, 'LinkedUser', pwdHash, recHash);
    expect(await repo.isUsernameAvailable('linkeduser')).toBe(false);

    const found = await repo.findAccountByUsername('LINKEDUSER');
    expect(found?.uid).toBe(googleUid);
    expect(await verifyPassword('InitialPass!2026', found!.passwordHash)).toBe(true);

    // Atomic rename updates both tables and releases old name
    await repo.changeUsername(googleUid, 'LinkedRenamed');
    expect(await repo.isUsernameAvailable('linkeduser')).toBe(true);
    expect(await repo.isUsernameAvailable('linkedrenamed')).toBe(false);

    // Session token stored strictly as SHA-256 hash
    const created = await repo.createSession(googleUid, 'LinkedRenamed', '127.0.0.1', 'vitest');
    expect(mock.getState().auth_sessions.has(created.token)).toBe(false);
    expect(mock.getState().auth_sessions.has(hashSessionToken(created.token))).toBe(true);
    expect(await repo.verifySession(created.token)).not.toBeNull();

    // Expired session rejected
    const shortSess = await repo.createSession(googleUid, 'LinkedRenamed', '127.0.0.1', 'vitest', -1000);
    expect(await repo.verifySession(shortSess.token)).toBeNull();

    // Password recovery rotates recovery hash and revokes active sessions
    const newPwdHash = await hashPassword('RecoveredPass!2026');
    const newRecHash = hashRecoveryKey('5555-6666-7777-8888');
    await repo.resetPasswordWithRecoveryKey('linkedrenamed', recRaw, newPwdHash, newRecHash);
    expect(await repo.verifySession(created.token)).toBeNull();
    const afterRec = await repo.findAccountByUid(googleUid);
    expect(await verifyPassword('RecoveredPass!2026', afterRec!.passwordHash)).toBe(true);

    // Every query used parameterized values
    const badInterp = mock.recordedQueries.filter(
      (q) => q.text.includes('InitialPass') || q.text.includes('LinkedRenamed') || q.text.includes(created.token)
    );
    expect(badInterp).toEqual([]);
  });

  it('enforces strict user_data isolation, allowlisted data_key, and claim-once admin credentials/sessions/audit logs', async () => {
    const mock = createMockNeonPool();
    const repo = new NeonHabimoraRepository(mock.pool);

    // Google-only UID without auth_accounts row can store isolated data
    await repo.saveUserDataKey('g_user_one', 'habits', [{ id: 'h1', name: 'Read' }]);
    await repo.saveUserDataKey('g_user_two', 'habits', [{ id: 'h2', name: 'Run' }]);
    expect((await repo.getUserData('g_user_one')).habits).toEqual([{ id: 'h1', name: 'Read' }]);
    expect((await repo.getUserData('g_user_two')).habits).toEqual([{ id: 'h2', name: 'Run' }]);

    await expect(
      repo.saveUserDataKey('g_user_one', 'evil_key' as 'habits', [])
    ).rejects.toMatchObject({ code: 'INVALID_DATA_KEY' });

    const admHash = await hashPassword('AdminStrong!2026');
    await repo.claimAdminCredentials('RootAdmin', admHash);
    await expect(repo.claimAdminCredentials('SecondAdmin', admHash)).rejects.toMatchObject({
      code: 'ADMIN_ALREADY_CLAIMED',
    });

    const admSess = await repo.createAdminSession('RootAdmin');
    expect(mock.getState().admin_sessions.has(admSess.token)).toBe(false);
    expect(mock.getState().admin_sessions.has(hashSessionToken(admSess.token))).toBe(true);
    expect(await repo.verifyAdminSession(admSess.token)).not.toBeNull();
    await repo.revokeAdminSession(admSess.token);
    expect(await repo.verifyAdminSession(admSess.token)).toBeNull();

    const aud = await repo.appendAdminAuditLog({
      actor: 'RootAdmin',
      action: 'admin_login',
      targetId: null,
      details: { ok: true },
    });
    expect(aud.id.startsWith('aud_')).toBe(true);
  });

  it('enforces idempotent cross-system deletion recovery and hard-deletes only the target user reviews', async () => {
    const failingNeon = createMockNeonPool({ failOnDeleteUserData: true });
    const failingRepo = new NeonHabimoraRepository(failingNeon.pool);
    const pwdHash = await hashPassword('StrongPass!2026');
    const recHash = hashRecoveryKey('9999-8888-7777-6666');

    const reg = await failingRepo.registerUser('FailDelUser', pwdHash, recHash);
    const sess = await failingRepo.createSession(reg.uid, 'FailDelUser');
    await failingRepo.saveUserDataKey(reg.uid, 'habits', [{ id: 'h_keep', name: 'Keep on rollback' }]);

    // Neon transaction fails -> rolled back, locked, retryable, never completed
    const failedOutcome = await failingRepo.executeAccountDeletion(reg.uid, 'password');
    expect(failedOutcome.ok).toBe(false);
    expect(failedOutcome.state).toBe('neon_failed');
    expect(await failingRepo.isAccountDeletionLocked(reg.uid)).toBe(true);
    expect(await failingRepo.verifySession(sess.token)).toBeNull();
    expect(failingNeon.getState().user_data.size).toBe(1);

    // Full recovery flow with Google-linked account
    const mock = createMockNeonPool();
    const repo = new NeonHabimoraRepository(mock.pool);
    const gUid = 'google_linked_del_1';
    await repo.registerUserWithExistingUid(gUid, 'DelRecover', pwdHash, recHash);
    await repo.saveUserDataKey(gUid, 'journal', [{ id: 'j1', text: 'Private' }]);
    const revTarget = await repo.addReview({
      uid: gUid,
      rating: 5,
      category: 'overall',
      comment: 'target review',
      displayLabel: '@del',
      authProvider: 'google',
    });
    const revOther = await repo.addReview({
      uid: 'other_uid_999',
      rating: 4,
      category: 'habits',
      comment: 'other review',
      displayLabel: '@other',
      authProvider: 'password',
    });
    const revAnon = await repo.addReview({
      rating: 5,
      category: 'design',
      comment: 'anon review',
      displayLabel: 'Habimora user',
      authProvider: 'anon',
    });

    // Missing external verifier -> marks firebase_failed, NOT completed
    const unverified = await repo.executeAccountDeletion(gUid, 'google_linked');
    expect(unverified.ok).toBe(false);
    expect(unverified.state).toBe('firebase_failed');
    expect(unverified.neonDeleted).toBe(true);
    expect(await repo.isAccountDeletionLocked(gUid)).toBe(true);

    // Reviews for deleted user already purged while others remain
    const afterFirstIds = new Set((await repo.listReviews()).map((r) => r.id));
    expect(afterFirstIds.has(revTarget.id)).toBe(false);
    expect(afterFirstIds.has(revOther.id)).toBe(true);
    expect(afterFirstIds.has(revAnon.id)).toBe(true);

    // Idempotent retry once Firebase cleanup confirms completion -> completed
    const recovered = await repo.executeAccountDeletion(gUid, 'google_linked', async () => ({
      verified: true,
    }));
    expect(recovered.ok).toBe(true);
    expect(recovered.state).toBe('completed');
    expect(recovered.externalVerified).toBe(true);
    expect((await repo.getDeletionState(gUid))?.completedAt).toBeTruthy();
  });

  it('hardened serverAuth.deleteUserData marks firebase_failed when Firestore cleanup rejects', async () => {
    const uid = `usr_fsfail_${Date.now().toString(36)}`;
    const pwdHash = await hashPassword('StrongPass!2026');
    const recHash = hashRecoveryKey('ABCD-EF12-3456-7890');
    await authStorage.registerUserWithExistingUid(uid, `FsFail_${Date.now().toString(36).slice(-4)}`, pwdHash, recHash, null);

    const failingAdminDb = {
      collection: () => ({
        doc: () => ({
          delete: async () => {
            throw new Error('PERMISSION_DENIED: mock firestore failure');
          },
          get: async () => ({ exists: false, data: () => undefined }),
        }),
      }),
    } as unknown as Firestore;

    const result = await authStorage.deleteUserData(uid, failingAdminDb);
    expect(result.state).toBe('firebase_failed');
    expect(result.firestoreCleanupVerified).toBe(false);
    expect(authStorage.isAccountDeletionLocked(uid)).toBe(true);

    // Clean up test residue
    authStorage.clearDeletionStateForTests(uid);
  });
});
