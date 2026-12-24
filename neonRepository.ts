/**
 * Habimora Neon PostgreSQL Repository Adapter (PREPARED — DISABLED BY DEFAULT)
 *
 * Feature flag:
 *   Active ONLY when process.env.USE_NEON_AUTH === 'true' AND process.env.DATABASE_URL is configured.
 *   Does NOT execute SQL migrations, connect at module import time, or alter production auth.
 *
 * Security invariants:
 *   - 100% parameterized SQL ($1, $2, ...) — zero interpolated untrusted inputs
 *   - Never stores plaintext session tokens (SHA-256 hex digests only)
 *   - Preserves existing $scrypt$N$r$p$salt$hex password hashes and SHA-256 recovery hashes
 *   - Strict ownership isolation by uid and allowlisted data_key values
 *   - Transactional writes with explicit BEGIN / COMMIT / ROLLBACK
 *   - Hard-deletes user_reviews WHERE uid = $1 on permanent account deletion
 *   - Cross-system deletion state machine blocks access immediately and only records
 *     'completed' after ALL required systems confirm completion
 */

import crypto from 'crypto';
import {
  type AccountDeletionRecord,
  type AccountDeletionState,
  type AdminCredentialsRecord,
  type AuthAccountRecord,
  type UserDataStore,
  type UserReviewRecord,
  verifyRecoveryKey,
} from './serverAuth.ts';
import { normalizeUsername } from './src/core/auth.ts';

export interface SqlQueryResult<T = Record<string, unknown>> {
  rows: T[];
  rowCount: number | null;
}

export interface SqlClient {
  query<T = Record<string, unknown>>(text: string, params?: readonly unknown[]): Promise<SqlQueryResult<T>>;
  release?: () => void;
}

export interface SqlPool {
  query<T = Record<string, unknown>>(text: string, params?: readonly unknown[]): Promise<SqlQueryResult<T>>;
  connect(): Promise<SqlClient>;
  end?: () => Promise<void>;
}

export const ALLOWED_USER_DATA_KEYS = new Set<keyof UserDataStore>([
  'profile',
  'habits',
  'entries',
  'workoutRoutines',
  'customExercises',
  'workoutSessions',
  'workoutSchedules',
  'spaces',
  'routines',
  'goals',
  'focusSessions',
  'journal',
  'blocked',
  'subscription',
  'publicProfile',
  'medications',
  'medicationLogs',
  'healthAuditLogs',
  'healthVault',
  'wellnessProfile',
  'waterLogs',
  'stepLogs',
  'sleepLogs',
  'aiChats',
]);

export function isNeonAuthEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.USE_NEON_AUTH === 'true' && Boolean(env.DATABASE_URL?.trim());
}

/**
 * Computes a SHA-256 hex digest of an opaque session token.
 * Raw tokens (hbm_ses_*, hbm_adm_*) are NEVER persisted in PostgreSQL.
 */
export function hashSessionToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function buildSecureSessionCookieHeader(
  name: string,
  value: string,
  options: { maxAgeSec: number; isHttps: boolean }
): string {
  const encoded = encodeURIComponent(value);
  if (options.isHttps) {
    return `${name}=${encoded}; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=${Math.max(0, Math.floor(options.maxAgeSec))}`;
  }
  return `${name}=${encoded}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.max(0, Math.floor(options.maxAgeSec))}`;
}

function makeCodedError(message: string, code: string): Error & { code: string } {
  const err = new Error(message) as Error & { code: string };
  err.code = code;
  return err;
}

function isPgUniqueViolation(err: unknown): boolean {
  return Boolean(err && typeof err === 'object' && (err as { code?: string }).code === '23505');
}

export interface NeonSessionCreated {
  token: string;
  tokenHash: string;
  uid: string;
  username: string;
  createdAt: Date;
  expiresAt: Date;
}

export interface NeonSessionRecord {
  tokenHash: string;
  uid: string;
  username: string;
  createdAt: Date;
  expiresAt: Date;
  revokedAt: Date | null;
}

export interface AdminAuditLogInput {
  actor: string;
  action: string;
  targetId?: string | null;
  details?: Record<string, unknown>;
}

export interface AdminAuditLogRecord extends AdminAuditLogInput {
  id: string;
  createdAt: string;
}

export interface ExternalDeletionCleanupResult {
  verified: boolean;
  error?: string;
}

