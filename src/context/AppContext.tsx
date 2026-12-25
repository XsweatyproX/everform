import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  deleteUser,
  getRedirectResult,
  onAuthStateChanged,
  reauthenticateWithPopup,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from 'firebase/auth';
import {
  applyAISuggestionToHabits,
  calculateDailyProgress,
  calculateHabitStreak,
  createActionLock,
  createSyncOperation,
  enqueueOperation,
  flushSyncQueue,
  formatEntryId,
  generateSafeId,
  getCurrentStoredLanguage,
  getDeviceTimeZone,
  getLocalDateKey,
  isStreakMilestone,
  LEGAL_POLICY_VERSION,
  normalizeAppError,
  sanitizeText,
  tr,
  translate,
  LIMITS,
  type AIReviewRecord,
  type AISuggestedAction,
  type CelebrationLevel,
  type CelebrationTriggerType,
  type CompletionStatus,
  type Habit,
  type HabitEntry,
  type HabitTemplate,
  type NormalizedAppError,
  type SyncOperation,
  type SyncState,
  type UserProfile,
  type AppUser,
} from '../core';
import { executeGoogleIdentityDeletion } from '../core/accountDeletion';
import { clearUserDraftsAndPrefs } from '../hooks/useUserDraft';
import { setAnalyticsProfileOptOut, trackEvent } from '../services/analytics';
import { readPreAuthLegalAck, writeSessionHint } from '../services/consent';
import { auth, googleProvider, popupResolver, testConnection } from '../services/firebase';
import { shouldPreferRedirectAuth } from '../services/nativeBridge';
import { deleteAllFeatureUserData } from '../services/featureRepo';
import { deleteAllHealthUserData } from '../services/healthRepo';
import { deleteAllWellnessUserData } from '../services/wellnessRepo';
import { deleteAllWorkoutUserData } from '../services/workoutRepo';
import { firestoreRepository, loadAIReviews, saveAIReview, updateAIReviewActions } from '../services/firestoreRepo';
import {
  apiChangePassword,
  apiChangeUsername,
  apiGetSession,
  apiLinkUsername,
  apiLogin,
  apiLogout,
  apiRegister,
  apiResetPassword,
  serverDataRepository,
} from '../services/authClient';
import { readJson, webStorage, writeJson } from '../services/webStorage';
import { useTheme } from './ThemeContext';

export interface AppCelebrationPayload {
  trigger: CelebrationTriggerType;
  level?: CelebrationLevel;
  subtitle?: string;
  streakDays?: number;
  element?: HTMLElement | null;
  dedupeKey?: string;
}

type CelebrationListener = (payload: AppCelebrationPayload) => void;
let celebrationListener: CelebrationListener | null = null;

export function registerCelebrationListener(fn: CelebrationListener | null): void {
  celebrationListener = fn;
}

export type ContextUser = User | AppUser;

interface ToastState {
  id: number;
  message: string;
  undoLabel?: string;
  onUndo?: () => void;
}

