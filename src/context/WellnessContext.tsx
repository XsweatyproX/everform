import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  buildWidgetSnapshot,
  calculateDailyProgress,
  calculateOverallDailyStreak,
  calculateSleepConsistency,
  calculateSleepDurationMinutes,
  calculateStepTrends,
  calculateWeeklyWaterSummary,
  createDefaultWellnessProfile,
  DEFAULT_NOTIFICATION_CATEGORIES,
  estimateDistanceMeters,
  formatLocaleNumber,
  generateSafeId,
  getCurrentStoredLanguage,
  getLocalDateKey,
  getLocalTimeHHMM,
  getPersonalizedWellnessGuidance,
  getWeekday,
  isHabitScheduledOnDate,
  isWithinQuietHours,
  mergeStepReading,
  normalizeAppError,
  sanitizeText,
  timeToMinutes,
  tr,
  translate,
  type EverydayEssential,
  type HabimoraWidgetSnapshot,
  type GuidedActivity,
  type NormalizedAppError,
  type SleepDataSource,
  type SleepLog,
  type StepDataSource,
  type StepLog,
  type WaterLog,
  type WellnessGuidance,
  type WellnessProfile,
} from '../core';
import { useActionGuard } from '../hooks/useActionGuard';
import { detectActivityCapabilities, requestNativeStepSync, type ActivitySensorCapabilities } from '../services/activityBridge';
import {
  appendNotificationHistory,
  dispatchLocalNotification,
  getNotificationHistory,
  type NotificationHistoryItem,
} from '../services/healthReminders';
import { auth } from '../services/firebase';
import { readJson, writeJson } from '../services/webStorage';
import {
  loadSleepLogs,
  loadStepLogs,
  loadWaterLogs,
  loadWellnessProfile,
  saveSleepLog,
  saveStepLog,
  saveWaterLog,
  saveWellnessProfile,
} from '../services/wellnessRepo';
import { useApp } from './AppContext';
import { useFeatures } from './FeaturesContext';
import { useHealth } from './HealthContext';
import { useI18n } from './I18nContext';

const wKey = (uid: string, name: string) => `habimora_${uid}_${name}`;

type WellnessSyncOp =
  | { opId: string; type: 'save_profile'; profile: WellnessProfile }
  | { opId: string; type: 'save_water'; log: WaterLog }
  | { opId: string; type: 'save_step'; log: StepLog }
  | { opId: string; type: 'save_sleep'; log: SleepLog };

interface WellnessContextValue {
  loadingWellness: boolean;
  wellnessError: NormalizedAppError | null;
  retryLoadWellness: () => Promise<void>;
  wellnessProfile: WellnessProfile;
  guidance: WellnessGuidance;
  waterLogs: WaterLog[];
  todayWater: WaterLog | null;
  weeklyWater: ReturnType<typeof calculateWeeklyWaterSummary>;
  stepLogs: StepLog[];
  todaySteps: StepLog | null;
  weeklySteps: ReturnType<typeof calculateStepTrends>;
  monthlySteps: ReturnType<typeof calculateStepTrends>;
  sleepLogs: SleepLog[];
  todaySleep: SleepLog | null;
  weeklySleep: ReturnType<typeof calculateSleepConsistency>;
  activityCapabilities: ActivitySensorCapabilities;
  widgetSnapshot: HabimoraWidgetSnapshot;
  notificationHistory: NotificationHistoryItem[];
  pendingWellnessSync: number;
  completedActivityIdsToday: string[];
  isPending: (key: string) => boolean;

  updateWellnessProfile: (patch: Partial<Omit<WellnessProfile, 'userId'>>) => Promise<void>;
  logWater: (amountMl: number, dateKey?: string) => Promise<void>;
  undoLastWater: (dateKey?: string) => Promise<void>;
  setWaterGoal: (goalMl: number) => Promise<void>;
  logManualSteps: (steps: number, dateKey?: string) => Promise<void>;
  addSteps: (delta: number, source?: StepDataSource, options?: { silent?: boolean; dateKey?: string }) => void;
  syncNativeSteps: () => Promise<void>;
  saveSleepEntry: (input: {
    entryDate?: string;
    bedtime: string;
    wakeTime: string;
    windDownCompleted: boolean;
    source?: SleepDataSource;
    note?: string;
  }) => Promise<void>;
  activateEssentialHabit: (essential: EverydayEssential) => Promise<'created' | 'exists'>;
  markGuidedActivityComplete: (activity: GuidedActivity) => Promise<void>;
  refreshNotificationHistory: () => void;
}

const WellnessContext = createContext<WellnessContextValue | null>(null);

