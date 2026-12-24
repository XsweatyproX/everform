import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  CURATED_EXERCISES,
  PREMADE_WORKOUT_ROUTINES,
  calculateSessionElapsedSec,
  computePersonalRecords,
  detectNewRecordsForSession,
  generateSafeId,
  getCurrentStoredLanguage,
  getPreviousExerciseLogs,
  tr,
  translate,
  type ActiveRestTimerState,
  type DetectedRecordBreak,
  type ExerciseDefinition,
  type PersonalRecord,
  type RoutineCollection,
  type WeekdayNumber,
  type WeightUnit,
  type WorkoutRoutine,
  type WorkoutRoutineExercise,
  type WorkoutScheduleEntry,
  type WorkoutSession,
  type WorkoutSessionExercise,
  type WorkoutSetLog,
} from '../core';
import { trackEvent } from '../services/analytics';
import {
  deleteCustomExercise,
  deleteWorkoutRoutine,
  deleteWorkoutSession,
  loadAllWorkoutData,
  saveCustomExercise,
  saveWorkoutRoutine,
  saveWorkoutSchedule,
  saveWorkoutSession,
} from '../services/workoutRepo';
import { readJson, writeJson } from '../services/webStorage';
import { useApp } from './AppContext';
import { useCelebration } from './CelebrationContext';

type WorkoutSyncStatus = 'idle' | 'syncing' | 'saved_locally' | 'synced' | 'error';

interface WorkoutPendingOp {
  opId: string;
  userId: string;
  kind:
    | 'save_routine'
    | 'delete_routine'
    | 'save_exercise'
    | 'delete_exercise'
    | 'save_session'
    | 'delete_session'
    | 'save_schedule';
  entityId: string;
  payload: unknown;
}

export interface FinishedWorkoutSummary {
  session: WorkoutSession;
  newRecords: DetectedRecordBreak[];
  offerHabitLink: boolean;
}

export interface PlannedWorkoutResolution {
  dateKey: string;
  routine: WorkoutRoutine | null;
  scheduleEntry: WorkoutScheduleEntry | null;
}

interface WorkoutContextValue {
  weightUnit: WeightUnit;
  setWeightUnit: (unit: WeightUnit) => Promise<void>;
  routines: WorkoutRoutine[];
  customExercises: ExerciseDefinition[];
  allExercises: ExerciseDefinition[];
  exercisesById: Map<string, ExerciseDefinition>;
  favoriteExerciseIds: string[];
  recentExerciseIds: string[];
  toggleFavoriteExercise: (exerciseId: string) => void;
  sessions: WorkoutSession[];
  schedules: WorkoutScheduleEntry[];
  personalRecords: Record<string, PersonalRecord>;
  activeSession: WorkoutSession | null;
  workoutOverlayOpen: boolean;
  restTimer: ActiveRestTimerState | null;
  restSoundEnabled: boolean;
  setRestSoundEnabled: (v: boolean) => void;
  syncStatus: WorkoutSyncStatus;
  lastFinishedSummary: FinishedWorkoutSummary | null;
  dismissFinishedSummary: () => void;
  confirmHabitLinkForFinishedWorkout: (habitId: string | null, rememberChoice: boolean) => Promise<void>;

  getPlannedForDate: (dateKey: string) => PlannedWorkoutResolution;
  planWorkoutForDate: (dateKey: string, routineId: string) => Promise<void>;
  skipPlannedWorkout: (dateKey: string) => Promise<void>;
  postponePlannedWorkout: (fromDateKey: string, toDateKey: string) => Promise<void>;

  saveRoutine: (routine: WorkoutRoutine) => Promise<WorkoutRoutine>;
  createRoutine: (input: {
    name: string;
    description: string;
    collection: RoutineCollection;
    estimatedMinutes: number;
    scheduledWeekdays: WeekdayNumber[];
    exercises: WorkoutRoutineExercise[];
  }) => Promise<WorkoutRoutine | null>;
  duplicateRoutine: (routineId: string) => Promise<WorkoutRoutine | null>;
  archiveRoutine: (routineId: string, archived: boolean) => Promise<void>;
  deleteRoutineById: (routineId: string) => Promise<void>;
  clonePremadeToCustom: (premadeId: string) => Promise<WorkoutRoutine | null>;

  createCustomExercise: (input: Omit<ExerciseDefinition, 'id' | 'isCustom' | 'userId' | 'createdAt' | 'updatedAt'>) => Promise<ExerciseDefinition | null>;
  deleteCustomExerciseById: (exerciseId: string) => Promise<void>;

  startWorkout: (opts: {
    routine?: WorkoutRoutine | null;
    dateKey?: string;
    customName?: string;
    replaceExisting?: boolean;
  }) => 'started' | 'conflict';
  pauseActiveWorkout: () => void;
  resumeActiveWorkout: () => void;
  minimizeWorkoutOverlay: () => void;
  expandWorkoutOverlay: () => void;
  cancelActiveWorkout: () => void;
  addExerciseToActiveWorkout: (ex: ExerciseDefinition) => void;
  removeExerciseFromActiveWorkout: (sessionExerciseId: string) => void;
  replaceExerciseInActiveWorkout: (sessionExerciseId: string, nextEx: ExerciseDefinition) => void;
  reorderActiveExercises: (fromIndex: number, toIndex: number) => void;
  updateActiveExerciseNotes: (sessionExerciseId: string, notes: string) => void;
  toggleSupersetWithNext: (sessionExerciseId: string, rounds?: number) => void;
  updateSupersetRounds: (groupId: string, rounds: number) => void;
  addSetToActiveExercise: (sessionExerciseId: string, isWarmup?: boolean) => void;
  removeSetFromActiveExercise: (sessionExerciseId: string, setId: string) => void;
  updateActiveSet: (sessionExerciseId: string, setId: string, patch: Partial<WorkoutSetLog>) => void;
  toggleActiveSetComplete: (sessionExerciseId: string, setId: string, originEl?: HTMLElement | null) => void;

  startRestTimer: (exerciseId: string, exerciseName: string, setNumber: number, totalSec: number) => void;
  adjustRestTimer: (deltaSec: number) => void;
  pauseRestTimer: () => void;
  resumeRestTimer: () => void;
  skipRestTimer: () => void;
  restartRestTimer: () => void;

  finishActiveWorkout: () => Promise<void>;
  updateCompletedSession: (session: WorkoutSession) => Promise<void>;
  deleteCompletedSessionById: (sessionId: string) => Promise<void>;
  repeatWorkoutSession: (session: WorkoutSession, replaceExisting?: boolean) => 'started' | 'conflict';
}

