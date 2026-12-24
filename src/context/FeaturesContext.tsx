import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  DEFAULT_REMINDER_SETTINGS,
  generateInviteCode,
  generateSafeId,
  getCurrentStoredLanguage,
  normalizeAppError,
  sanitizeText,
  tr,
  translate,
  SUBSCRIPTION_PLANS,
  type AccountabilityGroup,
  type ConnectionRequest,
  type FocusSession,
  type Goal,
  type GroupMessage,
  type JournalEntry,
  type NormalizedAppError,
  type PublicProfile,
  type ReminderSettings,
  type Routine,
  type SafetyReport,
  type SpaceItem,
  type SubscriptionPlanId,
  type UserSubscription,
} from '../core';
import { trackEvent } from '../services/analytics';
import {
  blockUser,
  createConnectionRequest,
  createGroupWithInvite,
  deleteConnectionRequest,
  deleteGoal,
  deleteGroupWithInvite,
  deleteJournalEntry,
  deletePublicProfile,
  deleteRoutine,
  deleteSpaceItem,
  joinGroupByInviteCode,
  leaveGroup,
  loadBlockedUsers,
  loadConnectionRequests,
  loadDiscoverableProfiles,
  loadFocusSessions,
  loadGoals,
  loadGroupMessages,
  loadJournalEntries,
  loadMyGroups,
  loadMyPublicProfile,
  loadRoutines,
  loadSpaceItems,
  loadSubscription,
  respondToConnectionRequest,
  saveFocusSession,
  saveGoal,
  saveJournalEntry,
  savePublicProfile,
  saveRoutine,
  saveSpaceItem,
  saveSubscription,
  sendGroupMessage,
  submitSafetyReport,
  unblockUser,
  type BlockedUserRecord,
} from '../services/featureRepo';
import { auth } from '../services/firebase';
import { readJson, writeJson } from '../services/webStorage';
import { useActionGuard } from '../hooks/useActionGuard';
import { useApp } from './AppContext';

const key = (uid: string, name: string) => `habimora_${uid}_${name}`;

const VALID_SPACE_IMAGE_RE = /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/;

type FeatureSyncOp =
  | { opId: string; type: 'save_space'; item: SpaceItem }
  | { opId: string; type: 'delete_space'; id: string }
  | { opId: string; type: 'save_routine'; routine: Routine }
  | { opId: string; type: 'delete_routine'; id: string }
  | { opId: string; type: 'save_goal'; goal: Goal }
  | { opId: string; type: 'delete_goal'; id: string }
  | { opId: string; type: 'save_focus'; session: FocusSession }
  | { opId: string; type: 'save_journal'; entry: JournalEntry }
  | { opId: string; type: 'delete_journal'; id: string }
  | { opId: string; type: 'save_subscription'; subscription: UserSubscription };

function defaultSubscription(userId: string): UserSubscription {
  return {
    userId,
    planId: 'free',
    status: 'active',
    priceAmount: 0,
    currency: 'USD',
    renewsAt: null,
    cancelAtPeriodEnd: false,
    provider: 'free_release',
    updatedAt: new Date().toISOString(),
  };
}

interface FeaturesContextValue {
  loadingFeatures: boolean;
  featuresError: NormalizedAppError | null;
  retryLoadFeatures: () => Promise<void>;
  spaces: SpaceItem[];
  routines: Routine[];
  goals: Goal[];
  focusSessions: FocusSession[];
  journalEntries: JournalEntry[];
  reminderSettings: ReminderSettings;
  subscription: UserSubscription | null;
  myPublicProfile: PublicProfile | null;
  discoverableProfiles: PublicProfile[];
  connectionRequests: ConnectionRequest[];
  blockedUsers: BlockedUserRecord[];
  groups: AccountabilityGroup[];
  groupMessages: Record<string, GroupMessage[]>;
  isPending: (lockKey: string) => boolean;

  upsertSpaceItem: (input: Omit<SpaceItem, 'id' | 'userId' | 'createdAt' | 'updatedAt'>, existingId?: string) => Promise<boolean>;
  removeSpaceItem: (id: string) => Promise<void>;

  upsertRoutine: (input: Omit<Routine, 'id' | 'userId' | 'totalCompletions' | 'lastCompletedDate' | 'createdAt' | 'updatedAt'>, existingId?: string) => Promise<boolean>;
  completeRoutineRun: (routineId: string) => Promise<void>;
  removeRoutine: (id: string) => Promise<void>;

  upsertGoal: (input: Omit<Goal, 'id' | 'userId' | 'createdAt' | 'updatedAt'>, existingId?: string) => Promise<boolean>;
  removeGoal: (id: string) => Promise<void>;

  recordFocusSession: (session: Omit<FocusSession, 'id' | 'userId'>) => Promise<void>;

  upsertJournalEntry: (input: Omit<JournalEntry, 'id' | 'userId' | 'createdAt' | 'updatedAt'>, existingId?: string) => Promise<boolean>;
  removeJournalEntry: (id: string) => Promise<void>;

  updateReminderSettings: (patch: Partial<ReminderSettings>) => void;

  changeSubscriptionPlan: (planId: SubscriptionPlanId) => Promise<void>;
  cancelSubscription: () => Promise<void>;
  restoreSubscription: () => Promise<void>;

  refreshSocialData: () => Promise<void>;
  saveMyPublicProfile: (input: Omit<PublicProfile, 'userId' | 'updatedAt'>) => Promise<void>;
  removeMyPublicProfile: () => Promise<void>;
  sendConnection: (targetUserId: string) => Promise<void>;
  respondConnection: (requestId: string, status: 'accepted' | 'declined') => Promise<void>;
  cancelConnection: (requestId: string) => Promise<void>;
  blockAccount: (blockedUserId: string, displayName: string) => Promise<void>;
  unblockAccount: (blockedUserId: string) => Promise<void>;
  reportTarget: (targetType: SafetyReport['targetType'], targetId: string, reason: string, details: string) => Promise<void>;

