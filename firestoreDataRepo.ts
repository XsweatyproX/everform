/**
 * Durable Server-Side Firestore Repository for Habimora (SERVER-SIDE ONLY).
 *
 * Uses Firebase Admin SDK against the EXACT existing verified Firestore schema:
 *   - users/{uid} (profile)
 *   - users/{uid}/{subcollection}/{docId}
 *   - users/{uid}/subscription/current
 *   - users/{uid}/healthSettings/vault
 *   - users/{uid}/wellnessSettings/profile
 *   - users/{uid}/aiChats/{threadId}
 *   - publicProfiles/{uid}
 *
 * Enforces:
 *   - Ownership checks (caller UID forced, foreign userId rejected)
 *   - Bounded queries / pagination caps per collection
 *   - Batch delete chunking (<= 400 ops per commit)
 *   - Optimistic concurrency protection (409 Conflict on stale incoming updatedAt)
 *   - Safe account deletion that leaves shared groups without removing other members' data
 */

import { FieldPath, FieldValue, type Firestore, type DocumentReference, type CollectionReference } from 'firebase-admin/firestore';
import type { UserDataStore } from './serverAuth.ts';

export class OwnershipError extends Error {
  readonly status = 403;
  readonly code = 'OWNERSHIP_VIOLATION';
  constructor(message = 'Cross-account data modification is forbidden.') {
    super(message);
    this.name = 'OwnershipError';
  }
}

export class ConflictError extends Error {
  readonly status = 409;
  readonly code = 'STALE_WRITE_CONFLICT';
  constructor(message = 'A newer version of this record exists on the server. Refresh and retry.') {
    super(message);
    this.name = 'ConflictError';
  }
}

export class ServiceUnavailableError extends Error {
  readonly status = 503;
  readonly code = 'DURABLE_STORE_UNAVAILABLE';
  constructor(message = 'Durable persistence is temporarily unavailable. Please try again shortly.') {
    super(message);
    this.name = 'ServiceUnavailableError';
  }
}

export type ServerListCollection =
  | 'habits'
  | 'entries'
  | 'workoutRoutines'
  | 'customExercises'
  | 'workoutSessions'
  | 'workoutSchedules'
  | 'spaces'
  | 'routines'
  | 'goals'
  | 'focusSessions'
  | 'journal'
  | 'blocked'
  | 'medications'
  | 'medicationLogs'
  | 'healthAuditLogs'
  | 'waterLogs'
  | 'stepLogs'
  | 'sleepLogs'
  | 'aiChats';

export type ServerSingletonDocKey =
  | 'subscription'
  | 'publicProfile'
  | 'healthVault'
  | 'wellnessProfile';

export const COLLECTION_LIMITS: Record<ServerListCollection, number> = {
  habits: 500,
  entries: 2000,
  workoutRoutines: 200,
  customExercises: 300,
  workoutSessions: 500,
  workoutSchedules: 400,
  spaces: 500,
  routines: 200,
  goals: 200,
  focusSessions: 500,
  journal: 500,
  blocked: 200,
  medications: 300,
  medicationLogs: 1000,
  healthAuditLogs: 200,
  waterLogs: 400,
  stepLogs: 400,
  sleepLogs: 400,
  aiChats: 25,
};

export const ALL_USER_SUBCOLLECTIONS_FOR_DELETE = [
  'habits',
  'entries',
  'aiReviews',
  'aiChats',
  'spaces',
  'routines',
  'goals',
  'focusSessions',
  'journal',
  'blocked',
  'medications',
  'medicationLogs',
  'healthAuditLogs',
  'waterLogs',
  'stepLogs',
  'sleepLogs',
  'workoutRoutines',
  'customExercises',
  'workoutSessions',
  'workoutSchedules',
] as const;

const MAX_BATCH_OPS = 400;

function singletonRef(db: Firestore, uid: string, docKey: ServerSingletonDocKey): DocumentReference {
  switch (docKey) {
    case 'subscription':
      return db.collection('users').doc(uid).collection('subscription').doc('current');
    case 'healthVault':
      return db.collection('users').doc(uid).collection('healthSettings').doc('vault');
    case 'wellnessProfile':
      return db.collection('users').doc(uid).collection('wellnessSettings').doc('profile');
    case 'publicProfile':
      return db.collection('publicProfiles').doc(uid);
  }
}

function userSubcollection(db: Firestore, uid: string, collection: ServerListCollection): CollectionReference {
  return db.collection('users').doc(uid).collection(collection);
}

