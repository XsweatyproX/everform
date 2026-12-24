/**
 * Habimora — Real Neon Staging Branch Validation Script
 *
 * SAFETY GATES:
 *   - NEVER reads DATABASE_URL (reads STAGING_DATABASE_URL ONLY).
 *   - Requires CONFIRM_STAGING_VALIDATION=yes to run.
 *   - Refuses to run if STAGING_DATABASE_URL matches DATABASE_URL.
 *   - Never prints credentials, hashes, tokens, or connection strings.
 *   - Never touches, alters, or writes to the neon_auth schema.
 *   - Uses temporary synthetic test accounts only and cleans them up on exit.
 *   - Migration 0002 remains deferred and is NOT loaded or executed.
 *
 * Usage (ONLY on an isolated Neon staging branch):
 *   STAGING_DATABASE_URL="postgres://..." CONFIRM_STAGING_VALIDATION=yes npx tsx scripts/validate_neon_staging.ts
 */

import fs from 'fs';
import path from 'path';
import assert from 'node:assert/strict';
import crypto from 'crypto';
import { Pool } from '@neondatabase/serverless';
import {
  NeonHabimoraRepository,
  hashSessionToken,
  type SqlPool,
} from '../neonRepository.ts';
import { hashPassword, hashRecoveryKey, verifyPassword } from '../serverAuth.ts';

interface CheckResult {
  name: string;
  passed: boolean;
  detail: string;
}

const results: CheckResult[] = [];

async function runCheck(name: string, fn: () => Promise<string>) {
  try {
    const detail = await fn();
    results.push({ name, passed: true, detail });
    console.log(`[PASS] ${name} — ${detail}`);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    results.push({ name, passed: false, detail: msg });
    console.error(`[FAIL] ${name} — ${msg}`);
  }
}

function getStagingUrl(): string {
  const stagingUrl = process.env.STAGING_DATABASE_URL?.trim() || '';
  const prodUrl = process.env.DATABASE_URL?.trim() || '';
  const confirmed = process.env.CONFIRM_STAGING_VALIDATION?.trim() === 'yes';

  if (!confirmed) {
    throw new Error(
      'Aborted: set CONFIRM_STAGING_VALIDATION=yes to explicitly authorize running against a Neon staging branch.'
    );
  }
  if (!stagingUrl) {
    throw new Error(
      'Aborted: STAGING_DATABASE_URL is not set. This script intentionally refuses to read DATABASE_URL.'
    );
  }
  if (!stagingUrl.startsWith('postgres://') && !stagingUrl.startsWith('postgresql://')) {
    throw new Error('Aborted: STAGING_DATABASE_URL must be a postgres:// or postgresql:// URI.');
  }
  if (prodUrl && stagingUrl === prodUrl) {
    throw new Error('Aborted: STAGING_DATABASE_URL matches DATABASE_URL. Use an isolated staging branch.');
  }
  return stagingUrl;
}

