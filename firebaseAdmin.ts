/**
 * Trusted Firebase Admin SDK helper (SERVER-SIDE ONLY — never import from src/).
 *
 * Credentials:
 *   Set FIREBASE_SERVICE_ACCOUNT_JSON (raw JSON string of a Firebase service account)
 *   OR GOOGLE_APPLICATION_CREDENTIALS (path to a service-account JSON file) in server secrets.
 *
 * Never log, return, or expose credential contents to clients.
 */

import { initializeApp, cert, applicationDefault, getApps, type App } from 'firebase-admin/app';
import { getFirestore, FieldValue, type Firestore } from 'firebase-admin/firestore';

export interface AdminContext {
  app: App;
  db: Firestore;
}

let cachedContext: AdminContext | null = null;
let initialized = false;

export function getFirebaseAdmin(projectId: string, databaseId: string): AdminContext | null {
  if (initialized) return cachedContext;
  initialized = true;

  if (!projectId) {
    console.warn('[firebaseAdmin] Missing FIREBASE_PROJECT_ID; Admin SDK disabled.');
    return null;
  }

  const rawJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  const adcPath = process.env.GOOGLE_APPLICATION_CREDENTIALS?.trim();

  if (!rawJson && !adcPath) {
    console.warn(
      '[firebaseAdmin] No service-account credentials configured (FIREBASE_SERVICE_ACCOUNT_JSON or GOOGLE_APPLICATION_CREDENTIALS). Group invite redemption (POST /api/groups/join) is paused cleanly (HTTP 503) and /groupInvites/{code} reads remain restricted to owners only.'
    );
    return null;
  }

  try {
    let app: App;
    if (getApps().length > 0) {
      app = getApps()[0];
    } else if (rawJson) {
      const parsed = JSON.parse(rawJson) as {
        project_id?: string;
        client_email?: string;
        private_key?: string;
      };
      if (!parsed.client_email || !parsed.private_key) {
        console.warn('[firebaseAdmin] FIREBASE_SERVICE_ACCOUNT_JSON is missing required fields; Admin SDK disabled.');
        return null;
      }
      app = initializeApp({
        credential: cert({
          projectId: parsed.project_id || projectId,
          clientEmail: parsed.client_email,
          privateKey: parsed.private_key.replace(/\\n/g, '\n'),
        }),
        projectId: parsed.project_id || projectId,
      });
    } else {
      app = initializeApp({
        credential: applicationDefault(),
        projectId,
      });
    }

    const db = databaseId && databaseId !== '(default)' ? getFirestore(app, databaseId) : getFirestore(app);
    cachedContext = { app, db };
    return cachedContext;
  } catch (err) {
    console.error('[firebaseAdmin] Failed to initialize Admin SDK:', err instanceof Error ? err.name : 'unknown');
    cachedContext = null;
    return null;
  }
}

export interface RedeemInviteResult {
  status: 200 | 403 | 404 | 409;
  body: Record<string, unknown>;
}

/**
 * Atomic, transaction-backed group invite redemption via trusted Admin SDK.
 * Prevents replay/race conditions past 30 members, verifies invite matches group,
 * adds ONLY the verified caller UID, and returns minimum necessary metadata.
 */
export async function redeemGroupInviteWithAdmin(
  adminDb: Firestore,
  inviteCode: string,
  callerUid: string
): Promise<RedeemInviteResult> {
  return adminDb.runTransaction(async (tx) => {
    const inviteRef = adminDb.collection('groupInvites').doc(inviteCode);
    const inviteSnap = await tx.get(inviteRef);
    if (!inviteSnap.exists) {
      return { status: 404, body: { error: 'No active private group matches that invite code.' } };
    }

    const inviteData = inviteSnap.data() as
      | { groupId?: string; inviteCode?: string; expiresAt?: string }
      | undefined;
    if (typeof inviteData?.expiresAt === 'string' && inviteData.expiresAt.length > 0) {
      const expiresMs = Date.parse(inviteData.expiresAt);
      if (Number.isFinite(expiresMs) && expiresMs <= Date.now()) {
        return { status: 403, body: { error: 'This invite code has expired.' } };
      }
    }

    const groupId = typeof inviteData?.groupId === 'string' ? inviteData.groupId : '';
    if (!groupId || !/^[a-zA-Z0-9_-]{1,128}$/.test(groupId)) {
      return { status: 404, body: { error: 'No active private group matches that invite code.' } };
    }

    const groupRef = adminDb.collection('groups').doc(groupId);
    const groupSnap = await tx.get(groupRef);
    if (!groupSnap.exists) {
      return { status: 404, body: { error: 'No active private group matches that invite code.' } };
    }

    const groupData = groupSnap.data() as {
      name?: string;
      challengeName?: string;
      challengeDays?: number;
      inviteCode?: string;
      memberIds?: string[];
    };

    // Confirm invite code matches group's active code (prevents revoked/stale code replay)
    if (groupData.inviteCode !== inviteCode) {
      return { status: 403, body: { error: 'This invite code is no longer active.' } };
    }

    const members = Array.isArray(groupData.memberIds) ? groupData.memberIds : [];
    const minimalMeta = {
      groupId,
      name: String(groupData.name ?? '').slice(0, 60),
      challengeName: String(groupData.challengeName ?? '').slice(0, 80),
      challengeDays: Number(groupData.challengeDays ?? 0),
      joined: true,
    };

    if (members.includes(callerUid)) {
      return { status: 200, body: { ...minimalMeta, alreadyMember: true } };
    }

    if (members.length >= 30) {
      return { status: 409, body: { error: 'This group has reached its 30-member limit.' } };
    }

    tx.update(groupRef, {
      memberIds: FieldValue.arrayUnion(callerUid),
      lastJoinCode: inviteCode,
    });

    return { status: 200, body: { ...minimalMeta, alreadyMember: false } };
  });
}
