import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { afterAll, describe, expect, it } from 'vitest';
import { authStorage, hashPassword, hashRecoveryKey, verifyPassword, verifyRecoveryKey } from '../../../serverAuth';

const MIGRATION_0001_PATH = path.resolve(process.cwd(), 'db/migrations/0001_init_habimora_auth_and_data.sql');

const createdUids: string[] = [];

afterAll(async () => {
  for (const uid of createdUids) {
    await authStorage.deleteUserData(uid, null).catch(() => undefined);
    authStorage.clearDeletionStateForTests(uid);
  }
});

describe('Neon Migration 0001 static safety audit', () => {
  const sql = fs.readFileSync(MIGRATION_0001_PATH, 'utf-8');

  it('runs inside a single transaction and never mutates neon_auth', () => {
    expect(sql).toMatch(/^[\s\S]*BEGIN;/m);
    expect(sql).toMatch(/COMMIT;\s*$/m);
    expect(sql).not.toMatch(/\b(DROP|ALTER|TRUNCATE|DELETE\s+FROM)\s+neon_auth/i);
  });

  it('enforces composite username foreign key with ON UPDATE CASCADE and ON DELETE CASCADE', () => {
    expect(sql).toContain('CONSTRAINT uq_auth_accounts_uid_norm UNIQUE (uid, normalized_username)');
    expect(sql).toContain('CONSTRAINT fk_usernames_auth_account_pair');
    expect(sql).toContain('FOREIGN KEY (uid, normalized_username)');
    expect(sql).toContain('REFERENCES public.auth_accounts (uid, normalized_username)');
    expect(sql).toContain('ON UPDATE CASCADE');
    expect(sql).toContain('ON DELETE CASCADE');
  });

  it('includes compatibility guard DO $$ block and account_deletions recovery state machine', () => {
    expect(sql).toContain('DO $$');
    expect(sql).toContain('RAISE EXCEPTION');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.account_deletions');
    expect(sql).toContain("'pending_deletion'");
    expect(sql).toContain("'firebase_failed'");
    expect(sql).toContain("'neon_deleted'");
  });

  it('documents permanent review deletion and allows Google-only UIDs in user_data/user_reviews', () => {
    expect(sql).toContain('DELETE FROM public.user_reviews WHERE uid = $1');
    expect(sql).toContain('Google-only Firebase UIDs');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.user_data');
  });

  it('enforces scrypt password hash, 64-char SHA-256 hashes, and audit ID bounds', () => {
    expect(sql).toContain("password_hash ~ '^\\$scrypt\\$[0-9]+\\$[0-9]+\\$[0-9]+\\$[0-9a-f]+\\$[0-9a-f]+$'");
    expect(sql).toContain("recovery_key_hash     CHAR(64)    NOT NULL CHECK (recovery_key_hash ~ '^[0-9a-f]{64}$')");
    expect(sql).toContain("token_hash CHAR(64)    PRIMARY KEY CHECK (token_hash ~ '^[0-9a-f]{64}$')");
    expect(sql).toContain('PRIMARY KEY CHECK (length(id) BETWEEN 4 AND 128)');
  });
});

