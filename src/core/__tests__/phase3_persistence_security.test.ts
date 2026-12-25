import fs from 'fs';
import path from 'path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Firestore } from 'firebase-admin/firestore';
import {
  getFirebaseAdminConfigDiagnostics,
  isStrictProductionRuntime,
  resetFirebaseAdminCacheForTests,
  validateServiceAccountJson,
} from '../../../firebaseAdmin';
import {
  COLLECTION_LIMITS,
  ConflictError,
  OwnershipError,
  ServiceUnavailableError,
  clearCollectionFromFirestore,
  deleteAllUserFirestoreData,
  getProfileFromFirestore,
  getSingletonDocFromFirestore,
  listCollectionFromFirestore,
  listCollectionPageFromFirestore,
  planLocalToFirestoreMigration,
  saveProfileToFirestore,
  saveSingletonDocToFirestore,
  upsertCollectionItemToFirestore,
} from '../../../firestoreDataRepo';
import {
  createDistributedSecurityStore,
  hashAdminToken,
} from '../../../redisSecurityStore';
import { authStorage, hashSessionToken } from '../../../serverAuth';
import { getRateLimitConfigDiagnostics } from '../../../rateLimit';
import {
  deleteAIChatThread,
  loadLocalAIChatThreads,
  persistAIChatThread,
} from '../../services/aiChatStore';

type DocData = Record<string, unknown>;

interface FakeFirestoreOptions {
  failWritePaths?: Set<string>;
  failReadPaths?: Set<string>;
  failBatchCommit?: boolean;
}

