import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  applyAISuggestionToHabits,
  createActionLock,
  createSyncOperation,
  enqueueOperation,
  flushSyncQueue,
  formatEntryId,
  generateSafeId,
  getDeviceTimeZone,
  getLocalDateKey,
  LEGAL_POLICY_VERSION,
  normalizeAppError,
  sanitizeText,
  LIMITS,
  type AIReviewRecord,
  type AISuggestedAction,
  type CompletionStatus,
  type Habit,
  type HabitEntry,
  type HabitTemplate,
  type NormalizedAppError,
  type SyncOperation,
  type SyncState,
  type UserProfile,
} from '../core';
import { clearUserDraftsAndPrefs } from '../hooks/useUserDraft';
import { setAnalyticsProfileOptOut, trackEvent } from '../services/analytics';
import { readPreAuthLegalAck, writeSessionHint } from '../services/consent';
import { appleProvider, auth, googleProvider, popupResolver, testConnection } from '../services/firebase';
import { deleteAllFeatureUserData } from '../services/featureRepo';
import { deleteAllHealthUserData } from '../services/healthRepo';
import { deleteAllWellnessUserData } from '../services/wellnessRepo';
import { firestoreRepository, loadAIReviews, saveAIReview, updateAIReviewActions } from '../services/firestoreRepo';
import { readJson, webStorage, writeJson } from '../services/webStorage';
import { useTheme } from './ThemeContext';

interface ToastState {
  id: number;
  message: string;
  undoLabel?: string;
  onUndo?: () => void;
}

interface AppContextValue {
  authReady: boolean;
  user: User | null;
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
  signInWithApple: () => Promise<void>;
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
  toggleHabitCompletion: (habitId: string, dateKey: string) => Promise<void>;
  logHabitProgress: (habitId: string, dateKey: string, value: number, statusOverride?: CompletionStatus) => Promise<void>;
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

const cacheKey = (uid: string, name: string) => `everform_${uid}_${name}`;

function defaultProfile(user: User): UserProfile {
  const now = new Date().toISOString();
  const emailHandle =
    user.email && !user.email.toLowerCase().endsWith('@privaterelay.appleid.com')
      ? user.email.split('@')[0]
      : '';
  return {
    userId: user.uid,
    displayName: sanitizeText(user.displayName || emailHandle || 'Everform User', LIMITS.DISPLAY_NAME_MAX),
    avatarUrl: user.photoURL && /^https:\/\//.test(user.photoURL) && user.photoURL.length <= 500 ? user.photoURL : null,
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
  const [user, setUser] = useState<User | null>(null);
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
    if (auth.currentUser?.uid !== op.userId) {
      throw new Error('Account session changed.');
    }
    switch (op.type) {
      case 'upsert_profile':
        await firestoreRepository.saveProfile(op.payload as unknown as UserProfile);
        break;
      case 'upsert_habit':
        await firestoreRepository.saveHabit(op.payload as unknown as Habit);
        break;
      case 'delete_habit':
        await firestoreRepository.deleteHabit(op.userId, op.entityId);
        break;
      case 'upsert_entry':
        await firestoreRepository.saveEntry(op.payload as unknown as HabitEntry);
        break;
      case 'delete_entry':
        await firestoreRepository.deleteEntry(op.userId, op.entityId);
        break;
      case 'batch_reorder':
        await firestoreRepository.batchReorderHabits(
          op.userId,
          (op.payload.updates as Array<{ id: string; sortOrder: number }>) || []
        );
        break;
    }
  }, []);