describe('Auth storage consistency, isolation, session lifecycle & review deletion', () => {
  it('enforces username uniqueness, atomic rename, user-data isolation, and review hard deletion', async () => {
    const suffix = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const pwdHash = await hashPassword('StrongPass!2026');
    const recHash = hashRecoveryKey('AAAA-BBBB-CCCC-DDDD');

    const regA = await authStorage.registerUser(`Alpha_${suffix}`, pwdHash, recHash, null);
    const uidA = regA.uid;
    createdUids.push(uidA);

    // Duplicate username must fail case-insensitively
    await expect(
      authStorage.registerUser(`ALPHA_${suffix}`, pwdHash, recHash, null)
    ).rejects.toThrow();

    const regB = await authStorage.registerUser(`Beta_${suffix}`, pwdHash, recHash, null);
    const uidB = regB.uid;
    createdUids.push(uidB);

    // Preserved hashes verify identically and match Neon Migration 0001 regex constraints
    expect(regA.account.passwordHash).toMatch(/^\$scrypt\$[0-9]+\$[0-9]+\$[0-9]+\$[0-9a-f]+\$[0-9a-f]+$/);
    expect(regA.account.recoveryKeyHash).toMatch(/^[0-9a-f]{64}$/);
    expect(await verifyPassword('StrongPass!2026', regA.account.passwordHash)).toBe(true);
    expect(verifyRecoveryKey('AAAA-BBBB-CCCC-DDDD', regA.account.recoveryKeyHash)).toBe(true);

    // Atomic username rename releases old username and reserves new one
    const newName = `AlphaNew_${suffix}`;
    await authStorage.changeUsername(uidA, newName, null);
    expect(await authStorage.isUsernameAvailable(`alpha_${suffix}`.toLowerCase(), null)).toBe(true);
    expect(await authStorage.isUsernameAvailable(newName.toLowerCase(), null)).toBe(false);

    // Google-only Firebase UID (without auth_accounts row) can store isolated user_data cleanly
    const googleUid = `g_only_${suffix}`;
    createdUids.push(googleUid);
    await authStorage.saveHabits(googleUid, [{ id: 'h_g', name: 'Google Private' }]);

    // User-data isolation check across password + Google-only UIDs
    await authStorage.saveHabits(uidA, [{ id: 'h_a', name: 'Private A' }]);
    await authStorage.saveHabits(uidB, [{ id: 'h_b', name: 'Private B' }]);
    expect((await authStorage.getUserData(uidA)).habits).toEqual([{ id: 'h_a', name: 'Private A' }]);
    expect((await authStorage.getUserData(uidB)).habits).toEqual([{ id: 'h_b', name: 'Private B' }]);
    expect((await authStorage.getUserData(googleUid)).habits).toEqual([{ id: 'h_g', name: 'Google Private' }]);

    // Session creation, hashed token compatibility, expiration, and revocation
    const sessionA = await authStorage.createSession(uidA, newName, '127.0.0.1', 'vitest', null);
    const tokenHash = crypto.createHash('sha256').update(sessionA.token).digest('hex');
    expect(sessionA.token.startsWith('hbm_ses_')).toBe(true);
    expect(tokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(await authStorage.getSession(sessionA.token, null)).not.toBeNull();
    await authStorage.deleteSession(sessionA.token, null);
    expect(await authStorage.getSession(sessionA.token, null)).toBeNull();

    // Expired session rejection
    const sessionExpired = await authStorage.createSession(uidB, regB.account.username, '127.0.0.1', 'vitest', null);
    const activeSess = await authStorage.getSession(sessionExpired.token, null);
    expect(activeSess).not.toBeNull();
    activeSess!.expiresAt = Date.now() - 1000;
    expect(await authStorage.getSession(sessionExpired.token, null)).toBeNull();

    // Reviews tied to UID are deleted when account is deleted; other users & anon reviews stay
    const revA = authStorage.addReview({
      uid: uidA,
      rating: 5,
      category: 'overall',
      comment: `review_a_${suffix}`,
      displayLabel: '@alpha',
      authProvider: 'password',
    });
    const revB = authStorage.addReview({
      uid: uidB,
      rating: 4,
      category: 'habits',
      comment: `review_b_${suffix}`,
      displayLabel: '@beta',
      authProvider: 'password',
    });
    const revAnon = authStorage.addReview({
      rating: 5,
      category: 'design',
      comment: `review_anon_${suffix}`,
      displayLabel: 'Habimora user',
      authProvider: 'anon',
    });

    await authStorage.deleteUserData(uidA, null);

    const remainingIds = new Set(authStorage.getReviews().map((r) => r.id));
    expect(remainingIds.has(revA.id)).toBe(false);
    expect(remainingIds.has(revB.id)).toBe(true);
    expect(remainingIds.has(revAnon.id)).toBe(true);

    // Clean up test reviews
    authStorage.deleteReview(revB.id);
    authStorage.deleteReview(revAnon.id);
  });

  it('blocks session access while deletion is pending or in firebase_failed recovery, then allows recovery completion', async () => {
    const suffix = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const pwdHash = await hashPassword('StrongPass!2026');
    const recHash = hashRecoveryKey('EEEE-FFFF-1111-2222');

    const { uid, account } = await authStorage.registerUser(`Lock_${suffix}`, pwdHash, recHash, null);
    createdUids.push(uid);

    const sess = await authStorage.createSession(uid, account.username, '127.0.0.1', 'vitest', null);
    expect(await authStorage.getSession(sess.token, null)).not.toBeNull();

    // Mark deletion pending -> access immediately locked
    authStorage.markDeletionState(uid, 'google_linked', 'pending');
    expect(authStorage.isAccountDeletionLocked(uid)).toBe(true);
    expect(await authStorage.getSession(sess.token, null)).toBeNull();

    // Firebase deletion failed -> remains locked & preserves retry state
    const failedState = authStorage.markDeletionState(uid, 'google_linked', 'firebase_failed', 'auth/requires-recent-login');
    expect(failedState.state).toBe('firebase_failed');
    expect(failedState.attemptCount).toBe(2);
    expect(authStorage.isAccountDeletionLocked(uid)).toBe(true);
    expect(await authStorage.getSession(sess.token, null)).toBeNull();

    // Complete deletion -> state becomes completed and data/sessions are purged
    await authStorage.deleteUserData(uid, null);
    expect(authStorage.getDeletionState(uid)?.state).toBe('completed');
    expect(await authStorage.getSession(sess.token, null)).toBeNull();
  });
});