export const WellnessProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    user,
    profile,
    habits,
    entries,
    todayKey,
    isOnline,
    showToast,
    createHabit,
    toggleHabitCompletion,
  } = useApp();
  const { reminderSettings } = useFeatures();
  const { todaySlots: todayHealthSlots } = useHealth();
  const { runGuarded, isPending } = useActionGuard();

  const [wellnessProfile, setWellnessProfile] = useState<WellnessProfile>(() =>
    createDefaultWellnessProfile(user?.uid ?? 'local')
  );
  const [waterLogs, setWaterLogs] = useState<WaterLog[]>([]);
  const [stepLogs, setStepLogs] = useState<StepLog[]>([]);
  const [sleepLogs, setSleepLogs] = useState<SleepLog[]>([]);
  const [syncQueue, setSyncQueue] = useState<WellnessSyncOp[]>([]);
  const [loadingWellness, setLoadingWellness] = useState(false);
  const [wellnessError, setWellnessError] = useState<NormalizedAppError | null>(null);
  const [completedActivityIdsToday, setCompletedActivityIdsToday] = useState<string[]>([]);
  const [notificationHistory, setNotificationHistory] = useState<NotificationHistoryItem[]>([]);
  const flushingRef = useRef(false);
  const activeUidRef = useRef<string | null>(null);

  const wellnessProfileRef = useRef<WellnessProfile>(wellnessProfile);
  const waterLogsRef = useRef<WaterLog[]>([]);
  const stepLogsRef = useRef<StepLog[]>([]);
  const sleepLogsRef = useRef<SleepLog[]>([]);
  const completedActivitiesRef = useRef<string[]>([]);

  activeUidRef.current = user?.uid ?? null;
  wellnessProfileRef.current = wellnessProfile;
  waterLogsRef.current = waterLogs;
  stepLogsRef.current = stepLogs;
  sleepLogsRef.current = sleepLogs;
  completedActivitiesRef.current = completedActivityIdsToday;

  const { language } = useI18n();
  const activityCapabilities = useMemo(() => detectActivityCapabilities(language), [language]);

  // Keep daily guided activities bucket synchronized on user/day rollover without triggering remote fetches
  useEffect(() => {
    if (!user) {
      completedActivitiesRef.current = [];
      setCompletedActivityIdsToday([]);
      return;
    }
    const next = readJson<string[]>(wKey(user.uid, `activities_${todayKey}`), []);
    completedActivitiesRef.current = next;
    setCompletedActivityIdsToday(next);
  }, [todayKey, user]);

  const flushWellnessQueue = useCallback(async (uid: string, override?: WellnessSyncOp[]) => {
    if (flushingRef.current || !navigator.onLine || activeUidRef.current !== uid) return;
    const ops = override ?? readJson<WellnessSyncOp[]>(wKey(uid, 'wellness_queue'), []);
    if (ops.length === 0) return;
    flushingRef.current = true;
    const done = new Set<string>();
    try {
      for (const op of ops) {
        if (activeUidRef.current !== uid) break;
        try {
          if (op.type === 'save_profile') await saveWellnessProfile(op.profile);
          else if (op.type === 'save_water') await saveWaterLog(op.log);
          else if (op.type === 'save_step') await saveStepLog(op.log);
          else if (op.type === 'save_sleep') await saveSleepLog(op.log);
          done.add(op.opId);
        } catch {
          break;
        }
      }
      if (done.size > 0 && activeUidRef.current === uid) {
        setSyncQueue((prev) => {
          const rest = prev.filter((o) => !done.has(o.opId));
          writeJson(wKey(uid, 'wellness_queue'), rest);
          return rest;
        });
      }
    } finally {
      flushingRef.current = false;
    }
  }, []);

  const loadRemoteWellness = useCallback(
    async (uid: string, shouldCancel?: () => boolean) => {
      if (!navigator.onLine || activeUidRef.current !== uid) return;
      setLoadingWellness(true);
      setWellnessError(null);
      try {
        const cachedQueue = readJson<WellnessSyncOp[]>(wKey(uid, 'wellness_queue'), []);
        if (cachedQueue.length > 0) {
          await flushWellnessQueue(uid, cachedQueue);
        }
        if (shouldCancel?.() || activeUidRef.current !== uid) return;
        const [remProfile, remWater, remSteps, remSleep] = await Promise.all([
          loadWellnessProfile(uid),
          loadWaterLogs(uid, 60),
          loadStepLogs(uid, 60),
          loadSleepLogs(uid, 60),
        ]);
        if (shouldCancel?.() || activeUidRef.current !== uid) return;
        const queued = readJson<WellnessSyncOp[]>(wKey(uid, 'wellness_queue'), []);
        if (remProfile && !queued.some((q) => q.type === 'save_profile')) {
          const merged = { ...createDefaultWellnessProfile(uid), ...remProfile, userId: uid };
          wellnessProfileRef.current = merged;
          setWellnessProfile(merged);
          writeJson(wKey(uid, 'wellness_profile'), merged);
        }
        if (queued.every((q) => q.type !== 'save_water')) {
          waterLogsRef.current = remWater;
          setWaterLogs(remWater);
          writeJson(wKey(uid, 'water_logs'), remWater);
        }
        if (queued.every((q) => q.type !== 'save_step')) {
          stepLogsRef.current = remSteps;
          setStepLogs(remSteps);
          writeJson(wKey(uid, 'step_logs'), remSteps);
        }
        if (queued.every((q) => q.type !== 'save_sleep')) {
          sleepLogsRef.current = remSleep;
          setSleepLogs(remSleep);
          writeJson(wKey(uid, 'sleep_logs'), remSleep);
        }
      } catch (err) {
        if (!shouldCancel?.() && activeUidRef.current === uid) {
          setWellnessError(normalizeAppError(err, 'load'));
        }
      } finally {
        if (!shouldCancel?.()) setLoadingWellness(false);
      }
    },
    [flushWellnessQueue]
  );

  // Hydrate cache & fetch remote wellness docs when user signs in or reconnects
  useEffect(() => {
    if (!user) {
      const fallback = createDefaultWellnessProfile('local');
      wellnessProfileRef.current = fallback;
      waterLogsRef.current = [];
      stepLogsRef.current = [];
      sleepLogsRef.current = [];
      setWellnessProfile(fallback);
      setWaterLogs([]);
      setStepLogs([]);
      setSleepLogs([]);
      setSyncQueue([]);
      setNotificationHistory([]);
      setWellnessError(null);
      return;
    }

    const uid = user.uid;
    const cachedProfile = readJson<WellnessProfile | null>(wKey(uid, 'wellness_profile'), null);
    const resolvedProfile = cachedProfile
      ? { ...createDefaultWellnessProfile(uid), ...cachedProfile, userId: uid }
      : createDefaultWellnessProfile(uid);
    const cachedWater = readJson<WaterLog[]>(wKey(uid, 'water_logs'), []);
    const cachedSteps = readJson<StepLog[]>(wKey(uid, 'step_logs'), []);
    const cachedSleep = readJson<SleepLog[]>(wKey(uid, 'sleep_logs'), []);
    const cachedQueue = readJson<WellnessSyncOp[]>(wKey(uid, 'wellness_queue'), []);

    wellnessProfileRef.current = resolvedProfile;
    waterLogsRef.current = cachedWater;
    stepLogsRef.current = cachedSteps;
    sleepLogsRef.current = cachedSleep;

    setWellnessProfile(resolvedProfile);
    setWaterLogs(cachedWater);
    setStepLogs(cachedSteps);
    setSleepLogs(cachedSleep);
    setSyncQueue(cachedQueue);
    setNotificationHistory(getNotificationHistory(uid));

    if (!isOnline) return;
    let cancelled = false;
    void loadRemoteWellness(uid, () => cancelled);

    return () => {
      cancelled = true;
    };
  }, [isOnline, loadRemoteWellness, user]);

  const retryLoadWellness = useCallback(async () => {
    if (!user) return;
    await loadRemoteWellness(user.uid);
  }, [loadRemoteWellness, user]);

  // Enqueue coalesced offline writes
  const queueOp = useCallback((uid: string, op: WellnessSyncOp) => {
    if (activeUidRef.current !== uid) return;
    setSyncQueue((prev) => {
      const next = prev.filter((p) => {
        if (op.type === 'save_profile' && p.type === 'save_profile') return false;
        if (op.type === 'save_water' && p.type === 'save_water' && p.log.id === op.log.id) return false;
        if (op.type === 'save_step' && p.type === 'save_step' && p.log.id === op.log.id) return false;
        if (op.type === 'save_sleep' && p.type === 'save_sleep' && p.log.id === op.log.id) return false;
        return true;
      });
      const updated = [...next, op];
      writeJson(wKey(uid, 'wellness_queue'), updated);
      return updated;
    });
  }, []);

  // Flush queued writes when online
  useEffect(() => {
    if (!user || !isOnline || syncQueue.length === 0) return;
    void flushWellnessQueue(user.uid, syncQueue);
  }, [flushWellnessQueue, isOnline, syncQueue, user]);

  // Unified gentle wellness notifications (honors all categories, quiet hours, and catch-up windows)
  useEffect(() => {
    if (!user) return;
    const cats = { ...DEFAULT_NOTIFICATION_CATEGORIES, ...(reminderSettings.categories ?? {}) };
    if (!reminderSettings.browserEnabled) return;

    const tick = async () => {
      const now = new Date();
      const dateKey = getLocalDateKey(now, profile?.timezone);
      const hhmm = getLocalTimeHHMM(now, profile?.timezone);
      if (isWithinQuietHours(hhmm, reminderSettings.quietHoursStart, reminderSettings.quietHoursEnd)) return;

      const nowMin = timeToMinutes(hhmm);
      if (nowMin < 0) return;

      const isDueWithinWindow = (targetHHMM: string | null | undefined, windowMin = 10) => {
        if (!targetHHMM) return false;
        const targetMin = timeToMinutes(targetHHMM);
        return targetMin >= 0 && nowMin >= targetMin && nowMin <= targetMin + windowMin;
      };

      const dedupeStoreKey = wKey(user.uid, 'wellness_rem_fired');
      const fired = readJson<string[]>(dedupeStoreKey, []);
      const firedSet = new Set(fired);
      const newlyFired: string[] = [];

      const sendOnce = async (tag: string, category: string, title: string, body: string) => {
        if (firedSet.has(tag)) return;
        const ok = await dispatchLocalNotification(title, body, tag);
        if (ok) {
          firedSet.add(tag);
          newlyFired.push(tag);
          appendNotificationHistory(user.uid, { category, title, body });
          setNotificationHistory(getNotificationHistory(user.uid));
        }
      };

      const lang = getCurrentStoredLanguage();

      // Scheduled habit reminders
      if (cats.habits) {
        for (const h of habits) {
          if (h.status !== 'active' || !h.reminderEnabled || !h.reminderTime) continue;
          if (!isHabitScheduledOnDate(h, dateKey)) continue;
          const alreadyDone = entries.some(
            (e) => e.id === `${h.id}_${dateKey}` && e.completionStatus === 'completed'
          );
          if (alreadyDone) continue;
          if (isDueWithinWindow(h.reminderTime, 10)) {
            await sendOnce(
              `ef_hab_${h.id}_${dateKey}_${h.reminderTime}`,
              'Habits',
              tr(lang, 'ctx.notifHabitTitle', { name: h.name }),
              tr(lang, 'ctx.notifHabitBody', { time: h.reminderTime })
            );
          }
        }
      }

      // Hydration interval reminder between 08:00 and 21:00
      if (cats.water) {
        const intervalMin = Math.max(30, Math.min(360, reminderSettings.waterIntervalMin ?? 120));
        const todayWaterRec = waterLogsRef.current.find((l) => l.entryDate === dateKey);
        const goalMl = wellnessProfileRef.current.dailyWaterGoalMl;
        if ((todayWaterRec?.totalMl ?? 0) < goalMl && nowMin >= 480 && nowMin <= 1260) {
          const offset = nowMin - 480;
          if (offset % intervalMin <= 10) {
            const bucket = Math.floor(offset / intervalMin);
            await sendOnce(
              `ef_water_${dateKey}_${bucket}`,
              'Hydration',
              tr(lang, 'ctx.notifWaterTitle'),
              tr(lang, 'ctx.notifWaterBody')
            );
          }
        }
      }

      // Movement break prompt
      const moveTime = reminderSettings.movementBreakTime || '14:30';
      if (cats.exercise && isDueWithinWindow(moveTime, 10)) {
        await sendOnce(
          `ef_move_${dateKey}_${moveTime}`,
          'Exercise',
          tr(lang, 'ctx.notifMoveTitle'),
          tr(lang, 'ctx.notifMoveBody')
        );
      }

      // Evening hygiene prompt
      if (cats.hygiene && isDueWithinWindow('21:00', 10)) {
        await sendOnce(
          `ef_hygiene_${dateKey}`,
          'Hygiene',
          tr(lang, 'ctx.notifHygieneTitle'),
          tr(lang, 'ctx.notifHygieneBody')
        );
      }

      // Bedtime wind-down prompt
      const bedTime = reminderSettings.bedtimeReminderTime || wellnessProfile.preferredBedtime;
      if (cats.sleep && isDueWithinWindow(bedTime, 10)) {
        await sendOnce(
          `ef_sleep_${dateKey}_${bedTime}`,
          'Sleep',
          tr(lang, 'ctx.notifSleepTitle'),
          tr(lang, 'ctx.notifSleepBody')
        );
      }

      // Daily review prompt
      if (cats.routines && reminderSettings.dailyReviewEnabled && isDueWithinWindow(reminderSettings.dailyReviewTime, 10)) {
        await sendOnce(
          `ef_review_${dateKey}_${reminderSettings.dailyReviewTime}`,
          'Routines',
          tr(lang, 'ctx.notifReviewTitle'),
          tr(lang, 'ctx.notifReviewBody')
        );
      }

      // Weekly reflection prompt (Sundays at 19:00)
      if (cats.routines && reminderSettings.weeklyReviewEnabled && getWeekday(dateKey) === 0 && isDueWithinWindow('19:00', 10)) {
        await sendOnce(
          `ef_weekly_review_${dateKey}`,
          'Routines',
          tr(lang, 'ctx.notifWeeklyTitle'),
          tr(lang, 'ctx.notifWeeklyBody')
        );
      }

      if (newlyFired.length > 0) {
        writeJson(dedupeStoreKey, [...fired, ...newlyFired].slice(-120));
      }
    };

    void tick();
    const id = window.setInterval(() => void tick(), 45_000);
    return () => window.clearInterval(id);
  }, [entries, habits, profile?.timezone, reminderSettings, user, wellnessProfile.preferredBedtime]);

  const weeklyWater = useMemo(
    () => calculateWeeklyWaterSummary(waterLogs, todayKey, wellnessProfile.dailyWaterGoalMl),
    [todayKey, waterLogs, wellnessProfile.dailyWaterGoalMl]
  );

  const weeklySteps = useMemo(
    () => calculateStepTrends(stepLogs, todayKey, wellnessProfile.dailyStepGoal, 7),
    [stepLogs, todayKey, wellnessProfile.dailyStepGoal]
  );

  const monthlySteps = useMemo(
    () => calculateStepTrends(stepLogs, todayKey, wellnessProfile.dailyStepGoal, 30),
    [stepLogs, todayKey, wellnessProfile.dailyStepGoal]
  );

  const weeklySleep = useMemo(
    () => calculateSleepConsistency(sleepLogs, todayKey, 7),
    [sleepLogs, todayKey]
  );

  const guidance = useMemo(
    () => getPersonalizedWellnessGuidance(wellnessProfile, weeklySteps.averageSteps, language),
    [language, weeklySteps.averageSteps, wellnessProfile]
  );

  const todayWater = useMemo(
    () => waterLogs.find((l) => l.entryDate === todayKey) ?? null,
    [todayKey, waterLogs]
  );
  const todaySteps = useMemo(
    () => stepLogs.find((l) => l.entryDate === todayKey) ?? null,
    [todayKey, stepLogs]
  );
  const todaySleep = useMemo(
    () => sleepLogs.find((l) => l.entryDate === todayKey) ?? null,
    [todayKey, sleepLogs]
  );

  const weekStartsOn = profile?.weekStartsOn ?? 1;
  const widgetSnapshot = useMemo<HabimoraWidgetSnapshot>(() => {
    const progress = calculateDailyProgress(habits, entries, todayKey, weekStartsOn);
    const streak = calculateOverallDailyStreak(habits, entries, todayKey, weekStartsOn);
    const todayHabits = habits
      .filter((h) => h.status === 'active' && isHabitScheduledOnDate(h, todayKey))
      .map((h) => ({
        id: h.id,
        name: h.name,
        completed: entries.some((e) => e.id === `${h.id}_${todayKey}` && e.completionStatus === 'completed'),
      }));

    return buildWidgetSnapshot({
      dateKey: todayKey,
      dailyProgress: progress,
      currentStreak: streak.current,
      todayHabits,
      waterMl: todayWater?.totalMl ?? 0,
      waterGoalMl: wellnessProfile.dailyWaterGoalMl,
      stepsCount: todaySteps?.steps ?? 0,
      stepsGoal: wellnessProfile.dailyStepGoal,
      stepsSource: todaySteps?.source ?? activityCapabilities.activeSource,
      todayHealthSlots,
      preferredBedtime: wellnessProfile.preferredBedtime,
      windDownDone: Boolean(todaySleep?.windDownCompleted),
    });
  }, [
    activityCapabilities.activeSource,
    entries,
    habits,
    todayHealthSlots,
    todayKey,
    todaySleep?.windDownCompleted,
    todaySteps?.source,
    todaySteps?.steps,
    todayWater?.totalMl,
    weekStartsOn,
    wellnessProfile.dailyStepGoal,
    wellnessProfile.dailyWaterGoalMl,
    wellnessProfile.preferredBedtime,
  ]);

  // Persist privacy-safe snapshot for native WebView/App Group/SharedPreferences bridges
  useEffect(() => {
    if (!user) return;
    writeJson('habimora_widget_snapshot', widgetSnapshot);
    (window as unknown as { __EVERFORM_WIDGET_SNAPSHOT__?: HabimoraWidgetSnapshot }).__EVERFORM_WIDGET_SNAPSHOT__ =
      widgetSnapshot;
  }, [user, widgetSnapshot]);

  const updateWellnessProfile = useCallback(
    async (patch: Partial<Omit<WellnessProfile, 'userId'>>) => {
      if (!user) return;
      await runGuarded('wellness_profile_save', async () => {
        const current = wellnessProfileRef.current;
        const next: WellnessProfile = {
          ...current,
          ...patch,
          userId: user.uid,
          accessibilityNote: sanitizeText(patch.accessibilityNote ?? current.accessibilityNote, 240),
          dailyWaterGoalMl: Math.max(250, Math.min(8000, Math.round(patch.dailyWaterGoalMl ?? current.dailyWaterGoalMl))),
          dailyStepGoal: Math.max(500, Math.min(50000, Math.round(patch.dailyStepGoal ?? current.dailyStepGoal))),
          updatedAt: new Date().toISOString(),
        };
        wellnessProfileRef.current = next;
        setWellnessProfile(next);
        writeJson(wKey(user.uid, 'wellness_profile'), next);
        queueOp(user.uid, { opId: generateSafeId('wop'), type: 'save_profile', profile: next });
        showToast(tr(getCurrentStoredLanguage(), 'ctx.wellnessSaved'));
      });
    },
    [queueOp, runGuarded, showToast, user]
  );

  const logWater = useCallback(
    async (amountMl: number, dateKey = todayKey) => {
      if (!user) return;
      const safeMl = Math.max(25, Math.min(2000, Math.round(amountMl)));
      await runGuarded(`water_${dateKey}`, async () => {
        const now = new Date().toISOString();
        const currentLogs = waterLogsRef.current;
        const existing = currentLogs.find((l) => l.entryDate === dateKey);
        const entry = { id: generateSafeId('wtr'), amountMl: safeMl, loggedAt: now };
        const nextEntries = [...(existing?.entries ?? []), entry].slice(-40);
        const nextTotal = Math.min(15000, (existing?.totalMl ?? 0) + safeMl);
        const log: WaterLog = {
          id: dateKey,
          userId: user.uid,
          entryDate: dateKey,
          totalMl: nextTotal,
          goalMl: wellnessProfileRef.current.dailyWaterGoalMl,
          entries: nextEntries,
          updatedAt: now,
        };
        const nextLogs = existing
          ? currentLogs.map((l) => (l.id === dateKey ? log : l))
          : [log, ...currentLogs];
        waterLogsRef.current = nextLogs;
        setWaterLogs(nextLogs);
        writeJson(wKey(user.uid, 'water_logs'), nextLogs);
        queueOp(user.uid, { opId: generateSafeId('wop'), type: 'save_water', log });
        const lang = getCurrentStoredLanguage();
        showToast(translate(lang, 'toastx.waterLogged', { ml: formatLocaleNumber(lang, safeMl) }));
      });
    },
    [queueOp, runGuarded, showToast, todayKey, user]
  );

  const undoLastWater = useCallback(
    async (dateKey = todayKey) => {
      if (!user) return;
      const existingCheck = waterLogsRef.current.find((l) => l.entryDate === dateKey);
      if (!existingCheck || existingCheck.entries.length === 0) return;
      await runGuarded(`water_undo_${dateKey}`, async () => {
        const currentLogs = waterLogsRef.current;
        const existing = currentLogs.find((l) => l.entryDate === dateKey);
        if (!existing || existing.entries.length === 0) return;
        const removed = existing.entries[existing.entries.length - 1];
        const nextEntries = existing.entries.slice(0, -1);
        const log: WaterLog = {
          ...existing,
          totalMl: Math.max(0, existing.totalMl - removed.amountMl),
          entries: nextEntries,
          updatedAt: new Date().toISOString(),
        };
        const nextLogs = currentLogs.map((l) => (l.id === dateKey ? log : l));
        waterLogsRef.current = nextLogs;
        setWaterLogs(nextLogs);
        writeJson(wKey(user.uid, 'water_logs'), nextLogs);
        queueOp(user.uid, { opId: generateSafeId('wop'), type: 'save_water', log });
        const lang = getCurrentStoredLanguage();
        showToast(translate(lang, 'toastx.waterRemoved', { ml: formatLocaleNumber(lang, removed.amountMl) }));
      });
    },
    [queueOp, runGuarded, showToast, todayKey, user]
  );

  const setWaterGoal = useCallback(
    async (goalMl: number) => {
      await updateWellnessProfile({ dailyWaterGoalMl: goalMl });
    },
    [updateWellnessProfile]
  );

  const upsertStepRecord = useCallback(
    (uid: string, dateKey: string, steps: number, source: StepDataSource, dedupeKey: string) => {
      const safeSteps = Math.max(0, Math.min(150000, Math.round(steps)));
      const incoming: StepLog = {
        id: dateKey,
        userId: uid,
        entryDate: dateKey,
        steps: safeSteps,
        goalSteps: wellnessProfileRef.current.dailyStepGoal,
        distanceMeters: estimateDistanceMeters(safeSteps),
        source,
        dedupeKey: sanitizeText(dedupeKey, 80),
        updatedAt: new Date().toISOString(),
      };
      const currentLogs = stepLogsRef.current;
      const existing = currentLogs.find((l) => l.entryDate === dateKey) ?? null;
      const merged = mergeStepReading(existing, incoming);
      const nextLogs = existing
        ? currentLogs.map((l) => (l.id === dateKey ? merged : l))
        : [merged, ...currentLogs];
      stepLogsRef.current = nextLogs;
      setStepLogs(nextLogs);
      writeJson(wKey(uid, 'step_logs'), nextLogs);
      queueOp(uid, { opId: generateSafeId('wop'), type: 'save_step', log: merged });
      return merged;
    },
    [queueOp]
  );

  const logManualSteps = useCallback(
    async (steps: number, dateKey = todayKey) => {
      if (!user) return;
      await runGuarded(`steps_${dateKey}`, async () => {
        const res = upsertStepRecord(user.uid, dateKey, steps, 'manual', `manual_${dateKey}`);
        const lang = getCurrentStoredLanguage();
        if (res.source !== 'manual') {
          showToast(tr(lang, 'ctx.wellnessKeptNative'));
        } else {
          showToast(tr(lang, 'ctx.wellnessStepsManual', { steps: formatLocaleNumber(lang, res.steps) }));
        }
      });
    },
    [runGuarded, showToast, todayKey, upsertStepRecord, user]
  );

  const addSteps = useCallback(
    (delta: number, source: StepDataSource = 'manual', options?: { silent?: boolean; dateKey?: string }) => {
      if (!user || !Number.isFinite(delta) || delta <= 0) return;
      const dateKey = options?.dateKey ?? todayKey;
      const current = stepLogsRef.current.find((l) => l.entryDate === dateKey)?.steps ?? 0;
      const nextTotal = Math.min(150000, current + Math.round(delta));
      const res = upsertStepRecord(user.uid, dateKey, nextTotal, source, `${source}_${dateKey}`);
      if (!options?.silent) {
        const lang = getCurrentStoredLanguage();
        showToast(
          tr(lang, 'ctx.wellnessStepsAdded', {
            delta: formatLocaleNumber(lang, Math.round(delta)),
            total: formatLocaleNumber(lang, res.steps),
          })
        );
      }
    },
    [showToast, todayKey, upsertStepRecord, user]
  );

  const syncNativeSteps = useCallback(async () => {
    if (!user) return;
    await runGuarded('steps_native_sync', async () => {
      const result = await requestNativeStepSync();
      if (!result.ok) {
        showToast(result.message);
        return;
      }
      upsertStepRecord(user.uid, todayKey, result.steps, result.source, result.dedupeKey);
      const lang = getCurrentStoredLanguage();
      showToast(tr(lang, 'ctx.wellnessStepsSynced', { steps: formatLocaleNumber(lang, result.steps) }));
    });
  }, [runGuarded, showToast, todayKey, upsertStepRecord, user]);

  const saveSleepEntry = useCallback(
    async (input: {
      entryDate?: string;
      bedtime: string;
      wakeTime: string;
      windDownCompleted: boolean;
      source?: SleepDataSource;
      note?: string;
    }) => {
      if (!user) return;
      const dateKey = input.entryDate ?? todayKey;
      await runGuarded(`sleep_${dateKey}`, async () => {
        const durationMinutes = calculateSleepDurationMinutes(input.bedtime, input.wakeTime);
        const log: SleepLog = {
          id: dateKey,
          userId: user.uid,
          entryDate: dateKey,
          bedtime: input.bedtime,
          wakeTime: input.wakeTime,
          durationMinutes,
          windDownCompleted: input.windDownCompleted,
          source: input.source ?? 'manual',
          note: sanitizeText(input.note ?? '', 300),
          updatedAt: new Date().toISOString(),
        };
        const currentLogs = sleepLogsRef.current;
        const exists = currentLogs.some((l) => l.id === dateKey);
        const nextLogs = exists ? currentLogs.map((l) => (l.id === dateKey ? log : l)) : [log, ...currentLogs];
        sleepLogsRef.current = nextLogs;
        setSleepLogs(nextLogs);
        writeJson(wKey(user.uid, 'sleep_logs'), nextLogs);
        queueOp(user.uid, { opId: generateSafeId('wop'), type: 'save_sleep', log });
        showToast(translate(getCurrentStoredLanguage(), 'toastx.sleepSaved'));
      });
    },
    [queueOp, runGuarded, showToast, todayKey, user]
  );

  const activateEssentialHabit = useCallback(
    async (essential: EverydayEssential): Promise<'created' | 'exists'> => {
      const normalized = essential.name.trim().toLowerCase();
      const already = habits.some(
        (h) => h.status !== 'archived' && h.name.trim().toLowerCase() === normalized
      );
      if (already) {
        showToast(tr(getCurrentStoredLanguage(), 'ctx.wellnessEssentialExists', { name: essential.name }));
        return 'exists';
      }
      await createHabit({
        name: essential.name,
        description: essential.description,
        reason: '',
        categoryId: essential.habitCategoryId,
        icon: essential.icon,
        accent: 'coral',
        habitType: essential.habitType,
        targetValue: essential.targetValue,
        targetUnit: essential.targetUnit,
        frequencyType: 'daily',
        scheduleConfig: {
          timeOfDay: essential.period,
          reminderTime: essential.suggestedReminderTime,
        },
        startDate: todayKey,
        endDate: null,
        status: 'active',
        isFavorite: false,
        reminderEnabled: Boolean(essential.suggestedReminderTime),
        reminderTime: essential.suggestedReminderTime,
      });
      return 'created';
    },
    [createHabit, habits, showToast, todayKey]
  );

  const markGuidedActivityComplete = useCallback(
    async (activity: GuidedActivity) => {
      if (!user) return;
      const next = Array.from(new Set([...completedActivitiesRef.current, activity.id]));
      completedActivitiesRef.current = next;
      setCompletedActivityIdsToday(next);
      writeJson(wKey(user.uid, `activities_${todayKey}`), next);

      // Gently complete matching active habit if present and not yet done today
      const matching = habits.find(
        (h) => h.status === 'active' && h.name.trim().toLowerCase() === activity.linkedHabitName.toLowerCase()
      );
      if (matching) {
        const done = entries.some(
          (e) => e.id === `${matching.id}_${todayKey}` && e.completionStatus === 'completed'
        );
        if (!done) {
          await toggleHabitCompletion(matching.id, todayKey);
        }
      }
      showToast(tr(getCurrentStoredLanguage(), 'ctx.wellnessActivityDone', { title: activity.title }));
    },
    [entries, habits, showToast, todayKey, toggleHabitCompletion, user]
  );

  const refreshNotificationHistory = useCallback(() => {
    if (!user) return;
    setNotificationHistory(getNotificationHistory(user.uid));
  }, [user]);

  const value = useMemo<WellnessContextValue>(
    () => ({
      loadingWellness,
      wellnessError,
      retryLoadWellness,
      wellnessProfile,
      guidance,
      waterLogs,
      todayWater,
      weeklyWater,
      stepLogs,
      todaySteps,
      weeklySteps,
      monthlySteps,
      sleepLogs,
      todaySleep,
      weeklySleep,
      activityCapabilities,
      widgetSnapshot,
      notificationHistory,
      pendingWellnessSync: syncQueue.length,
      completedActivityIdsToday,
      isPending,
      updateWellnessProfile,
      logWater,
      undoLastWater,
      setWaterGoal,
      logManualSteps,
      addSteps,
      syncNativeSteps,
      saveSleepEntry,
      activateEssentialHabit,
      markGuidedActivityComplete,
      refreshNotificationHistory,
    }),
    [
      activateEssentialHabit,
      activityCapabilities,
      addSteps,
      completedActivityIdsToday,
      guidance,
      isPending,
      loadingWellness,
      logManualSteps,
      logWater,
      markGuidedActivityComplete,
      monthlySteps,
      notificationHistory,
      refreshNotificationHistory,
      retryLoadWellness,
      saveSleepEntry,
      setWaterGoal,
      sleepLogs,
      stepLogs,
      syncNativeSteps,
      syncQueue.length,
      todaySleep,
      todaySteps,
      todayWater,
      undoLastWater,
      updateWellnessProfile,
      waterLogs,
      weeklySleep,
      weeklySteps,
      weeklyWater,
      wellnessError,
      wellnessProfile,
      widgetSnapshot,
    ]
  );

  return <WellnessContext.Provider value={value}>{children}</WellnessContext.Provider>;
};

export function useWellness() {
  const ctx = useContext(WellnessContext);
  if (!ctx) throw new Error('useWellness must be used within WellnessProvider');
  return ctx;
}