const WorkoutContext = createContext<WorkoutContextValue | null>(null);

const wKey = (uid: string, name: string) => `habimora_${uid}_wrk_${name}`;

function playRestFinishBeep() {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    [659.25, 880].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.11);
      gain.gain.setValueAtTime(0.0001, now + i * 0.11);
      gain.gain.exponentialRampToValueAtTime(0.06, now + i * 0.11 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.11 + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.11);
      osc.stop(now + i * 0.11 + 0.25);
    });
    window.setTimeout(() => void ctx.close().catch(() => {}), 600);
  } catch {
    // Ignore audio context errors
  }
}

export const WorkoutProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, profile, habits, entries, todayKey, updateProfile, toggleHabitCompletion, showToast } = useApp();
  const { triggerCelebration } = useCelebration();

  const [routines, setRoutines] = useState<WorkoutRoutine[]>([]);
  const [customExercises, setCustomExercises] = useState<ExerciseDefinition[]>([]);
  const [sessions, setSessions] = useState<WorkoutSession[]>([]);
  const [schedules, setSchedules] = useState<WorkoutScheduleEntry[]>([]);
  const [favoriteExerciseIds, setFavoriteExerciseIds] = useState<string[]>([]);
  const [activeSession, setActiveSession] = useState<WorkoutSession | null>(null);
  const [workoutOverlayOpen, setWorkoutOverlayOpen] = useState(false);
  const [restTimer, setRestTimer] = useState<ActiveRestTimerState | null>(null);
  const [restSoundEnabled, setRestSoundEnabledState] = useState(true);
  const [syncStatus, setSyncStatus] = useState<WorkoutSyncStatus>('idle');
  const [lastFinishedSummary, setLastFinishedSummary] = useState<FinishedWorkoutSummary | null>(null);

  const uidRef = useRef<string | null>(null);
  const restAlertedRef = useRef<string | null>(null);
  const activeSessionRef = useRef<WorkoutSession | null>(null);
  activeSessionRef.current = activeSession;
  const sessionsRef = useRef<WorkoutSession[]>([]);
  sessionsRef.current = sessions;

  const weightUnit: WeightUnit = profile?.weightUnit ?? 'kg';
  const setWeightUnit = useCallback(
    async (unit: WeightUnit) => {
      await updateProfile({ weightUnit: unit });
    },
    [updateProfile]
  );

  // Combine user routines + uncloned premade templates cleanly
  const effectiveRoutines = useMemo(() => {
    const userIds = new Set(routines.map((r) => r.id));
    const premades = PREMADE_WORKOUT_ROUTINES.filter((p) => !userIds.has(p.id));
    return [...routines, ...premades];
  }, [routines]);

  const allExercises = useMemo(() => {
    return [...customExercises, ...CURATED_EXERCISES];
  }, [customExercises]);

  const exercisesById = useMemo(() => {
    return new Map(allExercises.map((e) => [e.id, e]));
  }, [allExercises]);

  const recentExerciseIds = useMemo(() => {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const s of sessions) {
      for (const ex of s.exercises) {
        if (!seen.has(ex.exerciseId)) {
          seen.add(ex.exerciseId);
          out.push(ex.exerciseId);
          if (out.length >= 10) return out;
        }
      }
    }
    return out;
  }, [sessions]);

  const personalRecords = useMemo(() => computePersonalRecords(sessions), [sessions]);

  // Queue flush helper for workout mutations
  const flushWorkoutQueue = useCallback(async (uid: string) => {
    const queue = readJson<WorkoutPendingOp[]>(wKey(uid, 'queue'), []);
    if (queue.length === 0) {
      setSyncStatus(navigator.onLine ? 'synced' : 'saved_locally');
      return;
    }
    if (!navigator.onLine) {
      setSyncStatus('saved_locally');
      return;
    }
    setSyncStatus('syncing');
    const remaining: WorkoutPendingOp[] = [];
    for (const op of queue) {
      if (op.userId !== uid) continue;
      try {
        switch (op.kind) {
          case 'save_routine':
            await saveWorkoutRoutine(op.payload as WorkoutRoutine);
            break;
          case 'delete_routine':
            await deleteWorkoutRoutine(uid, op.entityId);
            break;
          case 'save_exercise':
            await saveCustomExercise(uid, op.payload as ExerciseDefinition);
            break;
          case 'delete_exercise':
            await deleteCustomExercise(uid, op.entityId);
            break;
          case 'save_session':
            await saveWorkoutSession(op.payload as WorkoutSession);
            break;
          case 'delete_session':
            await deleteWorkoutSession(uid, op.entityId);
            break;
          case 'save_schedule':
            await saveWorkoutSchedule(op.payload as WorkoutScheduleEntry);
            break;
        }
      } catch {
        remaining.push(op);
      }
    }
    writeJson(wKey(uid, 'queue'), remaining);
    setSyncStatus(remaining.length === 0 ? 'synced' : 'error');
  }, []);

  const enqueueOp = useCallback(
    (op: Omit<WorkoutPendingOp, 'opId'>) => {
      if (!user) return;
      const uid = user.uid;
      const current = readJson<WorkoutPendingOp[]>(wKey(uid, 'queue'), []);
      const filtered = current.filter((x) => !(x.kind === op.kind && x.entityId === op.entityId));
      const next = [...filtered, { ...op, opId: generateSafeId('wop') }];
      writeJson(wKey(uid, 'queue'), next);
      if (navigator.onLine) {
        void flushWorkoutQueue(uid);
      } else {
        setSyncStatus('saved_locally');
      }
    },
    [flushWorkoutQueue, user]
  );

  // Hydrate from local cache immediately, then sync remote data
  useEffect(() => {
    if (!user) {
      uidRef.current = null;
      setRoutines([]);
      setCustomExercises([]);
      setSessions([]);
      setSchedules([]);
      setActiveSession(null);
      setRestTimer(null);
      setWorkoutOverlayOpen(false);
      return;
    }

    const uid = user.uid;
    uidRef.current = uid;
    setRoutines(readJson<WorkoutRoutine[]>(wKey(uid, 'routines'), []));
    setCustomExercises(readJson<ExerciseDefinition[]>(wKey(uid, 'custom_ex'), []));
    setSessions(readJson<WorkoutSession[]>(wKey(uid, 'sessions'), []));
    setSchedules(readJson<WorkoutScheduleEntry[]>(wKey(uid, 'schedules'), []));
    setFavoriteExerciseIds(readJson<string[]>(wKey(uid, 'fav_ex'), []));
    setRestSoundEnabledState(readJson<boolean>(wKey(uid, 'rest_sound'), true));

    const cachedActive = readJson<WorkoutSession | null>(wKey(uid, 'active_workout'), null);
    if (cachedActive && cachedActive.status === 'in_progress') {
      setActiveSession(cachedActive);
    } else {
      setActiveSession(null);
    }
    const cachedTimer = readJson<ActiveRestTimerState | null>(wKey(uid, 'rest_timer'), null);
    if (cachedTimer) {
      const rem =
        cachedTimer.pausedRemainingSec !== null
          ? cachedTimer.pausedRemainingSec
          : cachedTimer.deadlineMs !== null
            ? Math.ceil((cachedTimer.deadlineMs - Date.now()) / 1000)
            : 0;
      if (rem > 0) setRestTimer(cachedTimer);
      else writeJson(wKey(uid, 'rest_timer'), null);
    }

    if (!navigator.onLine) {
      setSyncStatus('saved_locally');
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        await flushWorkoutQueue(uid);
        const remote = await loadAllWorkoutData(uid);
        if (cancelled || uidRef.current !== uid) return;
        const pending = readJson<WorkoutPendingOp[]>(wKey(uid, 'queue'), []);
        if (pending.length === 0) {
          setRoutines(remote.routines);
          setCustomExercises(remote.customExercises);
          setSessions(remote.sessions);
          setSchedules(remote.schedules);
          writeJson(wKey(uid, 'routines'), remote.routines);
          writeJson(wKey(uid, 'custom_ex'), remote.customExercises);
          writeJson(wKey(uid, 'sessions'), remote.sessions);
          writeJson(wKey(uid, 'schedules'), remote.schedules);
        }
        setSyncStatus('synced');
      } catch {
        if (!cancelled) setSyncStatus('saved_locally');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [flushWorkoutQueue, user]);

  // Monitor online reconnection
  useEffect(() => {
    const onOnline = () => {
      if (user) void flushWorkoutQueue(user.uid);
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [flushWorkoutQueue, user]);

  // Auto-persist active workout session + monitor rest timer completion
  const persistActiveSession = useCallback(
    (next: WorkoutSession | null) => {
      setActiveSession(next);
      activeSessionRef.current = next;
      if (user) {
        writeJson(wKey(user.uid, 'active_workout'), next);
      }
    },
    [user]
  );

  const persistRestTimer = useCallback(
    (next: ActiveRestTimerState | null) => {
      setRestTimer(next);
      if (user) writeJson(wKey(user.uid, 'rest_timer'), next);
    },
    [user]
  );

  useEffect(() => {
    if (!restTimer || restTimer.pausedRemainingSec !== null || restTimer.deadlineMs === null) return;
    const key = `${restTimer.exerciseId}_${restTimer.setNumber}_${restTimer.deadlineMs}`;
    const check = () => {
      if (restTimer.deadlineMs && Date.now() >= restTimer.deadlineMs) {
        if (restAlertedRef.current !== key) {
          restAlertedRef.current = key;
          if (restSoundEnabled) playRestFinishBeep();
          if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
            try { navigator.vibrate([120, 60, 120]); } catch { /* noop */ }
          }
          showToast(translate(getCurrentStoredLanguage(), 'toastx.restComplete', { name: restTimer.exerciseName }));
        }
        persistRestTimer(null);
      }
    };
    const interval = window.setInterval(check, 400);
    return () => window.clearInterval(interval);
  }, [persistRestTimer, restSoundEnabled, restTimer, showToast]);

  const setRestSoundEnabled = useCallback(
    (v: boolean) => {
      setRestSoundEnabledState(v);
      if (user) writeJson(wKey(user.uid, 'rest_sound'), v);
    },
    [user]
  );

  const toggleFavoriteExercise = useCallback(
    (exerciseId: string) => {
      if (!user) return;
      setFavoriteExerciseIds((prev) => {
        const next = prev.includes(exerciseId)
          ? prev.filter((id) => id !== exerciseId)
          : [...prev, exerciseId];
        writeJson(wKey(user.uid, 'fav_ex'), next);
        return next;
      });
    },
    [user]
  );

  /* ---------- Planning & Daily Flow Integration ---------- */

  const getPlannedForDate = useCallback(
    (dateKey: string): PlannedWorkoutResolution => {
      const explicit = schedules.find((s) => s.dateKey === dateKey) ?? null;
      if (explicit) {
        const r = explicit.routineId
          ? effectiveRoutines.find((rt) => rt.id === explicit.routineId) ?? null
          : null;
        return { dateKey, routine: r, scheduleEntry: explicit };
      }
      const weekday = new Date(`${dateKey}T12:00:00Z`).getUTCDay() as WeekdayNumber;
      const userMatch = routines.find((r) => !r.archived && r.scheduledWeekdays.includes(weekday));
      if (userMatch) return { dateKey, routine: userMatch, scheduleEntry: null };
      return { dateKey, routine: null, scheduleEntry: null };
    },
    [effectiveRoutines, routines, schedules]
  );

  const upsertSchedule = useCallback(
    async (entry: WorkoutScheduleEntry) => {
      if (!user) return;
      setSchedules((prev) => {
        const exists = prev.some((s) => s.dateKey === entry.dateKey);
        const next = exists ? prev.map((s) => (s.dateKey === entry.dateKey ? entry : s)) : [...prev, entry];
        writeJson(wKey(user.uid, 'schedules'), next);
        return next;
      });
      enqueueOp({
        userId: user.uid,
        kind: 'save_schedule',
        entityId: entry.id,
        payload: entry,
      });
    },
    [enqueueOp, user]
  );

  const planWorkoutForDate = useCallback(
    async (dateKey: string, routineId: string) => {
      if (!user) return;
      const r = effectiveRoutines.find((x) => x.id === routineId);
      if (!r) return;
      await upsertSchedule({
        id: dateKey,
        userId: user.uid,
        dateKey,
        routineId: r.id,
        routineNameSnapshot: r.name,
        status: 'planned',
        sessionId: null,
        updatedAt: new Date().toISOString(),
      });
      showToast(tr(getCurrentStoredLanguage(), 'ctx.workoutPlanned', { name: r.name, date: dateKey }));
    },
    [effectiveRoutines, showToast, upsertSchedule, user]
  );

  const skipPlannedWorkout = useCallback(
    async (dateKey: string) => {
      if (!user) return;
      const res = getPlannedForDate(dateKey);
      const name = res.scheduleEntry?.routineNameSnapshot ?? res.routine?.name ?? 'Planned Workout';
      await upsertSchedule({
        id: dateKey,
        userId: user.uid,
        dateKey,
        routineId: res.scheduleEntry?.routineId ?? res.routine?.id ?? null,
        routineNameSnapshot: name,
        status: 'skipped',
        sessionId: null,
        updatedAt: new Date().toISOString(),
      });
      showToast(tr(getCurrentStoredLanguage(), 'ctx.workoutSkipped'));
    },
    [getPlannedForDate, showToast, upsertSchedule, user]
  );

  const postponePlannedWorkout = useCallback(
    async (fromDateKey: string, toDateKey: string) => {
      if (!user) return;
      const res = getPlannedForDate(fromDateKey);
      const routineId = res.scheduleEntry?.routineId ?? res.routine?.id ?? null;
      const name = res.scheduleEntry?.routineNameSnapshot ?? res.routine?.name ?? 'Workout';
      const now = new Date().toISOString();
      await upsertSchedule({
        id: fromDateKey,
        userId: user.uid,
        dateKey: fromDateKey,
        routineId,
        routineNameSnapshot: name,
        status: 'postponed',
        sessionId: null,
        updatedAt: now,
      });
      await upsertSchedule({
        id: toDateKey,
        userId: user.uid,
        dateKey: toDateKey,
        routineId,
        routineNameSnapshot: name,
        status: 'planned',
        sessionId: null,
        updatedAt: now,
      });
      showToast(tr(getCurrentStoredLanguage(), 'ctx.workoutMoved', { name, date: toDateKey }));
    },
    [getPlannedForDate, showToast, upsertSchedule, user]
  );

  /* ---------- Routines & Custom Exercises ---------- */

  const saveRoutine = useCallback(
    async (routine: WorkoutRoutine): Promise<WorkoutRoutine> => {
      if (!user) return routine;
      const now = new Date().toISOString();
      const normalized: WorkoutRoutine = {
        ...routine,
        userId: user.uid,
        isPremade: false,
        updatedAt: now,
      };
      setRoutines((prev) => {
        const exists = prev.some((r) => r.id === normalized.id);
        const next = exists
          ? prev.map((r) => (r.id === normalized.id ? normalized : r))
          : [normalized, ...prev];
        writeJson(wKey(user.uid, 'routines'), next);
        return next;
      });
      enqueueOp({
        userId: user.uid,
        kind: 'save_routine',
        entityId: normalized.id,
        payload: normalized,
      });
      return normalized;
    },
    [enqueueOp, user]
  );

  const createRoutine = useCallback(
    async (input: {
      name: string;
      description: string;
      collection: RoutineCollection;
      estimatedMinutes: number;
      scheduledWeekdays: WeekdayNumber[];
      exercises: WorkoutRoutineExercise[];
    }) => {
      if (!user) return null;
      const now = new Date().toISOString();
      const routine: WorkoutRoutine = {
        id: generateSafeId('wrot'),
        userId: user.uid,
        name: input.name.trim().slice(0, 80) || 'Custom Workout',
        description: input.description.trim().slice(0, 300),
        collection: input.collection,
        estimatedMinutes: Math.max(5, Math.min(300, Math.round(input.estimatedMinutes))),
        scheduledWeekdays: input.scheduledWeekdays,
        isPremade: false,
        archived: false,
        exercises: input.exercises,
        createdAt: now,
        updatedAt: now,
      };
      await saveRoutine(routine);
      void trackEvent('routine_created', { collection: routine.collection });
      showToast(tr(getCurrentStoredLanguage(), 'ctx.workoutRoutineCreated', { name: routine.name }));
      return routine;
    },
    [saveRoutine, showToast, user]
  );

  const clonePremadeToCustom = useCallback(
    async (premadeId: string) => {
      if (!user) return null;
      const existing = routines.find((r) => r.id === premadeId);
      if (existing) return existing;
      const src = PREMADE_WORKOUT_ROUTINES.find((p) => p.id === premadeId);
      if (!src) return null;
      const now = new Date().toISOString();
      const cloned: WorkoutRoutine = {
        ...src,
        id: generateSafeId('wrot'),
        userId: user.uid,
        name: src.name,
        isPremade: false,
        createdAt: now,
        updatedAt: now,
      };
      return saveRoutine(cloned);
    },
    [routines, saveRoutine, user]
  );

  const duplicateRoutine = useCallback(
    async (routineId: string) => {
      if (!user) return null;
      const src = effectiveRoutines.find((r) => r.id === routineId);
      if (!src) return null;
      const now = new Date().toISOString();
      const lang = getCurrentStoredLanguage();
      const copy: WorkoutRoutine = {
        ...src,
        id: generateSafeId('wrot'),
        userId: user.uid,
        name: tr(lang, 'ctx.habitCopySuffix', { name: src.name }).slice(0, 80),
        isPremade: false,
        archived: false,
        createdAt: now,
        updatedAt: now,
      };
      await saveRoutine(copy);
      showToast(tr(lang, 'ctx.workoutRoutineDup', { name: src.name }));
      return copy;
    },
    [effectiveRoutines, saveRoutine, showToast, user]
  );

  const archiveRoutine = useCallback(
    async (routineId: string, archived: boolean) => {
      const target = routines.find((r) => r.id === routineId);
      if (!target) return;
      await saveRoutine({ ...target, archived });
      showToast(tr(getCurrentStoredLanguage(), archived ? 'ctx.workoutRoutineArch' : 'ctx.workoutRoutineRest'));
    },
    [routines, saveRoutine, showToast]
  );

  const deleteRoutineById = useCallback(
    async (routineId: string) => {
      if (!user) return;
      setRoutines((prev) => {
        const next = prev.filter((r) => r.id !== routineId);
        writeJson(wKey(user.uid, 'routines'), next);
        return next;
      });
      enqueueOp({
        userId: user.uid,
        kind: 'delete_routine',
        entityId: routineId,
        payload: {},
      });
      showToast(tr(getCurrentStoredLanguage(), 'ctx.workoutRoutineDel'));
    },
    [enqueueOp, showToast, user]
  );

  const createCustomExercise = useCallback(
    async (
      input: Omit<ExerciseDefinition, 'id' | 'isCustom' | 'userId' | 'createdAt' | 'updatedAt'>
    ) => {
      if (!user) return null;
      const now = new Date().toISOString();
      const ex: ExerciseDefinition = {
        ...input,
        id: generateSafeId('cex'),
        userId: user.uid,
        isCustom: true,
        createdAt: now,
        updatedAt: now,
      };
      setCustomExercises((prev) => {
        const next = [ex, ...prev];
        writeJson(wKey(user.uid, 'custom_ex'), next);
        return next;
      });
      enqueueOp({
        userId: user.uid,
        kind: 'save_exercise',
        entityId: ex.id,
        payload: ex,
      });
      showToast(tr(getCurrentStoredLanguage(), 'ctx.workoutExAdded', { name: ex.name }));
      return ex;
    },
    [enqueueOp, showToast, user]
  );

  const deleteCustomExerciseById = useCallback(
    async (exerciseId: string) => {
      if (!user) return;
      setCustomExercises((prev) => {
        const next = prev.filter((e) => e.id !== exerciseId);
        writeJson(wKey(user.uid, 'custom_ex'), next);
        return next;
      });
      enqueueOp({
        userId: user.uid,
        kind: 'delete_exercise',
        entityId: exerciseId,
        payload: {},
      });
      showToast(tr(getCurrentStoredLanguage(), 'ctx.workoutExDeleted'));
    },
    [enqueueOp, showToast, user]
  );

  /* ---------- Active Workout Lifecycle ---------- */

  const buildSessionExercise = useCallback(
    (exDef: ExerciseDefinition, orderIndex: number, templateEx?: WorkoutRoutineExercise): WorkoutSessionExercise => {
      const prevLogs = getPreviousExerciseLogs(exDef.id, sessionsRef.current);
      const targets = templateEx?.targets ?? [
        {
          id: generateSafeId('tgt'),
          setNumber: 1,
          targetReps: exDef.trackingType === 'duration' || exDef.trackingType === 'distance' ? null : 10,
          targetWeightKg: null,
          targetDurationSec: exDef.trackingType === 'duration' ? 45 : null,
          targetDistanceKm: exDef.trackingType === 'distance' ? 1 : null,
          isWarmup: false,
        },
        {
          id: generateSafeId('tgt'),
          setNumber: 2,
          targetReps: exDef.trackingType === 'duration' || exDef.trackingType === 'distance' ? null : 10,
          targetWeightKg: null,
          targetDurationSec: exDef.trackingType === 'duration' ? 45 : null,
          targetDistanceKm: exDef.trackingType === 'distance' ? 1 : null,
          isWarmup: false,
        },
        {
          id: generateSafeId('tgt'),
          setNumber: 3,
          targetReps: exDef.trackingType === 'duration' || exDef.trackingType === 'distance' ? null : 10,
          targetWeightKg: null,
          targetDurationSec: exDef.trackingType === 'duration' ? 45 : null,
          targetDistanceKm: exDef.trackingType === 'distance' ? 1 : null,
          isWarmup: false,
        },
      ];

      const sets: WorkoutSetLog[] = targets.map((t, idx) => {
        const prevMatch = prevLogs[idx];
        return {
          id: generateSafeId('wset'),
          setNumber: idx + 1,
          isWarmup: t.isWarmup,
          reps: t.targetReps ?? prevMatch?.reps ?? null,
          weightKg: t.targetWeightKg ?? prevMatch?.weightKg ?? null,
          durationSec: t.targetDurationSec ?? prevMatch?.durationSec ?? null,
          distanceKm: t.targetDistanceKm ?? prevMatch?.distanceKm ?? null,
          completed: false,
          completedAt: null,
        };
      });

      return {
        id: generateSafeId('wse'),
        exerciseId: exDef.id,
        exerciseNameSnapshot: templateEx?.exerciseNameSnapshot ?? exDef.name,
        primaryMusclesSnapshot: templateEx?.primaryMusclesSnapshot ?? exDef.primaryMuscles,
        secondaryMusclesSnapshot: templateEx?.secondaryMusclesSnapshot ?? exDef.secondaryMuscles,
        trackingTypeSnapshot: templateEx?.trackingTypeSnapshot ?? exDef.trackingType,
        orderIndex,
        supersetGroupId: templateEx?.supersetGroupId ?? null,
        supersetRounds: templateEx?.supersetRounds ?? 1,
        restSec: templateEx?.restSec ?? 75,
        notes: templateEx?.notes ?? '',
        sets,
      };
    },
    []
  );

  const startWorkout = useCallback(
    (opts: {
      routine?: WorkoutRoutine | null;
      dateKey?: string;
      customName?: string;
      replaceExisting?: boolean;
    }): 'started' | 'conflict' => {
      if (!user) return 'conflict';
      if (activeSessionRef.current && !opts.replaceExisting) {
        return 'conflict';
      }
      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();
      const routine = opts.routine ?? null;
      const exercises: WorkoutSessionExercise[] = routine
        ? routine.exercises.map((re, idx) => {
            const def = exercisesById.get(re.exerciseId) ?? {
              id: re.exerciseId,
              name: re.exerciseNameSnapshot,
              primaryMuscles: re.primaryMusclesSnapshot,
              secondaryMuscles: re.secondaryMusclesSnapshot,
              equipment: 'bodyweight',
              trackingType: re.trackingTypeSnapshot,
              category: 'strength',
              difficulty: 'beginner',
              instructions: [],
              formCues: [],
              variations: [],
              isCustom: false,
            };
            return buildSessionExercise(def, idx, re);
          })
        : [];

      const session: WorkoutSession = {
        id: generateSafeId('ws'),
        userId: user.uid,
        routineId: routine?.id ?? null,
        routineNameSnapshot: routine?.name ?? opts.customName ?? 'Open Workout',
        scheduleDateKey: opts.dateKey ?? todayKey,
        startedAt: nowIso,
        endedAt: null,
        elapsedActiveSec: 0,
        pausedAtMs: null,
        resumedAtMs: nowMs,
        status: 'in_progress',
        notes: '',
        linkedHabitId: null,
        exercises,
        updatedAt: nowIso,
      };

      persistActiveSession(session);
      persistRestTimer(null);
      setWorkoutOverlayOpen(true);
      void trackEvent('workout_started', { hasRoutine: Boolean(routine) });
      return 'started';
    },
    [buildSessionExercise, exercisesById, persistActiveSession, persistRestTimer, todayKey, user]
  );

  const pauseActiveWorkout = useCallback(() => {
    const s = activeSessionRef.current;
    if (!s || s.pausedAtMs !== null) return;
    const nowMs = Date.now();
    const totalElapsed = calculateSessionElapsedSec(s, nowMs);
    persistActiveSession({
      ...s,
      elapsedActiveSec: totalElapsed,
      pausedAtMs: nowMs,
      resumedAtMs: null,
      updatedAt: new Date(nowMs).toISOString(),
    });
  }, [persistActiveSession]);

  const resumeActiveWorkout = useCallback(() => {
    const s = activeSessionRef.current;
    if (!s || s.pausedAtMs === null) return;
    const nowMs = Date.now();
    persistActiveSession({
      ...s,
      pausedAtMs: null,
      resumedAtMs: nowMs,
      updatedAt: new Date(nowMs).toISOString(),
    });
  }, [persistActiveSession]);

  const minimizeWorkoutOverlay = useCallback(() => setWorkoutOverlayOpen(false), []);
  const expandWorkoutOverlay = useCallback(() => {
    if (activeSessionRef.current) setWorkoutOverlayOpen(true);
  }, []);

  const cancelActiveWorkout = useCallback(() => {
    persistActiveSession(null);
    persistRestTimer(null);
    setWorkoutOverlayOpen(false);
    showToast(translate(getCurrentStoredLanguage(), 'toastx.workoutDiscarded'));
  }, [persistActiveSession, persistRestTimer, showToast]);

  const mutateActive = useCallback(
    (updater: (prev: WorkoutSession) => WorkoutSession) => {
      const s = activeSessionRef.current;
      if (!s) return;
      const updated = { ...updater(s), updatedAt: new Date().toISOString() };
      persistActiveSession(updated);
    },
    [persistActiveSession]
  );

  const addExerciseToActiveWorkout = useCallback(
    (ex: ExerciseDefinition) => {
      mutateActive((s) => ({
        ...s,
        exercises: [...s.exercises, buildSessionExercise(ex, s.exercises.length)],
      }));
    },
    [buildSessionExercise, mutateActive]
  );

  const removeExerciseFromActiveWorkout = useCallback(
    (sessionExerciseId: string) => {
      mutateActive((s) => ({
        ...s,
        exercises: s.exercises
          .filter((e) => e.id !== sessionExerciseId)
          .map((e, idx) => ({ ...e, orderIndex: idx })),
      }));
    },
    [mutateActive]
  );

  const replaceExerciseInActiveWorkout = useCallback(
    (sessionExerciseId: string, nextEx: ExerciseDefinition) => {
      mutateActive((s) => ({
        ...s,
        exercises: s.exercises.map((e) =>
          e.id === sessionExerciseId ? buildSessionExercise(nextEx, e.orderIndex) : e
        ),
      }));
    },
    [buildSessionExercise, mutateActive]
  );

  const reorderActiveExercises = useCallback(
    (fromIndex: number, toIndex: number) => {
      mutateActive((s) => {
        if (fromIndex < 0 || toIndex < 0 || fromIndex >= s.exercises.length || toIndex >= s.exercises.length) {
          return s;
        }
        const copy = s.exercises.slice();
        const [moved] = copy.splice(fromIndex, 1);
        copy.splice(toIndex, 0, moved);
        return {
          ...s,
          exercises: copy.map((e, idx) => ({ ...e, orderIndex: idx })),
        };
      });
    },
    [mutateActive]
  );

  const updateActiveExerciseNotes = useCallback(
    (sessionExerciseId: string, notes: string) => {
      mutateActive((s) => ({
        ...s,
        exercises: s.exercises.map((e) => (e.id === sessionExerciseId ? { ...e, notes: notes.slice(0, 300) } : e)),
      }));
    },
    [mutateActive]
  );

  const toggleSupersetWithNext = useCallback(
    (sessionExerciseId: string, rounds = 3) => {
      mutateActive((s) => {
        const idx = s.exercises.findIndex((e) => e.id === sessionExerciseId);
        if (idx < 0 || idx >= s.exercises.length - 1) return s;
        const curr = s.exercises[idx];
        const next = s.exercises[idx + 1];
        if (curr.supersetGroupId && curr.supersetGroupId === next.supersetGroupId) {
          const gid = curr.supersetGroupId;
          return {
            ...s,
            exercises: s.exercises.map((e) =>
              e.supersetGroupId === gid ? { ...e, supersetGroupId: null, supersetRounds: 1 } : e
            ),
          };
        }
        const newGid = curr.supersetGroupId ?? generateSafeId('ss');
        return {
          ...s,
          exercises: s.exercises.map((e, i) =>
            i === idx || i === idx + 1 ? { ...e, supersetGroupId: newGid, supersetRounds: rounds } : e
          ),
        };
      });
    },
    [mutateActive]
  );

  const updateSupersetRounds = useCallback(
    (groupId: string, rounds: number) => {
      const clamped = Math.max(1, Math.min(10, Math.round(rounds)));
      mutateActive((s) => ({
        ...s,
        exercises: s.exercises.map((e) =>
          e.supersetGroupId === groupId ? { ...e, supersetRounds: clamped } : e
        ),
      }));
    },
    [mutateActive]
  );

  const addSetToActiveExercise = useCallback(
    (sessionExerciseId: string, isWarmup = false) => {
      mutateActive((s) => ({
        ...s,
        exercises: s.exercises.map((e) => {
          if (e.id !== sessionExerciseId || e.sets.length >= 30) return e;
          const last = e.sets[e.sets.length - 1];
          const nextSet: WorkoutSetLog = {
            id: generateSafeId('wset'),
            setNumber: e.sets.length + 1,
            isWarmup,
            reps: last?.reps ?? (e.trackingTypeSnapshot === 'duration' ? null : 10),
            weightKg: last?.weightKg ?? null,
            durationSec: last?.durationSec ?? (e.trackingTypeSnapshot === 'duration' ? 45 : null),
            distanceKm: last?.distanceKm ?? null,
            completed: false,
            completedAt: null,
          };
          return { ...e, sets: [...e.sets, nextSet] };
        }),
      }));
    },
    [mutateActive]
  );

  const removeSetFromActiveExercise = useCallback(
    (sessionExerciseId: string, setId: string) => {
      mutateActive((s) => ({
        ...s,
        exercises: s.exercises.map((e) => {
          if (e.id !== sessionExerciseId) return e;
          const nextSets = e.sets
            .filter((st) => st.id !== setId)
            .map((st, idx) => ({ ...st, setNumber: idx + 1 }));
          return { ...e, sets: nextSets };
        }),
      }));
    },
    [mutateActive]
  );

  const updateActiveSet = useCallback(
    (sessionExerciseId: string, setId: string, patch: Partial<WorkoutSetLog>) => {
      mutateActive((s) => ({
        ...s,
        exercises: s.exercises.map((e) => {
          if (e.id !== sessionExerciseId) return e;
          return {
            ...e,
            sets: e.sets.map((st) => (st.id === setId ? { ...st, ...patch } : st)),
          };
        }),
      }));
    },
    [mutateActive]
  );

  /* ---------- Timestamp-Based Rest Timer ---------- */

  const startRestTimer = useCallback(
    (exerciseId: string, exerciseName: string, setNumber: number, totalSec: number) => {
      const clamped = Math.max(5, Math.min(600, Math.round(totalSec)));
      restAlertedRef.current = null;
      persistRestTimer({
        exerciseId,
        exerciseName,
        setNumber,
        totalSec: clamped,
        deadlineMs: Date.now() + clamped * 1000,
        pausedRemainingSec: null,
      });
    },
    [persistRestTimer]
  );

  const adjustRestTimer = useCallback(
    (deltaSec: number) => {
      if (!restTimer) return;
      if (restTimer.pausedRemainingSec !== null) {
        const nextRem = Math.max(5, restTimer.pausedRemainingSec + deltaSec);
        persistRestTimer({ ...restTimer, pausedRemainingSec: nextRem, totalSec: Math.max(restTimer.totalSec, nextRem) });
        return;
      }
      if (restTimer.deadlineMs !== null) {
        const nextDeadline = Math.max(Date.now() + 2000, restTimer.deadlineMs + deltaSec * 1000);
        const rem = Math.ceil((nextDeadline - Date.now()) / 1000);
        persistRestTimer({
          ...restTimer,
          deadlineMs: nextDeadline,
          totalSec: Math.max(restTimer.totalSec, rem),
        });
      }
    },
    [persistRestTimer, restTimer]
  );

  const pauseRestTimer = useCallback(() => {
    if (!restTimer || restTimer.pausedRemainingSec !== null || restTimer.deadlineMs === null) return;
    const rem = Math.max(1, Math.ceil((restTimer.deadlineMs - Date.now()) / 1000));
    persistRestTimer({ ...restTimer, deadlineMs: null, pausedRemainingSec: rem });
  }, [persistRestTimer, restTimer]);

  const resumeRestTimer = useCallback(() => {
    if (!restTimer || restTimer.pausedRemainingSec === null) return;
    persistRestTimer({
      ...restTimer,
      deadlineMs: Date.now() + restTimer.pausedRemainingSec * 1000,
      pausedRemainingSec: null,
    });
  }, [persistRestTimer, restTimer]);

  const skipRestTimer = useCallback(() => persistRestTimer(null), [persistRestTimer]);

  const restartRestTimer = useCallback(() => {
    if (!restTimer) return;
    restAlertedRef.current = null;
    persistRestTimer({
      ...restTimer,
      deadlineMs: Date.now() + restTimer.totalSec * 1000,
      pausedRemainingSec: null,
    });
  }, [persistRestTimer, restTimer]);

  const toggleActiveSetComplete = useCallback(
    (sessionExerciseId: string, setId: string, originEl?: HTMLElement | null) => {
      const currSession = activeSessionRef.current;
      if (!currSession) return;
      const ex = currSession.exercises.find((e) => e.id === sessionExerciseId);
      const setItem = ex?.sets.find((s) => s.id === setId);
      if (!ex || !setItem) return;

      const becomingDone = !setItem.completed;
      const nowIso = new Date().toISOString();

      mutateActive((s) => ({
        ...s,
        exercises: s.exercises.map((item) => {
          if (item.id !== sessionExerciseId) return item;
          return {
            ...item,
            sets: item.sets.map((st) =>
              st.id === setId
                ? { ...st, completed: becomingDone, completedAt: becomingDone ? nowIso : null }
                : st
            ),
          };
        }),
      }));

      if (becomingDone) {
        if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
          try { navigator.vibrate(14); } catch { /* noop */ }
        }
        triggerCelebration({
          trigger: 'workout_set_completed',
          level: 'micro',
          element: originEl,
          subtitle: tr(getCurrentStoredLanguage(), 'ctx.workoutSetSub', {
            name: ex.exerciseNameSnapshot,
            num: setItem.setNumber,
          }),
          dedupeKey: `wset_${setId}`,
        });
        if (ex.restSec > 0) {
          startRestTimer(ex.exerciseId, ex.exerciseNameSnapshot, setItem.setNumber, ex.restSec);
        }
      }
    },
    [mutateActive, startRestTimer, triggerCelebration]
  );

  /* ---------- Finish & History Operations ---------- */

  const finishActiveWorkout = useCallback(async () => {
    const s = activeSessionRef.current;
    if (!s || !user) return;
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const finalElapsed = Math.max(1, calculateSessionElapsedSec(s, nowMs));

    const completed: WorkoutSession = {
      ...s,
      endedAt: nowIso,
      elapsedActiveSec: finalElapsed,
      pausedAtMs: null,
      resumedAtMs: null,
      status: 'completed',
      updatedAt: nowIso,
    };

    const newRecords = detectNewRecordsForSession(completed, sessionsRef.current);

    setSessions((prev) => {
      const next = [completed, ...prev.filter((x) => x.id !== completed.id)];
      writeJson(wKey(user.uid, 'sessions'), next);
      return next;
    });
    enqueueOp({
      userId: user.uid,
      kind: 'save_session',
      entityId: completed.id,
      payload: completed,
    });

    await upsertSchedule({
      id: completed.scheduleDateKey,
      userId: user.uid,
      dateKey: completed.scheduleDateKey,
      routineId: completed.routineId,
      routineNameSnapshot: completed.routineNameSnapshot,
      status: 'completed',
      sessionId: completed.id,
      updatedAt: nowIso,
    });

    persistActiveSession(null);
    persistRestTimer(null);
    setWorkoutOverlayOpen(false);

    void trackEvent('workout_completed', {
      durationMin: Math.round(finalElapsed / 60),
      exerciseCount: completed.exercises.length,
    });

    const lang = getCurrentStoredLanguage();
    const prNotificationsAllowed = profile?.prNotificationsEnabled !== false;
    if (newRecords.length > 0 && prNotificationsAllowed) {
      void trackEvent('personal_record_unlocked', { count: newRecords.length });
      triggerCelebration({
        trigger: 'workout_pr',
        level: 'major',
        subtitle: tr(lang, 'ctx.workoutPrSub', { name: newRecords[0].exerciseName }),
        dedupeKey: `wpr_${completed.id}`,
      });
    } else {
      triggerCelebration({
        trigger: 'workout_completed',
        level: 'standard',
        subtitle: completed.routineNameSnapshot,
        dedupeKey: `wcomp_${completed.id}`,
      });
    }

    // Habit integration with consent & anti-double-counting check
    const linkedHabitId = profile?.linkedWorkoutHabitId;
    let offerHabitLink = false;
    if (linkedHabitId) {
      const targetHabit = habits.find((h) => h.id === linkedHabitId && h.status === 'active');
      if (targetHabit) {
        const alreadyDone = entries.some(
          (e) => e.habitId === linkedHabitId && e.entryDate === completed.scheduleDateKey && e.completionStatus === 'completed'
        );
        if (!alreadyDone && completed.scheduleDateKey <= todayKey) {
          await toggleHabitCompletion(linkedHabitId, completed.scheduleDateKey);
          showToast(tr(lang, 'ctx.workoutHabitSynced', { name: targetHabit.name }));
        }
      }
    } else if (habits.some((h) => h.status === 'active')) {
      offerHabitLink = true;
    }

    setLastFinishedSummary({
      session: completed,
      newRecords: prNotificationsAllowed ? newRecords : [],
      offerHabitLink,
    });
  }, [
    enqueueOp,
    entries,
    habits,
    persistActiveSession,
    persistRestTimer,
    profile?.linkedWorkoutHabitId,
    profile?.prNotificationsEnabled,
    showToast,
    todayKey,
    toggleHabitCompletion,
    triggerCelebration,
    upsertSchedule,
    user,
  ]);

  const dismissFinishedSummary = useCallback(() => setLastFinishedSummary(null), []);

  const confirmHabitLinkForFinishedWorkout = useCallback(
    async (habitId: string | null, rememberChoice: boolean) => {
      if (habitId && lastFinishedSummary) {
        const dateKey = lastFinishedSummary.session.scheduleDateKey;
        const alreadyDone = entries.some(
          (e) => e.habitId === habitId && e.entryDate === dateKey && e.completionStatus === 'completed'
        );
        if (!alreadyDone && dateKey <= todayKey) {
          await toggleHabitCompletion(habitId, dateKey);
        }
        if (rememberChoice) {
          await updateProfile({ linkedWorkoutHabitId: habitId });
        }
        showToast(tr(getCurrentStoredLanguage(), 'ctx.workoutHabitLogged'));
      }
      setLastFinishedSummary(null);
    },
    [entries, lastFinishedSummary, showToast, todayKey, toggleHabitCompletion, updateProfile]
  );

  const updateCompletedSession = useCallback(
    async (session: WorkoutSession) => {
      if (!user) return;
      const updated = { ...session, updatedAt: new Date().toISOString() };
      setSessions((prev) => {
        const next = prev.map((x) => (x.id === updated.id ? updated : x));
        writeJson(wKey(user.uid, 'sessions'), next);
        return next;
      });
      enqueueOp({
        userId: user.uid,
        kind: 'save_session',
        entityId: updated.id,
        payload: updated,
      });
      showToast(translate(getCurrentStoredLanguage(), 'toastx.workoutUpdated'));
    },
    [enqueueOp, showToast, user]
  );

  const deleteCompletedSessionById = useCallback(
    async (sessionId: string) => {
      if (!user) return;
      setSessions((prev) => {
        const next = prev.filter((x) => x.id !== sessionId);
        writeJson(wKey(user.uid, 'sessions'), next);
        return next;
      });
      enqueueOp({
        userId: user.uid,
        kind: 'delete_session',
        entityId: sessionId,
        payload: {},
      });
      showToast(translate(getCurrentStoredLanguage(), 'toastx.workoutDeleted'));
    },
    [enqueueOp, showToast, user]
  );

  const repeatWorkoutSession = useCallback(
    (session: WorkoutSession, replaceExisting = false): 'started' | 'conflict' => {
      const syntheticRoutine: WorkoutRoutine = {
        id: session.routineId ?? session.id,
        userId: session.userId,
        name: session.routineNameSnapshot,
        description: '',
        collection: 'gym_sessions',
        estimatedMinutes: Math.max(15, Math.round(session.elapsedActiveSec / 60)),
        scheduledWeekdays: [],
        archived: false,
        exercises: session.exercises.map((e, idx) => ({
          id: generateSafeId('re'),
          exerciseId: e.exerciseId,
          exerciseNameSnapshot: e.exerciseNameSnapshot,
          primaryMusclesSnapshot: e.primaryMusclesSnapshot,
          secondaryMusclesSnapshot: e.secondaryMusclesSnapshot,
          trackingTypeSnapshot: e.trackingTypeSnapshot,
          orderIndex: idx,
          supersetGroupId: e.supersetGroupId,
          supersetRounds: e.supersetRounds,
          restSec: e.restSec,
          notes: e.notes,
          targets: e.sets.map((s, sIdx) => ({
            id: generateSafeId('tgt'),
            setNumber: sIdx + 1,
            targetReps: s.reps,
            targetWeightKg: s.weightKg,
            targetDurationSec: s.durationSec,
            targetDistanceKm: s.distanceKm,
            isWarmup: s.isWarmup,
          })),
        })),
        createdAt: session.startedAt,
        updatedAt: session.updatedAt,
      };
      return startWorkout({ routine: syntheticRoutine, dateKey: todayKey, replaceExisting });
    },
    [startWorkout, todayKey]
  );

  return (
    <WorkoutContext.Provider
      value={{
        weightUnit,
        setWeightUnit,
        routines: effectiveRoutines,
        customExercises,
        allExercises,
        exercisesById,
        favoriteExerciseIds,
        recentExerciseIds,
        toggleFavoriteExercise,
        sessions,
        schedules,
        personalRecords,
        activeSession,
        workoutOverlayOpen,
        restTimer,
        restSoundEnabled,
        setRestSoundEnabled,
        syncStatus,
        lastFinishedSummary,
        dismissFinishedSummary,
        confirmHabitLinkForFinishedWorkout,
        getPlannedForDate,
        planWorkoutForDate,
        skipPlannedWorkout,
        postponePlannedWorkout,
        saveRoutine,
        createRoutine,
        duplicateRoutine,
        archiveRoutine,
        deleteRoutineById,
        clonePremadeToCustom,
        createCustomExercise,
        deleteCustomExerciseById,
        startWorkout,
        pauseActiveWorkout,
        resumeActiveWorkout,
        minimizeWorkoutOverlay,
        expandWorkoutOverlay,
        cancelActiveWorkout,
        addExerciseToActiveWorkout,
        removeExerciseFromActiveWorkout,
        replaceExerciseInActiveWorkout,
        reorderActiveExercises,
        updateActiveExerciseNotes,
        toggleSupersetWithNext,
        updateSupersetRounds,
        addSetToActiveExercise,
        removeSetFromActiveExercise,
        updateActiveSet,
        toggleActiveSetComplete,
        startRestTimer,
        adjustRestTimer,
        pauseRestTimer,
        resumeRestTimer,
        skipRestTimer,
        restartRestTimer,
        finishActiveWorkout,
        updateCompletedSession,
        deleteCompletedSessionById,
        repeatWorkoutSession,
      }}
    >
      {children}
    </WorkoutContext.Provider>
  );
};

export function useWorkouts() {
  const ctx = useContext(WorkoutContext);
  if (!ctx) throw new Error('useWorkouts must be used inside WorkoutProvider');
  return ctx;
}
