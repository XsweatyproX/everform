-- Habimora Migration 0002 (OPTIONAL): Server-Backed Rate-Limited Group Invites
-- Status: PROPOSED — DO NOT EXECUTE WITHOUT EXPLICIT APPROVAL
-- Purpose:
--   Enables atomic, rate-limited invite-code lookup without requiring Firebase Admin IAM
--   on Starter Tier projects. Never touches the neon_auth schema.

BEGIN;

CREATE TABLE IF NOT EXISTS public.group_invites (
  invite_code TEXT        PRIMARY KEY CHECK (invite_code ~ '^[A-Z0-9]{10,12}$'),
  group_id    TEXT        NOT NULL CHECK (group_id ~ '^[A-Za-z0-9_-]{1,128}$'),
  owner_uid   TEXT        NOT NULL CHECK (length(owner_uid) BETWEEN 4 AND 128 AND owner_uid ~ '^[A-Za-z0-9_-]+$'),
  max_members SMALLINT    NOT NULL DEFAULT 30 CHECK (max_members BETWEEN 2 AND 30),
  expires_at  TIMESTAMPTZ NULL,
  revoked_at  TIMESTAMPTZ NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_group_invites_group_id
  ON public.group_invites (group_id);

CREATE INDEX IF NOT EXISTS idx_group_invites_owner_uid
  ON public.group_invites (owner_uid);

INSERT INTO public.schema_migrations (version, description)
VALUES ('0002', 'Optional high-entropy group_invites table for rate-limited invite lookup')
ON CONFLICT (version) DO NOTHING;

COMMIT;