export interface AccountDeletionOutcome {
  ok: boolean;
  state: AccountDeletionState;
  neonDeleted: boolean;
  externalVerified: boolean;
  reviewsDeleted: number;
  sessionsRevoked: number;
  error?: string;
}

const SCRYPT_RE = /^\$scrypt\$[0-9]+\$[0-9]+\$[0-9]+\$[0-9a-f]+\$[0-9a-f]+$/;
const SHA256_RE = /^[0-9a-f]{64}$/;
const UID_RE = /^[A-Za-z0-9_-]{4,128}$/;

export class NeonHabimoraRepository {
  constructor(private readonly pool: SqlPool) {}

  private async withTransaction<T>(fn: (client: SqlClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await fn(client);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      try {
        await client.query('ROLLBACK');
      } catch {
        // Preserve original error
      }
      throw err;
    } finally {
      client.release?.();
    }
  }

  // --- Username Availability ---
  async isUsernameAvailable(usernameOrNormalized: string): Promise<boolean> {
    const normalized = normalizeUsername(usernameOrNormalized);
    if (!normalized) return false;
    const res = await this.pool.query<{ exists_flag: number }>(
      'SELECT 1 AS exists_flag FROM public.usernames WHERE normalized_username = $1 LIMIT 1',
      [normalized]
    );
    return res.rows.length === 0;
  }

  // --- Registration (Atomic, Race-Condition Safe via PK + Composite FK) ---
  async registerUser(
    username: string,
    passwordHash: string,
    recoveryKeyHash: string
  ): Promise<{ uid: string; account: AuthAccountRecord }> {
    const trimmed = username.trim();
    const normalized = normalizeUsername(trimmed);
    if (!SCRYPT_RE.test(passwordHash)) {
      throw makeCodedError('Password hash must use $scrypt$ format.', 'INVALID_PASSWORD_HASH');
    }
    if (!SHA256_RE.test(recoveryKeyHash)) {
      throw makeCodedError('Recovery key hash must be a 64-character SHA-256 hex digest.', 'INVALID_RECOVERY_HASH');
    }
    const uid = `usr_${crypto.randomBytes(12).toString('hex')}`;
    const account = await this.insertAccountAndUsername(uid, trimmed, normalized, passwordHash, recoveryKeyHash, 'password');
    return { uid, account };
  }

  async registerUserWithExistingUid(
    uid: string,
    username: string,
    passwordHash: string,
    recoveryKeyHash: string
  ): Promise<AuthAccountRecord> {
    if (!UID_RE.test(uid)) {
      throw makeCodedError('Invalid UID format.', 'INVALID_UID');
    }
    const trimmed = username.trim();
    const normalized = normalizeUsername(trimmed);
    if (!SCRYPT_RE.test(passwordHash)) {
      throw makeCodedError('Password hash must use $scrypt$ format.', 'INVALID_PASSWORD_HASH');
    }
    if (!SHA256_RE.test(recoveryKeyHash)) {
      throw makeCodedError('Recovery key hash must be a 64-character SHA-256 hex digest.', 'INVALID_RECOVERY_HASH');
    }
    return this.insertAccountAndUsername(uid, trimmed, normalized, passwordHash, recoveryKeyHash, 'google_linked');
  }

  private async insertAccountAndUsername(
    uid: string,
    username: string,
    normalizedUsername: string,
    passwordHash: string,
    recoveryKeyHash: string,
    originProvider: 'password' | 'google_linked'
  ): Promise<AuthAccountRecord> {
    try {
      return await this.withTransaction(async (client) => {
        const lockRes = await client.query<{ state: string }>(
          'SELECT state FROM public.account_deletions WHERE uid = $1 FOR UPDATE',
          [uid]
        );
        if (lockRes.rows.length > 0 && lockRes.rows[0].state !== 'completed') {
          throw makeCodedError('Account is locked pending permanent deletion.', 'ACCOUNT_DELETION_LOCKED');
        }

        const accRes = await client.query<{
          uid: string;
          username: string;
          normalized_username: string;
          password_hash: string;
          recovery_key_hash: string;
          created_at: string | Date;
          updated_at: string | Date;
        }>(
          `INSERT INTO public.auth_accounts
            (uid, username, normalized_username, password_hash, recovery_key_hash, origin_provider, status)
           VALUES ($1, $2, $3, $4, $5, $6, 'active')
           RETURNING uid, username, normalized_username, password_hash, recovery_key_hash, created_at, updated_at`,
          [uid, username, normalizedUsername, passwordHash, recoveryKeyHash, originProvider]
        );

        await client.query(
          `INSERT INTO public.usernames (normalized_username, uid, username)
           VALUES ($1, $2, $3)`,
          [normalizedUsername, uid, username]
        );

        const row = accRes.rows[0];
        return {
          uid: row.uid,
          username: row.username,
          normalizedUsername: row.normalized_username,
          passwordHash: row.password_hash,
          recoveryKeyHash: row.recovery_key_hash,
          createdAt: new Date(row.created_at).toISOString(),
          updatedAt: new Date(row.updated_at).toISOString(),
        };
      });
    } catch (err) {
      if (isPgUniqueViolation(err)) {
        const msg = String((err as { constraint?: string; message?: string }).constraint || '');
        if (msg.includes('pkey') && msg.includes('auth_accounts')) {
          throw makeCodedError('Account already has credentials configured.', 'ACCOUNT_EXISTS');
        }
        throw makeCodedError('Username already taken.', 'USERNAME_TAKEN');
      }
      throw err;
    }
  }