  const flushQueue = useCallback(
    async (uid: string, queueOverride?: SyncOperation[]) => {
      if (flushingRef.current || auth.currentUser?.uid !== uid) return;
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
        if (auth.currentUser?.uid !== uid) return;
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
    async (targetUser: User) => {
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
          const [remoteProfile, remoteHabits, remoteEntries] = await Promise.all([
            firestoreRepository.loadProfile(uid),
            firestoreRepository.loadHabits(uid),
            firestoreRepository.loadEntries(uid),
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

  // Auth listener + immediate local cache hydration + background Firestore sync
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      const prevUid = activeUidRef.current;
      if (prevUid && prevUid !== nextUser?.uid) {
        clearUserDraftsAndPrefs(prevUid);
      }
      activeUidRef.current = nextUser?.uid ?? null;
      writeSessionHint(Boolean(nextUser));
      setUser(nextUser);
      setAuthReady(true);

      if (!nextUser) {
        setProfile(null);
        setHabits([]);
        setEntries([]);
        setAIReviews([]);
        setPendingOps([]);
        setDataLoadError(null);
        setAnalyticsProfileOptOut(false);
        setSyncState('idle');
        return;
      }

      await syncUserAccount(nextUser);
    });

    return () => unsub();
  }, [syncUserAccount]);

  const retryLoadData = useCallback(async () => {
    if (!user) return;
    await syncUserAccount(user);
  }, [syncUserAccount, user]);

  const signInWithGoogle = useCallback(async () => {
    await lockRef.current.run('auth_google', async () => {
      setAuthError(null);
      try {
        await signInWithPopup(auth, googleProvider, popupResolver);
      } catch (error) {
        const norm = normalizeAppError(error, 'auth');
        setAuthError(norm.message);
        void trackEvent('api_error', { errorCode: norm.code, flow: 'google_signin' });
      }
    });
  }, []);

  const signInWithApple = useCallback(async () => {
    await lockRef.current.run('auth_apple', async () => {
      setAuthError(null);
      try {
        await signInWithPopup(auth, appleProvider, popupResolver);
      } catch (error) {
        const norm = normalizeAppError(error, 'auth');
        setAuthError(norm.message);
        void trackEvent('api_error', { errorCode: norm.code, flow: 'apple_signin' });
      }
    });
  }, []);

  const signOutUser = useCallback(async () => {
    await lockRef.current.run('auth_signout', async () => {
      const uid = activeUidRef.current;
      writeSessionHint(false);
      if (uid) clearUserDraftsAndPrefs(uid);
      await signOut(auth);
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
    showToast('Updated Terms and Privacy acknowledgement saved.');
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
        showToast(`Added "${habit.name}"`);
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
      if (target) showToast(`Deleted "${target.name}"`);
    },
    [queueMutation, showToast, user]
  );

  const pauseHabit = useCallback(
    async (habitId: string) => {
      await updateHabit(habitId, { status: 'paused', pausedFrom: todayKey });
      showToast('Habit paused — past history preserved.');
    },
    [showToast, todayKey, updateHabit]
  );

  const resumeHabit = useCallback(
    async (habitId: string) => {
      await updateHabit(habitId, { status: 'active', pausedFrom: null });
      showToast('Habit resumed.');
    },
    [showToast, updateHabit]
  );

  const archiveHabit = useCallback(
    async (habitId: string) => {
      await updateHabit(habitId, { status: 'archived' });
      void trackEvent('habit_archived');
      showToast('Habit archived.');
    },
    [showToast, updateHabit]
  );

  const restoreHabit = useCallback(
    async (habitId: string) => {
      await updateHabit(habitId, { status: 'active', pausedFrom: null });
      showToast('Habit restored.');
    },
    [showToast, updateHabit]
  );

  const duplicateHabit = useCallback(
    async (habitId: string) => {
      const source = habitsRef.current.find((h) => h.id === habitId);
      if (!source) return;
      await createHabit({
        name: `${source.name} (copy)`,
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

  const logHabitProgress = useCallback(
    async (habitId: string, dateKey: string, value: number, statusOverride?: CompletionStatus) => {
      if (!user) return;
      if (dateKey > todayKey) {
        showToast('Upcoming habits cannot be logged ahead of time.');
        return;
      }
      const habit = habitsRef.current.find((h) => h.id === habitId);
      if (!habit) return;
      const safeValue = Math.max(0, Math.min(100000, value));
      const id = formatEntryId(habitId, dateKey);
      const now = new Date().toISOString();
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
        note: entriesRef.current.find((e) => e.id === id)?.note ?? '',
        updatedAt: now,
      };
      upsertEntryInternal(entry);
    },
    [showToast, todayKey, upsertEntryInternal, user]
  );

  const toggleHabitCompletion = useCallback(
    async (habitId: string, dateKey: string) => {
      if (!user) return;
      await lockRef.current.run(`toggle_${habitId}_${dateKey}`, async () => {
        if (dateKey > todayKey) {
          showToast('Upcoming habits cannot be logged ahead of time.');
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
          showToast(`Unmarked "${habit.name}"`, 'Undo', () => {
            upsertEntryInternal(prevEntry);
          });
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
          void trackEvent('habit_completed', { habitType: habit.habitType, categoryId: habit.categoryId });
          showToast(`Completed "${habit.name}"`, 'Undo', () => {
            if (prevEntry) upsertEntryInternal(prevEntry);
            else void clearHabitEntry(habitId, dateKey);
          });
        }
      });
    },
    [clearHabitEntry, showToast, todayKey, upsertEntryInternal, user]
  );

  const protectHabitDay = useCallback(
    async (habitId: string, dateKey: string) => {
      const currentProfile = profileRef.current;
      if (!user || !currentProfile) return;
      if (currentProfile.streakProtectionsRemaining <= 0) {
        showToast('No streak protections remaining.');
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
      showToast('Day marked protected.');
    },
    [showToast, updateProfile, upsertEntryInternal, user]
  );

  const applyAISuggestion = useCallback(
    async (action: AISuggestedAction) => {
      if (!user) return;
      const currentHabits = habitsRef.current;
      const res = applyAISuggestionToHabits(currentHabits, action, todayKey, user.uid);
      if (res.created) {
        const next = [...currentHabits, res.created];
        habitsRef.current = next;
        setHabits(next);
        writeJson(cacheKey(user.uid, 'habits'), next);
        queueMutation(user.uid, createSyncOperation(user.uid, 'upsert_habit', res.created.id, res.created as unknown as Record<string, unknown>));
        showToast(`Created "${res.created.name}"`);
      } else if (res.updated) {
        await updateHabit(res.updated.id, res.updated);
        showToast(`Updated "${res.updated.name}"`);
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
      const nextActions = target.suggestedActions.map((a) => (a.id === actionId ? { ...a, status } : a));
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
    return JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        app: 'Everform',
        profile,
        habits,
        entries,
        aiReviews,
      },
      null,
      2
    );
  }, [aiReviews, entries, habits, profile]);

  const deleteAccountData = useCallback(async () => {
    if (!user) return;
    if (!navigator.onLine) {
      showToast('Connect to the internet to permanently delete your cloud data.');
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
        await firestoreRepository.deleteAllUserData(uid);
      } catch {
        failedSections.push('habits & profile');
      }
      if (failedSections.length > 0) {
        showToast(`Could not delete cloud data (${failedSections.join(', ')}). Check your connection and retry.`);
        return;
      }
      const keys = [
        'profile', 'habits', 'entries', 'sync_queue', 'spaces', 'routines', 'goals', 'focus',
        'journal', 'reminders', 'subscription', 'public_profile', 'features_queue',
        'health_items', 'health_logs', 'health_audit', 'health_vault', 'health_queue',
        'wellness_profile', 'water_logs', 'step_logs', 'sleep_logs', 'wellness_queue', 'wellness_rem_fired',
      ];
      for (const k of keys) webStorage.removeItem(cacheKey(uid, k));
      try {
        const prefix = `everform_${uid}_`;
        for (const storageKey of Object.keys(window.localStorage)) {
          if (storageKey.startsWith(prefix)) {
            window.localStorage.removeItem(storageKey);
          }
        }
      } catch {
        // Ignore storage enumeration errors in restricted contexts
      }
      webStorage.removeItem(`everform_fired_health_rem_${uid}`);
      webStorage.removeItem(`everform_notif_history_${uid}`);
      webStorage.removeItem('everform_widget_snapshot');
      await signOut(auth);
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
        signInWithApple,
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
