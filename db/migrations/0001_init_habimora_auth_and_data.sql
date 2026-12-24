-- Habimora Migration 0001: Core Persistent Backend Tables (public schema only)
-- Status: PROPOSED (REV 2) — DO NOT EXECUTE WITHOUT EXPLICIT APPROVAL
-- Safety:
--   * Strictly additive (CREATE TABLE IF NOT EXISTS / CREATE INDEX IF NOT EXISTS)
--   * Runs inside a single transaction (BEGIN ... COMMIT)
--   * Verifies pre-existing table columns/types/constraints via DO $$ guard; aborts & rolls back on mismatch
--   * Never touches, alters, or deletes the existing neon_auth schema
--   * Never stores plaintext session tokens (SHA-256 hex digests only)
--   * Preserves existing $scrypt$N$r$p$salt$hex password hashes and SHA-256 recovery key hashes verbatim
--   * Composite FK enforces 1:1 consistency between auth_accounts and usernames (atomic ON UPDATE CASCADE)
--   * Deletion policy: PERMANENTLY DELETE user_reviews WHERE uid = $1 (never anonymize/retain)
--   * Safe cross-system deletion: account_deletions tracks pending/failed states & blocks access immediately
--
-- Execution note:
--   Run via psql or Neon Pool single-session client (do NOT split across stateless HTTP neon() calls).

BEGIN;

-- 1. Migration Version Registry
CREATE TABLE IF NOT EXISTS public.schema_migrations (
  version     TEXT        PRIMARY KEY,
  description TEXT        NOT NULL,
  applied_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Auth Accounts (password credentials for usr_* accounts AND Firebase UIDs that link a username/password)
CREATE TABLE IF NOT EXISTS public.auth_accounts (
  uid                   TEXT        PRIMARY KEY CHECK (length(uid) BETWEEN 4 AND 128 AND uid ~ '^[A-Za-z0-9_-]+$'),
  username              TEXT        NOT NULL CHECK (length(username) BETWEEN 3 AND 32 AND username ~ '^[A-Za-z0-9_.-]+$'),
  normalized_username   TEXT        NOT NULL UNIQUE CHECK (length(normalized_username) BETWEEN 3 AND 32 AND normalized_username = lower(normalized_username) AND normalized_username ~ '^[a-z0-9_.-]+$'),
  password_hash         TEXT        NOT NULL CHECK (password_hash ~ '^\$scrypt\$[0-9]+\$[0-9]+\$[0-9]+\$[0-9a-f]+\$[0-9a-f]+$'),
  recovery_key_hash     CHAR(64)    NOT NULL CHECK (recovery_key_hash ~ '^[0-9a-f]{64}$'),
  origin_provider       TEXT        NOT NULL DEFAULT 'password' CHECK (origin_provider IN ('password', 'google_linked')),
  status                TEXT        NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'pending_deletion')),
  deletion_requested_at TIMESTAMPTZ NULL,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_auth_accounts_uid_norm UNIQUE (uid, normalized_username)
);