  // --- Account Lookups ---
  async findAccountByUsername(usernameOrNormalized: string): Promise<AuthAccountRecord | null> {
    const normalized = normalizeUsername(usernameOrNormalized);
    const res = await this.pool.query<{
      uid: string;
      username: string;
      normalized_username: string;
      password_hash: string;
      recovery_key_hash: string;
      created_at: string | Date;
      updated_at: string | Date;
    }>(
      `SELECT a.uid, a.username, a.normalized_username, a.password_hash, a.recovery_key_hash, a.created_at, a.updated_at
       FROM public.usernames u
       JOIN public.auth_accounts a
         ON a.uid = u.uid AND a.normalized_username = u.normalized_username
       WHERE u.normalized_username = $1
       LIMIT 1`,
      [normalized]
    );
    if (res.rows.length === 0) return null;
    const row = res.rows[0];
    return {
      uid: row.uid,
      username: row.username,
      normalizedUsername: row.normalized_username,
      passwordHash: row.password_hash,
      recoveryKeyHash: row.recovery_key_hash,
      createdAt: new Date(row.created_at).toISOString(),
      updatedAt: new Date(row.updated_at).toISOString(),
    };
  }

  async findAccountByUid(uid: string): Promise<AuthAccountRecord | null> {
    const res = await this.pool.query<{
      uid: string;
      username: string;
      normalized_username: string;
      password_hash: string;
      recovery_key_hash: string;
      created_at: string | Date;
      updated_at: string | Date;
    }>(
      `SELECT uid, username, normalized_username, password_hash, recovery_key_hash, created_at, updated_at
       FROM public.auth_accounts
       WHERE uid = $1
       LIMIT 1`,
      [uid]
    );
    if (res.rows.length === 0) return null;
    const row = res.rows[0];
    return {
      uid: row.uid,
      username: row.username,
      normalizedUsername: row.normalized_username,
      passwordHash: row.password_hash,
      recoveryKeyHash: row.recovery_key_hash,
      createdAt: new Date(row.created_at).toISOString(),
      updatedAt: new Date(row.updated_at).toISOString(),
    };
  }

  // --- Atomic Username Rename (Composite FK ON UPDATE CASCADE) ---
  async changeUsername(uid: string, newUsername: string): Promise<{ username: string; normalizedUsername: string }> {
    const trimmed = newUsername.trim();
    const newNorm = normalizeUsername(trimmed);
    try {
      return await this.withTransaction(async (client) => {
        const locked = await client.query<{ state: string }>(
          'SELECT state FROM public.account_deletions WHERE uid = $1',
          [uid]
        );
        if (locked.rows.length > 0 && locked.rows[0].state !== 'completed') {
          throw makeCodedError('Account is locked pending permanent deletion.', 'ACCOUNT_DELETION_LOCKED');
        }

        const updated = await client.query<{ uid: string }>(
          `UPDATE public.auth_accounts
           SET username = $2, normalized_username = $3, updated_at = NOW()
           WHERE uid = $1
           RETURNING uid`,
          [uid, trimmed, newNorm]
        );
        if (updated.rows.length === 0) {
          throw makeCodedError('Account not found.', 'ACCOUNT_NOT_FOUND');
        }
        // Composite FK ON UPDATE CASCADE updates usernames.normalized_username automatically;
        // sync display casing explicitly.
        await client.query(
          `UPDATE public.usernames SET username = $2 WHERE uid = $1 AND normalized_username = $3`,
          [uid, trimmed, newNorm]
        );
        return { username: trimmed, normalizedUsername: newNorm };
      });
    } catch (err) {
      if (isPgUniqueViolation(err)) {
        throw makeCodedError('Username already taken.', 'USERNAME_TAKEN');
      }
      throw err;
    }
  }