function assertOwnership(uid: string, data: Record<string, unknown>): void {
  if (typeof data.userId === 'string' && data.userId.length > 0 && data.userId !== uid) {
    throw new OwnershipError();
  }
}

function checkNotStale(
  existing: Record<string, unknown> | undefined,
  incomingClientUpdatedAt: unknown
): void {
  if (!existing || typeof existing.updatedAt !== 'string') return;
  if (typeof incomingClientUpdatedAt !== 'string' || !incomingClientUpdatedAt) return;
  const existingMs = Date.parse(existing.updatedAt);
  const incomingMs = Date.parse(incomingClientUpdatedAt);
  if (Number.isFinite(existingMs) && Number.isFinite(incomingMs) && incomingMs < existingMs) {
    throw new ConflictError();
  }
}

function stripUndefined(obj: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out;
}

export async function getProfileFromFirestore(
  db: Firestore,
  uid: string
): Promise<Record<string, unknown> | null> {
  const snap = await db.collection('users').doc(uid).get();
  if (!snap.exists) return null;
  const data = snap.data() as Record<string, unknown> | undefined;
  return data ? { ...data, userId: uid } : null;
}

export async function saveProfileToFirestore(
  db: Firestore,
  uid: string,
  profile: Record<string, unknown>,
  options: { clientUpdatedAt?: unknown; force?: boolean } = {}
): Promise<void> {
  assertOwnership(uid, profile);
  const ref = db.collection('users').doc(uid);
  const nextDoc = stripUndefined({
    ...profile,
    userId: uid,
    updatedAt: new Date().toISOString(),
  });

  if (options.force || typeof options.clientUpdatedAt !== 'string') {
    await ref.set(nextDoc, { merge: true });
    return;
  }

  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (snap.exists) {
      checkNotStale(snap.data() as Record<string, unknown> | undefined, options.clientUpdatedAt);
    }
    tx.set(ref, nextDoc, { merge: true });
  });
}

export interface PaginatedListResult {
  items: Array<Record<string, unknown>>;
  hasMore: boolean;
  nextCursor: string | null;
}

export async function listCollectionPageFromFirestore(
  db: Firestore,
  uid: string,
  collection: ServerListCollection,
  options: { limit?: number; startAfterId?: string } = {}
): Promise<PaginatedListResult> {
  const cap = COLLECTION_LIMITS[collection];
  const requestedLimit =
    typeof options.limit === 'number' && Number.isFinite(options.limit) && options.limit > 0
      ? Math.min(cap, Math.floor(options.limit))
      : cap;
  const col = userSubcollection(db, uid, collection);
  const fetchLimit = requestedLimit + 1;
  let query =
    typeof col.orderBy === 'function'
      ? col.orderBy(FieldPath.documentId()).limit(fetchLimit)
      : col.limit(fetchLimit);
  if (options.startAfterId && typeof col.orderBy === 'function') {
    const cursorSnap = await col.doc(options.startAfterId).get();
    if (cursorSnap.exists && typeof query.startAfter === 'function') {
      query = query.startAfter(cursorSnap);
    }
  }
  const snap = await query.get();
  const hasMore = snap.docs.length > requestedLimit;
  const pageDocs = hasMore ? snap.docs.slice(0, requestedLimit) : snap.docs;
  const items = pageDocs
    .map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        ...data,
        ...(collection === 'blocked' ? { blockedUserId: data.blockedUserId ?? d.id } : { id: data.id ?? d.id }),
        userId: uid,
      };
    })
    .filter((item) => item.userId === uid);
  const nextCursor = hasMore && pageDocs.length > 0 ? pageDocs[pageDocs.length - 1].id : null;
  return { items, hasMore, nextCursor };
}

export async function listCollectionFromFirestore(
  db: Firestore,
  uid: string,
  collection: ServerListCollection,
  options: { limit?: number; startAfterId?: string } = {}
): Promise<Array<Record<string, unknown>>> {
  const page = await listCollectionPageFromFirestore(db, uid, collection, options);
  return page.items;
}

