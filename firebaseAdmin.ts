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

export interface FirebaseAdminDiagnostics {
  configured: boolean;
  initialized: boolean;
  credentialSource: 'env_json' | 'adc_path' | 'none';
  errorCode:
    | null
    | 'missing_project_id'
    | 'not_configured'
    | 'invalid_json'
    | 'missing_fields'
    | 'project_mismatch'
    | 'init_error';
}

export function isStrictProductionRuntime(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.NODE_ENV === 'production' || env.VERCEL === '1' || env.VERCEL === 'true';
}

export function validateServiceAccountJson(
  rawJson: string,
  expectedProjectId?: string
):
  | { ok: true; projectId: string; clientEmail: string; privateKey: string }
  | { ok: false; errorCode: 'invalid_json' | 'missing_fields' | 'project_mismatch' } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, errorCode: 'invalid_json' };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, errorCode: 'missing_fields' };
  }
  const obj = parsed as Record<string, unknown>;
  const clientEmail = typeof obj.client_email === 'string' ? obj.client_email.trim() : '';
  const privateKey = typeof obj.private_key === 'string' ? obj.private_key : '';
  const projectId = typeof obj.project_id === 'string' ? obj.project_id.trim() : '';
  if (!clientEmail || !privateKey) {
    return { ok: false, errorCode: 'missing_fields' };
  }
  if (expectedProjectId && projectId && projectId !== expectedProjectId) {
    return { ok: false, errorCode: 'project_mismatch' };
  }
  return {
    ok: true,
    projectId: projectId || expectedProjectId || '',
    clientEmail,
    privateKey: privateKey.replace(/\\n/g, '\n'),
  };
}

let cachedContext: AdminContext | null = null;
let initialized = false;
let lastErrorCode: FirebaseAdminDiagnostics['errorCode'] = null;
let lastCredentialSource: FirebaseAdminDiagnostics['credentialSource'] = 'none';

export function resetFirebaseAdminCacheForTests(): void {
  cachedContext = null;
  initialized = false;
  lastErrorCode = null;
  lastCredentialSource = 'none';
}

export function getFirebaseAdminConfigDiagnostics(
  projectId: string,
  env: NodeJS.ProcessEnv = process.env
): FirebaseAdminDiagnostics {
  const rawJson = env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim() || '';
  const adcPath = env.GOOGLE_APPLICATION_CREDENTIALS?.trim() || '';

  if (!projectId) {
    return {
      configured: false,
      initialized: false,
      credentialSource: rawJson ? 'env_json' : adcPath ? 'adc_path' : 'none',
      errorCode: 'missing_project_id',
    };
  }
  if (!rawJson && !adcPath) {
    return {
      configured: false,
      initialized: false,
      credentialSource: 'none',
      errorCode: 'not_configured',
    };
  }
  if (rawJson) {
    const validated = validateServiceAccountJson(rawJson, projectId);
    if (!validated.ok) {
      return {
        configured: false,
        initialized: false,
        credentialSource: 'env_json',
        errorCode: validated.errorCode,
      };
    }
    return {
      configured: true,
      initialized: Boolean(cachedContext),
      credentialSource: 'env_json',
      errorCode: cachedContext ? null : lastErrorCode,
    };
  }
  return {
    configured: true,
    initialized: Boolean(cachedContext),
    credentialSource: 'adc_path',
    errorCode: cachedContext ? null : lastErrorCode,
  };
}

export function getFirebaseAdmin(projectId: string, databaseId: string): AdminContext | null {
  if (initialized) return cachedContext;
  initialized = true;

  if (!projectId) {
    lastErrorCode = 'missing_project_id';
    lastCredentialSource = 'none';
    console.warn('[firebaseAdmin] Missing FIREBASE_PROJECT_ID; Admin SDK disabled.');
    return null;
  }

  const rawJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  const adcPath = process.env.GOOGLE_APPLICATION_CREDENTIALS?.trim();

  if (!rawJson && !adcPath) {
    lastErrorCode = 'not_configured';
    lastCredentialSource = 'none';
    console.warn(
      '[firebaseAdmin] No service-account credentials configured (FIREBASE_SERVICE_ACCOUNT_JSON or GOOGLE_APPLICATION_CREDENTIALS). Durable server persistence and group invite redemption will fail closed in production (HTTP 503).'
    );
    return null;
  }

  try {
    let app: App;
    if (getApps().length > 0) {
      app = getApps()[0];
      lastCredentialSource = rawJson ? 'env_json' : 'adc_path';
    } else if (rawJson) {
      lastCredentialSource = 'env_json';
      const validated = validateServiceAccountJson(rawJson, projectId);
      if (!validated.ok) {
        lastErrorCode = validated.errorCode;
        console.warn(`[firebaseAdmin] Invalid FIREBASE_SERVICE_ACCOUNT_JSON (${validated.errorCode}); Admin SDK disabled.`);
        return null;
      }
      app = initializeApp({
        credential: cert({
          projectId: validated.projectId,
          clientEmail: validated.clientEmail,
          privateKey: validated.privateKey,
        }),
        projectId: validated.projectId,
      });
    } else {
      lastCredentialSource = 'adc_path';
      app = initializeApp({
        credential: applicationDefault(),
        projectId,
      });
    }

    const db = databaseId && databaseId !== '(default)' ? getFirestore(app, databaseId) : getFirestore(app);
    cachedContext = { app, db };
    lastErrorCode = null;
    void lastCredentialSource;
    return cachedContext;
  } catch (err) {
    lastErrorCode = 'init_error';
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