  // --- Password Update & Recovery Key Rotation ---
  async updatePassword(uid: string, newPasswordHash: string): Promise<void> {
    if (!SCRYPT_RE.test(newPasswordHash)) {
      throw makeCodedError('Password hash must use $scrypt$ format.', 'INVALID_PASSWORD_HASH');
    }
    const locked = await this.isAccountDeletionLocked(uid);
    if (locked) {
      throw makeCodedError('Account is locked pending permanent deletion.', 'ACCOUNT_DELETION_LOCKED');
    }
    await this.pool.query(
      `UPDATE public.auth_accounts SET password_hash = $2, updated_at = NOW() WHERE uid = $1`,
      [uid, newPasswordHash]
    );
  }

  async resetPasswordWithRecoveryKey(
    usernameOrNormalized: string,
    rawRecoveryKey: string,
    newPasswordHash: string,
    newRecoveryKeyHash: string
  ): Promise<{ uid: string; username: string }> {
    if (!SCRYPT_RE.test(newPasswordHash) || !SHA256_RE.test(newRecoveryKeyHash)) {
      throw makeCodedError('Invalid credential hash format.', 'INVALID_CREDENTIAL_HASH');
    }
    const normalized = normalizeUsername(usernameOrNormalized);
    return this.withTransaction(async (client) => {
      const res = await client.query<{
        uid: string;
        username: string;
        recovery_key_hash: string;
        status: string;
      }>(
        `SELECT uid, username, recovery_key_hash, status
         FROM public.auth_accounts
         WHERE normalized_username = $1
         FOR UPDATE`,
        [normalized]
      );
      if (res.rows.length === 0) {
        throw makeCodedError('Invalid recovery credentials.', 'INVALID_RECOVERY');
      }
      const acc = res.rows[0];
      if (acc.status === 'pending_deletion') {
        throw makeCodedError('Account is locked pending permanent deletion.', 'ACCOUNT_DELETION_LOCKED');
      }
      const delRes = await client.query<{ state: string }>(
        'SELECT state FROM public.account_deletions WHERE uid = $1',
        [acc.uid]
      );
      if (delRes.rows.length > 0 && delRes.rows[0].state !== 'completed') {
        throw makeCodedError('Account is locked pending permanent deletion.', 'ACCOUNT_DELETION_LOCKED');
      }
      if (!verifyRecoveryKey(rawRecoveryKey, acc.recovery_key_hash)) {
        throw makeCodedError('Invalid recovery credentials.', 'INVALID_RECOVERY');
      }

      await client.query(
        `UPDATE public.auth_accounts
         SET password_hash = $2, recovery_key_hash = $3, updated_at = NOW()
         WHERE uid = $1`,
        [acc.uid, newPasswordHash, newRecoveryKeyHash]
      );
      // Revoke all existing sessions after password recovery for security
      await client.query(
        `UPDATE public.auth_sessions SET revoked_at = NOW() WHERE uid = $1 AND revoked_at IS NULL`,
        [acc.uid]
      );
      return { uid: acc.uid, username: acc.username };
    });
  }