export async function upsertCollectionItemToFirestore(
  db: Firestore,
  uid: string,
  collection: ServerListCollection,
  itemId: string,
  item: Record<string, unknown>,
  options: { clientUpdatedAt?: unknown; force?: boolean; preserveUpdatedAt?: boolean } = {}
): Promise<void> {
  assertOwnership(uid, item);
  const ref = userSubcollection(db, uid, collection).doc(itemId);
  const idField = collection === 'blocked' ? 'blockedUserId' : 'id';
  const nextDoc = stripUndefined({
    ...item,
    [idField]: itemId,
    userId: uid,
    ...(options.preserveUpdatedAt ? {} : { updatedAt: new Date().toISOString() }),
  });

  if (options.force || typeof options.clientUpdatedAt !== 'string') {
    await ref.set(nextDoc, { merge: false });
    return;
  }

  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (snap.exists) {
      checkNotStale(snap.data() as Record<string, unknown> | undefined, options.clientUpdatedAt);
    }
    tx.set(ref, nextDoc, { merge: false });
  });
}

export async function deleteCollectionItemFromFirestore(
  db: Firestore,
  uid: string,
  collection: ServerListCollection,
  itemId: string
): Promise<void> {
  const ref = userSubcollection(db, uid, collection).doc(itemId);
  const snap = await ref.get();
  if (!snap.exists) return;
  const data = snap.data() as Record<string, unknown> | undefined;
  if (data && typeof data.userId === 'string' && data.userId !== uid) {
    throw new OwnershipError();
  }
  await ref.delete();
}

export async function clearCollectionFromFirestore(
  db: Firestore,
  uid: string,
  collection: ServerListCollection
): Promise<number> {
  let deleted = 0;
  while (true) {
    const snap = await userSubcollection(db, uid, collection).limit(MAX_BATCH_OPS).get();
    if (snap.empty) break;
    const batch = db.batch();
    for (const docSnap of snap.docs) {
      batch.delete(docSnap.ref);
    }
    await batch.commit();
    deleted += snap.size;
    if (snap.size < MAX_BATCH_OPS) break;
  }
  return deleted;
}

export async function batchReorderHabitsInFirestore(
  db: Firestore,
  uid: string,
  updates: Array<{ id: string; sortOrder: number }>
): Promise<void> {
  const safeUpdates = updates.slice(0, COLLECTION_LIMITS.habits);
  const now = new Date().toISOString();
  for (let i = 0; i < safeUpdates.length; i += MAX_BATCH_OPS) {
    const chunk = safeUpdates.slice(i, i + MAX_BATCH_OPS);
    const batch = db.batch();
    for (const u of chunk) {
      const ref = userSubcollection(db, uid, 'habits').doc(u.id);
      batch.set(ref, { sortOrder: u.sortOrder, userId: uid, updatedAt: now }, { merge: true });
    }
    await batch.commit();
  }
}

export async function getSingletonDocFromFirestore(
  db: Firestore,
  uid: string,
  docKey: ServerSingletonDocKey
): Promise<Record<string, unknown> | null> {
  const snap = await singletonRef(db, uid, docKey).get();
  if (!snap.exists) return null;
  const data = snap.data() as Record<string, unknown> | undefined;
  return data ? { ...data, userId: uid } : null;
}

export async function saveSingletonDocToFirestore(
  db: Firestore,
  uid: string,
  docKey: ServerSingletonDocKey,
  value: Record<string, unknown>,
  options: { clientUpdatedAt?: unknown; force?: boolean } = {}
): Promise<void> {
  assertOwnership(uid, value);
  const ref = singletonRef(db, uid, docKey);
  const nextDoc = stripUndefined({
    ...value,
    userId: uid,
    updatedAt: new Date().toISOString(),
  });

  if (options.force || typeof options.clientUpdatedAt !== 'string') {
    await ref.set(nextDoc, { merge: false });
    return;
  }

  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (snap.exists) {
      checkNotStale(snap.data() as Record<string, unknown> | undefined, options.clientUpdatedAt);
    }
    tx.set(ref, nextDoc, { merge: false });
  });
}

export async function deleteSingletonDocFromFirestore(
  db: Firestore,
  uid: string,
  docKey: ServerSingletonDocKey
): Promise<void> {
  await singletonRef(db, uid, docKey).delete();
}

export async function getAllWorkoutDataFromFirestore(db: Firestore, uid: string) {
  const [workoutRoutines, customExercises, workoutSessions, workoutSchedules] = await Promise.all([
    listCollectionFromFirestore(db, uid, 'workoutRoutines'),
    listCollectionFromFirestore(db, uid, 'customExercises'),
    listCollectionFromFirestore(db, uid, 'workoutSessions'),
    listCollectionFromFirestore(db, uid, 'workoutSchedules'),
  ]);
  return { workoutRoutines, customExercises, workoutSessions, workoutSchedules };
}