  createGroup: (input: { name: string; description: string; challengeName: string; challengeDays: number }) => Promise<AccountabilityGroup | null>;
  joinGroup: (inviteCode: string) => Promise<AccountabilityGroup | null>;
  leaveGroupById: (groupId: string) => Promise<void>;
  deleteGroupById: (group: AccountabilityGroup) => Promise<void>;
  fetchGroupMessages: (groupId: string) => Promise<void>;
  postGroupMessage: (groupId: string, content: string) => Promise<boolean>;
}

const FeaturesContext = createContext<FeaturesContextValue | null>(null);

export const FeaturesProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, profile, todayKey, showToast, isOnline } = useApp();
  const { runGuarded, isPending } = useActionGuard();

  const [loadingFeatures, setLoadingFeatures] = useState(false);
  const [featuresError, setFeaturesError] = useState<NormalizedAppError | null>(null);
  const [spaces, setSpaces] = useState<SpaceItem[]>([]);
  const [routines, setRoutines] = useState<Routine[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [focusSessions, setFocusSessions] = useState<FocusSession[]>([]);
  const [journalEntries, setJournalEntries] = useState<JournalEntry[]>([]);
  const [reminderSettings, setReminderSettings] = useState<ReminderSettings>(DEFAULT_REMINDER_SETTINGS);
  const [subscription, setSubscription] = useState<UserSubscription | null>(null);
  const [myPublicProfile, setMyPublicProfile] = useState<PublicProfile | null>(null);
  const [discoverableProfiles, setDiscoverableProfiles] = useState<PublicProfile[]>([]);
  const [connectionRequests, setConnectionRequests] = useState<ConnectionRequest[]>([]);
  const [blockedUsers, setBlockedUsers] = useState<BlockedUserRecord[]>([]);
  const [groups, setGroups] = useState<AccountabilityGroup[]>([]);
  const [groupMessages, setGroupMessages] = useState<Record<string, GroupMessage[]>>({});

  const spacesRef = useRef<SpaceItem[]>([]);
  const routinesRef = useRef<Routine[]>([]);
  const goalsRef = useRef<Goal[]>([]);
  const focusRef = useRef<FocusSession[]>([]);
  const journalRef = useRef<JournalEntry[]>([]);
  const subscriptionRef = useRef<UserSubscription | null>(null);
  const flushingQueueRef = useRef(false);
  const activeUidRef = useRef<string | null>(null);

  activeUidRef.current = user?.uid ?? null;
  spacesRef.current = spaces;
  routinesRef.current = routines;
  goalsRef.current = goals;
  focusRef.current = focusSessions;
  journalRef.current = journalEntries;
  subscriptionRef.current = subscription;

  const flushFeaturesQueue = useCallback(async (uid: string) => {
    if (flushingQueueRef.current || !navigator.onLine || activeUidRef.current !== uid) return;
    const queue = readJson<FeatureSyncOp[]>(key(uid, 'features_queue'), []);
    if (queue.length === 0) return;
    flushingQueueRef.current = true;
    const succeededIds = new Set<string>();
    try {
      for (const op of queue) {
        if (activeUidRef.current !== uid) break;
        try {
          switch (op.type) {
            case 'save_space':
              await saveSpaceItem(op.item);
              break;
            case 'delete_space':
              await deleteSpaceItem(uid, op.id);
              break;
            case 'save_routine':
              await saveRoutine(op.routine);
              break;
            case 'delete_routine':
              await deleteRoutine(uid, op.id);
              break;
            case 'save_goal':
              await saveGoal(op.goal);
              break;
            case 'delete_goal':
              await deleteGoal(uid, op.id);
              break;
            case 'save_focus':
              await saveFocusSession(op.session);
              break;
            case 'save_journal':
              await saveJournalEntry(op.entry);
              break;
            case 'delete_journal':
              await deleteJournalEntry(uid, op.id);
              break;
            case 'save_subscription':
              await saveSubscription(op.subscription);
              break;
          }
          succeededIds.add(op.opId);
        } catch {
          // Retain failed op for next sync attempt
        }
      }
      if (activeUidRef.current === uid && succeededIds.size > 0) {
        const latest = readJson<FeatureSyncOp[]>(key(uid, 'features_queue'), []);
        writeJson(
          key(uid, 'features_queue'),
          latest.filter((op) => !succeededIds.has(op.opId))
        );
      }
    } finally {
      flushingQueueRef.current = false;
    }
  }, []);

  const queueFeatureOp = useCallback(
    (uid: string, op: FeatureSyncOp) => {
      if (activeUidRef.current !== uid) return;
      const current = readJson<FeatureSyncOp[]>(key(uid, 'features_queue'), []);
      const next = current.filter((existing) => {
        if ((op.type === 'save_space' || op.type === 'delete_space') && (existing.type === 'save_space' || existing.type === 'delete_space')) {
          const exId = existing.type === 'save_space' ? existing.item.id : existing.id;
          const opId = op.type === 'save_space' ? op.item.id : op.id;
          return exId !== opId;
        }
        if ((op.type === 'save_routine' || op.type === 'delete_routine') && (existing.type === 'save_routine' || existing.type === 'delete_routine')) {
          const exId = existing.type === 'save_routine' ? existing.routine.id : existing.id;
          const opId = op.type === 'save_routine' ? op.routine.id : op.id;
          return exId !== opId;
        }
        if ((op.type === 'save_goal' || op.type === 'delete_goal') && (existing.type === 'save_goal' || existing.type === 'delete_goal')) {
          const exId = existing.type === 'save_goal' ? existing.goal.id : existing.id;
          const opId = op.type === 'save_goal' ? op.goal.id : op.id;
          return exId !== opId;
        }
        if ((op.type === 'save_journal' || op.type === 'delete_journal') && (existing.type === 'save_journal' || existing.type === 'delete_journal')) {
          const exId = existing.type === 'save_journal' ? existing.entry.id : existing.id;
          const opId = op.type === 'save_journal' ? op.entry.id : op.id;
          return exId !== opId;
        }
        if (op.type === 'save_subscription' && existing.type === 'save_subscription') {
          return false;
        }
        return true;
      });
      next.push(op);
      writeJson(key(uid, 'features_queue'), next);
      if (navigator.onLine) void flushFeaturesQueue(uid);
    },
    [flushFeaturesQueue]
  );

  const loadRemoteFeatures = useCallback(
    async (uid: string, shouldCancel?: () => boolean) => {
      if (!navigator.onLine || activeUidRef.current !== uid) return;
      setLoadingFeatures(true);
      setFeaturesError(null);
      try {
        await flushFeaturesQueue(uid);
        const results = await Promise.allSettled([
          loadSpaceItems(uid),
          loadRoutines(uid),
          loadGoals(uid),
          loadFocusSessions(uid),
          loadJournalEntries(uid),
          loadSubscription(uid),
          loadBlockedUsers(uid),
          loadMyPublicProfile(uid),
          loadMyGroups(uid),
        ]);
        if (shouldCancel?.() || activeUidRef.current !== uid) return;

        const remainingQueue = readJson<FeatureSyncOp[]>(key(uid, 'features_queue'), []);
        if (results[0].status === 'fulfilled' && !remainingQueue.some((q) => q.type === 'save_space' || q.type === 'delete_space')) {
          spacesRef.current = results[0].value;
          setSpaces(results[0].value);
          writeJson(key(uid, 'spaces'), results[0].value);
        }
        if (results[1].status === 'fulfilled' && !remainingQueue.some((q) => q.type === 'save_routine' || q.type === 'delete_routine')) {
          routinesRef.current = results[1].value;
          setRoutines(results[1].value);
          writeJson(key(uid, 'routines'), results[1].value);
        }
        if (results[2].status === 'fulfilled' && !remainingQueue.some((q) => q.type === 'save_goal' || q.type === 'delete_goal')) {
          goalsRef.current = results[2].value;
          setGoals(results[2].value);
          writeJson(key(uid, 'goals'), results[2].value);
        }
        if (results[3].status === 'fulfilled' && !remainingQueue.some((q) => q.type === 'save_focus')) {
          focusRef.current = results[3].value;
          setFocusSessions(results[3].value);
          writeJson(key(uid, 'focus'), results[3].value);
        }
        if (results[4].status === 'fulfilled' && !remainingQueue.some((q) => q.type === 'save_journal' || q.type === 'delete_journal')) {
          journalRef.current = results[4].value;
          setJournalEntries(results[4].value);
          writeJson(key(uid, 'journal'), results[4].value);
        }
        if (results[5].status === 'fulfilled' && !remainingQueue.some((q) => q.type === 'save_subscription')) {
          const sub = results[5].value ?? defaultSubscription(uid);
          subscriptionRef.current = sub;
          setSubscription(sub);
          writeJson(key(uid, 'subscription'), sub);
        }
        if (results[6].status === 'fulfilled') setBlockedUsers(results[6].value);
        if (results[7].status === 'fulfilled') {
          setMyPublicProfile(results[7].value);
          writeJson(key(uid, 'public_profile'), results[7].value);
        }
        if (results[8].status === 'fulfilled') setGroups(results[8].value);

        const firstRejection = results.find((r): r is PromiseRejectedResult => r.status === 'rejected');
        if (firstRejection) {
          setFeaturesError(normalizeAppError(firstRejection.reason, 'load'));
        }
      } catch (err) {
        if (!shouldCancel?.() && activeUidRef.current === uid) {
          setFeaturesError(normalizeAppError(err, 'load'));
        }
      } finally {
        if (!shouldCancel?.()) setLoadingFeatures(false);
      }
    },
    [flushFeaturesQueue]
  );

  // Hydrate cache & load remote state when user signs in or reconnects
  useEffect(() => {
    if (!user) {
      spacesRef.current = [];
      routinesRef.current = [];
      goalsRef.current = [];
      focusRef.current = [];
      journalRef.current = [];
      subscriptionRef.current = null;
      setSpaces([]);
      setRoutines([]);
      setGoals([]);
      setFocusSessions([]);
      setJournalEntries([]);
      setReminderSettings(DEFAULT_REMINDER_SETTINGS);
      setSubscription(null);
      setMyPublicProfile(null);
      setDiscoverableProfiles([]);
      setConnectionRequests([]);
      setBlockedUsers([]);
      setGroups([]);
      setGroupMessages({});
      setFeaturesError(null);
      return;
    }

    const uid = user.uid;
    const cachedSpaces = readJson<SpaceItem[]>(key(uid, 'spaces'), []);
    const cachedRoutines = readJson<Routine[]>(key(uid, 'routines'), []);
    const cachedGoals = readJson<Goal[]>(key(uid, 'goals'), []);
    const cachedFocus = readJson<FocusSession[]>(key(uid, 'focus'), []);
    const cachedJournal = readJson<JournalEntry[]>(key(uid, 'journal'), []);
    const cachedSub = readJson<UserSubscription>(key(uid, 'subscription'), defaultSubscription(uid));

    spacesRef.current = cachedSpaces;
    routinesRef.current = cachedRoutines;
    goalsRef.current = cachedGoals;
    focusRef.current = cachedFocus;
    journalRef.current = cachedJournal;
    subscriptionRef.current = cachedSub;

    setSpaces(cachedSpaces);
    setRoutines(cachedRoutines);
    setGoals(cachedGoals);
    setFocusSessions(cachedFocus);
    setJournalEntries(cachedJournal);
    setReminderSettings(readJson<ReminderSettings>(key(uid, 'reminders'), DEFAULT_REMINDER_SETTINGS));
    setSubscription(cachedSub);
    setMyPublicProfile(readJson<PublicProfile | null>(key(uid, 'public_profile'), null));

    if (!isOnline || !navigator.onLine) return;

    let cancelled = false;
    void loadRemoteFeatures(uid, () => cancelled);

    return () => {
      cancelled = true;
    };
  }, [user, isOnline, loadRemoteFeatures]);

  const retryLoadFeatures = useCallback(async () => {
    if (!user) return;
    await loadRemoteFeatures(user.uid);
  }, [loadRemoteFeatures, user]);

  /* ---- My Spaces ---- */
  const upsertSpaceItem = useCallback(
    async (input: Omit<SpaceItem, 'id' | 'userId' | 'createdAt' | 'updatedAt'>, existingId?: string) => {
      if (!user) return false;
      const res = await runGuarded(`space_save_${existingId ?? 'new'}`, async () => {
        const now = new Date().toISOString();
        const currentSpaces = spacesRef.current;
        const prev = existingId ? currentSpaces.find((s) => s.id === existingId) : undefined;
        const validImg =
          input.imageUrl &&
          input.imageUrl.length <= 220000 &&
          VALID_SPACE_IMAGE_RE.test(input.imageUrl)
            ? input.imageUrl
            : null;
        const item: SpaceItem = {
          id: existingId ?? generateSafeId('spc'),
          userId: user.uid,
          name: sanitizeText(input.name, 80),
          room: sanitizeText(input.room, 40),
          location: sanitizeText(input.location, 120),
          category: sanitizeText(input.category, 40),
          notes: sanitizeText(input.notes, 500),
          imageUrl: validImg,
          createdAt: prev?.createdAt ?? now,
          updatedAt: now,
        };
        const next = prev
          ? currentSpaces.map((s) => (s.id === item.id ? item : s)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
          : [item, ...currentSpaces];
        spacesRef.current = next;
        setSpaces(next);
        writeJson(key(user.uid, 'spaces'), next);
        queueFeatureOp(user.uid, { opId: generateSafeId('fop'), type: 'save_space', item });
        showToast(
          tr(getCurrentStoredLanguage(), prev ? 'ctx.spaceUpdated' : 'ctx.spaceSaved', { name: item.name })
        );
        return true;
      });
      return Boolean(res.executed && res.value);
    },
    [queueFeatureOp, runGuarded, showToast, user]
  );

  const removeSpaceItem = useCallback(
    async (id: string) => {
      if (!user) return;
      await runGuarded(`space_del_${id}`, async () => {
        const next = spacesRef.current.filter((s) => s.id !== id);
        spacesRef.current = next;
        setSpaces(next);
        writeJson(key(user.uid, 'spaces'), next);
        queueFeatureOp(user.uid, { opId: generateSafeId('fop'), type: 'delete_space', id });
        showToast(tr(getCurrentStoredLanguage(), 'ctx.spaceRemoved'));
      });
    },
    [queueFeatureOp, runGuarded, showToast, user]
  );

  /* ---- Routines ---- */
  const upsertRoutine = useCallback(
    async (input: Omit<Routine, 'id' | 'userId' | 'totalCompletions' | 'lastCompletedDate' | 'createdAt' | 'updatedAt'>, existingId?: string) => {
      if (!user) return false;
      const res = await runGuarded(`routine_save_${existingId ?? 'new'}`, async () => {
        const now = new Date().toISOString();
        const currentRoutines = routinesRef.current;
        const prev = existingId ? currentRoutines.find((r) => r.id === existingId) : undefined;
        const routine: Routine = {
          id: existingId ?? generateSafeId('rtn'),
          userId: user.uid,
          name: sanitizeText(input.name, 80),
          timeOfDay: input.timeOfDay,
          daysOfWeek: input.daysOfWeek.slice(0, 7),
          steps: input.steps.slice(0, 20),
          lastCompletedDate: prev?.lastCompletedDate ?? null,
          totalCompletions: prev?.totalCompletions ?? 0,
          createdAt: prev?.createdAt ?? now,
          updatedAt: now,
        };
        const next = prev ? currentRoutines.map((r) => (r.id === routine.id ? routine : r)) : [routine, ...currentRoutines];
        routinesRef.current = next;
        setRoutines(next);
        writeJson(key(user.uid, 'routines'), next);
        queueFeatureOp(user.uid, { opId: generateSafeId('fop'), type: 'save_routine', routine });
        showToast(translate(getCurrentStoredLanguage(), 'toastx.routineSaved', { name: routine.name }));
        return true;
      });
      return Boolean(res.executed && res.value);
    },
    [queueFeatureOp, runGuarded, showToast, user]
  );

  const completeRoutineRun = useCallback(
    async (routineId: string) => {
      if (!user) return;
      await runGuarded(`routine_complete_${routineId}`, async () => {
        const currentRoutines = routinesRef.current;
        const prev = currentRoutines.find((r) => r.id === routineId);
        if (!prev) return;
        const updated: Routine = {
          ...prev,
          lastCompletedDate: todayKey,
          totalCompletions: prev.totalCompletions + 1,
          updatedAt: new Date().toISOString(),
        };
        const next = currentRoutines.map((r) => (r.id === routineId ? updated : r));
        routinesRef.current = next;
        setRoutines(next);
        writeJson(key(user.uid, 'routines'), next);
        queueFeatureOp(user.uid, { opId: generateSafeId('fop'), type: 'save_routine', routine: updated });
        void trackEvent('routine_completed', { timeOfDay: updated.timeOfDay });
        showToast(translate(getCurrentStoredLanguage(), 'toastx.routineCompleted', { name: updated.name }));
      });
    },
    [queueFeatureOp, runGuarded, showToast, todayKey, user]
  );

  const removeRoutine = useCallback(
    async (id: string) => {
      if (!user) return;
      await runGuarded(`routine_del_${id}`, async () => {
        const next = routinesRef.current.filter((r) => r.id !== id);
        routinesRef.current = next;
        setRoutines(next);
        writeJson(key(user.uid, 'routines'), next);
        queueFeatureOp(user.uid, { opId: generateSafeId('fop'), type: 'delete_routine', id });
        showToast(translate(getCurrentStoredLanguage(), 'toastx.routineDeleted'));
      });
    },
    [queueFeatureOp, runGuarded, showToast, user]
  );

  /* ---- Goals ---- */
  const upsertGoal = useCallback(
    async (input: Omit<Goal, 'id' | 'userId' | 'createdAt' | 'updatedAt'>, existingId?: string) => {
      if (!user) return false;
      const res = await runGuarded(`goal_save_${existingId ?? 'new'}`, async () => {
        const now = new Date().toISOString();
        const currentGoals = goalsRef.current;
        const prev = existingId ? currentGoals.find((g) => g.id === existingId) : undefined;
        const goal: Goal = {
          ...input,
          id: existingId ?? generateSafeId('gol'),
          userId: user.uid,
          name: sanitizeText(input.name, 100),
          description: sanitizeText(input.description, 400),
          unit: sanitizeText(input.unit, 24),
          milestones: input.milestones.slice(0, 20),
          linkedHabitIds: input.linkedHabitIds.slice(0, 10),
          createdAt: prev?.createdAt ?? now,
          updatedAt: now,
        };
        const next = prev ? currentGoals.map((g) => (g.id === goal.id ? goal : g)) : [goal, ...currentGoals];
        goalsRef.current = next;
        setGoals(next);
        writeJson(key(user.uid, 'goals'), next);
        queueFeatureOp(user.uid, { opId: generateSafeId('fop'), type: 'save_goal', goal });
        showToast(translate(getCurrentStoredLanguage(), 'toastx.goalSaved', { name: goal.name }));
        return true;
      });
      return Boolean(res.executed && res.value);
    },
    [queueFeatureOp, runGuarded, showToast, user]
  );

  const removeGoal = useCallback(
    async (id: string) => {
      if (!user) return;
      await runGuarded(`goal_del_${id}`, async () => {
        const next = goalsRef.current.filter((g) => g.id !== id);
        goalsRef.current = next;
        setGoals(next);
        writeJson(key(user.uid, 'goals'), next);
        queueFeatureOp(user.uid, { opId: generateSafeId('fop'), type: 'delete_goal', id });
        showToast(translate(getCurrentStoredLanguage(), 'toastx.goalDeleted'));
      });
    },
    [queueFeatureOp, runGuarded, showToast, user]
  );

  /* ---- Focus Sessions ---- */
  const recordFocusSession = useCallback(
    async (input: Omit<FocusSession, 'id' | 'userId'>) => {
      if (!user) return;
      await runGuarded('focus_save', async () => {
        const session: FocusSession = {
          ...input,
          id: generateSafeId('foc'),
          userId: user.uid,
          durationSec: Math.max(10, Math.min(14400, Math.round(input.durationSec))),
        };
        const next = [session, ...focusRef.current].slice(0, 150);
        focusRef.current = next;
        setFocusSessions(next);
        writeJson(key(user.uid, 'focus'), next);
        queueFeatureOp(user.uid, { opId: generateSafeId('fop'), type: 'save_focus', session });
        if (session.status === 'completed' && (session.mode === 'focus' || session.mode === 'custom')) {
          void trackEvent('focus_session_completed', { mode: session.mode, minutes: Math.round(session.durationSec / 60) });
          showToast(translate(getCurrentStoredLanguage(), 'toastx.focusSaved', { minutes: Math.round(session.durationSec / 60) }));
        }
      });
    },
    [queueFeatureOp, runGuarded, showToast, user]
  );

  /* ---- Personal Journal ---- */
  const upsertJournalEntry = useCallback(
    async (input: Omit<JournalEntry, 'id' | 'userId' | 'createdAt' | 'updatedAt'>, existingId?: string) => {
      if (!user) return false;
      const res = await runGuarded(`journal_save_${existingId ?? 'new'}`, async () => {
        const now = new Date().toISOString();
        const currentJournal = journalRef.current;
        const prev = existingId ? currentJournal.find((j) => j.id === existingId) : undefined;
        const entry: JournalEntry = {
          id: existingId ?? generateSafeId('jrn'),
          userId: user.uid,
          entryDate: prev?.entryDate ?? input.entryDate,
          mood: input.mood,
          energy: input.energy,
          prompt: sanitizeText(input.prompt, 160),
          content: sanitizeText(input.content, 4000),
          createdAt: prev?.createdAt ?? now,
          updatedAt: now,
        };
        const next = prev
          ? currentJournal.map((j) => (j.id === entry.id ? entry : j))
          : [entry, ...currentJournal].sort((a, b) => b.entryDate.localeCompare(a.entryDate));
        journalRef.current = next;
        setJournalEntries(next);
        writeJson(key(user.uid, 'journal'), next);
        queueFeatureOp(user.uid, { opId: generateSafeId('fop'), type: 'save_journal', entry });
        if (!prev) {
          void trackEvent('journal_entry_created', { mood: entry.mood, energy: entry.energy });
        }
        showToast(translate(getCurrentStoredLanguage(), prev ? 'toastx.journalUpdated' : 'toastx.journalSaved'));
        return true;
      });
      return Boolean(res.executed && res.value);
    },
    [queueFeatureOp, runGuarded, showToast, user]
  );

  const removeJournalEntry = useCallback(
    async (id: string) => {
      if (!user) return;
      await runGuarded(`journal_del_${id}`, async () => {
        const next = journalRef.current.filter((j) => j.id !== id);
        journalRef.current = next;
        setJournalEntries(next);
        writeJson(key(user.uid, 'journal'), next);
        queueFeatureOp(user.uid, { opId: generateSafeId('fop'), type: 'delete_journal', id });
        showToast(translate(getCurrentStoredLanguage(), 'toastx.journalDeleted'));
      });
    },
    [queueFeatureOp, runGuarded, showToast, user]
  );

  /* ---- Reminders ---- */
  const updateReminderSettings = useCallback(
    (patch: Partial<ReminderSettings>) => {
      if (!user) return;
      setReminderSettings((prev) => {
        const next = { ...prev, ...patch };
        writeJson(key(user.uid, 'reminders'), next);
        return next;
      });
      void trackEvent('reminder_settings_updated');
    },
    [user]
  );

  /* ---- Membership (All Features Free — Billing Inactive) ---- */
  const changeSubscriptionPlan = useCallback(
    async (_planId: SubscriptionPlanId) => {
      if (!user) return;
      await runGuarded('sub_change', async () => {
        const next: UserSubscription = {
          userId: user.uid,
          planId: 'free',
          status: 'active',
          priceAmount: 0,
          currency: 'USD',
          renewsAt: null,
          cancelAtPeriodEnd: false,
          provider: 'free_release',
          updatedAt: new Date().toISOString(),
        };
        subscriptionRef.current = next;
        setSubscription(next);
        writeJson(key(user.uid, 'subscription'), next);
        queueFeatureOp(user.uid, { opId: generateSafeId('fop'), type: 'save_subscription', subscription: next });
        showToast(translate(getCurrentStoredLanguage(), 'toastx.membershipFree'));
      });
    },
    [queueFeatureOp, runGuarded, showToast, user]
  );

  const cancelSubscription = useCallback(async () => {
    if (!user) return;
    await runGuarded('sub_cancel', async () => {
      showToast(tr(getCurrentStoredLanguage(), 'ctx.subNoPaid'));
    });
  }, [runGuarded, showToast, user]);

  const restoreSubscription = useCallback(async () => {
    if (!user) return;
    await runGuarded('sub_restore', async () => {
      const lang = getCurrentStoredLanguage();
      let remote: UserSubscription | null = null;
      if (navigator.onLine) {
        try {
          remote = await loadSubscription(user.uid);
        } catch {
          showToast(tr(lang, 'ctx.subCached'));
        }
      }
      const resolved: UserSubscription = {
        ...(remote ?? readJson<UserSubscription>(key(user.uid, 'subscription'), defaultSubscription(user.uid))),
        userId: user.uid,
        planId: 'free',
        status: 'active',
        priceAmount: 0,
        currency: 'USD',
        renewsAt: null,
        cancelAtPeriodEnd: false,
        provider: 'free_release',
      };
      subscriptionRef.current = resolved;
      setSubscription(resolved);
      writeJson(key(user.uid, 'subscription'), resolved);
      showToast(tr(lang, 'ctx.subVerified'));
    });
  }, [runGuarded, showToast, user]);

  /* ---- Social / Connections / Safety ---- */
  const refreshSocialData = useCallback(async () => {
    if (!user || !navigator.onLine) return;
    await runGuarded('social_refresh', async () => {
      try {
        const [profiles, reqs, myGroups, blocks] = await Promise.allSettled([
          loadDiscoverableProfiles(),
          loadConnectionRequests(user.uid),
          loadMyGroups(user.uid),
          loadBlockedUsers(user.uid),
        ]);
        if (profiles.status === 'fulfilled') setDiscoverableProfiles(profiles.value);
        if (reqs.status === 'fulfilled') setConnectionRequests(reqs.value);
        if (myGroups.status === 'fulfilled') setGroups(myGroups.value);
        if (blocks.status === 'fulfilled') setBlockedUsers(blocks.value);
      } catch {
        showToast(tr(getCurrentStoredLanguage(), 'ctx.socialRefreshFail'));
      }
    });
  }, [runGuarded, showToast, user]);

  const saveMyPublicProfile = useCallback(
    async (input: Omit<PublicProfile, 'userId' | 'updatedAt'>) => {
      if (!user) return;
      await runGuarded('public_profile_save', async () => {
        const lang = getCurrentStoredLanguage();
        const next: PublicProfile = {
          userId: user.uid,
          displayName: sanitizeText(input.displayName, 60) || 'Habimora Member',
          bio: sanitizeText(input.bio, 160),
          sharedHabits: input.sharedHabits.slice(0, 10).map((s) => sanitizeText(s, 60)).filter(Boolean),
          goals: input.goals.slice(0, 8).map((g) => sanitizeText(g, 40)).filter(Boolean),
          ageGroup: input.ageGroup,
          discoverable: input.discoverable,
          updatedAt: new Date().toISOString(),
        };
        try {
          if (navigator.onLine) await savePublicProfile(next);
          setMyPublicProfile(next);
          writeJson(key(user.uid, 'public_profile'), next);
          showToast(translate(lang, next.discoverable ? 'toastx.profileUpdated' : 'toastx.profileHidden'));
        } catch {
          showToast(tr(lang, 'ctx.publicProfileSaveFail'));
        }
      });
    },
    [runGuarded, showToast, user]
  );

  const removeMyPublicProfile = useCallback(async () => {
    if (!user) return;
    await runGuarded('public_profile_del', async () => {
      const lang = getCurrentStoredLanguage();
      try {
        if (navigator.onLine) await deletePublicProfile(user.uid);
        setMyPublicProfile(null);
        writeJson(key(user.uid, 'public_profile'), null);
        showToast(tr(lang, 'ctx.publicProfileRemove'));
      } catch {
        showToast(tr(lang, 'ctx.publicProfileRemoveFail'));
      }
    });
  }, [runGuarded, showToast, user]);

  const sendConnection = useCallback(
    async (targetUserId: string) => {
      if (!user || !targetUserId || targetUserId === user.uid) return;
      const lang = getCurrentStoredLanguage();
      const existing = connectionRequests.find(
        (r) =>
          (r.fromUserId === user.uid && r.toUserId === targetUserId) ||
          (r.toUserId === user.uid && r.fromUserId === targetUserId)
      );
      if (existing) {
        showToast(tr(lang, existing.status === 'accepted' ? 'ctx.alreadyConnected' : 'ctx.connectionExists'));
        return;
      }
      await runGuarded(`conn_send_${targetUserId}`, async () => {
        const now = new Date().toISOString();
        const req: ConnectionRequest = {
          id: generateSafeId('con'),
          fromUserId: user.uid,
          fromDisplayName: sanitizeText(myPublicProfile?.displayName || profile?.displayName || 'Habimora Member', 60),
          toUserId: targetUserId,
          status: 'pending',
          createdAt: now,
          updatedAt: now,
        };
        try {
          await createConnectionRequest(req);
          setConnectionRequests((prev) => [req, ...prev]);
          showToast(translate(lang, 'toastx.connectionSent'));
        } catch {
          showToast(tr(lang, 'ctx.connectionSendFail'));
        }
      });
    },
    [connectionRequests, myPublicProfile?.displayName, profile?.displayName, runGuarded, showToast, user]
  );

  const respondConnection = useCallback(
    async (requestId: string, status: 'accepted' | 'declined') => {
      await runGuarded(`conn_resp_${requestId}`, async () => {
        const lang = getCurrentStoredLanguage();
        try {
          await respondToConnectionRequest(requestId, status);
          setConnectionRequests((prev) =>
            prev.map((r) => (r.id === requestId ? { ...r, status, updatedAt: new Date().toISOString() } : r))
          );
          showToast(translate(lang, status === 'accepted' ? 'toastx.connectionAccepted' : 'toastx.connectionDeclined'));
        } catch {
          showToast(tr(lang, 'ctx.connectionUpdateFail'));
        }
      });
    },
    [runGuarded, showToast]
  );

  const cancelConnection = useCallback(
    async (requestId: string) => {
      await runGuarded(`conn_del_${requestId}`, async () => {
        const lang = getCurrentStoredLanguage();
        try {
          await deleteConnectionRequest(requestId);
          setConnectionRequests((prev) => prev.filter((r) => r.id !== requestId));
          showToast(translate(lang, 'toastx.connectionRemoved'));
        } catch {
          showToast(tr(lang, 'ctx.connectionRemoveFail'));
        }
      });
    },
    [runGuarded, showToast]
  );

  const blockAccount = useCallback(
    async (blockedUserId: string, displayName: string) => {
      if (!user) return;
      await runGuarded(`block_${blockedUserId}`, async () => {
        const lang = getCurrentStoredLanguage();
        try {
          const rec = await blockUser(user.uid, blockedUserId, displayName);
          setBlockedUsers((prev) => [rec, ...prev.filter((b) => b.blockedUserId !== blockedUserId)]);
          setDiscoverableProfiles((prev) => prev.filter((p) => p.userId !== blockedUserId));
          showToast(translate(lang, 'toastx.userBlocked', { name: displayName }));
        } catch {
          showToast(tr(lang, 'ctx.blockFail'));
        }
      });
    },
    [runGuarded, showToast, user]
  );

  const unblockAccount = useCallback(
    async (blockedUserId: string) => {
      if (!user) return;
      await runGuarded(`unblock_${blockedUserId}`, async () => {
        const lang = getCurrentStoredLanguage();
        try {
          await unblockUser(user.uid, blockedUserId);
          setBlockedUsers((prev) => prev.filter((b) => b.blockedUserId !== blockedUserId));
          showToast(translate(lang, 'toastx.userUnblocked'));
        } catch {
          showToast(tr(lang, 'ctx.unblockFail'));
        }
      });
    },
    [runGuarded, showToast, user]
  );

  const reportTarget = useCallback(
    async (targetType: SafetyReport['targetType'], targetId: string, reason: string, details: string) => {
      if (!user) return;
      await runGuarded(`report_${targetType}_${targetId}`, async () => {
        const lang = getCurrentStoredLanguage();
        const report: SafetyReport = {
          id: generateSafeId('rpt'),
          reporterId: user.uid,
          targetType,
          targetId,
          reason: sanitizeText(reason, 80),
          details: sanitizeText(details, 500),
          createdAt: new Date().toISOString(),
        };
        try {
          await submitSafetyReport(report);
          showToast(translate(lang, 'toastx.reportSubmitted'));
        } catch {
          showToast(tr(lang, 'ctx.reportFail'));
        }
      });
    },
    [runGuarded, showToast, user]
  );

  /* ---- Private Accountability Groups ---- */
  const createGroup = useCallback(
    async (input: { name: string; description: string; challengeName: string; challengeDays: number }) => {
      if (!user) return null;
      const res = await runGuarded('group_create', async () => {
        const lang = getCurrentStoredLanguage();
        const group: AccountabilityGroup = {
          id: generateSafeId('grp'),
          ownerId: user.uid,
          name: sanitizeText(input.name, 60),
          description: sanitizeText(input.description, 200),
          inviteCode: generateInviteCode(),
          memberIds: [user.uid],
          challengeName: sanitizeText(input.challengeName, 80),
          challengeDays: Math.max(1, Math.min(365, Math.round(input.challengeDays))),
          createdAt: new Date().toISOString(),
        };
        try {
          await createGroupWithInvite(group);
          setGroups((prev) => [group, ...prev]);
          showToast(translate(lang, 'toastx.groupCreated', { name: group.name }));
          return group;
        } catch {
          showToast(tr(lang, 'ctx.groupCreateFail'));
          return null;
        }
      });
      return res.executed ? (res.value ?? null) : null;
    },
    [runGuarded, showToast, user]
  );

  const joinGroup = useCallback(
    async (inviteCode: string) => {
      if (!user) return null;
      const res = await runGuarded('group_join', async () => {
        const group = await joinGroupByInviteCode(inviteCode, user.uid);
        setGroups((prev) => (prev.some((g) => g.id === group.id) ? prev : [group, ...prev]));
        showToast(translate(getCurrentStoredLanguage(), 'toastx.groupJoined', { name: group.name }));
        return group;
      });
      return res.executed ? (res.value ?? null) : null;
    },
    [runGuarded, showToast, user]
  );

  const leaveGroupById = useCallback(
    async (groupId: string) => {
      if (!user) return;
      await runGuarded(`group_leave_${groupId}`, async () => {
        const lang = getCurrentStoredLanguage();
        try {
          await leaveGroup(groupId, user.uid);
          setGroups((prev) => prev.filter((g) => g.id !== groupId));
          setGroupMessages((prev) => {
            const copy = { ...prev };
            delete copy[groupId];
            return copy;
          });
          showToast(translate(lang, 'toastx.groupLeft'));
        } catch {
          showToast(tr(lang, 'ctx.groupLeaveFail'));
        }
      });
    },
    [runGuarded, showToast, user]
  );

  const deleteGroupById = useCallback(
    async (group: AccountabilityGroup) => {
      await runGuarded(`group_del_${group.id}`, async () => {
        const lang = getCurrentStoredLanguage();
        try {
          await deleteGroupWithInvite(group);
          setGroups((prev) => prev.filter((g) => g.id !== group.id));
          setGroupMessages((prev) => {
            const copy = { ...prev };
            delete copy[group.id];
            return copy;
          });
          showToast(translate(lang, 'toastx.groupDeleted', { name: group.name }));
        } catch {
          showToast(tr(lang, 'ctx.groupDeleteFail'));
        }
      });
    },
    [runGuarded, showToast]
  );

  const fetchGroupMessages = useCallback(
    async (groupId: string) => {
      if (!navigator.onLine) return;
      try {
        const msgs = await loadGroupMessages(groupId);
        setGroupMessages((prev) => ({ ...prev, [groupId]: msgs }));
      } catch {
        showToast(tr(getCurrentStoredLanguage(), 'ctx.groupMessagesFail'));
      }
    },
    [showToast]
  );

  const postGroupMessage = useCallback(
    async (groupId: string, content: string) => {
      if (!user) return false;
      const clean = sanitizeText(content, 500);
      if (!clean) return false;
      const res = await runGuarded(`group_msg_${groupId}`, async () => {
        const msg: GroupMessage = {
          id: generateSafeId('msg'),
          groupId,
          senderId: user.uid,
          senderName: sanitizeText(myPublicProfile?.displayName || profile?.displayName || 'Habimora Member', 60),
          content: clean,
          createdAt: new Date().toISOString(),
        };
        try {
          await sendGroupMessage(msg);
          setGroupMessages((prev) => ({ ...prev, [groupId]: [...(prev[groupId] ?? []), msg] }));
          return true;
        } catch {
          showToast(tr(getCurrentStoredLanguage(), 'ctx.groupSendFail'));
          return false;
        }
      });
      return Boolean(res.executed && res.value);
    },
    [myPublicProfile?.displayName, profile?.displayName, runGuarded, showToast, user]
  );

  return (
    <FeaturesContext.Provider
      value={{
        loadingFeatures,
        featuresError,
        retryLoadFeatures,
        spaces,
        routines,
        goals,
        focusSessions,
        journalEntries,
        reminderSettings,
        subscription,
        myPublicProfile,
        discoverableProfiles,
        connectionRequests,
        blockedUsers,
        groups,
        groupMessages,
        isPending,
        upsertSpaceItem,
        removeSpaceItem,
        upsertRoutine,
        completeRoutineRun,
        removeRoutine,
        upsertGoal,
        removeGoal,
        recordFocusSession,
        upsertJournalEntry,
        removeJournalEntry,
        updateReminderSettings,
        changeSubscriptionPlan,
        cancelSubscription,
        restoreSubscription,
        refreshSocialData,
        saveMyPublicProfile,
        removeMyPublicProfile,
        sendConnection,
        respondConnection,
        cancelConnection,
        blockAccount,
        unblockAccount,
        reportTarget,
        createGroup,
        joinGroup,
        leaveGroupById,
        deleteGroupById,
        fetchGroupMessages,
        postGroupMessage,
      }}
    >
      {children}
    </FeaturesContext.Provider>
  );
};

export function useFeatures() {
  const ctx = useContext(FeaturesContext);
  if (!ctx) throw new Error('useFeatures must be used inside FeaturesProvider');
  return ctx;
}