function makeFakeFirestore(options: FakeFirestoreOptions = {}) {
  const store = new Map<string, DocData>();
  const batchSizes: number[] = [];

  const checkFail = (kind: 'read' | 'write', docPath: string) => {
    const set = kind === 'read' ? options.failReadPaths : options.failWritePaths;
    if (set && [...set].some((p) => docPath === p || docPath.startsWith(p))) {
      throw new Error(`SIMULATED_${kind.toUpperCase()}_FAILURE:${docPath}`);
    }
  };

  const applyValue = (existing: unknown, incoming: unknown): unknown => {
    if (
      incoming &&
      typeof incoming === 'object' &&
      (incoming as { constructor?: { name?: string } }).constructor?.name === 'ArrayRemoveTransform'
    ) {
      const elements = ((incoming as { elements?: unknown[] }).elements ?? []) as unknown[];
      return Array.isArray(existing) ? existing.filter((x) => !elements.includes(x)) : [];
    }
    return incoming;
  };

  const makeSnap = (docPath: string) => {
    const data = store.get(docPath);
    const id = docPath.split('/').pop() || '';
    return {
      id,
      exists: data !== undefined,
      ref: makeDocRef(docPath),
      data: () => (data ? structuredClone(data) : undefined),
    };
  };

  const makeDocRef = (docPath: string): Record<string, unknown> => ({
    path: docPath,
    id: docPath.split('/').pop() || '',
    async get() {
      checkFail('read', docPath);
      return makeSnap(docPath);
    },
    async set(data: DocData, opts?: { merge?: boolean }) {
      checkFail('write', docPath);
      const prev = opts?.merge ? store.get(docPath) ?? {} : {};
      store.set(docPath, { ...structuredClone(prev), ...structuredClone(data) });
    },
    async update(patch: DocData) {
      checkFail('write', docPath);
      const prev = store.get(docPath);
      if (!prev) throw new Error(`NOT_FOUND:${docPath}`);
      const next: DocData = structuredClone(prev);
      for (const [k, v] of Object.entries(patch)) {
        next[k] = applyValue(next[k], v);
      }
      store.set(docPath, next);
    },
    async delete() {
      checkFail('write', docPath);
      store.delete(docPath);
    },
    collection(sub: string) {
      return makeColRef(`${docPath}/${sub}`);
    },
  });

  const makeQuery = (
    colPath: string,
    filters: Array<{ field: string; op: string; value: unknown }>,
    maxDocs?: number,
    orderByDocId = false,
    startAfterId?: string
  ): Record<string, unknown> => ({
    where(field: string, op: string, value: unknown) {
      return makeQuery(colPath, [...filters, { field, op, value }], maxDocs, orderByDocId, startAfterId);
    },
    limit(n: number) {
      return makeQuery(colPath, filters, n, orderByDocId, startAfterId);
    },
    orderBy() {
      return makeQuery(colPath, filters, maxDocs, true, startAfterId);
    },
    startAfter(cursorSnap: { id?: string }) {
      return makeQuery(colPath, filters, maxDocs, orderByDocId, cursorSnap?.id);
    },
    async get() {
      const prefix = `${colPath}/`;
      let matched: Array<{ id: string; path: string; data: DocData }> = [];
      for (const [k, v] of store.entries()) {
        if (!k.startsWith(prefix)) continue;
        const rest = k.slice(prefix.length);
        if (rest.includes('/')) continue; // direct children only
        const passes = filters.every((f) => {
          const cur = v[f.field];
          if (f.op === '==') return cur === f.value;
          if (f.op === 'array-contains') return Array.isArray(cur) && cur.includes(f.value);
          return true;
        });
        if (passes) matched.push({ id: rest, path: k, data: v });
      }
      if (orderByDocId) {
        matched.sort((a, b) => a.id.localeCompare(b.id));
      }
      if (startAfterId) {
        const idx = matched.findIndex((m) => m.id === startAfterId);
        matched = idx >= 0 ? matched.slice(idx + 1) : matched.filter((m) => m.id > startAfterId);
      }
      const sliced = typeof maxDocs === 'number' ? matched.slice(0, maxDocs) : matched;
      const docs = sliced.map((item) => makeSnap(item.path));
      return {
        docs,
        size: docs.length,
        empty: docs.length === 0,
      };
    },
  });

  const makeColRef = (colPath: string): Record<string, unknown> => ({
    path: colPath,
    doc(id: string) {
      return makeDocRef(`${colPath}/${id}`);
    },
    where(field: string, op: string, value: unknown) {
      return makeQuery(colPath, [{ field, op, value }]);
    },
    limit(n: number) {
      return makeQuery(colPath, [], n);
    },
    orderBy() {
      return makeQuery(colPath, []);
    },
    async get() {
      return (makeQuery(colPath, []) as { get: () => Promise<unknown> }).get();
    },
  });

  const db = {
    collection(name: string) {
      return makeColRef(name);
    },
    batch() {
      const ops: Array<() => void> = [];
      return {
        set(ref: { path: string }, data: DocData, opts?: { merge?: boolean }) {
          ops.push(() => {
            const prev = opts?.merge ? store.get(ref.path) ?? {} : {};
            store.set(ref.path, { ...structuredClone(prev), ...structuredClone(data) });
          });
        },
        delete(ref: { path: string }) {
          ops.push(() => {
            store.delete(ref.path);
          });
        },
        async commit() {
          if (options.failBatchCommit) throw new Error('SIMULATED_BATCH_FAILURE');
          batchSizes.push(ops.length);
          for (const op of ops) op();
        },
      };
    },
    async runTransaction<T>(fn: (tx: Record<string, unknown>) => Promise<T>): Promise<T> {
      const staged: Array<() => void> = [];
      const tx = {
        async get(ref: { path: string }) {
          checkFail('read', ref.path);
          return makeSnap(ref.path);
        },
        set(ref: { path: string }, data: DocData, opts?: { merge?: boolean }) {
          staged.push(() => {
            checkFail('write', ref.path);
            const prev = opts?.merge ? store.get(ref.path) ?? {} : {};
            store.set(ref.path, { ...structuredClone(prev), ...structuredClone(data) });
          });
        },
        update(ref: { path: string }, patch: DocData) {
          staged.push(() => {
            checkFail('write', ref.path);
            const prev = store.get(ref.path);
            if (!prev) throw new Error(`NOT_FOUND:${ref.path}`);
            const next: DocData = structuredClone(prev);
            for (const [k, v] of Object.entries(patch)) {
              next[k] = applyValue(next[k], v);
            }
            store.set(ref.path, next);
          });
        },
        delete(ref: { path: string }) {
          staged.push(() => {
            checkFail('write', ref.path);
            store.delete(ref.path);
          });
        },
      };
      const result = await fn(tx);
      for (const op of staged) op();
      return result;
    },
  };

  return {
    db: db as unknown as Firestore,
    store,
    batchSizes,
  };
}