export async function getAllFeatureDataFromFirestore(db: Firestore, uid: string) {
  const [spaces, routines, goals, focusSessions, journal, blocked, subscription, publicProfile] = await Promise.all([
    listCollectionFromFirestore(db, uid, 'spaces'),
    listCollectionFromFirestore(db, uid, 'routines'),
    listCollectionFromFirestore(db, uid, 'goals'),
    listCollectionFromFirestore(db, uid, 'focusSessions'),
    listCollectionFromFirestore(db, uid, 'journal'),
    listCollectionFromFirestore(db, uid, 'blocked'),
    getSingletonDocFromFirestore(db, uid, 'subscription'),
    getSingletonDocFromFirestore(db, uid, 'publicProfile'),
  ]);
  return { spaces, routines, goals, focusSessions, journal, blocked, subscription, publicProfile };
}

export async function getAllHealthDataFromFirestore(db: Firestore, uid: string) {
  const [medications, medicationLogs, healthAuditLogs, healthVault] = await Promise.all([
    listCollectionFromFirestore(db, uid, 'medications'),
    listCollectionFromFirestore(db, uid, 'medicationLogs'),
    listCollectionFromFirestore(db, uid, 'healthAuditLogs'),
    getSingletonDocFromFirestore(db, uid, 'healthVault'),
  ]);
  return { medications, medicationLogs, healthAuditLogs, healthVault };
}

export async function getAllWellnessDataFromFirestore(db: Firestore, uid: string) {
  const [wellnessProfile, waterLogs, stepLogs, sleepLogs] = await Promise.all([
    getSingletonDocFromFirestore(db, uid, 'wellnessProfile'),
    listCollectionFromFirestore(db, uid, 'waterLogs'),
    listCollectionFromFirestore(db, uid, 'stepLogs'),
    listCollectionFromFirestore(db, uid, 'sleepLogs'),
  ]);
  return { wellnessProfile, waterLogs, stepLogs, sleepLogs };
}

async function deleteCollectionRefsInBatches(
  db: Firestore,
  refs: DocumentReference[]
): Promise<number> {
  let deleted = 0;
  for (let i = 0; i < refs.length; i += MAX_BATCH_OPS) {
    const chunk = refs.slice(i, i + MAX_BATCH_OPS);
    const batch = db.batch();
    for (const ref of chunk) batch.delete(ref);
    await batch.commit();
    deleted += chunk.length;
  }
  return deleted;
}

export interface FirestoreUserDeletionSummary {
  deletedSubcollectionDocs: number;
  deletedSingletonDocs: number;
  deletedConnections: number;
  deletedOwnedGroups: number;
  leftJoinedGroups: number;
  deletedUserProfile: boolean;
}

/**
 * Deletes every piece of private and social data owned by `uid` using bounded
 * batches (<= 400 ops). Shared groups that `uid` joined but does NOT own are
 * safely preserved with only `uid` removed from `memberIds`.
 */