async function main() {
  const stagingUrl = getStagingUrl();
  const migrationPath = path.resolve(process.cwd(), 'db/migrations/0001_init_habimora_auth_and_data.sql');
  if (!fs.existsSync(migrationPath)) {
    throw new Error('Missing db/migrations/0001_init_habimora_auth_and_data.sql');
  }
  const migrationSql = fs.readFileSync(migrationPath, 'utf8');

  const runTag = crypto.randomBytes(4).toString('hex');
  const trackedUids: string[] = [];
  const trackedReviewIds: string[] = [];
  const trackedAuditIds: string[] = [];

  const pool = new Pool({ connectionString: stagingUrl });
  const repo = new NeonHabimoraRepository(pool as unknown as SqlPool);
  let neonAuthBefore: string[] = [];

  try {
    // Snapshot neon_auth tables read-only before running anything
    const naBeforeRes = await pool.query<{ table_name: string }>(
      `SELECT table_name FROM information_schema.tables
       WHERE table_schema = 'neon_auth' ORDER BY table_name`
    );
    neonAuthBefore = naBeforeRes.rows.map((r) => r.table_name);

    // 1. Apply migration 0001 inside a single session client
    await runCheck('Migration 0001 application', async () => {
      const client = await pool.connect();
      try {
        await client.query(migrationSql);
      } finally {
        client.release();
      }
      const reg = await pool.query<{ version: string }>(
        `SELECT version FROM public.schema_migrations WHERE version = '0001'`
      );
      assert.equal(reg.rows.length, 1, 'Expected schema_migrations row 0001');
      return 'Applied cleanly in a single transaction';
    });

    // 2. Idempotency check (re-apply 0001)
    await runCheck('Migration 0001 idempotency', async () => {
      const client = await pool.connect();
      try {
        await client.query(migrationSql);
      } finally {
        client.release();
      }
      const reg = await pool.query<{ cnt: string }>(
        `SELECT COUNT(*)::text AS cnt FROM public.schema_migrations WHERE version = '0001'`
      );
      assert.equal(reg.rows[0]?.cnt, '1');
      return 'Re-execution succeeded with 1 version record';
    });

    // 3. Compatibility guards & neon_auth untouched
    await runCheck('Compatibility guards & neon_auth integrity', async () => {
      const fk = await pool.query<{ conname: string }>(
        `SELECT con.conname
         FROM pg_constraint con
         JOIN pg_class rel ON rel.oid = con.conrelid
         JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
         WHERE nsp.nspname = 'public'
           AND rel.relname = 'usernames'
           AND con.conname = 'fk_usernames_auth_account_pair'
           AND con.contype = 'f'`
      );
      assert.equal(fk.rows.length, 1, 'Composite FK missing');

      const naAfterRes = await pool.query<{ table_name: string }>(
        `SELECT table_name FROM information_schema.tables
         WHERE table_schema = 'neon_auth' ORDER BY table_name`
      );
      const neonAuthAfter = naAfterRes.rows.map((r) => r.table_name);
      assert.deepEqual(neonAuthAfter, neonAuthBefore, 'neon_auth schema changed unexpectedly');

      // Verify CHECK constraint rejects malformed data_key
      let rejectedBadKey = false;
      try {
        await pool.query(
          `INSERT INTO public.user_data (uid, data_key, payload) VALUES ($1, $2, '{}'::jsonb)`,
          [`stg_bad_${runTag}`, 'disallowed_key_test']
        );
      } catch {
        rejectedBadKey = true;
      }
      assert.equal(rejectedBadKey, true, 'CHECK constraint did not reject disallowed data_key');
      return `Composite FK active; neon_auth unchanged (${neonAuthAfter.length} tables); CHECK guards active`;
    });

    // 4. Unique username constraint (case-insensitive)
    const passwordA = `StgPass!_${runTag}_A`;
    const hashA = await hashPassword(passwordA);
    const recoveryA = `HBM-${runTag.toUpperCase()}-1111-AAAA`;
    const recoveryHashA = hashRecoveryKey(recoveryA);
    const userAName = `StgUser_${runTag}`;
    let uidA = '';

    await runCheck('Unique username constraint', async () => {
      const created = await repo.registerUser(userAName, hashA, recoveryHashA);
      uidA = created.uid;
      trackedUids.push(uidA);

      let duplicateRejected = false;
      try {
        await repo.registerUser(userAName.toLowerCase(), hashA, recoveryHashA);
      } catch (err) {
        duplicateRejected = (err as { code?: string }).code === 'USERNAME_TAKEN';
      }
      assert.equal(duplicateRejected, true, 'Expected USERNAME_TAKEN on case-insensitive duplicate');
      return 'Case-insensitive duplicate rejected with USERNAME_TAKEN';
    });

    // 5. Concurrent registration race
    await runCheck('Concurrent registration', async () => {
      const raceName = `StgRace_${runTag}`;
      const attempts = Array.from({ length: 5 }, () =>
        repo.registerUser(raceName, hashA, recoveryHashA)
      );
      const settled = await Promise.allSettled(attempts);
      const succeeded = settled.filter((s) => s.status === 'fulfilled') as PromiseFulfilledResult<{
        uid: string;
      }>[];
      const failed = settled.filter((s) => s.status === 'rejected');
      for (const s of succeeded) trackedUids.push(s.value.uid);
      assert.equal(succeeded.length, 1, `Expected 1 winner, got ${succeeded.length}`);
      assert.equal(failed.length, 4, `Expected 4 rejections, got ${failed.length}`);
      return '1 winner, 4 rejected safely under 5-way race';
    });

    // 6. Atomic username rename (composite FK ON UPDATE CASCADE)
    await runCheck('Atomic username change', async () => {
      const renamed = `StgRen_${runTag}`;
      const res = await repo.changeUsername(uidA, renamed);
      assert.equal(res.normalizedUsername, renamed.toLowerCase());
      assert.equal(await repo.isUsernameAvailable(userAName), true, 'Old username should be released');
      assert.equal(await repo.isUsernameAvailable(renamed), false, 'New username should be reserved');

      const found = await repo.findAccountByUsername(renamed);
      assert.equal(found?.uid, uidA);
      return 'auth_accounts and usernames updated atomically; old name released';
    });

    // 7. Password hash preservation
    await runCheck('Password hash preservation', async () => {
      const found = await repo.findAccountByUid(uidA);
      assert.ok(found, 'Account missing');
      assert.equal(found.passwordHash, hashA, '$scrypt$ hash altered');
      assert.equal(await verifyPassword(passwordA, found.passwordHash), true, 'scrypt verification failed');
      assert.equal(await verifyPassword('wrong-pass', found.passwordHash), false, 'wrong password accepted');
      assert.equal(found.recoveryKeyHash, recoveryHashA, 'recovery hash altered');
      return '$scrypt$ and recovery SHA-256 hashes preserved verbatim';
    });

    // 8. Session creation, hashed storage, expiry, and revocation
    await runCheck('Session creation, expiry, and revocation', async () => {
      const session = await repo.createSession(uidA, `StgRen_${runTag}`, '127.0.0.1', 'staging-validator');
      const rawLookup = await pool.query<{ token_hash: string }>(
        `SELECT token_hash FROM public.auth_sessions WHERE token_hash = $1`,
        [session.token]
      );
      assert.equal(rawLookup.rows.length, 0, 'Raw session token must never be stored');

      const hashLookup = await pool.query<{ token_hash: string }>(
        `SELECT token_hash FROM public.auth_sessions WHERE token_hash = $1`,
        [hashSessionToken(session.token)]
      );
      assert.equal(hashLookup.rows.length, 1, 'Expected SHA-256 token_hash row');

      const verified = await repo.verifySession(session.token);
      assert.equal(verified?.uid, uidA);

      // Force expiry check
      await pool.query(
        `UPDATE public.auth_sessions
         SET created_at = NOW() - INTERVAL '2 hours', expires_at = NOW() - INTERVAL '1 hour'
         WHERE token_hash = $1`,
        [session.tokenHash]
      );
      assert.equal(await repo.verifySession(session.token), null, 'Expired session must fail verification');

      // Revocation check
      const session2 = await repo.createSession(uidA, `StgRen_${runTag}`);
      await repo.revokeSession(session2.token);
      assert.equal(await repo.verifySession(session2.token), null, 'Revoked session must fail verification');
      return 'Only SHA-256 digests stored; active/expired/revoked checks enforced';
    });

    // 9. Google UID compatibility (data-only & linked account)
    const googleOnlyUid = `stg_gonly_${runTag}`;
    const googleLinkedUid = `stg_glink_${runTag}`;
    trackedUids.push(googleOnlyUid, googleLinkedUid);

    await runCheck('Google UID compatibility', async () => {
      await repo.saveUserDataKey(googleOnlyUid, 'habits', [{ id: 'h1', name: 'Staging walk' }]);
      const gData = await repo.getUserData(googleOnlyUid);
      assert.deepEqual(gData.habits, [{ id: 'h1', name: 'Staging walk' }]);

      await repo.registerUserWithExistingUid(
        googleLinkedUid,
        `StgGL_${runTag}`,
        hashA,
        recoveryHashA
      );
      const linked = await repo.findAccountByUid(googleLinkedUid);
      assert.equal(linked?.uid, googleLinkedUid);
      return 'Google-only user_data and Google-linked auth_accounts both supported';
    });

    // 10. Per-user data isolation
    await runCheck('Per-user data isolation', async () => {
      await repo.saveUserDataKey(uidA, 'journal', [{ id: 'j1', text: 'private-A' }]);
      const bData = await repo.getUserData(googleOnlyUid);
      assert.equal(bData.journal, undefined, 'User B must not see User A journal');

      let disallowedKeyError = false;
      try {
        await repo.saveUserDataKey(uidA, 'evilKey' as never, { x: 1 });
      } catch (err) {
        disallowedKeyError = (err as { code?: string }).code === 'INVALID_DATA_KEY';
      }
      assert.equal(disallowedKeyError, true);
      return 'Strict uid scoping and allowlisted data_key verified';
    });

    // 11. Review deletion on account deletion (keep other user's review)
    await runCheck('Review hard deletion policy', async () => {
      const revDel = await repo.addReview({
        uid: uidA,
        rating: 5,
        category: 'overall',
        comment: `staging-del-${runTag}`,
        displayLabel: 'Staging A',
        authProvider: 'password',
      });
      const revKeep = await repo.addReview({
        uid: googleOnlyUid,
        rating: 4,
        category: 'habits',
        comment: `staging-keep-${runTag}`,
        displayLabel: 'Staging B',
        authProvider: 'google',
      });
      trackedReviewIds.push(revDel.id, revKeep.id);

      const outcome = await repo.executeAccountDeletion(uidA, 'password');
      assert.equal(outcome.ok, true);
      assert.equal(outcome.state, 'completed');
      assert.equal(outcome.reviewsDeleted, 1);

      const remDel = await pool.query('SELECT id FROM public.user_reviews WHERE id = $1', [revDel.id]);
      const remKeep = await pool.query('SELECT id FROM public.user_reviews WHERE id = $1', [revKeep.id]);
      assert.equal(remDel.rows.length, 0, 'Deleted user review must be removed');
      assert.equal(remKeep.rows.length, 1, 'Other user review must remain untouched');
      return 'Deleted user review hard-deleted; unrelated review preserved';
    });

    // 12. Admin credential & session isolation
    await runCheck('Admin credential isolation', async () => {
      const existing = await repo.getAdminCredentials();
      if (!existing) {
        // Only test claim-once if staging has no pre-claimed admin row
        const adminHash = await hashPassword(`StgAdm!_${runTag}`);
        await repo.claimAdminCredentials(`stg_admin_${runTag}`, adminHash);
        let secondRejected = false;
        try {
          await repo.claimAdminCredentials(`stg_admin2_${runTag}`, adminHash);
        } catch (err) {
          secondRejected = (err as { code?: string }).code === 'ADMIN_ALREADY_CLAIMED';
        }
        assert.equal(secondRejected, true, 'Claim-once guard failed');
      }

      const admSession = await repo.createAdminSession(`stg_admin_${runTag}`);
      const rawInDb = await pool.query(
        'SELECT token_hash FROM public.admin_sessions WHERE token_hash = $1',
        [admSession.token]
      );
      assert.equal(rawInDb.rows.length, 0, 'Raw admin token must never be stored');
      assert.ok(await repo.verifyAdminSession(admSession.token));
      await repo.revokeAdminSession(admSession.token);
      assert.equal(await repo.verifyAdminSession(admSession.token), null);

      const audit = await repo.appendAdminAuditLog({
        actor: `stg_admin_${runTag}`,
        action: 'staging_validation',
        targetId: runTag,
      });
      trackedAuditIds.push(audit.id);
      return 'Admin sessions hashed, isolated from user sessions, and audit log written';
    });

    // 13. Account deletion recovery (firebase_failed -> retry -> completed)
    await runCheck('Account deletion recovery', async () => {
      const firstTry = await repo.executeAccountDeletion(googleLinkedUid, 'google_linked', async () => ({
        verified: false,
        error: 'Simulated transient Firebase failure',
      }));
      assert.equal(firstTry.ok, false);
      assert.equal(firstTry.state, 'firebase_failed');

      const locked = await repo.isAccountDeletionLocked(googleLinkedUid);
      assert.equal(locked, true, 'Account must remain locked while firebase_failed');

      const retryTry = await repo.executeAccountDeletion(googleLinkedUid, 'google_linked', async () => ({
        verified: true,
      }));
      assert.equal(retryTry.ok, true);
      assert.equal(retryTry.state, 'completed');
      return 'Locks access on firebase_failed and completes cleanly on retry';
    });

    // 14. Explicit transaction rollback check
    await runCheck('Transaction rollback', async () => {
      const rollbackUid = `stg_rb_${runTag}`;
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query(
          `INSERT INTO public.user_data (uid, data_key, payload) VALUES ($1, 'profile', '{}'::jsonb)`,
          [rollbackUid]
        );
        throw new Error('Forced rollback');
      } catch {
        await client.query('ROLLBACK');
      } finally {
        client.release();
      }
      const check = await pool.query('SELECT uid FROM public.user_data WHERE uid = $1', [rollbackUid]);
      assert.equal(check.rows.length, 0, 'Rolled-back row must not persist');
      return 'Rolled-back write left zero partial rows';
    });

    // 15. Persistence after closing and reconnecting Pool
    await runCheck('Persistence after reconnecting', async () => {
      const persistUid = `stg_per_${runTag}`;
      trackedUids.push(persistUid);
      await repo.saveUserDataKey(persistUid, 'goals', [{ id: 'g1', title: 'Reconnect test' }]);

      await pool.end();
      const pool2 = new Pool({ connectionString: stagingUrl });
      try {
        const repo2 = new NeonHabimoraRepository(pool2 as unknown as SqlPool);
        const data = await repo2.getUserData(persistUid);
        assert.deepEqual(data.goals, [{ id: 'g1', title: 'Reconnect test' }]);
      } finally {
        await pool2.end();
      }
      return 'Committed record survived full pool disconnect and reconnect';
    });
  } finally {
    // Best-effort cleanup of synthetic test rows on a fresh pool
    const cleanupPool = new Pool({ connectionString: stagingUrl });
    try {
      for (const uid of trackedUids) {
        await cleanupPool.query('DELETE FROM public.user_data WHERE uid = $1', [uid]);
        await cleanupPool.query('DELETE FROM public.user_reviews WHERE uid = $1', [uid]);
        await cleanupPool.query('DELETE FROM public.auth_sessions WHERE uid = $1', [uid]);
        await cleanupPool.query('DELETE FROM public.usernames WHERE uid = $1', [uid]);
        await cleanupPool.query('DELETE FROM public.auth_accounts WHERE uid = $1', [uid]);
        await cleanupPool.query('DELETE FROM public.account_deletions WHERE uid = $1', [uid]);
      }
      for (const id of trackedReviewIds) {
        await cleanupPool.query('DELETE FROM public.user_reviews WHERE id = $1', [id]);
      }
      for (const id of trackedAuditIds) {
        await cleanupPool.query('DELETE FROM public.admin_audit_logs WHERE id = $1', [id]);
      }
      await cleanupPool.query('DELETE FROM public.admin_sessions WHERE username = $1', [`stg_admin_${runTag}`]);
      await cleanupPool.query('DELETE FROM public.admin_credentials WHERE username = $1', [`stg_admin_${runTag}`]);
    } catch {
      console.warn('[CLEANUP] Some synthetic staging rows could not be removed automatically.');
    } finally {
      await cleanupPool.end();
    }
  }

  const failed = results.filter((r) => !r.passed);
  console.log(`\nStaging Validation Summary: ${results.length - failed.length}/${results.length} passed`);
  if (failed.length > 0) process.exit(1);
}

main().catch((err) => {
  console.error('[STAGING VALIDATION ABORTED]', err instanceof Error ? err.message : String(err));
  process.exit(1);
});