interface AppContextValue {
  authReady: boolean;
  user: AppUser | null;
  profile: UserProfile | null;
  habits: Habit[];
  entries: HabitEntry[];
  aiReviews: AIReviewRecord[];
  todayKey: string;
  selectedDate: string;
  setSelectedDate: (dateKey: string) => void;
  isOnline: boolean;
  syncState: SyncState;
  pendingOpsCount: number;
  lastSyncError: string | null;
  dataLoadError: NormalizedAppError | null;
  retryLoadData: () => Promise<void>;
  acceptLegalPolicies: () => Promise<void>;
  loadingData: boolean;
  toast: ToastState | null;
  showToast: (message: string, undoLabel?: string, onUndo?: () => void) => void;
  dismissToast: () => void;
  signInWithGoogle: () => Promise<void>;
  signInWithUsernamePassword: (username: string, password: string) => Promise<void>;
  registerWithUsernamePassword: (username: string, password: string) => Promise<{ recoveryKey: string }>;
  resetPasswordWithRecovery: (username: string, recoveryKey: string, newPassword: string) => Promise<{ newRecoveryKey: string }>;
  changeUsername: (newUsername: string, currentPassword: string) => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  linkUsername: (username: string, password: string) => Promise<{ recoveryKey: string }>;
  signOutUser: () => Promise<void>;
  completeOnboarding: (opts: {
    goals: string[];
    preferredStartTime: string;
    preferredTimeOfDay: 'morning' | 'afternoon' | 'evening' | 'anytime';
    startingHabitCount: number;
    selectedTemplates: HabitTemplate[];
    customHabitName?: string;
  }) => Promise<void>;
  updateProfile: (patch: Partial<UserProfile>) => Promise<void>;
  createHabit: (input: Omit<Habit, 'id' | 'userId' | 'sortOrder' | 'createdAt' | 'updatedAt' | 'pausedFrom'>) => Promise<Habit | null>;
  updateHabit: (habitId: string, patch: Partial<Habit>) => Promise<void>;
  deleteHabit: (habitId: string) => Promise<void>;
  pauseHabit: (habitId: string) => Promise<void>;
  resumeHabit: (habitId: string) => Promise<void>;
  archiveHabit: (habitId: string) => Promise<void>;
  restoreHabit: (habitId: string) => Promise<void>;
  duplicateHabit: (habitId: string) => Promise<void>;
  reorderHabits: (orderedIds: string[]) => Promise<void>;
  toggleHabitCompletion: (habitId: string, dateKey: string, originEl?: HTMLElement | null) => Promise<void>;
  logHabitProgress: (habitId: string, dateKey: string, value: number, statusOverride?: CompletionStatus, originEl?: HTMLElement | null) => Promise<void>;
  protectHabitDay: (habitId: string, dateKey: string) => Promise<void>;
  clearHabitEntry: (habitId: string, dateKey: string) => Promise<void>;
  applyAISuggestion: (action: AISuggestedAction) => Promise<void>;
  updateAISuggestionStatus: (reviewId: string, actionId: string, status: 'applied' | 'dismissed') => Promise<void>;
  saveNewAIReview: (review: Omit<AIReviewRecord, 'id' | 'userId' | 'createdAt'>) => Promise<void>;
  triggerSyncNow: () => Promise<void>;
  exportAllDataJson: () => string;
  deleteAccountData: () => Promise<void>;
  authError: string | null;
  clearAuthError: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

const cacheKey = (uid: string, name: string) => `habimora_${uid}_${name}`;

function defaultProfile(user: ContextUser): UserProfile {
  const now = new Date().toISOString();
  const emailHandle = user.email ? user.email.split('@')[0] : '';
  const initialName = user.displayName || ('username' in user && user.username) || emailHandle || 'Habimora User';
  return {
    userId: user.uid,
    displayName: sanitizeText(initialName, LIMITS.DISPLAY_NAME_MAX),
    avatarUrl: user.photoURL && /^https:\/\//.test(user.photoURL) && user.photoURL.length <= 500 ? user.photoURL : null,
    username: 'username' in user && user.username ? user.username : null,
    authProvider: 'authProvider' in user ? user.authProvider : 'google',
    timezone: getDeviceTimeZone(),
    weekStartsOn: 1,
    theme: 'dark',
    onboardingCompleted: false,
    goals: [],
    preferredStartTime: '07:30',
    preferredTimeOfDay: 'morning',
    startingHabitCount: 3,
    aiCoachingEnabled: true,
    aiAllowHabitContext: true,
    aiAllowJournalContext: false,
    aiAllowHealthContext: false,
    restDaysPerWeek: 1,
    streakProtectionsRemaining: 3,
    createdAt: now,
    updatedAt: now,
  };
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { setTheme } = useTheme();
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<AppUser | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [habits, setHabits] = useState<Habit[]>([]);
  const [entries, setEntries] = useState<HabitEntry[]>([]);
  const [aiReviews, setAIReviews] = useState<AIReviewRecord[]>([]);
  const [loadingData, setLoadingData] = useState(false);

  const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [syncState, setSyncState] = useState<SyncState>('idle');
  const [pendingOps, setPendingOps] = useState<SyncOperation[]>([]);
  const [lastSyncError, setLastSyncError] = useState<string | null>(null);
  const [dataLoadError, setDataLoadError] = useState<NormalizedAppError | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [clockTick, setClockTick] = useState(0);

  const todayKey = useMemo(() => {
    void clockTick;
    return getLocalDateKey(new Date(), profile?.timezone);
  }, [profile?.timezone, clockTick]);
  const [selectedDate, setSelectedDate] = useState<string>(() => getLocalDateKey());

  const flushingRef = useRef(false);
  const activeUidRef = useRef<string | null>(null);
  const activeAuthProviderRef = useRef<'google' | 'password'>('google');
  const toastTimerRef = useRef<number | null>(null);
  const lockRef = useRef(createActionLock());
  const profileRef = useRef<UserProfile | null>(null);
  const habitsRef = useRef<Habit[]>([]);
  const entriesRef = useRef<HabitEntry[]>([]);
  const aiReviewsRef = useRef<AIReviewRecord[]>([]);
  profileRef.current = profile;
  habitsRef.current = habits;
  entriesRef.current = entries;
  aiReviewsRef.current = aiReviews;

  const showToast = useCallback((message: string, undoLabel?: string, onUndo?: () => void) => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setToast({ id: Date.now(), message, undoLabel, onUndo });
    toastTimerRef.current = window.setTimeout(() => setToast(null), 4200);
  }, []);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setToast(null);
  }, []);

  // Track online/offline connectivity & local midnight rollover
  useEffect(() => {
    const goOnline = () => setIsOnline(true);
    const goOffline = () => {
      setIsOnline(false);
      setSyncState('offline');
    };
    const bumpClock = () => setClockTick((t) => t + 1);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') bumpClock();
    };
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    document.addEventListener('visibilitychange', onVisibility);
    const timer = window.setInterval(bumpClock, 30_000);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
      document.removeEventListener('visibilitychange', onVisibility);
      window.clearInterval(timer);
    };
  }, []);

  // Verify Firestore connectivity on boot
  useEffect(() => {
    void testConnection();
  }, []);

  // Persist local cache whenever state updates for signed-in user
  const persistLocal = useCallback((uid: string, nextProfile: UserProfile | null, nextHabits: Habit[], nextEntries: HabitEntry[], nextQueue: SyncOperation[]) => {
    if (nextProfile) writeJson(cacheKey(uid, 'profile'), nextProfile);
    writeJson(cacheKey(uid, 'habits'), nextHabits);
    writeJson(cacheKey(uid, 'entries'), nextEntries);
    writeJson(cacheKey(uid, 'sync_queue'), nextQueue);
  }, []);

  const executeOp = useCallback(async (op: SyncOperation) => {
    if (activeUidRef.current !== op.userId) {
      throw new Error('Account session changed.');
    }
    const isPasswordAuth = activeAuthProviderRef.current === 'password';
    const repo = isPasswordAuth ? serverDataRepository : firestoreRepository;
    const shouldMirrorToServer = !isPasswordAuth && Boolean(profileRef.current?.username);
    switch (op.type) {
      case 'upsert_profile':
        await repo.saveProfile(op.payload as unknown as UserProfile);
        if (shouldMirrorToServer) void serverDataRepository.saveProfile(op.payload as unknown as UserProfile).catch(() => {});
        break;
      case 'upsert_habit':
        await repo.saveHabit(op.payload as unknown as Habit);
        if (shouldMirrorToServer) void serverDataRepository.saveHabit(op.payload as unknown as Habit).catch(() => {});
        break;
      case 'delete_habit':
        await repo.deleteHabit(op.userId, op.entityId);
        if (shouldMirrorToServer) void serverDataRepository.deleteHabit(op.userId, op.entityId).catch(() => {});
        break;
      case 'upsert_entry':
        await repo.saveEntry(op.payload as unknown as HabitEntry);
        if (shouldMirrorToServer) void serverDataRepository.saveEntry(op.payload as unknown as HabitEntry).catch(() => {});
        break;
      case 'delete_entry':
        await repo.deleteEntry(op.userId, op.entityId);
        if (shouldMirrorToServer) void serverDataRepository.deleteEntry(op.userId, op.entityId).catch(() => {});
        break;
      case 'batch_reorder': {
        const updates = (op.payload.updates as Array<{ id: string; sortOrder: number }>) || [];
        await repo.batchReorderHabits(op.userId, updates);
        if (shouldMirrorToServer) void serverDataRepository.batchReorderHabits(op.userId, updates).catch(() => {});
        break;
      }
    }
  }, []);

  const flushQueue = useCallback(
    async (uid: string, queueOverride?: SyncOperation[]) => {
      if (flushingRef.current || activeUidRef.current !== uid) return;
      const queue = queueOverride ?? readJson<SyncOperation[]>(cacheKey(uid, 'sync_queue'), []);
      if (queue.length === 0) {
        setSyncState(navigator.onLine ? 'synced' : 'offline');
        return;
      }
      if (!navigator.onLine) {
        setSyncState('offline');
        return;
      }

      flushingRef.current = true;
      setSyncState('syncing');
      try {
        const result = await flushSyncQueue(queue, executeOp);
        if (activeUidRef.current !== uid) return;
        const flushedIds = new Set(queue.map((q) => q.opId));
        const latestStored = readJson<SyncOperation[]>(cacheKey(uid, 'sync_queue'), []);
        const concurrentlyQueued = latestStored.filter((q) => !flushedIds.has(q.opId));
        let mergedRemaining = [...result.remaining];
        for (const extra of concurrentlyQueued) {
          mergedRemaining = enqueueOperation(mergedRemaining, extra);
        }
        writeJson(cacheKey(uid, 'sync_queue'), mergedRemaining);
        setPendingOps(mergedRemaining);
        setLastSyncError(result.lastError);
        if (result.lastError && mergedRemaining.length > 0) {
          void trackEvent('sync_failure', { errorCode: 'sync_queue_retry', pending: mergedRemaining.length });
        }
        setSyncState(mergedRemaining.length === 0 ? 'synced' : 'error');
      } finally {
        flushingRef.current = false;
      }
    },
    [executeOp]
  );

  // Auto-flush queue when connectivity returns
  useEffect(() => {
    if (isOnline && user && pendingOps.length > 0) {
      void flushQueue(user.uid, pendingOps);
    }
  }, [isOnline, user, pendingOps.length, flushQueue]);

  const queueMutation = useCallback(
    (uid: string, op: SyncOperation) => {
      const current = readJson<SyncOperation[]>(cacheKey(uid, 'sync_queue'), []);
      const next = enqueueOperation(current, op);
      writeJson(cacheKey(uid, 'sync_queue'), next);
      setPendingOps(next);
      if (navigator.onLine) {
        void flushQueue(uid, next);
      } else {
        setSyncState('offline');
      }
    },
    [flushQueue]
  );

  const syncUserAccount = useCallback(
    async (targetUser: ContextUser) => {
      const uid = targetUser.uid;
      const cachedProfile = readJson<UserProfile | null>(cacheKey(uid, 'profile'), null);
      const cachedHabits = readJson<Habit[]>(cacheKey(uid, 'habits'), []);
      const cachedEntries = readJson<HabitEntry[]>(cacheKey(uid, 'entries'), []);
      const cachedQueue = readJson<SyncOperation[]>(cacheKey(uid, 'sync_queue'), []);

      if (cachedProfile) {
        setProfile(cachedProfile);
        setTheme(cachedProfile.theme);
        setAnalyticsProfileOptOut(cachedProfile.analyticsOptOut === true);
      }
      if (cachedHabits.length > 0) setHabits(cachedHabits);
      if (cachedEntries.length > 0) setEntries(cachedEntries);
      setPendingOps(cachedQueue);
      setDataLoadError(null);

      setLoadingData(!cachedProfile);
      try {
        if (navigator.onLine) {
          if (cachedQueue.length > 0) {
            await flushQueue(uid, cachedQueue);
          }
          if (activeUidRef.current !== uid) return;

          const isPasswordAuth = 'authProvider' in targetUser && targetUser.authProvider === 'password';
          const repo = isPasswordAuth ? serverDataRepository : firestoreRepository;

          const [remoteProfile, remoteHabits, remoteEntries] = await Promise.all([
            repo.loadProfile(uid),
            repo.loadHabits(uid),
            repo.loadEntries(uid),
          ]);
          if (activeUidRef.current !== uid) return;

          const remainingQueue = readJson<SyncOperation[]>(cacheKey(uid, 'sync_queue'), []);
          const preAuthAck = readPreAuthLegalAck();
          const baseProfile = remoteProfile ?? cachedProfile ?? defaultProfile(targetUser);
          const shouldAttachLegal = Boolean(preAuthAck && !baseProfile.acceptedTermsVersion);
          const resolvedProfile: UserProfile = shouldAttachLegal
            ? {
                ...baseProfile,
                acceptedTermsVersion: preAuthAck!.version,
                acceptedPrivacyVersion: preAuthAck!.version,
                acceptedLegalAt: preAuthAck!.acceptedAt,
                updatedAt: new Date().toISOString(),
              }
            : baseProfile;

          setProfile(resolvedProfile);
          setTheme(resolvedProfile.theme);
          setAnalyticsProfileOptOut(resolvedProfile.analyticsOptOut === true);
          if (resolvedProfile.username && activeUidRef.current === uid) {
            setUser((prev) =>
              prev && prev.uid === uid && prev.username !== resolvedProfile.username
                ? { ...prev, username: resolvedProfile.username }
                : prev
            );
          }

          if (remainingQueue.length === 0) {
            setHabits(remoteHabits);
            setEntries(remoteEntries);
            persistLocal(uid, resolvedProfile, remoteHabits, remoteEntries, remainingQueue);
          } else {
            persistLocal(uid, resolvedProfile, cachedHabits, cachedEntries, remainingQueue);
          }

          if ((!remoteProfile && !cachedProfile) || shouldAttachLegal) {
            queueMutation(
              uid,
              createSyncOperation(uid, 'upsert_profile', uid, resolvedProfile as unknown as Record<string, unknown>)
            );
          }

          try {
            const revs = await loadAIReviews(uid);
            if (activeUidRef.current === uid) setAIReviews(revs);
          } catch {
            // Optional review history fetch
          }
          if (activeUidRef.current === uid) {
            setSyncState(remainingQueue.length === 0 ? 'synced' : 'error');
          }
        } else {
          setSyncState('offline');
        }
      } catch (err) {
        if (activeUidRef.current === uid) {
          setSyncState(navigator.onLine ? 'error' : 'offline');
          const norm = normalizeAppError(err, 'load');
          setLastSyncError(norm.message);
          setDataLoadError(norm);
          void trackEvent('sync_failure', { errorCode: norm.code });
        }
      } finally {
        if (activeUidRef.current === uid) setLoadingData(false);
      }
    },
    [flushQueue, persistLocal, queueMutation, setTheme]
  );

  // Auth listener + immediate local cache hydration + background sync
  useEffect(() => {
    let active = true;
    const PENDING_REDIRECT_KEY = 'hbm_pending_redirect';
    const shouldCheckRedirect = (() => {
      try {
        return window.sessionStorage.getItem(PENDING_REDIRECT_KEY) === '1';
      } catch {
        return false;
      }
    })();

    if (shouldCheckRedirect) {
      try {
        window.sessionStorage.removeItem(PENDING_REDIRECT_KEY);
      } catch {
        // ignore storage restrictions
      }
      void getRedirectResult(auth, popupResolver).catch((err) => {
        if (!active) return;
        const code = (err as { code?: string })?.code ?? '';
        if (
          code === 'auth/argument-error' ||
          code === 'auth/popup-closed-by-user' ||
          code === 'auth/cancelled-popup-request' ||
          code === 'auth/no-current-user'
        ) {
          return;
        }
        const norm = normalizeAppError(err, 'auth');
        setAuthError(norm.message);
      });
    }

    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      if (nextUser) {
        const prevUid = activeUidRef.current;
        if (prevUid && prevUid !== nextUser.uid) {
          clearUserDraftsAndPrefs(prevUid);
        }
        const provider: 'google' = 'google';
        activeUidRef.current = nextUser.uid;
        activeAuthProviderRef.current = provider;
        writeSessionHint(true);
        const mappedUser: AppUser = {
          uid: nextUser.uid,
          email: nextUser.email,
          displayName: nextUser.displayName,
          photoURL: nextUser.photoURL,
          username: null,
          authProvider: provider,
        };
        setUser(mappedUser);
        setAuthReady(true);
        await syncUserAccount(mappedUser);
      } else {
        // No Firebase user; check if Habimora session cookie or token exists
        try {
          const sess = await apiGetSession();
          if (!active) return;
          if (sess && sess.ok && sess.user) {
            const prevUid = activeUidRef.current;
            if (prevUid && prevUid !== sess.user.uid) {
              clearUserDraftsAndPrefs(prevUid);
            }
            activeUidRef.current = sess.user.uid;
            activeAuthProviderRef.current = 'password';
            writeSessionHint(true);
            const mappedUser: AppUser = {
              uid: sess.user.uid,
              email: null,
              displayName: sess.user.displayName || sess.user.username || 'Habimora User',
              photoURL: null,
              username: sess.user.username || null,
              authProvider: 'password',
            };
            setUser(mappedUser);
            setAuthReady(true);
            await syncUserAccount(mappedUser);
            return;
          }
        } catch {
          // No session
        }

        activeUidRef.current = null;
        activeAuthProviderRef.current = 'google';
        writeSessionHint(false);
        setUser(null);
        setProfile(null);
        setHabits([]);
        setEntries([]);
        setAIReviews([]);
        setPendingOps([]);
        setDataLoadError(null);
        setAnalyticsProfileOptOut(false);
        setSyncState('idle');
        setAuthReady(true);
      }
    });

    return () => {
      active = false;
      unsub();
    };
  }, [syncUserAccount]);

  const retryLoadData = useCallback(async () => {
    if (!user) return;
    await syncUserAccount(user);
  }, [syncUserAccount, user]);

  const markPendingRedirect = () => {
    try {
      window.sessionStorage.setItem('hbm_pending_redirect', '1');
    } catch {
      // ignore storage error
    }
  };

  const clearPendingRedirect = () => {
    try {
      window.sessionStorage.removeItem('hbm_pending_redirect');
    } catch {
      // ignore storage error
    }
  };

  const signInWithGoogle = useCallback(async () => {
    await lockRef.current.run('auth_google', async () => {
      setAuthError(null);
      try {
        if (shouldPreferRedirectAuth()) {
          markPendingRedirect();
          await signInWithRedirect(auth, googleProvider, popupResolver);
          return;
        }
        await signInWithPopup(auth, googleProvider, popupResolver);
      } catch (error) {
        const code = (error as { code?: string })?.code ?? '';
        if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
          return;
        }
        if (
          code === 'auth/popup-blocked' ||
          code === 'auth/operation-not-supported-in-this-environment'
        ) {
          try {
            markPendingRedirect();
            await signInWithRedirect(auth, googleProvider, popupResolver);
            return;
          } catch (redirectErr) {
            clearPendingRedirect();
            const norm = normalizeAppError(redirectErr, 'auth');
            setAuthError(norm.message);
            void trackEvent('api_error', { errorCode: norm.code, flow: 'google_signin_redirect' });
            return;
          }
        }
        const norm = normalizeAppError(error, 'auth');
        setAuthError(norm.message);
        void trackEvent('api_error', { errorCode: norm.code, flow: 'google_signin' });
      }
    });
  }, []);

  const signInWithUsernamePassword = useCallback(async (username: string, password: string) => {
    await lockRef.current.run('auth_password_signin', async () => {
      setAuthError(null);
      try {
        const res = await apiLogin(username, password);
        if (res.user) {
          const appUser: AppUser = {
            uid: res.user.uid,
            email: null,
            displayName: res.user.displayName,
            photoURL: null,
            username: res.user.username,
            authProvider: 'password',
          };
          activeUidRef.current = appUser.uid;
          activeAuthProviderRef.current = 'password';
          writeSessionHint(true);
          setUser(appUser);
          await syncUserAccount(appUser);
        }
      } catch (error) {
        const msg = error instanceof Error ? error.message : tr(getCurrentStoredLanguage(), 'ctx.authInvalidCreds');
        setAuthError(msg);
        throw error;
      }
    });
  }, [syncUserAccount]);

  const registerWithUsernamePassword = useCallback(async (username: string, password: string) => {
    const result = await lockRef.current.run('auth_password_register', async () => {
      setAuthError(null);
      try {
        const res = await apiRegister(username, password);
        if (res.user) {
          const appUser: AppUser = {
            uid: res.user.uid,
            email: null,
            displayName: res.user.displayName,
            photoURL: null,
            username: res.user.username,
            authProvider: 'password',
          };
          activeUidRef.current = appUser.uid;
          activeAuthProviderRef.current = 'password';
          writeSessionHint(true);
          setUser(appUser);
          await syncUserAccount(appUser);
        }
        return { recoveryKey: res.recoveryKey || '' };
      } catch (error) {
        const msg = error instanceof Error ? error.message : tr(getCurrentStoredLanguage(), 'ctx.authUnableRegister');
        setAuthError(msg);
        throw error;
      }
    });
    if (!result.executed || !result.value) {
      throw new Error(tr(getCurrentStoredLanguage(), 'ctx.authRegisterProgress'));
    }
    return result.value;
  }, [syncUserAccount]);

  const resetPasswordWithRecovery = useCallback(async (username: string, recoveryKey: string, newPassword: string) => {
    const result = await lockRef.current.run('auth_password_reset', async () => {
      setAuthError(null);
      try {
        const res = await apiResetPassword(username, recoveryKey, newPassword);
        if (res.user) {
          const appUser: AppUser = {
            uid: res.user.uid,
            email: null,
            displayName: res.user.displayName,
            photoURL: null,
            username: res.user.username,
            authProvider: 'password',
          };
          activeUidRef.current = appUser.uid;
          activeAuthProviderRef.current = 'password';
          writeSessionHint(true);
          setUser(appUser);
          await syncUserAccount(appUser);
        }
        return { newRecoveryKey: res.newRecoveryKey || '' };
      } catch (error) {
        const msg = error instanceof Error ? error.message : tr(getCurrentStoredLanguage(), 'ctx.authInvalidRecovery');
        setAuthError(msg);
        throw error;
      }
    });
    if (!result.executed || !result.value) {
      throw new Error(tr(getCurrentStoredLanguage(), 'ctx.authResetProgress'));
    }
    return result.value;
  }, [syncUserAccount]);

  const changeUsername = useCallback(async (newUsername: string, currentPassword: string) => {
    const res = await apiChangeUsername(newUsername, currentPassword);
    const currentProfile = profileRef.current;
    if (user && currentProfile) {
      const isPasswordOnly = activeAuthProviderRef.current === 'password';
      const updatedProfile: UserProfile = {
        ...currentProfile,
        username: res.username,
        displayName: isPasswordOnly ? res.username : currentProfile.displayName,
        updatedAt: new Date().toISOString(),
      };
      profileRef.current = updatedProfile;
      setProfile(updatedProfile);
      writeJson(cacheKey(user.uid, 'profile'), updatedProfile);
      setUser((prev) =>
        prev
          ? {
              ...prev,
              username: res.username,
              displayName: prev.authProvider === 'password' ? res.username : prev.displayName,
            }
          : null
      );
      queueMutation(
        user.uid,
        createSyncOperation(user.uid, 'upsert_profile', user.uid, updatedProfile as unknown as Record<string, unknown>)
      );
    }
    showToast(translate(getCurrentStoredLanguage(), 'toastx.usernameUpdated', { username: res.username }));
  }, [queueMutation, showToast, user]);

  const changePassword = useCallback(async (currentPassword: string, newPassword: string) => {
    await apiChangePassword(currentPassword, newPassword);
    showToast(translate(getCurrentStoredLanguage(), 'toastx.passwordUpdated'));
  }, [showToast]);

  const linkUsername = useCallback(async (username: string, password: string) => {
    const currentProfile = profileRef.current;
    const seedPayload = currentProfile
      ? {
          profile: { ...currentProfile, username: username.trim() },
          habits: habitsRef.current,
          entries: entriesRef.current,
        }
      : undefined;

    let safeInitialData: {
      profile?: UserProfile;
      habits?: Habit[];
      entries?: HabitEntry[];
    } | undefined = seedPayload;
    if (seedPayload) {
      try {
        if (JSON.stringify(seedPayload).length > 180_000) {
          safeInitialData = { profile: seedPayload.profile };
        }
      } catch {
        safeInitialData = { profile: seedPayload.profile };
      }
    }

    const res = await apiLinkUsername(username, password, safeInitialData);
    if (user && currentProfile) {
      const updatedProfile: UserProfile = {
        ...currentProfile,
        username: res.username,
        updatedAt: new Date().toISOString(),
      };
      profileRef.current = updatedProfile;
      setProfile(updatedProfile);
      writeJson(cacheKey(user.uid, 'profile'), updatedProfile);
      setUser((prev) => (prev ? { ...prev, username: res.username } : null));
      queueMutation(
        user.uid,
        createSyncOperation(user.uid, 'upsert_profile', user.uid, updatedProfile as unknown as Record<string, unknown>)
      );
    }
    showToast(translate(getCurrentStoredLanguage(), 'toastx.usernameEnabled'));
    return { recoveryKey: res.recoveryKey };
  }, [queueMutation, showToast, user]);

  const signOutUser = useCallback(async () => {
    await lockRef.current.run('auth_signout', async () => {
      const uid = activeUidRef.current;
      writeSessionHint(false);
      if (uid) clearUserDraftsAndPrefs(uid);
      webStorage.removeItem('habimora_widget_snapshot');
      await apiLogout();
      if (activeAuthProviderRef.current === 'password' && !auth.currentUser) {
        activeUidRef.current = null;
        activeAuthProviderRef.current = 'google';
        setUser(null);
        setProfile(null);
        setHabits([]);
        setEntries([]);
      } else {
        await signOut(auth);
      }
    });
  }, []);

  const updateProfile = useCallback(
    async (patch: Partial<UserProfile>) => {
      const currentProfile = profileRef.current;
      if (!user || !currentProfile) return;
      const resolvedAvatarUrl =
        patch.avatarUrl !== undefined
          ? patch.avatarUrl && /^https:\/\//.test(patch.avatarUrl) && patch.avatarUrl.length <= 500
            ? patch.avatarUrl
            : null
          : currentProfile.avatarUrl;
      const next: UserProfile = {
        ...currentProfile,
        ...patch,
        avatarUrl: resolvedAvatarUrl,
        displayName: sanitizeText(patch.displayName ?? currentProfile.displayName, LIMITS.DISPLAY_NAME_MAX),
        goals: patch.goals
          ? patch.goals.slice(0, LIMITS.MAX_GOALS).map((g) => sanitizeText(g, 60)).filter(Boolean)
          : currentProfile.goals,
        restDaysPerWeek:
          patch.restDaysPerWeek !== undefined
            ? Math.max(0, Math.min(6, Math.round(patch.restDaysPerWeek)))
            : currentProfile.restDaysPerWeek,
        streakProtectionsRemaining:
          patch.streakProtectionsRemaining !== undefined
            ? Math.max(0, Math.min(10, Math.round(patch.streakProtectionsRemaining)))
            : currentProfile.streakProtectionsRemaining,
        updatedAt: new Date().toISOString(),
      };
      profileRef.current = next;
      setProfile(next);
      if (patch.theme) setTheme(patch.theme);
      if (patch.analyticsOptOut !== undefined) {
        setAnalyticsProfileOptOut(patch.analyticsOptOut === true);
      }
      writeJson(cacheKey(user.uid, 'profile'), next);
      queueMutation(user.uid, createSyncOperation(user.uid, 'upsert_profile', user.uid, next as unknown as Record<string, unknown>));
    },
    [queueMutation, setTheme, user]
  );

  const acceptLegalPolicies = useCallback(async () => {
    const now = new Date().toISOString();
    await updateProfile({
      acceptedTermsVersion: LEGAL_POLICY_VERSION,
      acceptedPrivacyVersion: LEGAL_POLICY_VERSION,
      acceptedLegalAt: now,
    });
    showToast(translate(getCurrentStoredLanguage(), 'toastx.legalSaved'));
  }, [showToast, updateProfile]);

  const completeOnboarding = useCallback(
    async (opts: {
      goals: string[];
      preferredStartTime: string;
      preferredTimeOfDay: 'morning' | 'afternoon' | 'evening' | 'anytime';
      startingHabitCount: number;
      selectedTemplates: HabitTemplate[];
      customHabitName?: string;
    }) => {
      if (!user) return;
      const now = new Date().toISOString();
      const base = profileRef.current ?? defaultProfile(user);
      const nextProfile: UserProfile = {
        ...base,
        goals: opts.goals.slice(0, LIMITS.MAX_GOALS).map((g) => sanitizeText(g, 60)).filter(Boolean),
        preferredStartTime: opts.preferredStartTime,
        preferredTimeOfDay: opts.preferredTimeOfDay,
        startingHabitCount: Math.max(1, Math.min(10, Math.round(opts.startingHabitCount))),
        onboardingCompleted: true,
        updatedAt: now,
      };
      profileRef.current = nextProfile;
      setProfile(nextProfile);
      writeJson(cacheKey(user.uid, 'profile'), nextProfile);
      queueMutation(user.uid, createSyncOperation(user.uid, 'upsert_profile', user.uid, nextProfile as unknown as Record<string, unknown>));

      const currentHabits = habitsRef.current;
      const created: Habit[] = [];
      let order = currentHabits.length;

      for (const tpl of opts.selectedTemplates) {
        const h: Habit = {
          id: generateSafeId('hab'),
          userId: user.uid,
          name: tpl.name.toLowerCase(),
          description: tpl.description,
          reason: '',
          categoryId: tpl.categoryId,
          icon: tpl.icon,
          accent: tpl.accent,
          habitType: tpl.habitType,
          targetValue: tpl.targetValue,
          targetUnit: tpl.targetUnit,
          frequencyType: tpl.frequencyType,
          scheduleConfig: tpl.scheduleConfig,
          startDate: todayKey,
          endDate: null,
          status: 'active',
          sortOrder: order++,
          isFavorite: false,
          pausedFrom: null,
          reminderEnabled: Boolean(tpl.scheduleConfig.reminderTime),
          reminderTime: tpl.scheduleConfig.reminderTime ?? null,
          createdAt: now,
          updatedAt: now,
        };
        created.push(h);
        queueMutation(user.uid, createSyncOperation(user.uid, 'upsert_habit', h.id, h as unknown as Record<string, unknown>));
      }

      if (opts.customHabitName && opts.customHabitName.trim().length > 0) {
        const h: Habit = {
          id: generateSafeId('hab'),
          userId: user.uid,
          name: sanitizeText(opts.customHabitName.toLowerCase(), LIMITS.HABIT_NAME_MAX),
          description: '',
          reason: '',
          categoryId: 'growth',
          icon: 'target',
          accent: 'ivory',
          habitType: 'check',
          targetValue: 1,
          targetUnit: 'session',
          frequencyType: 'daily',
          scheduleConfig: { timeOfDay: opts.preferredTimeOfDay },
          startDate: todayKey,
          endDate: null,
          status: 'active',
          sortOrder: order++,
          isFavorite: false,
          pausedFrom: null,
          reminderEnabled: false,
          reminderTime: null,
          createdAt: now,
          updatedAt: now,
        };
        created.push(h);
        queueMutation(user.uid, createSyncOperation(user.uid, 'upsert_habit', h.id, h as unknown as Record<string, unknown>));
      }

      if (created.length > 0) {
        const merged = [...currentHabits, ...created];
        habitsRef.current = merged;
        setHabits(merged);
        writeJson(cacheKey(user.uid, 'habits'), merged);
      }
      setSelectedDate(todayKey);
      celebrationListener?.({
        trigger: 'onboarding_completed',
        level: 'major',
        dedupeKey: `onboard_${user.uid}`,
      });
    },
    [queueMutation, todayKey, user]
  );

  const createHabit = useCallback(
    async (input: Omit<Habit, 'id' | 'userId' | 'sortOrder' | 'createdAt' | 'updatedAt' | 'pausedFrom'>) => {
      if (!user) return null;
      const result = await lockRef.current.run('habit_create', async () => {
        const now = new Date().toISOString();
        const currentHabits = habitsRef.current;
        const maxOrder = currentHabits.reduce((m, h) => Math.max(m, h.sortOrder), -1);
        const habit: Habit = {
          ...input,
          id: generateSafeId('hab'),
          userId: user.uid,
          name: sanitizeText(input.name, LIMITS.HABIT_NAME_MAX),
          description: sanitizeText(input.description, LIMITS.HABIT_DESC_MAX),
          reason: sanitizeText(input.reason, LIMITS.HABIT_REASON_MAX),
          targetUnit: sanitizeText(input.targetUnit, LIMITS.TARGET_UNIT_MAX),
          sortOrder: maxOrder + 1,
          pausedFrom: null,
          createdAt: now,
          updatedAt: now,
        };
        const next = [...currentHabits, habit];
        habitsRef.current = next;
        setHabits(next);
        writeJson(cacheKey(user.uid, 'habits'), next);
        queueMutation(user.uid, createSyncOperation(user.uid, 'upsert_habit', habit.id, habit as unknown as Record<string, unknown>));
        void trackEvent('habit_created', { habitType: habit.habitType, categoryId: habit.categoryId });
        showToast(translate(getCurrentStoredLanguage(), 'toastx.habitAdded', { name: habit.name }));
        return habit;
      });
      return result.executed ? (result.value ?? null) : null;
    },
    [queueMutation, showToast, user]
  );

  const updateHabit = useCallback(
    async (habitId: string, patch: Partial<Habit>) => {
      if (!user) return;
      const now = new Date().toISOString();
      const next = habitsRef.current.map((h) => {
        if (h.id !== habitId) return h;
        return {
          ...h,
          ...patch,
          name: patch.name !== undefined ? sanitizeText(patch.name, LIMITS.HABIT_NAME_MAX) : h.name,
          description: patch.description !== undefined ? sanitizeText(patch.description, LIMITS.HABIT_DESC_MAX) : h.description,
          reason: patch.reason !== undefined ? sanitizeText(patch.reason, LIMITS.HABIT_REASON_MAX) : h.reason,
          targetUnit: patch.targetUnit !== undefined ? sanitizeText(patch.targetUnit, LIMITS.TARGET_UNIT_MAX) : h.targetUnit,
          id: h.id,
          userId: h.userId,
          createdAt: h.createdAt,
          updatedAt: now,
        };
      });
      const updated = next.find((h) => h.id === habitId);
      if (!updated) return;
      habitsRef.current = next;
      setHabits(next);
      writeJson(cacheKey(user.uid, 'habits'), next);
      queueMutation(user.uid, createSyncOperation(user.uid, 'upsert_habit', habitId, updated as unknown as Record<string, unknown>));
    },
    [queueMutation, user]
  );

  const deleteHabit = useCallback(
    async (habitId: string) => {
      if (!user) return;
      const currentHabits = habitsRef.current;
      const currentEntries = entriesRef.current;
      const target = currentHabits.find((h) => h.id === habitId);
      const nextHabits = currentHabits.filter((h) => h.id !== habitId);
      const relatedEntries = currentEntries.filter((e) => e.habitId === habitId);
      const nextEntries = currentEntries.filter((e) => e.habitId !== habitId);
      habitsRef.current = nextHabits;
      entriesRef.current = nextEntries;
      setHabits(nextHabits);
      setEntries(nextEntries);
      writeJson(cacheKey(user.uid, 'habits'), nextHabits);
      writeJson(cacheKey(user.uid, 'entries'), nextEntries);
      queueMutation(user.uid, createSyncOperation(user.uid, 'delete_habit', habitId, {}));
      for (const e of relatedEntries) {
        queueMutation(user.uid, createSyncOperation(user.uid, 'delete_entry', e.id, {}));
      }
      if (target) showToast(translate(getCurrentStoredLanguage(), 'toastx.habitDeleted', { name: target.name }));
    },
    [queueMutation, showToast, user]
  );

  const pauseHabit = useCallback(
    async (habitId: string) => {
      await updateHabit(habitId, { status: 'paused', pausedFrom: todayKey });
      showToast(translate(getCurrentStoredLanguage(), 'toastx.habitPaused'));
    },
    [showToast, todayKey, updateHabit]
  );

  const resumeHabit = useCallback(
    async (habitId: string) => {
      await updateHabit(habitId, { status: 'active', pausedFrom: null });
      showToast(translate(getCurrentStoredLanguage(), 'toastx.habitResumed'));
    },
    [showToast, updateHabit]
  );

  const archiveHabit = useCallback(
    async (habitId: string) => {
      await updateHabit(habitId, { status: 'archived' });
      void trackEvent('habit_archived');
      showToast(translate(getCurrentStoredLanguage(), 'toastx.habitArchived'));
    },
    [showToast, updateHabit]
  );

  const restoreHabit = useCallback(
    async (habitId: string) => {
      await updateHabit(habitId, { status: 'active', pausedFrom: null });
      showToast(translate(getCurrentStoredLanguage(), 'toastx.habitRestored'));
    },
    [showToast, updateHabit]
  );

  const duplicateHabit = useCallback(
    async (habitId: string) => {
      const source = habitsRef.current.find((h) => h.id === habitId);
      if (!source) return;
      await createHabit({
        name: tr(getCurrentStoredLanguage(), 'ctx.habitCopySuffix', { name: source.name }),
        description: source.description,
        reason: source.reason,
        categoryId: source.categoryId,
        icon: source.icon,
        accent: source.accent,
        habitType: source.habitType,
        targetValue: source.targetValue,
        targetUnit: source.targetUnit,
        frequencyType: source.frequencyType,
        scheduleConfig: source.scheduleConfig,
        startDate: todayKey,
        endDate: null,
        status: 'active',
        isFavorite: false,
        reminderEnabled: source.reminderEnabled,
        reminderTime: source.reminderTime,
      });
    },
    [createHabit, todayKey]
  );

  const reorderHabits = useCallback(
    async (orderedIds: string[]) => {
      if (!user) return;
      const now = new Date().toISOString();
      const orderMap = new Map<string, number>();
      orderedIds.forEach((id, idx) => orderMap.set(id, idx));
      const next = habitsRef.current
        .map((h) => (orderMap.has(h.id) ? { ...h, sortOrder: orderMap.get(h.id)!, updatedAt: now } : h))
        .sort((a, b) => a.sortOrder - b.sortOrder);
      habitsRef.current = next;
      setHabits(next);
      writeJson(cacheKey(user.uid, 'habits'), next);
      const updates = orderedIds.map((id, idx) => ({ id, sortOrder: idx }));
      queueMutation(user.uid, createSyncOperation(user.uid, 'batch_reorder', 'order', { updates }));
    },
    [queueMutation, user]
  );

  const upsertEntryInternal = useCallback(
    (entry: HabitEntry) => {
      if (!user) return;
      const currentEntries = entriesRef.current;
      const exists = currentEntries.some((e) => e.id === entry.id);
      const next = exists ? currentEntries.map((e) => (e.id === entry.id ? entry : e)) : [...currentEntries, entry];
      entriesRef.current = next;
      setEntries(next);
      writeJson(cacheKey(user.uid, 'entries'), next);
      queueMutation(user.uid, createSyncOperation(user.uid, 'upsert_entry', entry.id, entry as unknown as Record<string, unknown>));
    },
    [queueMutation, user]
  );

  const clearHabitEntry = useCallback(
    async (habitId: string, dateKey: string) => {
      if (!user) return;
      const id = formatEntryId(habitId, dateKey);
      const next = entriesRef.current.filter((e) => e.id !== id);
      entriesRef.current = next;
      setEntries(next);
      writeJson(cacheKey(user.uid, 'entries'), next);
      queueMutation(user.uid, createSyncOperation(user.uid, 'delete_entry', id, {}));
    },
    [queueMutation, user]
  );

  const evaluateHabitCelebrations = useCallback(
    (habit: Habit, dateKey: string, nextEntries: HabitEntry[], originEl?: HTMLElement | null) => {
      if (!celebrationListener) return;
      const weekStartsOn = profileRef.current?.weekStartsOn ?? 1;
      const streak = calculateHabitStreak(habit, nextEntries, dateKey, weekStartsOn);
      const daily = calculateDailyProgress(habitsRef.current, nextEntries, dateKey, weekStartsOn);

      if (streak.currentStreak > 0 && isStreakMilestone(streak.currentStreak)) {
        celebrationListener({
          trigger: 'streak_milestone',
          level: 'major',
          streakDays: streak.currentStreak,
          subtitle: habit.name,
          element: originEl,
          dedupeKey: `streak_${habit.id}_${streak.currentStreak}_${dateKey}`,
        });
        return;
      }

      if (daily.scheduledCount > 0 && daily.completedCount === daily.scheduledCount) {
        celebrationListener({
          trigger: 'all_daily_habits',
          level: 'standard',
          element: originEl,
          dedupeKey: `all_daily_${dateKey}`,
        });
        return;
      }

      celebrationListener({
        trigger: 'habit_completed',
        level: 'micro',
        subtitle: habit.name,
        element: originEl,
        dedupeKey: `hab_${habit.id}_${dateKey}`,
      });
    },
    []
  );

  const logHabitProgress = useCallback(
    async (
      habitId: string,
      dateKey: string,
      value: number,
      statusOverride?: CompletionStatus,
      originEl?: HTMLElement | null
    ) => {
      if (!user) return;
      if (dateKey > todayKey) {
        showToast(translate(getCurrentStoredLanguage(), 'toastx.futureHabitBlocked'));
        return;
      }
      const habit = habitsRef.current.find((h) => h.id === habitId);
      if (!habit) return;
      const safeValue = Math.max(0, Math.min(100000, value));
      const id = formatEntryId(habitId, dateKey);
      const now = new Date().toISOString();
      const prevEntry = entriesRef.current.find((e) => e.id === id);
      const status: CompletionStatus =
        statusOverride ??
        (safeValue >= habit.targetValue ? 'completed' : safeValue > 0 ? 'partial' : 'missed');

      const entry: HabitEntry = {
        id,
        userId: user.uid,
        habitId,
        entryDate: dateKey,
        recordedValue: safeValue,
        targetValueSnapshot: habit.targetValue,
        completionStatus: status,
        completedAt: status === 'completed' ? now : null,
        note: prevEntry?.note ?? '',
        updatedAt: now,
      };
      upsertEntryInternal(entry);
      if (status === 'completed' && prevEntry?.completionStatus !== 'completed') {
        evaluateHabitCelebrations(habit, dateKey, entriesRef.current, originEl);
      }
    },
    [evaluateHabitCelebrations, showToast, todayKey, upsertEntryInternal, user]
  );

  const toggleHabitCompletion = useCallback(
    async (habitId: string, dateKey: string, originEl?: HTMLElement | null) => {
      if (!user) return;
      await lockRef.current.run(`toggle_${habitId}_${dateKey}`, async () => {
        const lang = getCurrentStoredLanguage();
        if (dateKey > todayKey) {
          showToast(translate(lang, 'toastx.futureHabitBlocked'));
          return;
        }
        const habit = habitsRef.current.find((h) => h.id === habitId);
        if (!habit) return;
        const id = formatEntryId(habitId, dateKey);
        const prevEntry = entriesRef.current.find((e) => e.id === id);

        // Gentle haptic pulse on supported mobile browsers
        if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
          try { navigator.vibrate(12); } catch { /* noop */ }
        }

        if (prevEntry?.completionStatus === 'completed') {
          await clearHabitEntry(habitId, dateKey);
          showToast(
            translate(lang, 'toastx.habitUnmarked', { name: habit.name }),
            translate(lang, 'toastx.undo'),
            () => {
              upsertEntryInternal(prevEntry);
            }
          );
        } else {
          const now = new Date().toISOString();
          const entry: HabitEntry = {
            id,
            userId: user.uid,
            habitId,
            entryDate: dateKey,
            recordedValue: habit.targetValue,
            targetValueSnapshot: habit.targetValue,
            completionStatus: 'completed',
            completedAt: now,
            note: prevEntry?.note ?? '',
            updatedAt: now,
          };
          upsertEntryInternal(entry);
          evaluateHabitCelebrations(habit, dateKey, entriesRef.current, originEl);
          void trackEvent('habit_completed', { habitType: habit.habitType, categoryId: habit.categoryId });
          showToast(
            translate(lang, 'toastx.habitCompleted', { name: habit.name }),
            translate(lang, 'toastx.undo'),
            () => {
              if (prevEntry) upsertEntryInternal(prevEntry);
              else void clearHabitEntry(habitId, dateKey);
            }
          );
        }
      });
    },
    [clearHabitEntry, evaluateHabitCelebrations, showToast, todayKey, upsertEntryInternal, user]
  );

  const protectHabitDay = useCallback(
    async (habitId: string, dateKey: string) => {
      const lang = getCurrentStoredLanguage();
      const currentProfile = profileRef.current;
      if (!user || !currentProfile) return;
      if (currentProfile.streakProtectionsRemaining <= 0) {
        showToast(translate(lang, 'toastx.noProtections'));
        return;
      }
      const habit = habitsRef.current.find((h) => h.id === habitId);
      if (!habit) return;
      const id = formatEntryId(habitId, dateKey);
      const now = new Date().toISOString();
      const entry: HabitEntry = {
        id,
        userId: user.uid,
        habitId,
        entryDate: dateKey,
        recordedValue: 0,
        targetValueSnapshot: habit.targetValue,
        completionStatus: 'protected',
        completedAt: null,
        note: 'Streak protected',
        updatedAt: now,
      };
      upsertEntryInternal(entry);
      await updateProfile({ streakProtectionsRemaining: Math.max(0, currentProfile.streakProtectionsRemaining - 1) });
      showToast(translate(lang, 'toastx.dayProtected'));
    },
    [showToast, updateProfile, upsertEntryInternal, user]
  );

  const applyAISuggestion = useCallback(
    async (action: AISuggestedAction) => {
      if (!user) return;
      const lang = getCurrentStoredLanguage();
      const currentHabits = habitsRef.current;
      const res = applyAISuggestionToHabits(currentHabits, action, todayKey, user.uid);
      if (res.created) {
        const next = [...currentHabits, res.created];
        habitsRef.current = next;
        setHabits(next);
        writeJson(cacheKey(user.uid, 'habits'), next);
        queueMutation(user.uid, createSyncOperation(user.uid, 'upsert_habit', res.created.id, res.created as unknown as Record<string, unknown>));
        showToast(translate(lang, 'toastx.habitCreated', { name: res.created.name }));
      } else if (res.updated) {
        await updateHabit(res.updated.id, res.updated);
        showToast(translate(lang, 'toastx.habitUpdated', { name: res.updated.name }));
      }
    },
    [queueMutation, showToast, todayKey, updateHabit, user]
  );

  const updateAISuggestionStatus = useCallback(
    async (reviewId: string, actionId: string, status: 'applied' | 'dismissed') => {
      if (!user) return;
      const current = aiReviewsRef.current;
      const target = current.find((r) => r.id === reviewId);
      if (!target) return;
      const baseActions = Array.isArray(target.suggestedActions) ? target.suggestedActions : [];
      const nextActions = baseActions.map((a) => (a.id === actionId ? { ...a, status } : a));
      const nextReviews = current.map((r) => (r.id === reviewId ? { ...r, suggestedActions: nextActions } : r));
      aiReviewsRef.current = nextReviews;
      setAIReviews(nextReviews);
      if (navigator.onLine) {
        await updateAIReviewActions(user.uid, reviewId, nextActions).catch(() => {});
      }
    },
    [user]
  );

  const saveNewAIReview = useCallback(
    async (review: Omit<AIReviewRecord, 'id' | 'userId' | 'createdAt'>) => {
      if (!user) return;
      const record: AIReviewRecord = {
        ...review,
        id: generateSafeId('rev'),
        userId: user.uid,
        createdAt: new Date().toISOString(),
      };
      const next = [record, ...aiReviewsRef.current].slice(0, 20);
      aiReviewsRef.current = next;
      setAIReviews(next);
      if (navigator.onLine) {
        try {
          await saveAIReview(record);
        } catch {
          // Non-blocking review cache save
        }
      }
    },
    [user]
  );

  const triggerSyncNow = useCallback(async () => {
    if (!user) return;
    await flushQueue(user.uid);
  }, [flushQueue, user]);

  const exportAllDataJson = useCallback(() => {
    const uid = user?.uid;
    const workoutData = uid
      ? {
          routines: readJson(cacheKey(uid, 'wrk_routines'), []),
          customExercises: readJson(cacheKey(uid, 'wrk_custom_ex'), []),
          sessions: readJson(cacheKey(uid, 'wrk_sessions'), []),
          schedules: readJson(cacheKey(uid, 'wrk_schedules'), []),
        }
      : undefined;
    const planningData = uid
      ? {
          goals: readJson(cacheKey(uid, 'goals'), []),
          routines: readJson(cacheKey(uid, 'routines'), []),
          focusSessions: readJson(cacheKey(uid, 'focus'), []),
        }
      : undefined;
    const wellnessData = uid
      ? {
          profile: readJson(cacheKey(uid, 'wellness_profile'), null),
          waterLogs: readJson(cacheKey(uid, 'water_logs'), []),
          stepLogs: readJson(cacheKey(uid, 'step_logs'), []),
          sleepLogs: readJson(cacheKey(uid, 'sleep_logs'), []),
        }
      : undefined;
    const aiChats = uid ? readJson(cacheKey(uid, 'ai_chats'), []) : [];
    return JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        app: 'Habimora',
        schemaVersion: 2,
        privacyNote:
          'Personal Journal entries, Spaces notes/photos, and end-to-end encrypted Health Vault medication records are intentionally excluded from this standard backup for your privacy.',
        profile,
        habits,
        entries,
        aiReviews,
        aiChats,
        workouts: workoutData,
        planning: planningData,
        wellness: wellnessData,
      },
      null,
      2
    );
  }, [aiReviews, entries, habits, profile, user?.uid]);

  const deleteAccountData = useCallback(async () => {
    if (!user) return;
    const lang = getCurrentStoredLanguage();
    if (!navigator.onLine) {
      showToast(translate(lang, 'toastx.deleteOffline'));
      return;
    }
    await lockRef.current.run('delete_account', async () => {
      const uid = user.uid;
      const failedSections: string[] = [];
      try {
        await deleteAllWellnessUserData(uid);
      } catch {
        failedSections.push('wellness');
      }
      try {
        await deleteAllWorkoutUserData(uid);
      } catch {
        failedSections.push('workouts');
      }
      try {
        await deleteAllHealthUserData(uid);
      } catch {
        failedSections.push('health');
      }
      try {
        await deleteAllFeatureUserData(uid);
      } catch {
        failedSections.push('groups & features');
      }
      try {
        if (auth.currentUser?.uid === uid) {
          await firestoreRepository.deleteAllUserData(uid);
        }
      } catch {
        failedSections.push('habits & profile');
      }
      if (failedSections.length > 0) {
        await serverDataRepository
          .deleteAllUserData(uid, {
            phase: 'firebase_failed',
            error: `Cloud delete incomplete: ${failedSections.join(', ')}`,
          })
          .catch(() => undefined);
        showToast(translate(lang, 'toastx.deletePartialLocked', { sections: failedSections.join(', ') }));
        return;
      }
      // Step 2: Delete Google Firebase Auth identity (never treat signOut as deletion)
      if (auth.currentUser?.uid === uid) {
        const identityOutcome = await executeGoogleIdentityDeletion(auth.currentUser, {
          deleteUser: (u) => deleteUser(u),
          reauthenticate: (u) => reauthenticateWithPopup(u, googleProvider, popupResolver).then(() => undefined),
        });
        if (identityOutcome.status !== 'deleted') {
          await serverDataRepository
            .deleteAllUserData(uid, {
              phase: 'firebase_failed',
              error: `Firebase Auth deletion incomplete: ${identityOutcome.errorCode || identityOutcome.status}`,
            })
            .catch(() => undefined);
          showToast(identityOutcome.userMessage);
          return;
        }
      }
      // Step 3: Complete server-side deletion cleanup (local store & sessions)
      try {
        await serverDataRepository.deleteAllUserData(uid, { phase: 'complete' });
      } catch {
        if (activeAuthProviderRef.current === 'password' || Boolean(profileRef.current?.username)) {
          showToast(translate(lang, 'toastx.deleteServerRetry'));
          return;
        }
      }
      // Step 4: Purge local device caches & reset client auth state
      const keys = [
        'profile', 'habits', 'entries', 'sync_queue', 'spaces', 'routines', 'goals', 'focus',
        'journal', 'reminders', 'subscription', 'public_profile', 'features_queue',
        'health_items', 'health_logs', 'health_audit', 'health_vault', 'health_queue',
        'wellness_profile', 'water_logs', 'step_logs', 'sleep_logs', 'wellness_queue', 'wellness_rem_fired',
      ];
      for (const k of keys) webStorage.removeItem(cacheKey(uid, k));
      try {
        const prefix = `habimora_${uid}_`;
        for (const storageKey of Object.keys(window.localStorage)) {
          if (storageKey.startsWith(prefix)) {
            window.localStorage.removeItem(storageKey);
          }
        }
      } catch {
        // Ignore storage enumeration errors in restricted contexts
      }
      webStorage.removeItem(`habimora_fired_health_rem_${uid}`);
      webStorage.removeItem(`habimora_notif_history_${uid}`);
      webStorage.removeItem('habimora_widget_snapshot');
      await apiLogout();
      activeUidRef.current = null;
      activeAuthProviderRef.current = 'google';
      setUser(null);
      setProfile(null);
      setHabits([]);
      setEntries([]);
    });
  }, [showToast, user]);

  return (
    <AppContext.Provider
      value={{
        authReady,
        user,
        profile,
        habits,
        entries,
        aiReviews,
        todayKey,
        selectedDate,
        setSelectedDate,
        isOnline,
        syncState,
        pendingOpsCount: pendingOps.length,
        lastSyncError,
        dataLoadError,
        retryLoadData,
        acceptLegalPolicies,
        loadingData,
        toast,
        showToast,
        dismissToast,
        signInWithGoogle,
        signInWithUsernamePassword,
        registerWithUsernamePassword,
        resetPasswordWithRecovery,
        changeUsername,
        changePassword,
        linkUsername,
        signOutUser,
        completeOnboarding,
        updateProfile,
        createHabit,
        updateHabit,
        deleteHabit,
        pauseHabit,
        resumeHabit,
        archiveHabit,
        restoreHabit,
        duplicateHabit,
        reorderHabits,
        toggleHabitCompletion,
        logHabitProgress,
        protectHabitDay,
        clearHabitEntry,
        applyAISuggestion,
        updateAISuggestionStatus,
        saveNewAIReview,
        triggerSyncNow,
        exportAllDataJson,
        deleteAccountData,
        authError,
        clearAuthError: () => setAuthError(null),
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