CREATE INDEX IF NOT EXISTS idx_auth_accounts_updated_at
  ON public.auth_accounts (updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_auth_accounts_pending_deletion
  ON public.auth_accounts (deletion_requested_at)
  WHERE status = 'pending_deletion';

-- 3. Username Reservation Table (composite FK prevents drift from auth_accounts; ON UPDATE CASCADE enables atomic rename)
CREATE TABLE IF NOT EXISTS public.usernames (
  normalized_username TEXT        PRIMARY KEY CHECK (length(normalized_username) BETWEEN 3 AND 32 AND normalized_username = lower(normalized_username) AND normalized_username ~ '^[a-z0-9_.-]+$'),
  uid                 TEXT        NOT NULL UNIQUE CHECK (length(uid) BETWEEN 4 AND 128 AND uid ~ '^[A-Za-z0-9_-]+$'),
  username            TEXT        NOT NULL CHECK (length(username) BETWEEN 3 AND 32 AND username ~ '^[A-Za-z0-9_.-]+$'),
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_usernames_auth_account_pair
    FOREIGN KEY (uid, normalized_username)
    REFERENCES public.auth_accounts (uid, normalized_username)
    ON UPDATE CASCADE
    ON DELETE CASCADE
);

-- 4. Persistent User Sessions (hashed opaque tokens; survives Vercel restarts & multi-instance routing)
CREATE TABLE IF NOT EXISTS public.auth_sessions (
  token_hash CHAR(64)    PRIMARY KEY CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  uid        TEXT        NOT NULL REFERENCES public.auth_accounts(uid) ON DELETE CASCADE,
  username   TEXT        NOT NULL CHECK (length(username) BETWEEN 3 AND 32),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ NULL,
  ip         TEXT        NULL CHECK (ip IS NULL OR length(ip) <= 64),
  user_agent TEXT        NULL CHECK (user_agent IS NULL OR length(user_agent) <= 300),
  CHECK (expires_at > created_at)
);

CREATE INDEX IF NOT EXISTS idx_auth_sessions_uid
  ON public.auth_sessions (uid);

CREATE INDEX IF NOT EXISTS idx_auth_sessions_active_expiry
  ON public.auth_sessions (expires_at)
  WHERE revoked_at IS NULL;

-- 5. Per-User Isolated Application Data Store (strictly partitioned by uid + allowlisted data_key)
-- Note: uid is intentionally NOT foreign-keyed solely to auth_accounts so Google-only Firebase UIDs
-- can store server-side records without creating a password account.
-- Deletion transaction explicitly deletes all rows WHERE uid = $1.
CREATE TABLE IF NOT EXISTS public.user_data (
  uid        TEXT        NOT NULL CHECK (length(uid) BETWEEN 4 AND 128 AND uid ~ '^[A-Za-z0-9_-]+$'),
  data_key   TEXT        NOT NULL CHECK (data_key IN (
               'profile', 'habits', 'entries',
               'workoutRoutines', 'customExercises', 'workoutSessions', 'workoutSchedules',
               'spaces', 'routines', 'goals', 'focusSessions', 'journal', 'blocked',
               'subscription', 'publicProfile',
               'medications', 'medicationLogs', 'healthAuditLogs', 'healthVault',
               'wellnessProfile', 'waterLogs', 'stepLogs', 'sleepLogs',
               'aiChats'
             )),
  payload    JSONB       NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (uid, data_key)
);

CREATE INDEX IF NOT EXISTS idx_user_data_uid
  ON public.user_data (uid);

-- 6. User Ratings & Reviews (Admin-viewable only via server-side RBAC)
-- Policy: uid is nullable ONLY for anonymous or pre-migration legacy reviews.
-- Signed-in reviews store uid; permanent account deletion runs:
--   DELETE FROM public.user_reviews WHERE uid = $1;
CREATE TABLE IF NOT EXISTS public.user_reviews (
  id            TEXT        PRIMARY KEY CHECK (id ~ '^rev_[0-9a-f]{16}$'),
  uid           TEXT        NULL CHECK (uid IS NULL OR (length(uid) BETWEEN 4 AND 128 AND uid ~ '^[A-Za-z0-9_-]+$')),
  rating        SMALLINT    NOT NULL CHECK (rating BETWEEN 1 AND 5),
  category      TEXT        NOT NULL CHECK (category IN ('overall', 'habits', 'health', 'workouts', 'ai_coach', 'design')),
  comment       TEXT        NOT NULL DEFAULT '' CHECK (length(comment) <= 600),
  display_label TEXT        NOT NULL DEFAULT 'Habimora user' CHECK (length(display_label) <= 40),
  auth_provider TEXT        NOT NULL CHECK (auth_provider IN ('google', 'password', 'anon')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_reviews_created_at
  ON public.user_reviews (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_user_reviews_uid
  ON public.user_reviews (uid)
  WHERE uid IS NOT NULL;

-- 7. Cross-System Account Deletion & Access-Lock State Machine
-- Blocks access immediately for BOTH Google-only and password accounts while deletion runs or retries.
CREATE TABLE IF NOT EXISTS public.account_deletions (
  uid           TEXT        PRIMARY KEY CHECK (length(uid) BETWEEN 4 AND 128 AND uid ~ '^[A-Za-z0-9_-]+$'),
  provider      TEXT        NOT NULL CHECK (provider IN ('password', 'google', 'google_linked')),
  state         TEXT        NOT NULL CHECK (state IN ('pending', 'neon_deleted', 'firebase_failed', 'neon_failed', 'completed')),
  attempt_count INTEGER     NOT NULL DEFAULT 1 CHECK (attempt_count >= 1),
  last_error    TEXT        NULL CHECK (last_error IS NULL OR length(last_error) <= 300),
  requested_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at  TIMESTAMPTZ NULL
);

CREATE INDEX IF NOT EXISTS idx_account_deletions_incomplete
  ON public.account_deletions (updated_at)
  WHERE state IN ('pending', 'neon_deleted', 'firebase_failed', 'neon_failed');

-- 8. Admin Fallback Credentials (single-row table; env secrets ADMIN_USERNAME/ADMIN_PASSWORD always override)
CREATE TABLE IF NOT EXISTS public.admin_credentials (
  id                  SMALLINT    PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  username            TEXT        NOT NULL CHECK (length(username) BETWEEN 3 AND 64),
  normalized_username TEXT        NOT NULL CHECK (length(normalized_username) BETWEEN 3 AND 64 AND normalized_username = lower(normalized_username)),
  password_hash       TEXT        NOT NULL CHECK (password_hash ~ '^\$scrypt\$[0-9]+\$[0-9]+\$[0-9]+\$[0-9a-f]+\$[0-9a-f]+$'),
  claimed_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. Persistent Admin Sessions (hashed opaque tokens; replaces in-memory Map across Vercel instances)
CREATE TABLE IF NOT EXISTS public.admin_sessions (
  token_hash CHAR(64)    PRIMARY KEY CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  username   TEXT        NOT NULL CHECK (length(username) BETWEEN 3 AND 64),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ NULL,
  CHECK (expires_at > created_at)
);

CREATE INDEX IF NOT EXISTS idx_admin_sessions_active_expiry
  ON public.admin_sessions (expires_at)
  WHERE revoked_at IS NULL;

-- 10. Immutable Administrative Audit Log
CREATE TABLE IF NOT EXISTS public.admin_audit_logs (
  id         TEXT        PRIMARY KEY CHECK (length(id) BETWEEN 4 AND 128),
  actor      TEXT        NOT NULL CHECK (length(actor) <= 128),
  action     TEXT        NOT NULL CHECK (length(action) <= 64),
  target_id  TEXT        NULL CHECK (target_id IS NULL OR length(target_id) <= 140),
  details    JSONB       NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_created_at
  ON public.admin_audit_logs (created_at DESC);

-- 11. Compatibility Guard: fail & roll back if any pre-existing table in public has an incompatible schema
DO $$
DECLARE
  v_missing TEXT;
BEGIN
  -- Verify critical columns exist with expected types
  SELECT string_agg(req.tbl || '.' || req.col || ' (' || req.expected_type || ')', ', ')
    INTO v_missing
  FROM (VALUES
    ('auth_accounts',     'uid',                   'text'),
    ('auth_accounts',     'username',              'text'),
    ('auth_accounts',     'normalized_username',   'text'),
    ('auth_accounts',     'password_hash',         'text'),
    ('auth_accounts',     'recovery_key_hash',     'character'),
    ('auth_accounts',     'status',                'text'),
    ('auth_accounts',     'deletion_requested_at', 'timestamp with time zone'),
    ('usernames',         'normalized_username',   'text'),
    ('usernames',         'uid',                   'text'),
    ('usernames',         'username',              'text'),
    ('auth_sessions',     'token_hash',            'character'),
    ('auth_sessions',     'uid',                   'text'),
    ('auth_sessions',     'expires_at',            'timestamp with time zone'),
    ('auth_sessions',     'revoked_at',            'timestamp with time zone'),
    ('user_data',         'uid',                   'text'),
    ('user_data',         'data_key',              'text'),
    ('user_data',         'payload',               'jsonb'),
    ('user_reviews',      'id',                    'text'),
    ('user_reviews',      'uid',                   'text'),
    ('user_reviews',      'rating',                'smallint'),
    ('account_deletions', 'uid',                   'text'),
    ('account_deletions', 'state',                 'text'),
    ('admin_credentials', 'password_hash',         'text'),
    ('admin_sessions',    'token_hash',            'character'),
    ('admin_audit_logs',  'id',                    'text')
  ) AS req(tbl, col, expected_type)
  LEFT JOIN information_schema.columns c
    ON c.table_schema = 'public'
   AND c.table_name = req.tbl
   AND c.column_name = req.col
  WHERE c.column_name IS NULL OR c.data_type <> req.expected_type;

  IF v_missing IS NOT NULL THEN
    RAISE EXCEPTION 'Migration 0001 aborted: incompatible pre-existing public schema columns: %', v_missing;
  END IF;

  -- Verify composite FK between usernames and auth_accounts exists
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint con
    JOIN pg_class rel ON rel.oid = con.conrelid
    JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
    WHERE nsp.nspname = 'public'
      AND rel.relname = 'usernames'
      AND con.conname = 'fk_usernames_auth_account_pair'
      AND con.contype = 'f'
  ) THEN
    RAISE EXCEPTION 'Migration 0001 aborted: missing composite foreign key fk_usernames_auth_account_pair on public.usernames';
  END IF;
END $$;

-- Record applied migration
INSERT INTO public.schema_migrations (version, description)
VALUES ('0001', 'Habimora persistent auth, composite username FK, sessions, isolated user data, hard-deleted reviews, deletion lock state machine, and admin audit tables')
ON CONFLICT (version) DO NOTHING;

COMMIT;
