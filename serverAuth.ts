import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { Firestore } from 'firebase-admin/firestore';
import {
  formatRecoveryKey,
  normalizeRecoveryKey,
  normalizeUsername,
  validatePasswordStrength,
  validateUsername,
} from './src/core/auth.ts';

export interface AuthAccountRecord {
  uid: string;
  username: string;
  normalizedUsername: string;
  passwordHash: string;
  recoveryKeyHash: string;
  createdAt: string;
  updatedAt: string;
}

export interface UsernameReservation {
  normalizedUsername: string;
  uid: string;
  username: string;
  createdAt: string;
}

export interface AuthSessionRecord {
  token: string;
  uid: string;
  username: string;
  createdAt: number;
  expiresAt: number;
  ip?: string;
  userAgent?: string;
}

export interface UserDataStore {
  profile?: Record<string, unknown>;
  habits?: Array<Record<string, unknown>>;
  entries?: Array<Record<string, unknown>>;
  workoutRoutines?: Array<Record<string, unknown>>;
  customExercises?: Array<Record<string, unknown>>;
  workoutSessions?: Array<Record<string, unknown>>;
  workoutSchedules?: Array<Record<string, unknown>>;
  // Feature parity collections
  spaces?: Array<Record<string, unknown>>;
  routines?: Array<Record<string, unknown>>;
  goals?: Array<Record<string, unknown>>;
  focusSessions?: Array<Record<string, unknown>>;
  journal?: Array<Record<string, unknown>>;
  blocked?: Array<Record<string, unknown>>;
  subscription?: Record<string, unknown>;
  publicProfile?: Record<string, unknown>;
  // Health parity collections
  medications?: Array<Record<string, unknown>>;
  medicationLogs?: Array<Record<string, unknown>>;
  healthAuditLogs?: Array<Record<string, unknown>>;
  healthVault?: Record<string, unknown>;
  // Wellness parity collections
  wellnessProfile?: Record<string, unknown>;
  waterLogs?: Array<Record<string, unknown>>;
  stepLogs?: Array<Record<string, unknown>>;
  sleepLogs?: Array<Record<string, unknown>>;
  // Persistent AI Coach threads
  aiChats?: Array<Record<string, unknown>>;
}

// ---- Cryptographic Password Hashing (Scrypt + Salt + Timing-Safe Verification) ----
const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_KEYLEN = 64;

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString('hex');
  return new Promise((resolve, reject) => {
    crypto.scrypt(
      password,
      salt,
      SCRYPT_KEYLEN,
      { N: SCRYPT_N, r: SCRYPT_R, p: SCRYPT_P },
      (err, derivedKey) => {
        if (err) return reject(err);
        resolve(`$scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt}$${derivedKey.toString('hex')}`);
      }
    );
  });
}

export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  if (!storedHash || !storedHash.startsWith('$scrypt$')) return false;
  const parts = storedHash.split('$');
  if (parts.length !== 7) return false;
  const N = parseInt(parts[2], 10);
  const r = parseInt(parts[3], 10);
  const p = parseInt(parts[4], 10);
  const salt = parts[5];
  const expectedKeyHex = parts[6];

  return new Promise((resolve) => {
    crypto.scrypt(
      password,
      salt,
      SCRYPT_KEYLEN,
      { N, r, p },
      (err, derivedKey) => {
        if (err) return resolve(false);
        const expectedBuffer = Buffer.from(expectedKeyHex, 'hex');
        if (derivedKey.length !== expectedBuffer.length) return resolve(false);
        try {
          resolve(crypto.timingSafeEqual(derivedKey, expectedBuffer));
        } catch {
          resolve(false);
        }
      }
    );
  });
}

export function hashRecoveryKey(rawKey: string): string {
  const normalized = normalizeRecoveryKey(rawKey);
  return crypto.createHash('sha256').update(`hbm_rec_${normalized}`).digest('hex');
}

