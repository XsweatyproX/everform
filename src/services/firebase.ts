import { initializeApp, getApps } from 'firebase/app';
import {
  browserLocalPersistence,
  browserPopupRedirectResolver,
  getAuth,
  GoogleAuthProvider,
  indexedDBLocalPersistence,
  initializeAuth,
  type Auth,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore';
import bundledFirebaseConfig from '../../firebase-applet-config.json';

interface ClientFirebaseConfig {
  projectId: string;
  appId: string;
  apiKey: string;
  authDomain: string;
  firestoreDatabaseId: string;
  storageBucket: string;
  messagingSenderId: string;
  measurementId?: string;
}

const viteEnv = (
  typeof import.meta !== 'undefined'
    ? (import.meta as { env?: Record<string, string | undefined> }).env
    : undefined
) || {};

const envProjectId = (viteEnv.VITE_FIREBASE_PROJECT_ID || '').trim();
const envDbId = (viteEnv.VITE_FIRESTORE_DATABASE_ID || '').trim();
const sameProjectAsBundled = !envProjectId || envProjectId === bundledFirebaseConfig.projectId;

const firebaseConfig: ClientFirebaseConfig = {
  ...bundledFirebaseConfig,
  projectId: envProjectId || bundledFirebaseConfig.projectId,
  appId: (viteEnv.VITE_FIREBASE_APP_ID || '').trim() || bundledFirebaseConfig.appId,
  apiKey: (viteEnv.VITE_FIREBASE_API_KEY || '').trim() || bundledFirebaseConfig.apiKey,
  authDomain: (viteEnv.VITE_FIREBASE_AUTH_DOMAIN || '').trim() || bundledFirebaseConfig.authDomain,
  storageBucket: (viteEnv.VITE_FIREBASE_STORAGE_BUCKET || '').trim() || bundledFirebaseConfig.storageBucket,
  messagingSenderId: (viteEnv.VITE_FIREBASE_MESSAGING_SENDER_ID || '').trim() || bundledFirebaseConfig.messagingSenderId,
  firestoreDatabaseId:
    envDbId || (sameProjectAsBundled ? bundledFirebaseConfig.firestoreDatabaseId : '(default)'),
};

const app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);

let dbInstance: Firestore;
try {
  // Enable offline IndexedDB persistence + auto long polling for sandboxed/iframe environments
  dbInstance = initializeFirestore(
    app,
    {
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
      }),
      experimentalAutoDetectLongPolling: true,
    },
    firebaseConfig.firestoreDatabaseId
  );
} catch {
  try {
    dbInstance = initializeFirestore(
      app,
      { experimentalForceLongPolling: true },
      firebaseConfig.firestoreDatabaseId
    );
  } catch {
    // Fallback if Firestore was already initialized during reload
    dbInstance = getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
}

let authInstance: Auth;
try {
  authInstance = initializeAuth(app, {
    persistence: [indexedDBLocalPersistence, browserLocalPersistence],
    popupRedirectResolver: browserPopupRedirectResolver,
  });
} catch {
  authInstance = getAuth(app);
}

export const db = dbInstance;
export const auth = authInstance;
export const popupResolver = browserPopupRedirectResolver;
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: Array<{
      providerId?: string | null;
      email?: string | null;
    }>;
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  const isProdBuild = typeof import.meta !== 'undefined' && Boolean((import.meta as { env?: { PROD?: boolean } }).env?.PROD);
  if (isProdBuild) {
    console.error('Firestore Error:', JSON.stringify({ error: errInfo.error, operationType, path }));
  } else {
    console.error('Firestore Error:', JSON.stringify(errInfo));
  }
  throw new Error(JSON.stringify(isProdBuild ? { error: errInfo.error, operationType, path } : errInfo));
}

export async function testConnection(): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return false;
  }
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      // In iframe/proxied previews, WebChannel may time out even when Firestore REST & config are valid.
      try {
        const probeUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
          firebaseConfig.projectId
        )}/databases/${encodeURIComponent(
          firebaseConfig.firestoreDatabaseId || '(default)'
        )}/documents/test/connection?key=${encodeURIComponent(firebaseConfig.apiKey)}`;
        const resp = await fetch(probeUrl, { method: 'GET', cache: 'no-store' });
        if (resp.status === 200 || resp.status === 401 || resp.status === 403) {
          return true;
        }
      } catch {
        // Fall through to configuration error log
      }
      console.error('Firebase client is offline. Please verify your Firebase configuration.');
      return false;
    }
    // Permission denied on test/connection still confirms connectivity to Firestore
    return true;
  }
}

export { firebaseConfig };