export async function deleteAllUserFirestoreData(
  db: Firestore,
  uid: string
): Promise<FirestoreUserDeletionSummary> {
  let deletedSubcollectionDocs = 0;

  for (const sub of ALL_USER_SUBCOLLECTIONS_FOR_DELETE) {
    while (true) {
      const snap = await db.collection('users').doc(uid).collection(sub).limit(MAX_BATCH_OPS).get();
      if (snap.empty) break;
      await deleteCollectionRefsInBatches(
        db,
        snap.docs.map((d) => d.ref)
      );
      deletedSubcollectionDocs += snap.size;
      if (snap.size < MAX_BATCH_OPS) break;
    }
  }

  // Singleton docs + public profile
  const singletonRefs: DocumentReference[] = [
    singletonRef(db, uid, 'subscription'),
    singletonRef(db, uid, 'healthVault'),
    singletonRef(db, uid, 'wellnessProfile'),
    singletonRef(db, uid, 'publicProfile'),
  ];
  await deleteCollectionRefsInBatches(db, singletonRefs);

  // Connection requests sent or received by uid
  let deletedConnections = 0;
  const connCol = db.collection('connectionRequests');
  if (typeof connCol.where === 'function') {
    for (const field of ['fromUserId', 'toUserId'] as const) {
      while (true) {
        const snap = await connCol.where(field, '==', uid).limit(MAX_BATCH_OPS).get();
        if (snap.empty) break;
        await deleteCollectionRefsInBatches(
          db,
          snap.docs.map((d) => d.ref)
        );
        deletedConnections += snap.size;
        if (snap.size < MAX_BATCH_OPS) break;
      }
    }
  }

  // Owned groups -> delete group + messages + invites
  let deletedOwnedGroups = 0;
  const groupsCol = db.collection('groups');
  if (typeof groupsCol.where === 'function') {
    const ownedSnap = await groupsCol.where('ownerId', '==', uid).limit(200).get();
    for (const gDoc of ownedSnap.docs) {
      while (true) {
        const msgSnap = await gDoc.ref.collection('messages').limit(MAX_BATCH_OPS).get();
        if (msgSnap.empty) break;
        await deleteCollectionRefsInBatches(
          db,
          msgSnap.docs.map((d) => d.ref)
        );
        if (msgSnap.size < MAX_BATCH_OPS) break;
      }
      const gData = gDoc.data() as { inviteCode?: string } | undefined;
      if (gData?.inviteCode && typeof gData.inviteCode === 'string') {
        await db.collection('groupInvites').doc(gData.inviteCode).delete();
      }
      await gDoc.ref.delete();
      deletedOwnedGroups += 1;
    }

    // Any remaining invites explicitly owned by uid
    const invCol = db.collection('groupInvites');
    if (typeof invCol.where === 'function') {
      const invSnap = await invCol.where('ownerId', '==', uid).limit(200).get();
      if (!invSnap.empty) {
        await deleteCollectionRefsInBatches(
          db,
          invSnap.docs.map((d) => d.ref)
        );
      }
    }
  }

  // Joined groups (not owned) -> remove only uid from memberIds without affecting other members
  let leftJoinedGroups = 0;
  if (typeof groupsCol.where === 'function') {
    const joinedSnap = await groupsCol.where('memberIds', 'array-contains', uid).limit(200).get();
    for (const gDoc of joinedSnap.docs) {
      const gData = gDoc.data() as { ownerId?: string } | undefined;
      if (gData?.ownerId === uid) continue;
      await gDoc.ref.update({
        memberIds: FieldValue.arrayRemove(uid),
      });
      leftJoinedGroups += 1;
    }
  }

  // Root user profile doc
  await db.collection('users').doc(uid).delete();

  return {
    deletedSubcollectionDocs,
    deletedSingletonDocs: singletonRefs.length,
    deletedConnections,
    deletedOwnedGroups,
    leftJoinedGroups,
    deletedUserProfile: true,
  };
}

export interface MigrationDryRunReport {
  uid: string;
  hasProfile: boolean;
  singletonDocs: ServerSingletonDocKey[];
  collectionCounts: Record<string, number>;
  totalDocuments: number;
  warnings: string[];
}

/**
 * Non-destructive dry-run planner for migrating a single dev/local `UserDataStore`
 * record into the canonical Firestore schema. Performs ZERO database writes.
 */
export function planLocalToFirestoreMigration(
  localStore: UserDataStore,
  uid: string
): MigrationDryRunReport {
  const collectionCounts: Record<string, number> = {};
  let totalDocuments = 0;
  const warnings: string[] = [];

  const hasProfile = Boolean(localStore.profile);
  if (hasProfile) totalDocuments += 1;

  const singletonDocs: ServerSingletonDocKey[] = [];
  for (const key of ['subscription', 'publicProfile', 'healthVault', 'wellnessProfile'] as const) {
    if (localStore[key]) {
      singletonDocs.push(key);
      totalDocuments += 1;
    }
  }

  for (const col of Object.keys(COLLECTION_LIMITS) as ServerListCollection[]) {
    const items = localStore[col];
    const count = Array.isArray(items) ? items.length : 0;
    if (count > 0) {
      collectionCounts[col] = count;
      totalDocuments += count;
      if (count > COLLECTION_LIMITS[col]) {
        warnings.push(
          `Collection "${col}" has ${count} items, exceeding read cap (${COLLECTION_LIMITS[col]}).`
        );
      }
      const foreignCount = (items || []).filter(
        (it) => typeof it.userId === 'string' && it.userId.length > 0 && it.userId !== uid
      ).length;
      if (foreignCount > 0) {
        warnings.push(`Collection "${col}" has ${foreignCount} item(s) with mismatched userId.`);
      }
    }
  }

  return {
    uid,
    hasProfile,
    singletonDocs,
    collectionCounts,
    totalDocuments,
    warnings,
  };
}