export function verifyRecoveryKey(inputKey: string, storedHash: string): boolean {
  const candidateHash = hashRecoveryKey(inputKey);
  const a = Buffer.from(candidateHash, 'hex');
  const b = Buffer.from(storedHash, 'hex');
  if (a.length !== b.length) return false;
  try {
    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export function generateRawRecoveryKey(): string {
  const rawHex = crypto.randomBytes(8).toString('hex');
  return formatRecoveryKey(rawHex);
}

export interface AdminCredentialsRecord {
  username: string;
  normalizedUsername: string;
  passwordHash: string;
  claimedAt: string;
}

export interface AdminSessionRecord {
  token: string;
  username: string;
  createdAt: number;
  expiresAt: number;
}

export interface UserReviewRecord {
  id: string;
  uid?: string;
  rating: 1 | 2 | 3 | 4 | 5;
  category: 'overall' | 'habits' | 'health' | 'workouts' | 'ai_coach' | 'design';
  comment: string;
  displayLabel: string;
  authProvider: 'google' | 'password' | 'anon';
  createdAt: string;
}

export type AccountDeletionState =
  | 'pending'
  | 'neon_deleted'
  | 'firebase_failed'
  | 'neon_failed'
  | 'completed';

export interface AccountDeletionRecord {
  uid: string;
  provider: 'password' | 'google' | 'google_linked';
  state: AccountDeletionState;
  attemptCount: number;
  lastError?: string | null;
  requestedAt: string;
  updatedAt: string;
  completedAt?: string | null;
}

// ---- Storage Adapter: Firestore Admin SDK (when available) + Durable Disk Fallback ----
interface FileDbData {
  usernames: Record<string, UsernameReservation>;
  accounts: Record<string, AuthAccountRecord>;
  sessions: Record<string, AuthSessionRecord>;
  userData: Record<string, UserDataStore>;
  accountDeletions?: Record<string, AccountDeletionRecord>;
  adminCredentials?: AdminCredentialsRecord;
  userReviews?: UserReviewRecord[];
}

class AuthStorageManager {
  private fileDbPath: string;
  private memoryCache: FileDbData = { usernames: {}, accounts: {}, sessions: {}, userData: {} };
  private adminSessions = new Map<string, AdminSessionRecord>();
  private lockPromise: Promise<void> = Promise.resolve();

  constructor() {
    const isVercel = process.env.VERCEL === '1' || process.env.VERCEL === 'true';
    const dataDir = isVercel
      ? path.join('/tmp', 'habimora_data')
      : path.resolve(process.cwd(), '.data');
    try {
      if (!fs.existsSync(dataDir)) {
        fs.mkdirSync(dataDir, { recursive: true });
      }
    } catch {
      // Keep in-memory
    }
    this.fileDbPath = path.join(dataDir, 'auth_store.json');
    this.loadFromDisk();
  }

  private loadFromDisk() {
    try {
      if (fs.existsSync(this.fileDbPath)) {
        const raw = fs.readFileSync(this.fileDbPath, 'utf-8');
        const parsed = JSON.parse(raw) as Partial<FileDbData>;
        this.memoryCache = {
          usernames: parsed.usernames || {},
          accounts: parsed.accounts || {},
          sessions: parsed.sessions || {},
          userData: parsed.userData || {},
          accountDeletions: parsed.accountDeletions || {},
          adminCredentials: parsed.adminCredentials,
          userReviews: Array.isArray(parsed.userReviews) ? parsed.userReviews : [],
        };
      }
    } catch {
      // Fallback to empty memory cache
    }
  }

  private persistToDisk() {
    try {
      const tmpPath = `${this.fileDbPath}.${process.pid}.${Date.now()}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(this.memoryCache, null, 2), {
        encoding: 'utf-8',
        mode: 0o600,
      });
      fs.renameSync(tmpPath, this.fileDbPath);
    } catch {
      // Fallback
    }
  }

  private async synchronized<T>(fn: () => Promise<T>): Promise<T> {
    const prev = this.lockPromise;
    let nextResolve: () => void;
    this.lockPromise = new Promise((resolve) => {
      nextResolve = resolve;
    });
    await prev;
    try {
      return await fn();
    } finally {
      nextResolve!();
    }
  }

  // --- Username Check ---
  async isUsernameAvailable(normalizedUsername: string, adminDb: Firestore | null): Promise<boolean> {
    if (adminDb) {
      try {
        const snap = await adminDb.collection('usernames').doc(normalizedUsername).get();
        return !snap.exists;
      } catch {
        // Fall back to memory check if Firestore read fails
      }
    }
    return !Boolean(this.memoryCache.usernames[normalizedUsername]);
  }

  // --- Registration with Database-Level Uniqueness & Race-Condition Prevention ---
  async registerUser(
    username: string,
    passwordHash: string,
    recoveryKeyHash: string,
    adminDb: Firestore | null
  ): Promise<{ uid: string; account: AuthAccountRecord }> {
    const normalized = normalizeUsername(username);
    const uid = `usr_${crypto.randomBytes(12).toString('hex')}`;
    const now = new Date().toISOString();

    const account: AuthAccountRecord = {
      uid,
      username,
      normalizedUsername: normalized,
      passwordHash,
      recoveryKeyHash,
      createdAt: now,
      updatedAt: now,
    };

    const reservation: UsernameReservation = {
      normalizedUsername: normalized,
      uid,
      username,
      createdAt: now,
    };

    if (adminDb) {
      await adminDb.runTransaction(async (tx) => {
        const userRef = adminDb.collection('usernames').doc(normalized);
        const userSnap = await tx.get(userRef);
        if (userSnap.exists) {
          const err = new Error('Username already taken.');
          (err as { code?: string }).code = 'USERNAME_TAKEN';
          throw err;
        }
        const accountRef = adminDb.collection('authAccounts').doc(uid);
        tx.set(userRef, reservation);
        tx.set(accountRef, account);
      });
      // Also cache locally
      this.memoryCache.usernames[normalized] = reservation;
      this.memoryCache.accounts[uid] = account;
      this.persistToDisk();
      return { uid, account };
    }

    return this.synchronized(async () => {
      if (this.memoryCache.usernames[normalized]) {
        const err = new Error('Username already taken.');
        (err as { code?: string }).code = 'USERNAME_TAKEN';
        throw err;
      }
      this.memoryCache.usernames[normalized] = reservation;
      this.memoryCache.accounts[uid] = account;
      this.persistToDisk();
      return { uid, account };
    });
  }

  async registerUserWithExistingUid(
    uid: string,
    username: string,
    passwordHash: string,
    recoveryKeyHash: string,
    adminDb: Firestore | null
  ): Promise<AuthAccountRecord> {
    const normalized = normalizeUsername(username);
    const now = new Date().toISOString();
    const account: AuthAccountRecord = {
      uid,
      username,
      normalizedUsername: normalized,
      passwordHash,
      recoveryKeyHash,
      createdAt: now,
      updatedAt: now,
    };
    const reservation: UsernameReservation = {
      normalizedUsername: normalized,
      uid,
      username,
      createdAt: now,
    };

    if (adminDb) {
      await adminDb.runTransaction(async (tx) => {
        const accountRef = adminDb.collection('authAccounts').doc(uid);
        const accountSnap = await tx.get(accountRef);
        if (accountSnap.exists) {
          const err = new Error('Account already has credentials configured.');
          (err as { code?: string }).code = 'ACCOUNT_EXISTS';
          throw err;
        }
        const userRef = adminDb.collection('usernames').doc(normalized);
        const userSnap = await tx.get(userRef);
        if (userSnap.exists) {
          const err = new Error('Username already taken.');
          (err as { code?: string }).code = 'USERNAME_TAKEN';
          throw err;
        }
        tx.set(userRef, reservation);
        tx.set(accountRef, account);
      });
      this.memoryCache.usernames[normalized] = reservation;
      this.memoryCache.accounts[uid] = account;
      this.persistToDisk();
      return account;
    }

    return this.synchronized(async () => {
      if (this.memoryCache.accounts[uid]) {
        const err = new Error('Account already has credentials configured.');
        (err as { code?: string }).code = 'ACCOUNT_EXISTS';
        throw err;
      }
      const existingReservation = this.memoryCache.usernames[normalized];
      if (existingReservation && existingReservation.uid !== uid) {
        const err = new Error('Username already taken.');
        (err as { code?: string }).code = 'USERNAME_TAKEN';
        throw err;
      }
      this.memoryCache.usernames[normalized] = reservation;
      this.memoryCache.accounts[uid] = account;
      this.persistToDisk();
      return account;
    });
  }

  // --- Find Account by Normalized Username ---
  async findAccountByUsername(
    normalizedUsername: string,
    adminDb: Firestore | null
  ): Promise<AuthAccountRecord | null> {
    if (adminDb) {
      try {
        const userSnap = await adminDb.collection('usernames').doc(normalizedUsername).get();
        if (!userSnap.exists) return null;
        const uData = userSnap.data() as UsernameReservation;
        if (!uData?.uid) return null;
        const accSnap = await adminDb.collection('authAccounts').doc(uData.uid).get();
        if (!accSnap.exists) return null;
        return accSnap.data() as AuthAccountRecord;
      } catch {
        // Fall back to memory check
      }
    }

    const res = this.memoryCache.usernames[normalizedUsername];
    if (!res) return null;
    return this.memoryCache.accounts[res.uid] || null;
  }

  // --- Find Account by UID ---
  async findAccountByUid(uid: string, adminDb: Firestore | null): Promise<AuthAccountRecord | null> {
    if (adminDb) {
      try {
        const accSnap = await adminDb.collection('authAccounts').doc(uid).get();
        if (accSnap.exists) return accSnap.data() as AuthAccountRecord;
      } catch {
        // Fall back to memory check
      }
    }
    return this.memoryCache.accounts[uid] || null;
  }

  // --- Session Management ---
  async createSession(
    uid: string,
    username: string,
    ip: string | undefined,
    userAgent: string | undefined,
    adminDb: Firestore | null
  ): Promise<AuthSessionRecord> {
    const token = `hbm_ses_${crypto.randomBytes(32).toString('hex')}`;
    const now = Date.now();
    const expiresAt = now + 30 * 24 * 60 * 60 * 1000; // 30 days

    const session: AuthSessionRecord = {
      token,
      uid,
      username,
      createdAt: now,
      expiresAt,
      ip,
      userAgent: (userAgent || '').slice(0, 200),
    };

    if (adminDb) {
      try {
        await adminDb.collection('authSessions').doc(token).set(session);
      } catch {
        // Memory fallback
      }
    }

    this.memoryCache.sessions[token] = session;
    this.persistToDisk();
    return session;
  }

  async getSession(
    token: string,
    adminDb: Firestore | null,
    options: { allowLockedDeletionRetry?: boolean } = {}
  ): Promise<AuthSessionRecord | null> {
    if (!token) return null;
    const now = Date.now();

    if (adminDb) {
      try {
        const snap = await adminDb.collection('authSessions').doc(token).get();
        if (snap.exists) {
          const sess = snap.data() as AuthSessionRecord;
          if (!options.allowLockedDeletionRetry && this.isAccountDeletionLocked(sess.uid)) {
            return null;
          }
          if (sess.expiresAt > now) {
            return sess;
          }
          void adminDb.collection('authSessions').doc(token).delete();
          return null;
        }
      } catch {
        // Memory fallback
      }
    }

    const sess = this.memoryCache.sessions[token];
    if (!sess) return null;
    if (!options.allowLockedDeletionRetry && this.isAccountDeletionLocked(sess.uid)) {
      return null;
    }
    if (sess.expiresAt <= now) {
      delete this.memoryCache.sessions[token];
      this.persistToDisk();
      return null;
    }
    return sess;
  }

  async deleteSession(token: string, adminDb: Firestore | null): Promise<void> {
    if (!token) return;
    delete this.memoryCache.sessions[token];
    this.persistToDisk();
    if (adminDb) {
      try {
        await adminDb.collection('authSessions').doc(token).delete();
      } catch {
        // Ignore
      }
    }
  }

  // --- Change Username Atomically ---
  async changeUsername(
    uid: string,
    newUsername: string,
    adminDb: Firestore | null
  ): Promise<{ username: string; normalizedUsername: string }> {
    const newNorm = normalizeUsername(newUsername);
    const now = new Date().toISOString();

    if (adminDb) {
      return adminDb.runTransaction(async (tx) => {
        const accountRef = adminDb.collection('authAccounts').doc(uid);
        const accountSnap = await tx.get(accountRef);
        if (!accountSnap.exists) throw new Error('Account not found.');
        const oldAccount = accountSnap.data() as AuthAccountRecord;
        const oldNorm = oldAccount.normalizedUsername;

        if (oldNorm === newNorm) {
          // Just casing change
          tx.update(accountRef, { username: newUsername, updatedAt: now });
          tx.update(adminDb.collection('usernames').doc(newNorm), { username: newUsername });
          return { username: newUsername, normalizedUsername: newNorm };
        }

        const newTargetRef = adminDb.collection('usernames').doc(newNorm);
        const newSnap = await tx.get(newTargetRef);
        if (newSnap.exists) {
          const err = new Error('Username already taken.');
          (err as { code?: string }).code = 'USERNAME_TAKEN';
          throw err;
        }

        // Claim new, release old, update account
        tx.set(newTargetRef, { normalizedUsername: newNorm, uid, username: newUsername, createdAt: now });
        tx.delete(adminDb.collection('usernames').doc(oldNorm));
        tx.update(accountRef, { username: newUsername, normalizedUsername: newNorm, updatedAt: now });
        return { username: newUsername, normalizedUsername: newNorm };
      });
    }

    return this.synchronized(async () => {
      const acc = this.memoryCache.accounts[uid];
      if (!acc) throw new Error('Account not found.');
      const oldNorm = acc.normalizedUsername;

      if (oldNorm !== newNorm && this.memoryCache.usernames[newNorm]) {
        const err = new Error('Username already taken.');
        (err as { code?: string }).code = 'USERNAME_TAKEN';
        throw err;
      }

      delete this.memoryCache.usernames[oldNorm];
      this.memoryCache.usernames[newNorm] = {
        normalizedUsername: newNorm,
        uid,
        username: newUsername,
        createdAt: now,
      };
      acc.username = newUsername;
      acc.normalizedUsername = newNorm;
      acc.updatedAt = now;
      this.persistToDisk();
      return { username: newUsername, normalizedUsername: newNorm };
    });
  }

  // --- Change Password ---
  async updatePassword(uid: string, newPasswordHash: string, adminDb: Firestore | null): Promise<void> {
    const now = new Date().toISOString();
    if (adminDb) {
      await adminDb.collection('authAccounts').doc(uid).update({
        passwordHash: newPasswordHash,
        updatedAt: now,
      });
    }
    const acc = this.memoryCache.accounts[uid];
    if (acc) {
      acc.passwordHash = newPasswordHash;
      acc.updatedAt = now;
      this.persistToDisk();
    }
  }

  // --- Reset Password using Recovery Key ---
  async resetPasswordWithRecoveryKey(
    normalizedUsername: string,
    recoveryKey: string,
    newPasswordHash: string,
    newRecoveryKeyHash: string,
    adminDb: Firestore | null
  ): Promise<{ uid: string; username: string }> {
    const account = await this.findAccountByUsername(normalizedUsername, adminDb);
    if (!account) {
      throw new Error('Invalid recovery credentials.');
    }

    const matches = verifyRecoveryKey(recoveryKey, account.recoveryKeyHash);
    if (!matches) {
      throw new Error('Invalid recovery credentials.');
    }

    const now = new Date().toISOString();
    if (adminDb) {
      await adminDb.collection('authAccounts').doc(account.uid).update({
        passwordHash: newPasswordHash,
        recoveryKeyHash: newRecoveryKeyHash,
        updatedAt: now,
      });
    }

    const acc = this.memoryCache.accounts[account.uid];
    if (acc) {
      acc.passwordHash = newPasswordHash;
      acc.recoveryKeyHash = newRecoveryKeyHash;
      acc.updatedAt = now;
      this.persistToDisk();
    }

    return { uid: account.uid, username: account.username };
  }

  // --- User Data Storage for Password Accounts ---
  async getUserData(uid: string): Promise<UserDataStore> {
    return this.memoryCache.userData[uid] || { profile: undefined, habits: [], entries: [] };
  }

  async saveUserProfile(uid: string, profile: Record<string, unknown>): Promise<void> {
    if (!this.memoryCache.userData[uid]) {
      this.memoryCache.userData[uid] = {};
    }
    this.memoryCache.userData[uid].profile = profile;
    this.persistToDisk();
  }

  async saveHabits(uid: string, habits: Array<Record<string, unknown>>): Promise<void> {
    if (!this.memoryCache.userData[uid]) {
      this.memoryCache.userData[uid] = {};
    }
    this.memoryCache.userData[uid].habits = habits;
    this.persistToDisk();
  }

  async saveEntries(uid: string, entries: Array<Record<string, unknown>>): Promise<void> {
    if (!this.memoryCache.userData[uid]) {
      this.memoryCache.userData[uid] = {};
    }
    this.memoryCache.userData[uid].entries = entries;
    this.persistToDisk();
  }

  async saveWorkoutCollection(
    uid: string,
    collection: 'workoutRoutines' | 'customExercises' | 'workoutSessions' | 'workoutSchedules',
    items: Array<Record<string, unknown>>
  ): Promise<void> {
    if (!this.memoryCache.userData[uid]) {
      this.memoryCache.userData[uid] = {};
    }
    this.memoryCache.userData[uid][collection] = items;
    this.persistToDisk();
  }

  async saveUserCollection(
    uid: string,
    collection:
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
      | 'aiChats',
    items: Array<Record<string, unknown>>
  ): Promise<void> {
    if (!this.memoryCache.userData[uid]) {
      this.memoryCache.userData[uid] = {};
    }
    this.memoryCache.userData[uid][collection] = items;
    this.persistToDisk();
  }

  async saveUserDoc(
    uid: string,
    docKey: 'subscription' | 'publicProfile' | 'healthVault' | 'wellnessProfile',
    value: Record<string, unknown>
  ): Promise<void> {
    if (!this.memoryCache.userData[uid]) {
      this.memoryCache.userData[uid] = {};
    }
    this.memoryCache.userData[uid][docKey] = value;
    this.persistToDisk();
  }

  async deleteUserDoc(
    uid: string,
    docKey: 'subscription' | 'publicProfile' | 'healthVault' | 'wellnessProfile'
  ): Promise<void> {
    if (!this.memoryCache.userData[uid]) return;
    delete this.memoryCache.userData[uid][docKey];
    this.persistToDisk();
  }

  getAdminAccountStats(): {
    totalPasswordAccounts: number;
    activeSessionCount: number;
    recentAccounts: Array<{
      username: string;
      createdAt: string;
      updatedAt: string;
      habitsCount: number;
      entriesCount: number;
      workoutsCount: number;
    }>;
  } {
    const now = Date.now();
    let activeSessionCount = 0;
    for (const sess of Object.values(this.memoryCache.sessions)) {
      if (sess.expiresAt > now) activeSessionCount += 1;
    }

    const recentAccounts = Object.values(this.memoryCache.accounts)
      .map((acc) => {
        const data = this.memoryCache.userData[acc.uid];
        return {
          username: acc.username,
          createdAt: acc.createdAt,
          updatedAt: acc.updatedAt,
          habitsCount: data?.habits?.length ?? 0,
          entriesCount: data?.entries?.length ?? 0,
          workoutsCount: data?.workoutSessions?.length ?? 0,
        };
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, 50);

    return {
      totalPasswordAccounts: Object.keys(this.memoryCache.accounts).length,
      activeSessionCount,
      recentAccounts,
    };
  }

  // --- Admin Credentials (Hashed) & In-Memory Admin Sessions ---
  getAdminCredentials(): AdminCredentialsRecord | null {
    return this.memoryCache.adminCredentials || null;
  }

  async claimAdminCredentials(username: string, passwordHash: string): Promise<AdminCredentialsRecord> {
    return this.synchronized(async () => {
      if (this.memoryCache.adminCredentials) {
        const err = new Error('Admin account has already been configured.');
        (err as { code?: string }).code = 'ADMIN_ALREADY_CLAIMED';
        throw err;
      }
      const trimmed = username.trim();
      const record: AdminCredentialsRecord = {
        username: trimmed,
        normalizedUsername: normalizeUsername(trimmed),
        passwordHash,
        claimedAt: new Date().toISOString(),
      };
      this.memoryCache.adminCredentials = record;
      this.persistToDisk();
      return record;
    });
  }

  createAdminSession(username: string): AdminSessionRecord {
    const token = `hbm_adm_${crypto.randomBytes(32).toString('hex')}`;
    const now = Date.now();
    const record: AdminSessionRecord = {
      token,
      username,
      createdAt: now,
      expiresAt: now + 12 * 60 * 60 * 1000, // 12 hours
    };
    this.adminSessions.set(token, record);
    // Prune expired sessions
    if (this.adminSessions.size > 100) {
      for (const [k, v] of this.adminSessions.entries()) {
        if (v.expiresAt <= now) this.adminSessions.delete(k);
      }
    }
    return record;
  }

  getAdminSession(token: string): AdminSessionRecord | null {
    if (!token || !token.startsWith('hbm_adm_')) return null;
    const rec = this.adminSessions.get(token);
    if (!rec) return null;
    if (rec.expiresAt <= Date.now()) {
      this.adminSessions.delete(token);
      return null;
    }
    return rec;
  }

  deleteAdminSession(token: string): void {
    if (!token) return;
    this.adminSessions.delete(token);
  }

  // --- User Ratings & Reviews (Persistent, Admin-Viewable Only) ---
  addReview(input: Omit<UserReviewRecord, 'id' | 'createdAt'>): UserReviewRecord {
    const rec: UserReviewRecord = {
      id: `rev_${crypto.randomBytes(8).toString('hex')}`,
      ...(input.uid ? { uid: input.uid } : {}),
      rating: input.rating,
      category: input.category,
      comment: input.comment.slice(0, 600),
      displayLabel: input.displayLabel.slice(0, 40) || 'Habimora user',
      authProvider: input.authProvider,
      createdAt: new Date().toISOString(),
    };
    const existing = Array.isArray(this.memoryCache.userReviews) ? this.memoryCache.userReviews : [];
    this.memoryCache.userReviews = [rec, ...existing].slice(0, 500);
    this.persistToDisk();
    return rec;
  }

  getReviews(): UserReviewRecord[] {
    return Array.isArray(this.memoryCache.userReviews) ? this.memoryCache.userReviews : [];
  }

  deleteReview(reviewId: string): boolean {
    const existing = Array.isArray(this.memoryCache.userReviews) ? this.memoryCache.userReviews : [];
    const next = existing.filter((r) => r.id !== reviewId);
    if (next.length === existing.length) return false;
    this.memoryCache.userReviews = next;
    this.persistToDisk();
    return true;
  }

  getDeletionState(uid: string): AccountDeletionRecord | null {
    return this.memoryCache.accountDeletions?.[uid] ?? null;
  }

  isAccountDeletionLocked(uid: string): boolean {
    const rec = this.getDeletionState(uid);
    if (!rec) return false;
    return rec.state !== 'completed';
  }

  markDeletionState(
    uid: string,
    provider: 'password' | 'google' | 'google_linked',
    state: AccountDeletionState,
    lastError?: string | null
  ): AccountDeletionRecord {
    if (!this.memoryCache.accountDeletions) {
      this.memoryCache.accountDeletions = {};
    }
    const existing = this.memoryCache.accountDeletions[uid];
    const now = new Date().toISOString();
    const record: AccountDeletionRecord = {
      uid,
      provider,
      state,
      attemptCount: existing ? existing.attemptCount + (state === 'completed' ? 0 : 1) : 1,
      lastError: lastError ? String(lastError).slice(0, 300) : null,
      requestedAt: existing?.requestedAt ?? now,
      updatedAt: now,
      completedAt: state === 'completed' ? now : existing?.completedAt ?? null,
    };
    this.memoryCache.accountDeletions[uid] = record;
    this.persistToDisk();
    return record;
  }

  clearDeletionStateForTests(uid: string): void {
    if (this.memoryCache.accountDeletions) {
      delete this.memoryCache.accountDeletions[uid];
      this.persistToDisk();
    }
  }

  async deleteUserData(
    uid: string,
    adminDb: Firestore | null = null
  ): Promise<{
    state: AccountDeletionState;
    localDeleted: boolean;
    firestoreCleanupVerified: boolean;
    error?: string;
  }> {
    const existingAccount = this.memoryCache.accounts[uid];
    const provider: 'password' | 'google' | 'google_linked' = existingAccount
      ? uid.startsWith('usr_')
        ? 'password'
        : 'google_linked'
      : 'google';
    this.markDeletionState(uid, provider, 'pending');

    // Purge local store synchronously & idempotently
    delete this.memoryCache.userData[uid];
    if (existingAccount) {
      delete this.memoryCache.usernames[existingAccount.normalizedUsername];
      delete this.memoryCache.accounts[uid];
    }
    for (const [token, sess] of Object.entries(this.memoryCache.sessions)) {
      if (sess.uid === uid) {
        delete this.memoryCache.sessions[token];
      }
    }
    if (Array.isArray(this.memoryCache.userReviews)) {
      this.memoryCache.userReviews = this.memoryCache.userReviews.filter((r) => r.uid !== uid);
    }
    this.persistToDisk();

    let firestoreCleanupVerified = false;
    if (adminDb) {
      try {
        const ops: Array<Promise<unknown>> = [];
        if (existingAccount) {
          ops.push(adminDb.collection('usernames').doc(existingAccount.normalizedUsername).delete());
          ops.push(adminDb.collection('authAccounts').doc(uid).delete());
        } else {
          const snap = await adminDb.collection('authAccounts').doc(uid).get();
          const remote = snap.data() as { normalizedUsername?: string } | undefined;
          if (remote?.normalizedUsername) {
            ops.push(adminDb.collection('usernames').doc(remote.normalizedUsername).delete());
          }
          if (snap.exists) {
            ops.push(adminDb.collection('authAccounts').doc(uid).delete());
          }
        }
        if (ops.length > 0) {
          const results = await Promise.allSettled(ops);
          const rejected = results.find((r) => r.status === 'rejected') as PromiseRejectedResult | undefined;
          if (rejected) {
            const errMsg =
              rejected.reason instanceof Error
                ? rejected.reason.message
                : 'Firestore cleanup failed.';
            this.markDeletionState(uid, provider, 'firebase_failed', errMsg);
            return {
              state: 'firebase_failed',
              localDeleted: true,
              firestoreCleanupVerified: false,
              error: errMsg,
            };
          }
        }
        firestoreCleanupVerified = true;
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : 'Firestore cleanup failed.';
        this.markDeletionState(uid, provider, 'firebase_failed', errMsg);
        return {
          state: 'firebase_failed',
          localDeleted: true,
          firestoreCleanupVerified: false,
          error: errMsg,
        };
      }
    }

    this.markDeletionState(uid, provider, 'completed');
    return {
      state: 'completed',
      localDeleted: true,
      firestoreCleanupVerified,
    };
  }
}

export const authStorage = new AuthStorageManager();

// ---- Brute-Force & Failed Attempt Tracker ----
interface AttemptRecord {
  count: number;
  firstAttemptAt: number;
  lockedUntil: number;
}
const failedAttemptsMap = new Map<string, AttemptRecord>();

export function checkFailedAttemptLockout(key: string): { locked: boolean; retryAfterSec?: number } {
  const rec = failedAttemptsMap.get(key);
  if (!rec) return { locked: false };
  const now = Date.now();
  if (rec.lockedUntil > now) {
    return { locked: true, retryAfterSec: Math.ceil((rec.lockedUntil - now) / 1000) };
  }
  if (now - rec.firstAttemptAt > 5 * 60 * 1000) {
    failedAttemptsMap.delete(key);
    return { locked: false };
  }
  return { locked: false };
}

export function recordFailedAttempt(key: string): void {
  const now = Date.now();
  const rec = failedAttemptsMap.get(key);
  if (!rec || now - rec.firstAttemptAt > 5 * 60 * 1000) {
    failedAttemptsMap.set(key, { count: 1, firstAttemptAt: now, lockedUntil: 0 });
    if (failedAttemptsMap.size > 2000) {
      for (const [k, v] of failedAttemptsMap.entries()) {
        if (v.lockedUntil <= now && now - v.firstAttemptAt > 5 * 60 * 1000) {
          failedAttemptsMap.delete(k);
        }
      }
      while (failedAttemptsMap.size > 2000) {
        const oldest = failedAttemptsMap.keys().next().value;
        if (oldest === undefined) break;
        failedAttemptsMap.delete(oldest);
      }
    }
    return;
  }
  rec.count += 1;
  if (rec.count >= 5) {
    // Lock out for 15 minutes after 5 consecutive failures
    rec.lockedUntil = now + 15 * 60 * 1000;
  }
}

export function clearFailedAttempts(key: string): void {
  failedAttemptsMap.delete(key);
}