function makeFakeUpstashFetch() {
  const strings = new Map<string, { value: string; expiresAt: number }>();
  const zsets = new Map<string, Map<string, number>>();
  const recordedKeys: string[] = [];
  let forceErrorStatus: number | null = null;
  let forceThrow = false;

  const isExpired = (rec?: { value: string; expiresAt: number }) =>
    !rec || (rec.expiresAt > 0 && rec.expiresAt <= Date.now());

  const exec = (cmd: Array<string | number>): { result?: unknown; error?: string } => {
    const op = String(cmd[0]).toUpperCase();
    const key = cmd[1] !== undefined ? String(cmd[1]) : '';
    if (key) recordedKeys.push(key);

    if (op === 'EVAL') {
      // Emulates the atomic recordFailure Lua script: [EVAL, script, 2, fk, lk, windowSec, maxAttempts, lockSec]
      const fk = String(cmd[3] ?? '');
      const lk = String(cmd[4] ?? '');
      const windowSec = Number(cmd[5] ?? 300);
      const maxAttempts = Number(cmd[6] ?? 5);
      const lockSec = Number(cmd[7] ?? 900);
      recordedKeys.push(fk, lk);

      const lockRec = strings.get(lk);
      if (!isExpired(lockRec)) {
        const curRec = strings.get(fk);
        const cur = isExpired(curRec) ? 0 : Number(curRec!.value || 0);
        const ttl = Math.max(1, Math.ceil((lockRec!.expiresAt - Date.now()) / 1000));
        return { result: [cur, ttl, 1] };
      }
      strings.delete(lk);
      const failRec = strings.get(fk);
      const nextCount = (isExpired(failRec) ? 0 : Number(failRec!.value || 0)) + 1;
      const nextFailExpires = isExpired(failRec) || failRec!.expiresAt === 0 ? Date.now() + windowSec * 1000 : failRec!.expiresAt;
      strings.set(fk, { value: String(nextCount), expiresAt: nextFailExpires });
      if (nextCount >= maxAttempts) {
        strings.set(lk, { value: '1', expiresAt: Date.now() + lockSec * 1000 });
        return { result: [nextCount, lockSec, 1] };
      }
      return { result: [nextCount, 0, 0] };
    }
    if (op === 'GET') {
      const rec = strings.get(key);
      if (isExpired(rec)) {
        strings.delete(key);
        return { result: null };
      }
      return { result: rec!.value };
    }
    if (op === 'SET') {
      const val = String(cmd[2]);
      let exSec = 0;
      if (String(cmd[3] || '').toUpperCase() === 'EX') {
        exSec = Number(cmd[4] || 0);
      }
      strings.set(key, {
        value: val,
        expiresAt: exSec > 0 ? Date.now() + exSec * 1000 : 0,
      });
      return { result: 'OK' };
    }
    if (op === 'DEL') {
      const existed = strings.delete(key) ? 1 : 0;
      return { result: existed };
    }
    if (op === 'INCR') {
      const rec = strings.get(key);
      const cur = isExpired(rec) ? 0 : Number(rec!.value || 0);
      const next = cur + 1;
      strings.set(key, {
        value: String(next),
        expiresAt: isExpired(rec) ? 0 : rec!.expiresAt,
      });
      return { result: next };
    }
    if (op === 'EXPIRE') {
      const sec = Number(cmd[2] || 0);
      const nx = String(cmd[3] || '').toUpperCase() === 'NX';
      const rec = strings.get(key);
      if (!rec) return { result: 0 };
      if (nx && rec.expiresAt > 0 && rec.expiresAt > Date.now()) return { result: 0 };
      rec.expiresAt = Date.now() + sec * 1000;
      return { result: 1 };
    }
    if (op === 'TTL') {
      const rec = strings.get(key);
      if (isExpired(rec)) {
        strings.delete(key);
        return { result: -2 };
      }
      if (rec!.expiresAt === 0) return { result: -1 };
      return { result: Math.ceil((rec!.expiresAt - Date.now()) / 1000) };
    }
    if (op === 'ZADD') {
      const score = Number(cmd[2]);
      const member = String(cmd[3]);
      let zs = zsets.get(key);
      if (!zs) {
        zs = new Map();
        zsets.set(key, zs);
      }
      zs.set(member, score);
      return { result: 1 };
    }
    if (op === 'ZREMRANGEBYSCORE') {
      const maxScore = Number(cmd[3]);
      const zs = zsets.get(key);
      if (!zs) return { result: 0 };
      let removed = 0;
      for (const [m, s] of zs.entries()) {
        if (s <= maxScore) {
          zs.delete(m);
          removed += 1;
        }
      }
      return { result: removed };
    }
    if (op === 'ZREVRANGEBYSCORE') {
      const minScore = Number(cmd[3]);
      const zs = zsets.get(key);
      if (!zs) return { result: [] };
      const limit = cmd[4] === 'LIMIT' ? Number(cmd[6] || 25) : 25;
      const entries = [...zs.entries()]
        .filter(([, s]) => s >= minScore)
        .sort((a, b) => b[1] - a[1])
        .slice(0, limit)
        .map(([m]) => m);
      return { result: entries };
    }
    return { result: null };
  };

  const fetchImpl = (async (_url: string, init?: RequestInit) => {
    if (forceThrow) throw new Error('NETWORK_DOWN');
    if (forceErrorStatus !== null) {
      return new Response(JSON.stringify({ error: 'upstash error' }), { status: forceErrorStatus });
    }
    const cmds = JSON.parse(String(init?.body || '[]')) as Array<Array<string | number>>;
    const results = cmds.map(exec);
    return new Response(JSON.stringify(results), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as unknown as typeof fetch;

  return {
    fetchImpl,
    strings,
    recordedKeys,
    setForceErrorStatus: (s: number | null) => {
      forceErrorStatus = s;
    },
    setForceThrow: (v: boolean) => {
      forceThrow = v;
    },
  };
}

describe('Phase 3 — firebaseAdmin strict runtime & credential validation', () => {
  beforeEach(() => {
    resetFirebaseAdminCacheForTests();
  });

  it('detects strict production runtime for NODE_ENV=production and VERCEL=1', () => {
    expect(isStrictProductionRuntime({ NODE_ENV: 'development' })).toBe(false);
    expect(isStrictProductionRuntime({ NODE_ENV: 'production' })).toBe(true);
    expect(isStrictProductionRuntime({ NODE_ENV: 'development', VERCEL: '1' })).toBe(true);
    expect(isStrictProductionRuntime({ NODE_ENV: 'development', VERCEL: 'true' })).toBe(true);
  });

  it('validates service account JSON without exposing secret fields', () => {
    const valid = validateServiceAccountJson(
      JSON.stringify({
        project_id: 'habimora-prod',
        client_email: 'svc@habimora-prod.iam.gserviceaccount.com',
        private_key: '-----BEGIN PRIVATE KEY-----\\nABC\\n-----END PRIVATE KEY-----',
      }),
      'habimora-prod'
    );
    expect(valid.ok).toBe(true);
    expect(validateServiceAccountJson('{bad-json', 'habimora-prod')).toEqual({
      ok: false,
      errorCode: 'invalid_json',
    });
    expect(
      validateServiceAccountJson(JSON.stringify({ project_id: 'habimora-prod' }), 'habimora-prod')
    ).toEqual({
      ok: false,
      errorCode: 'missing_fields',
    });
    expect(
      validateServiceAccountJson(
        JSON.stringify({
          project_id: 'other-project',
          client_email: 'svc@other.iam.gserviceaccount.com',
          private_key: 'KEY_PLACEHOLDER',
        }),
        'habimora-prod'
      )
    ).toEqual({
      ok: false,
      errorCode: 'project_mismatch',
    });
  });

  it('returns only non-secret diagnostics flags', () => {
    const secretKey = 'SUPER_SECRET_PRIVATE_KEY_MATERIAL';
    const diag = getFirebaseAdminConfigDiagnostics('habimora-prod', {
      FIREBASE_SERVICE_ACCOUNT_JSON: JSON.stringify({
        project_id: 'habimora-prod',
        client_email: 'svc@habimora-prod.iam.gserviceaccount.com',
        private_key: secretKey,
      }),
    });
    expect(diag.configured).toBe(true);
    expect(diag.credentialSource).toBe('env_json');
    expect(JSON.stringify(diag)).not.toContain(secretKey);
    expect(JSON.stringify(diag)).not.toContain('client_email');
  });
});

describe('Phase 3 — firestoreDataRepo durability, isolation, concurrency & deletion', () => {
  it('persists across separate callers sharing Firestore and enforces ownership', async () => {
    const { db } = makeFakeFirestore();
    await saveProfileToFirestore(db, 'uid_a', {
      displayName: 'Amina',
      theme: 'dark',
      aiAllowHealthContext: false,
    });
    const loaded = await getProfileFromFirestore(db, 'uid_a');
    expect(loaded?.displayName).toBe('Amina');
    expect(loaded?.aiAllowHealthContext).toBe(false);

    await expect(
      upsertCollectionItemToFirestore(db, 'uid_a', 'habits', 'h1', {
        id: 'h1',
        userId: 'uid_b',
        title: 'Spoofed',
      })
    ).rejects.toBeInstanceOf(OwnershipError);

    await expect(
      saveProfileToFirestore(db, 'uid_a', { userId: 'uid_b', displayName: 'Evil' })
    ).rejects.toBeInstanceOf(OwnershipError);
  });

  it('rejects stale writes with ConflictError (409) and accepts current updates', async () => {
    const { db } = makeFakeFirestore();
    await upsertCollectionItemToFirestore(
      db,
      'uid_a',
      'journal',
      'j1',
      { id: 'j1', content: 'v1' },
      { force: true }
    );
    const saved = (await listCollectionFromFirestore(db, 'uid_a', 'journal'))[0];
    const staleTs = new Date(Date.parse(String(saved.updatedAt)) - 60_000).toISOString();

    await expect(
      upsertCollectionItemToFirestore(
        db,
        'uid_a',
        'journal',
        'j1',
        { id: 'j1', content: 'stale-overwrite' },
        { clientUpdatedAt: staleTs }
      )
    ).rejects.toBeInstanceOf(ConflictError);

    await expect(
      upsertCollectionItemToFirestore(
        db,
        'uid_a',
        'journal',
        'j1',
        { id: 'j1', content: 'fresh-update' },
        { clientUpdatedAt: saved.updatedAt }
      )
    ).resolves.toBeUndefined();

    const after = (await listCollectionFromFirestore(db, 'uid_a', 'journal'))[0];
    expect(after.content).toBe('fresh-update');
  });

  it('enforces bounded read caps and chunks batch deletions to <= 400 ops', async () => {
    const { db, batchSizes } = makeFakeFirestore();
    const totalHabits = 520;
    for (let i = 0; i < totalHabits; i++) {
      await upsertCollectionItemToFirestore(db, 'uid_bulk', 'habits', `h_${i}`, {
        id: `h_${i}`,
        title: `Habit ${i}`,
      });
    }
    const listed = await listCollectionFromFirestore(db, 'uid_bulk', 'habits', { limit: 9999 });
    expect(listed.length).toBe(COLLECTION_LIMITS.habits);

    const deleted = await clearCollectionFromFirestore(db, 'uid_bulk', 'habits');
    expect(deleted).toBe(totalHabits);
    expect(Math.max(...batchSizes)).toBeLessThanOrEqual(400);
    expect(batchSizes.length).toBeGreaterThanOrEqual(2);
  });

  it('deletes all owned user data while preserving shared joined groups for other members', async () => {
    const { db, store } = makeFakeFirestore();
    await saveProfileToFirestore(db, 'uid_del', { displayName: 'Delete Me' });
    await saveSingletonDocToFirestore(db, 'uid_del', 'healthVault', {
      enabled: true,
      saltB64: 'abc',
      verifier: 'v',
      iterations: 200000,
    });
    await saveSingletonDocToFirestore(db, 'uid_del', 'publicProfile', {
      displayName: 'Delete Me',
      discoverable: true,
    });
    await upsertCollectionItemToFirestore(db, 'uid_del', 'medications', 'm1', { id: 'm1', name: 'Enc' });
    await upsertCollectionItemToFirestore(db, 'uid_del', 'aiChats', 'c1', { id: 'c1', title: 'Chat' });
    await upsertCollectionItemToFirestore(db, 'uid_del', 'journal', 'j1', { id: 'j1', text: 'Private' });

    // Connection request + owned group + invite + message + joined group
    store.set('connectionRequests/cr1', { fromUserId: 'uid_del', toUserId: 'uid_other', status: 'pending' });
    store.set('groups/g_owned', { id: 'g_owned', ownerId: 'uid_del', memberIds: ['uid_del', 'uid_other'], inviteCode: 'INV123' });
    store.set('groups/g_owned/messages/msg1', { id: 'msg1', senderId: 'uid_del', text: 'hi' });
    store.set('groupInvites/INV123', { inviteCode: 'INV123', groupId: 'g_owned', ownerId: 'uid_del' });
    store.set('groups/g_joined', { id: 'g_joined', ownerId: 'uid_other', memberIds: ['uid_other', 'uid_del'], inviteCode: 'JOIN99' });

    // Other user's data must remain untouched
    await saveProfileToFirestore(db, 'uid_other', { displayName: 'Keep Me' });

    const summary = await deleteAllUserFirestoreData(db, 'uid_del');
    expect(summary.deletedOwnedGroups).toBe(1);
    expect(summary.leftJoinedGroups).toBe(1);
    expect(summary.deletedConnections).toBe(1);
    expect(summary.deletedUserProfile).toBe(true);

    expect(await getProfileFromFirestore(db, 'uid_del')).toBeNull();
    expect(await getSingletonDocFromFirestore(db, 'uid_del', 'healthVault')).toBeNull();
    expect(await getSingletonDocFromFirestore(db, 'uid_del', 'publicProfile')).toBeNull();
    expect(store.has('groups/g_owned')).toBe(false);
    expect(store.has('groups/g_owned/messages/msg1')).toBe(false);
    expect(store.has('groupInvites/INV123')).toBe(false);
    expect(store.has('connectionRequests/cr1')).toBe(false);

    // Joined group remains intact with only uid_other
    const joinedAfter = store.get('groups/g_joined');
    expect(joinedAfter?.memberIds).toEqual(['uid_other']);
    expect((await getProfileFromFirestore(db, 'uid_other'))?.displayName).toBe('Keep Me');
  });

  it('produces dry-run migration plans with zero writes and flags foreign userIds/caps', () => {
    const report = planLocalToFirestoreMigration(
      {
        profile: { displayName: 'Local' },
        healthVault: { enabled: true },
        habits: [
          { id: 'h1', userId: 'uid_owner' },
          { id: 'h2', userId: 'uid_foreign' },
        ],
        aiChats: Array.from({ length: 30 }, (_, i) => ({ id: `c_${i}`, userId: 'uid_owner' })),
      },
      'uid_owner'
    );
    expect(report.hasProfile).toBe(true);
    expect(report.singletonDocs).toEqual(['healthVault']);
    expect(report.collectionCounts.habits).toBe(2);
    expect(report.warnings.some((w) => w.includes('mismatched userId'))).toBe(true);
    expect(report.warnings.some((w) => w.includes('exceeding read cap'))).toBe(true);
  });
});

describe('Phase 3 — serverAuth strict production mode, sessions, reviews & deletion machine', () => {
  it('fails closed with ServiceUnavailableError in strictProd when adminDb is null', async () => {
    await expect(authStorage.isUsernameAvailable('alice', null, true)).rejects.toBeInstanceOf(
      ServiceUnavailableError
    );
    await expect(
      authStorage.registerUser('alice_strict', 'hash_pw', 'hash_rk', null, true)
    ).rejects.toBeInstanceOf(ServiceUnavailableError);
    await expect(
      authStorage.getSession('hbm_sess_missing', null, { strictProd: true })
    ).rejects.toBeInstanceOf(ServiceUnavailableError);
    await expect(
      authStorage.addReviewDurable(
        { rating: 5, category: 'overall', comment: 'Great!', displayLabel: 'Anon', authProvider: 'anon' },
        null,
        true
      )
    ).rejects.toBeInstanceOf(ServiceUnavailableError);
  });

  it('propagates Firestore errors in strictProd instead of falling back to memory', async () => {
    const { db } = makeFakeFirestore({ failReadPaths: new Set(['authSessions/']) });
    await expect(
      authStorage.getSession('hbm_sess_err_test', db, { strictProd: true })
    ).rejects.toThrow('SIMULATED_READ_FAILURE');
  });

  it('prevents duplicate case-insensitive usernames and stores only SHA-256 session hashes', async () => {
    const { db, store } = makeFakeFirestore();
    const res1 = await authStorage.registerUser('CaseUser1', 'hash_pw_1', 'hash_rk_1', db, true);
    expect(res1.uid).toMatch(/^usr_/);

    await expect(
      authStorage.registerUser('caseuser1', 'hash_pw_2', 'hash_rk_2', db, true)
    ).rejects.toThrow('Username already taken.');

    const session = await authStorage.createSession(
      res1.uid,
      res1.account.username,
      '127.0.0.1',
      'vitest',
      db,
      true
    );
    const tokenHash = hashSessionToken(session.token);
    expect(store.has(`authSessions/${tokenHash}`)).toBe(true);
    expect(store.has(`authSessions/${session.token}`)).toBe(false);
    expect(JSON.stringify(store.get(`authSessions/${tokenHash}`))).not.toContain(session.token);

    // Revoke all sessions
    const revoked = await authStorage.revokeAllSessionsForUser(res1.uid, db, undefined, true);
    expect(revoked).toBeGreaterThanOrEqual(1);
    expect(await authStorage.getSession(session.token, db, { strictProd: true })).toBeNull();
  });

  it('completes the durable 9-state deletion machine and records minimal metadata only', async () => {
    const { db, store } = makeFakeFirestore();
    const reg = await authStorage.registerUser('DeleteFlow9', 'hash_pw', 'hash_rk', db, true);
    const uid = reg.uid;
    await authStorage.addReviewDurable(
      { uid, rating: 4, category: 'habits', comment: 'Helpful', displayLabel: 'D', authProvider: 'password' },
      db,
      true
    );

    const del = await authStorage.deleteUserData(uid, db, { strictProd: true, provider: 'password' });
    expect(del.state).toBe('completed');
    expect(del.firestoreCleanupVerified).toBe(true);

    const tracking = await authStorage.getDeletionStateDurable(uid, db, true);
    expect(tracking?.state).toBe('completed');
    expect(tracking?.completedAt).toBeTruthy();
    expect(Object.keys(tracking || {})).not.toContain('email');
    expect(Object.keys(tracking || {})).not.toContain('passwordHash');
    expect(store.has(`usernames/${reg.account.normalizedUsername}`)).toBe(false);
    expect(store.has(`authAccounts/${uid}`)).toBe(false);
    const remainingReviews = await authStorage.getReviewsDurable(db, true);
    expect(remainingReviews.filter((r) => r.uid === uid)).toHaveLength(0);
  });

  it('transitions to failed_retryable on cleanup failure and blocks active sessions durably', async () => {
    const { db, store } = makeFakeFirestore({ failWritePaths: new Set(['authAccounts/']) });
    const uid = 'uid_fail_del';
    store.set(`authAccounts/${uid}`, {
      uid,
      username: 'FailDel',
      normalizedUsername: 'faildel',
    });
    await authStorage.setDeletionStateDurable(uid, 'password', 'requested', db, { strictProd: true });
    expect(await authStorage.isAccountDeletionLockedDurable(uid, db, true)).toBe(true);

    const del = await authStorage.deleteUserData(uid, db, { strictProd: true, provider: 'password' });
    expect(del.state).toBe('failed_retryable');
    expect(del.firestoreCleanupVerified).toBe(false);
    expect(await authStorage.isAccountDeletionLockedDurable(uid, db, true)).toBe(true);
  });
});

describe('Phase 3 — redisSecurityStore distributed lockouts, admin sessions & fail-closed behavior', () => {
  it('shares atomic 5-failure 15-minute lockout across instances using hashed keys', async () => {
    const fake = makeFakeUpstashFetch();
    const env = {
      UPSTASH_REDIS_REST_URL: 'https://test-redis.upstash.io',
      UPSTASH_REDIS_REST_TOKEN: 'tok_test_123',
      RATE_LIMIT_FAIL_CLOSED: 'true',
    };
    const instanceA = createDistributedSecurityStore(true, { env, fetchImpl: fake.fetchImpl });
    const instanceB = createDistributedSecurityStore(true, { env, fetchImpl: fake.fetchImpl });

    for (let i = 0; i < 4; i++) {
      const r = await instanceA.recordFailure('login:ip:1.2.3.4:alice');
      expect(r.locked).toBe(false);
    }
    const fifth = await instanceB.recordFailure('login:ip:1.2.3.4:alice');
    expect(fifth.locked).toBe(true);
    expect(fifth.retryAfterSec).toBe(900);

    const check = await instanceA.checkLockout('login:ip:1.2.3.4:alice');
    expect(check.locked).toBe(true);
    expect(fake.recordedKeys.some((k) => k.includes('alice') || k.includes('1.2.3.4'))).toBe(false);

    await instanceB.clearFailures('login:ip:1.2.3.4:alice');
    expect((await instanceA.checkLockout('login:ip:1.2.3.4:alice')).locked).toBe(false);
  });

  it('stores only SHA-256 admin session keys, never raw tokens, and fails closed on outage', async () => {
    const fake = makeFakeUpstashFetch();
    const env = {
      UPSTASH_REDIS_REST_URL: 'https://test-redis.upstash.io',
      UPSTASH_REDIS_REST_TOKEN: 'tok_test_123',
      RATE_LIMIT_FAIL_CLOSED: 'true',
    };
    const store = createDistributedSecurityStore(true, { env, fetchImpl: fake.fetchImpl });
    const created = await store.createAdminSession('owner');
    expect('token' in created).toBe(true);
    if (!('token' in created)) return;

    const hashedKey = `hbm:adm:${hashAdminToken(created.token)}`;
    expect(fake.strings.has(hashedKey)).toBe(true);
    expect(fake.strings.get(hashedKey)?.value).not.toContain(created.token);

    const fetched = await store.getAdminSession(created.token);
    expect(fetched.session?.username).toBe('owner');

    // Outage triggers fail-closed unavailable: true (never silent memory fallback)
    fake.setForceErrorStatus(500);
    expect((await store.getAdminSession(created.token)).unavailable).toBe(true);
    expect((await store.checkLockout('login:x')).unavailable).toBe(true);

    // Presence degrades silently without throwing
    fake.setForceThrow(true);
    await expect(
      store.recordPresence({
        actorHash: 'abc123',
        authProvider: 'google',
        lastEvent: 'dashboard_opened',
      })
    ).resolves.toBeUndefined();
    expect(await store.listLivePresence(Date.now() - 60_000)).toEqual([]);

    fake.setForceErrorStatus(null);
    fake.setForceThrow(false);
    await store.deleteAdminSession(created.token);
    expect((await store.getAdminSession(created.token)).session).toBeNull();
  });

  it('fails closed in production/Vercel when Upstash env vars are missing and hides secrets in diagnostics', () => {
    const store = createDistributedSecurityStore(true, { env: { VERCEL: '1' } });
    expect(store.failClosed).toBe(true);
    const diag = getRateLimitConfigDiagnostics(true, {
      VERCEL: '1',
      UPSTASH_REDIS_REST_URL: 'https://test-redis.upstash.io',
      UPSTASH_REDIS_REST_TOKEN: 'SECRET_UPSTASH_TOKEN_NEVER_LEAK',
    });
    expect(JSON.stringify(diag)).not.toContain('SECRET_UPSTASH_TOKEN_NEVER_LEAK');
    expect(JSON.stringify(diag)).not.toContain('test-redis.upstash.io');
  });
});

describe('Phase 3 — client AI chat offline/failure safety & server.ts wiring assertions', () => {
  it('preserves pendingSync AI chat drafts when server persist or delete fails online', async () => {
    const memory = new Map<string, string>();
    const prevWin = (globalThis as Record<string, unknown>).window;
    const prevNav = (globalThis as Record<string, unknown>).navigator;
    const prevFetch = globalThis.fetch;

    (globalThis as Record<string, unknown>).window = {
      localStorage: {
        getItem: (k: string) => memory.get(k) ?? null,
        setItem: (k: string, v: string) => {
          memory.set(k, v);
        },
        removeItem: (k: string) => {
          memory.delete(k);
        },
      },
      location: { origin: 'http://localhost:3000' },
    };
    Object.defineProperty(globalThis, 'navigator', {
      value: { onLine: true },
      configurable: true,
    });
    globalThis.fetch = vi.fn(async () => new Response(JSON.stringify({ error: 'down' }), { status: 503 })) as unknown as typeof fetch;

    try {
      const result = await persistAIChatThread({
        id: 't1',
        userId: 'u_draft',
        title: 'Keep me',
        messages: [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
      expect(result.synced).toBe(false);
      const local = loadLocalAIChatThreads('u_draft');
      expect(local).toHaveLength(1);
      expect(local[0].pendingSync).toBe(true);

      const del = await deleteAIChatThread('u_draft', 't1');
      expect(del.synced).toBe(false);
      expect(loadLocalAIChatThreads('u_draft')).toHaveLength(1);
    } finally {
      globalThis.fetch = prevFetch;
      (globalThis as Record<string, unknown>).window = prevWin;
      if (prevNav !== undefined) {
        Object.defineProperty(globalThis, 'navigator', { value: prevNav, configurable: true });
      }
    }
  });

  it('verifies server.ts keeps Upstash diagnostic untouched and wires durable fail-closed guards', () => {
    const serverSrc = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf8');
    expect(serverSrc).toContain("app.use('/api/data', requireDurableDb);");
    expect(serverSrc).toContain("app.get('/api/admin/diagnostics/upstash'");
    expect(serverSrc).toContain('isStrictProductionRuntime()');
    expect(serverSrc).toContain('createDistributedSecurityStore(strictProd)');
    expect(serverSrc).toContain('createRateLimitStore(strictProd)');
    expect(serverSrc).toContain('aiAllowHealthContext: false');
    expect(serverSrc).toContain("if (!strictProd)");
    expect(serverSrc).toContain("process.env.COOKIE_ONLY_AUTH === 'true'");
  });

  it('Phase 3.5 — paginates >500 records deterministically without losing older records', async () => {
    const { db } = makeFakeFirestore();
    const total = 535;
    for (let i = 0; i < total; i++) {
      const padded = String(i).padStart(4, '0');
      await upsertCollectionItemToFirestore(db, 'uid_page', 'habits', `h_${padded}`, {
        id: `h_${padded}`,
        title: `Habit ${padded}`,
      });
    }
    const collected: string[] = [];
    let cursor: string | undefined;
    let pages = 0;
    while (true) {
      const page = await listCollectionPageFromFirestore(db, 'uid_page', 'habits', {
        limit: 200,
        startAfterId: cursor,
      });
      pages += 1;
      for (const item of page.items) collected.push(String(item.id));
      if (!page.hasMore) break;
      expect(page.nextCursor).toBeTruthy();
      cursor = page.nextCursor!;
      if (pages > 10) throw new Error('Pagination loop guard triggered');
    }
    expect(pages).toBe(3);
    expect(collected).toHaveLength(total);
    expect(new Set(collected).size).toBe(total);
    expect(collected[0]).toBe('h_0000');
    expect(collected[total - 1]).toBe('h_0534');
  });

  it('Phase 3.5 — atomic Redis Lua lockout handles concurrent threshold hits without extending TTL', async () => {
    const fake = makeFakeUpstashFetch();
    const env = {
      UPSTASH_REDIS_REST_URL: 'https://test-redis.upstash.io',
      UPSTASH_REDIS_REST_TOKEN: 'tok_test_123',
      RATE_LIMIT_FAIL_CLOSED: 'true',
    };
    const instanceA = createDistributedSecurityStore(true, { env, fetchImpl: fake.fetchImpl });
    const instanceB = createDistributedSecurityStore(true, { env, fetchImpl: fake.fetchImpl });

    const burst = await Promise.all([
      instanceA.recordFailure('login:conc'),
      instanceB.recordFailure('login:conc'),
      instanceA.recordFailure('login:conc'),
      instanceB.recordFailure('login:conc'),
      instanceA.recordFailure('login:conc'),
      instanceB.recordFailure('login:conc'),
    ]);
    expect(burst.some((r) => r.locked)).toBe(true);
    const lockKey = [...fake.strings.keys()].find((k) => k.startsWith('hbm:lk:'))!;
    const initialExpires = fake.strings.get(lockKey)!.expiresAt;

    // Repeated attempt while locked must NOT extend lock expiry
    const extra = await instanceA.recordFailure('login:conc');
    expect(extra.locked).toBe(true);
    expect(fake.strings.get(lockKey)!.expiresAt).toBe(initialExpires);

    // Simulate expiry -> login allowed again
    fake.strings.get(lockKey)!.expiresAt = Date.now() - 1000;
    const afterExpiry = await instanceB.checkLockout('login:conc');
    expect(afterExpiry.locked).toBe(false);
  });

  it('Phase 3.5 — verifies cleanup of widget snapshot, aiChats deletion, AdminDashboardSheet copy, and vercel.json headers', () => {
    const appCtxSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/context/AppContext.tsx'), 'utf8');
    expect(appCtxSrc).toContain("webStorage.removeItem('habimora_widget_snapshot');");

    const fsRepoSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/services/firestoreRepo.ts'), 'utf8');
    expect(fsRepoSrc).toContain("['habits', 'entries', 'aiReviews', 'aiChats']");

    const adminSheetSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/AdminDashboardSheet.tsx'), 'utf8');
    expect(adminSheetSrc).not.toContain('Google/Apple');
    expect(adminSheetSrc).not.toContain('FIREBASE_SERVICE_ACCOUNT_JSON');

    const vercelSrc = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'vercel.json'), 'utf8')) as {
      headers: Array<{ source: string; headers: Array<{ key: string; value: string }> }>;
    };
    const apiRule = vercelSrc.headers.find((h) => h.source === '/api/(.*)');
    expect(apiRule?.headers.some((x) => x.key === 'Cache-Control' && x.value.includes('no-store'))).toBe(true);
    const swRule = vercelSrc.headers.find((h) => h.source === '/sw.js');
    expect(swRule?.headers.some((x) => x.key === 'Cache-Control' && x.value.includes('no-cache'))).toBe(true);
  });
});