  // --- Sessions (Hashed SHA-256 Token Digests Only) ---
  async createSession(
    uid: string,
    username: string,
    ip?: string,
    userAgent?: string,
    ttlMs = 30 * 24 * 60 * 60 * 1000
  ): Promise<NeonSessionCreated> {
    if (await this.isAccountDeletionLocked(uid)) {
      throw makeCodedError('Account is locked pending permanent deletion.', 'ACCOUNT_DELETION_LOCKED');
    }
    const token = `hbm_ses_${crypto.randomBytes(32).toString('hex')}`;
    const tokenHash = hashSessionToken(token);
    const createdAt = new Date();
    const expiresAt = new Date(createdAt.getTime() + ttlMs);
    await this.pool.query(
      `INSERT INTO public.auth_sessions (token_hash, uid, username, created_at, expires_at, ip, user_agent)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        tokenHash,
        uid,
        username.slice(0, 32),
        createdAt.toISOString(),
        expiresAt.toISOString(),
        ip ? ip.slice(0, 64) : null,
        userAgent ? userAgent.slice(0, 300) : null,
      ]
    );
    return { token, tokenHash, uid, username, createdAt, expiresAt };
  }

  async verifySession(
    rawToken: string,
    options: { allowLockedDeletionRetry?: boolean } = {}
  ): Promise<NeonSessionRecord | null> {
    if (!rawToken || !rawToken.startsWith('hbm_ses_')) return null;
    const tokenHash = hashSessionToken(rawToken);
    const res = await this.pool.query<{
      token_hash: string;
      uid: string;
      username: string;
      created_at: string | Date;
      expires_at: string | Date;
      revoked_at: string | Date | null;
      account_status: string | null;
      deletion_state: string | null;
    }>(
      `SELECT s.token_hash, s.uid, s.username, s.created_at, s.expires_at, s.revoked_at,
              a.status AS account_status, d.state AS deletion_state
       FROM public.auth_sessions s
       LEFT JOIN public.auth_accounts a ON a.uid = s.uid
       LEFT JOIN public.account_deletions d ON d.uid = s.uid
       WHERE s.token_hash = $1
       LIMIT 1`,
      [tokenHash]
    );
    if (res.rows.length === 0) return null;
    const row = res.rows[0];
    const expiresAt = new Date(row.expires_at);
    const revokedAt = row.revoked_at ? new Date(row.revoked_at) : null;
    if (revokedAt) return null;
    if (expiresAt.getTime() <= Date.now()) return null;

    const locked =
      row.account_status === 'pending_deletion' ||
      (row.deletion_state !== null && row.deletion_state !== 'completed');
    if (locked && !options.allowLockedDeletionRetry) return null;

    return {
      tokenHash: row.token_hash,
      uid: row.uid,
      username: row.username,
      createdAt: new Date(row.created_at),
      expiresAt,
      revokedAt,
    };
  }

  async revokeSession(rawToken: string): Promise<void> {
    if (!rawToken || !rawToken.startsWith('hbm_ses_')) return;
    const tokenHash = hashSessionToken(rawToken);
    await this.pool.query(
      `UPDATE public.auth_sessions SET revoked_at = NOW() WHERE token_hash = $1 AND revoked_at IS NULL`,
      [tokenHash]
    );
  }

  async revokeAllUserSessions(uid: string): Promise<number> {
    const res = await this.pool.query(
      `UPDATE public.auth_sessions SET revoked_at = NOW() WHERE uid = $1 AND revoked_at IS NULL`,
      [uid]
    );
    return res.rowCount ?? 0;
  }

  // --- Isolated Per-User Data Store (Google-only & Password UIDs) ---
  async getUserData(uid: string): Promise<UserDataStore> {
    if (await this.isAccountDeletionLocked(uid)) {
      throw makeCodedError('Account is locked pending permanent deletion.', 'ACCOUNT_DELETION_LOCKED');
    }
    const res = await this.pool.query<{ data_key: string; payload: unknown }>(
      'SELECT data_key, payload FROM public.user_data WHERE uid = $1',
      [uid]
    );
    const out: UserDataStore = {};
    for (const row of res.rows) {
      if (ALLOWED_USER_DATA_KEYS.has(row.data_key as keyof UserDataStore)) {
        (out as Record<string, unknown>)[row.data_key] = row.payload;
      }
    }
    return out;
  }

  async saveUserDataKey(uid: string, dataKey: keyof UserDataStore, payload: unknown): Promise<void> {
    if (!ALLOWED_USER_DATA_KEYS.has(dataKey)) {
      throw makeCodedError(`Disallowed user data key: ${String(dataKey)}`, 'INVALID_DATA_KEY');
    }
    if (await this.isAccountDeletionLocked(uid)) {
      throw makeCodedError('Account is locked pending permanent deletion.', 'ACCOUNT_DELETION_LOCKED');
    }
    await this.pool.query(
      `INSERT INTO public.user_data (uid, data_key, payload, updated_at)
       VALUES ($1, $2, $3::jsonb, NOW())
       ON CONFLICT (uid, data_key)
       DO UPDATE SET payload = EXCLUDED.payload, updated_at = NOW()`,
      [uid, dataKey, JSON.stringify(payload)]
    );
  }

  async deleteUserDataKey(uid: string, dataKey: keyof UserDataStore): Promise<void> {
    if (!ALLOWED_USER_DATA_KEYS.has(dataKey)) {
      throw makeCodedError(`Disallowed user data key: ${String(dataKey)}`, 'INVALID_DATA_KEY');
    }
    await this.pool.query('DELETE FROM public.user_data WHERE uid = $1 AND data_key = $2', [uid, dataKey]);
  }

  // --- Reviews (Hard-Deleted on Permanent Account Deletion) ---
  async addReview(input: Omit<UserReviewRecord, 'id' | 'createdAt'>): Promise<UserReviewRecord> {
    const id = `rev_${crypto.randomBytes(8).toString('hex')}`;
    const comment = input.comment.slice(0, 600);
    const displayLabel = input.displayLabel.slice(0, 40) || 'Habimora user';
    const uid = input.uid ?? null;
    const res = await this.pool.query<{ created_at: string | Date }>(
      `INSERT INTO public.user_reviews (id, uid, rating, category, comment, display_label, auth_provider)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING created_at`,
      [id, uid, input.rating, input.category, comment, displayLabel, input.authProvider]
    );
    return {
      id,
      ...(uid ? { uid } : {}),
      rating: input.rating,
      category: input.category,
      comment,
      displayLabel,
      authProvider: input.authProvider,
      createdAt: new Date(res.rows[0].created_at).toISOString(),
    };
  }

  async listReviews(): Promise<UserReviewRecord[]> {
    const res = await this.pool.query<{
      id: string;
      uid: string | null;
      rating: number;
      category: UserReviewRecord['category'];
      comment: string;
      display_label: string;
      auth_provider: UserReviewRecord['authProvider'];
      created_at: string | Date;
    }>(
      `SELECT id, uid, rating, category, comment, display_label, auth_provider, created_at
       FROM public.user_reviews
       ORDER BY created_at DESC
       LIMIT 500`
    );
    return res.rows.map((r) => ({
      id: r.id,
      ...(r.uid ? { uid: r.uid } : {}),
      rating: r.rating as 1 | 2 | 3 | 4 | 5,
      category: r.category,
      comment: r.comment,
      displayLabel: r.display_label,
      authProvider: r.auth_provider,
      createdAt: new Date(r.created_at).toISOString(),
    }));
  }

  // --- Admin Credentials, Hashed Admin Sessions & Audit Logs ---
  async getAdminCredentials(): Promise<AdminCredentialsRecord | null> {
    const res = await this.pool.query<{
      username: string;
      normalized_username: string;
      password_hash: string;
      claimed_at: string | Date;
    }>(
      'SELECT username, normalized_username, password_hash, claimed_at FROM public.admin_credentials WHERE id = 1 LIMIT 1'
    );
    if (res.rows.length === 0) return null;
    const row = res.rows[0];
    return {
      username: row.username,
      normalizedUsername: row.normalized_username,
      passwordHash: row.password_hash,
      claimedAt: new Date(row.claimed_at).toISOString(),
    };
  }

  async claimAdminCredentials(username: string, passwordHash: string): Promise<AdminCredentialsRecord> {
    if (!SCRYPT_RE.test(passwordHash)) {
      throw makeCodedError('Password hash must use $scrypt$ format.', 'INVALID_PASSWORD_HASH');
    }
    const trimmed = username.trim();
    const normalized = normalizeUsername(trimmed);
    try {
      const res = await this.pool.query<{ claimed_at: string | Date }>(
        `INSERT INTO public.admin_credentials (id, username, normalized_username, password_hash)
         VALUES (1, $1, $2, $3)
         RETURNING claimed_at`,
        [trimmed, normalized, passwordHash]
      );
      return {
        username: trimmed,
        normalizedUsername: normalized,
        passwordHash,
        claimedAt: new Date(res.rows[0].claimed_at).toISOString(),
      };
    } catch (err) {
      if (isPgUniqueViolation(err)) {
        throw makeCodedError('Admin account has already been configured.', 'ADMIN_ALREADY_CLAIMED');
      }
      throw err;
    }
  }

  async createAdminSession(username: string, ttlMs = 12 * 60 * 60 * 1000): Promise<{ token: string; expiresAt: Date }> {
    const token = `hbm_adm_${crypto.randomBytes(32).toString('hex')}`;
    const tokenHash = hashSessionToken(token);
    const createdAt = new Date();
    const expiresAt = new Date(createdAt.getTime() + ttlMs);
    await this.pool.query(
      `INSERT INTO public.admin_sessions (token_hash, username, created_at, expires_at)
       VALUES ($1, $2, $3, $4)`,
      [tokenHash, username.slice(0, 64), createdAt.toISOString(), expiresAt.toISOString()]
    );
    return { token, expiresAt };
  }

  async verifyAdminSession(rawToken: string): Promise<{ username: string; expiresAt: Date } | null> {
    if (!rawToken || !rawToken.startsWith('hbm_adm_')) return null;
    const tokenHash = hashSessionToken(rawToken);
    const res = await this.pool.query<{ username: string; expires_at: string | Date; revoked_at: string | Date | null }>(
      `SELECT username, expires_at, revoked_at FROM public.admin_sessions WHERE token_hash = $1 LIMIT 1`,
      [tokenHash]
    );
    if (res.rows.length === 0) return null;
    const row = res.rows[0];
    if (row.revoked_at) return null;
    const expiresAt = new Date(row.expires_at);
    if (expiresAt.getTime() <= Date.now()) return null;
    return { username: row.username, expiresAt };
  }

  async revokeAdminSession(rawToken: string): Promise<void> {
    if (!rawToken || !rawToken.startsWith('hbm_adm_')) return;
    await this.pool.query(
      'UPDATE public.admin_sessions SET revoked_at = NOW() WHERE token_hash = $1 AND revoked_at IS NULL',
      [hashSessionToken(rawToken)]
    );
  }

  async appendAdminAuditLog(input: AdminAuditLogInput): Promise<AdminAuditLogRecord> {
    const id = `aud_${crypto.randomBytes(8).toString('hex')}`;
    const res = await this.pool.query<{ created_at: string | Date }>(
      `INSERT INTO public.admin_audit_logs (id, actor, action, target_id, details)
       VALUES ($1, $2, $3, $4, $5::jsonb)
       RETURNING created_at`,
      [
        id,
        input.actor.slice(0, 128),
        input.action.slice(0, 64),
        input.targetId ? input.targetId.slice(0, 140) : null,
        JSON.stringify(input.details ?? {}),
      ]
    );
    return {
      id,
      actor: input.actor,
      action: input.action,
      targetId: input.targetId ?? null,
      details: input.details ?? {},
      createdAt: new Date(res.rows[0].created_at).toISOString(),
    };
  }

  // --- Durable Account Deletion State Machine ---
  async getDeletionState(uid: string): Promise<AccountDeletionRecord | null> {
    const res = await this.pool.query<{
      uid: string;
      provider: AccountDeletionRecord['provider'];
      state: AccountDeletionState;
      attempt_count: number;
      last_error: string | null;
      requested_at: string | Date;
      updated_at: string | Date;
      completed_at: string | Date | null;
    }>('SELECT * FROM public.account_deletions WHERE uid = $1 LIMIT 1', [uid]);
    if (res.rows.length === 0) return null;
    const r = res.rows[0];
    return {
      uid: r.uid,
      provider: r.provider,
      state: r.state,
      attemptCount: r.attempt_count,
      lastError: r.last_error,
      requestedAt: new Date(r.requested_at).toISOString(),
      updatedAt: new Date(r.updated_at).toISOString(),
      completedAt: r.completed_at ? new Date(r.completed_at).toISOString() : null,
    };
  }

  async isAccountDeletionLocked(uid: string): Promise<boolean> {
    const rec = await this.getDeletionState(uid);
    if (rec && rec.state !== 'completed') return true;
    const acc = await this.pool.query<{ status: string }>(
      'SELECT status FROM public.auth_accounts WHERE uid = $1 LIMIT 1',
      [uid]
    );
    return acc.rows[0]?.status === 'pending_deletion';
  }

  private async upsertDeletionState(
    uid: string,
    provider: AccountDeletionRecord['provider'],
    state: AccountDeletionState,
    lastError?: string | null
  ): Promise<void> {
    const cleanErr = lastError ? lastError.slice(0, 300) : null;
    await this.pool.query(
      `INSERT INTO public.account_deletions (uid, provider, state, attempt_count, last_error, completed_at)
       VALUES ($1, $2, $3, 1, $4, CASE WHEN $3 = 'completed' THEN NOW() ELSE NULL END)
       ON CONFLICT (uid) DO UPDATE SET
         provider = EXCLUDED.provider,
         state = EXCLUDED.state,
         attempt_count = public.account_deletions.attempt_count + CASE WHEN EXCLUDED.state = 'completed' THEN 0 ELSE 1 END,
         last_error = EXCLUDED.last_error,
         updated_at = NOW(),
         completed_at = CASE WHEN EXCLUDED.state = 'completed' THEN NOW() ELSE public.account_deletions.completed_at END`,
      [uid, provider, state, cleanErr]
    );
  }

  /**
   * Idempotent cross-system permanent account deletion.
   * Never marks 'completed' until BOTH Neon and any required external cleanup confirm completion.
   */
  async executeAccountDeletion(
    uid: string,
    provider: AccountDeletionRecord['provider'],
    externalCleanup?: (uid: string) => Promise<ExternalDeletionCleanupResult>
  ): Promise<AccountDeletionOutcome> {
    // 1. Immediately lock account & record durable pending state
    await this.upsertDeletionState(uid, provider, 'pending', null);
    await this.pool.query(
      `UPDATE public.auth_accounts SET status = 'pending_deletion', deletion_requested_at = COALESCE(deletion_requested_at, NOW()), updated_at = NOW() WHERE uid = $1`,
      [uid]
    );
    const sessionsRevoked = await this.revokeAllUserSessions(uid);

    // 2. Transactional Neon hard deletion (idempotent on retry)
    let reviewsDeleted = 0;
    try {
      await this.withTransaction(async (client) => {
        await client.query('DELETE FROM public.user_data WHERE uid = $1', [uid]);
        const revRes = await client.query('DELETE FROM public.user_reviews WHERE uid = $1', [uid]);
        reviewsDeleted = revRes.rowCount ?? 0;
        await client.query('DELETE FROM public.auth_sessions WHERE uid = $1', [uid]);
        await client.query('DELETE FROM public.usernames WHERE uid = $1', [uid]);
        await client.query('DELETE FROM public.auth_accounts WHERE uid = $1', [uid]);
      });
      await this.upsertDeletionState(uid, provider, 'neon_deleted', null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Neon deletion failed.';
      await this.upsertDeletionState(uid, provider, 'neon_failed', msg);
      return {
        ok: false,
        state: 'neon_failed',
        neonDeleted: false,
        externalVerified: false,
        reviewsDeleted: 0,
        sessionsRevoked,
        error: msg,
      };
    }

    // 3. External cleanup / verification (Firebase Auth + Firestore)
    const requiresExternal = provider === 'google' || provider === 'google_linked';
    let externalVerified = !requiresExternal;
    if (externalCleanup) {
      try {
        const extRes = await externalCleanup(uid);
        if (!extRes.verified) {
          const msg = extRes.error || 'External Firebase cleanup could not be verified.';
          await this.upsertDeletionState(uid, provider, 'firebase_failed', msg);
          return {
            ok: false,
            state: 'firebase_failed',
            neonDeleted: true,
            externalVerified: false,
            reviewsDeleted,
            sessionsRevoked,
            error: msg,
          };
        }
        externalVerified = true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Firebase cleanup failed.';
        await this.upsertDeletionState(uid, provider, 'firebase_failed', msg);
        return {
          ok: false,
          state: 'firebase_failed',
          neonDeleted: true,
          externalVerified: false,
          reviewsDeleted,
          sessionsRevoked,
          error: msg,
        };
      }
    } else if (requiresExternal) {
      const msg = 'Firebase Admin cleanup verifier unavailable; completion not yet confirmed.';
      await this.upsertDeletionState(uid, provider, 'firebase_failed', msg);
      return {
        ok: false,
        state: 'firebase_failed',
        neonDeleted: true,
        externalVerified: false,
        reviewsDeleted,
        sessionsRevoked,
        error: msg,
      };
    }

    // 4. Mark completed ONLY after all required systems confirm completion
    await this.upsertDeletionState(uid, provider, 'completed', null);
    return {
      ok: true,
      state: 'completed',
      neonDeleted: true,
      externalVerified,
      reviewsDeleted,
      sessionsRevoked,
    };
  }
}

/**
 * Lazy factory for production Neon pool.
 * Returns null when USE_NEON_AUTH !== 'true' or DATABASE_URL is absent.
 */
export async function createNeonRepositoryIfEnabled(
  env: NodeJS.ProcessEnv = process.env
): Promise<NeonHabimoraRepository | null> {
  if (!isNeonAuthEnabled(env)) return null;
  const { Pool } = await import('@neondatabase/serverless');
  const pool = new Pool({ connectionString: env.DATABASE_URL });
  return new NeonHabimoraRepository(pool as unknown as SqlPool);
}
