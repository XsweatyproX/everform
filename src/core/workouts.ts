/**
 * Habimora Workouts, Exercises, Routines, Personal Records & Muscle Involvement Engine.
 * Zero React or DOM dependencies — safe across web & native runtimes.
 */

import type { WeekdayNumber } from './types';
import { addDays } from './dates';

export type WeightUnit = 'kg' | 'lbs';

export type MuscleGroup =
  | 'chest'
  | 'upper_back'
  | 'lower_back'
  | 'shoulders'
  | 'biceps'
  | 'triceps'
  | 'forearms'
  | 'core'
  | 'quads'
  | 'hamstrings'
  | 'glutes'
  | 'calves'
  | 'full_body';

export const ALL_MUSCLE_GROUPS: readonly MuscleGroup[] = [
  'chest',
  'upper_back',
  'lower_back',
  'shoulders',
  'biceps',
  'triceps',
  'forearms',
  'core',
  'quads',
  'hamstrings',
  'glutes',
  'calves',
  'full_body',
] as const;

export const MUSCLE_GROUP_LABELS: Record<MuscleGroup, string> = {
  chest: 'Chest',
  upper_back: 'Upper Back',
  lower_back: 'Lower Back',
  shoulders: 'Shoulders',
  biceps: 'Biceps',
  triceps: 'Triceps',
  forearms: 'Forearms',
  core: 'Core',
  quads: 'Quads',
  hamstrings: 'Hamstrings',
  glutes: 'Glutes',
  calves: 'Calves',
  full_body: 'Full Body',
};

export type TrackingType =
  | 'reps'
  | 'weight_reps'
  | 'bodyweight_reps'
  | 'duration'
  | 'distance'
  | 'intervals';

export const TRACKING_TYPE_LABELS: Record<TrackingType, string> = {
  weight_reps: 'Weight & Reps',
  bodyweight_reps: 'Bodyweight Reps',
  reps: 'Reps Only',
  duration: 'Duration (sec/min)',
  distance: 'Distance & Time',
  intervals: 'Intervals',
};

export type WorkoutExerciseCategory = 'strength' | 'bodyweight' | 'cardio' | 'mobility';
export type ExerciseDifficulty = 'beginner' | 'intermediate' | 'advanced';
export type EquipmentType =
  | 'barbell'
  | 'dumbbell'
  | 'kettlebell'
  | 'cable'
  | 'machine'
  | 'bodyweight'
  | 'bands'
  | 'cardio_machine'
  | 'outdoor';

export const EQUIPMENT_LABELS: Record<EquipmentType, string> = {
  barbell: 'Barbell',
  dumbbell: 'Dumbbells',
  kettlebell: 'Kettlebell',
  cable: 'Cable',
  machine: 'Machine',
  bodyweight: 'Bodyweight',
  bands: 'Resistance Bands',
  cardio_machine: 'Cardio Machine',
  outdoor: 'Outdoor / Track',
};

export type RoutineCollection =
  | 'weekly_routine'
  | 'gym_sessions'
  | 'home_workouts'
  | 'cardio'
  | 'mobility'
  | 'recovery';

export const ROUTINE_COLLECTION_LABELS: Record<RoutineCollection, string> = {
  weekly_routine: 'Weekly Routine',
  gym_sessions: 'Gym Sessions',
  home_workouts: 'Home Workouts',
  cardio: 'Cardio',
  mobility: 'Mobility',
  recovery: 'Recovery',
};

export interface ExerciseDefinition {
  id: string;
  userId?: string;
  name: string;
  primaryMuscles: MuscleGroup[];
  secondaryMuscles: MuscleGroup[];
  equipment: EquipmentType;
  trackingType: TrackingType;
  category: WorkoutExerciseCategory;
  difficulty: ExerciseDifficulty;
  instructions: string[];
  formCues: string[];
  variations: string[];
  isCustom: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface WorkoutSetTarget {
  id: string;
  setNumber: number;
  targetReps: number | null;
  targetWeightKg: number | null;
  targetDurationSec: number | null;
  targetDistanceKm: number | null;
  isWarmup: boolean;
}

export interface WorkoutRoutineExercise {
  id: string;
  exerciseId: string;
  exerciseNameSnapshot: string;
  primaryMusclesSnapshot: MuscleGroup[];
  secondaryMusclesSnapshot: MuscleGroup[];
  trackingTypeSnapshot: TrackingType;
  orderIndex: number;
  supersetGroupId: string | null;
  supersetRounds: number;
  restSec: number;
  notes: string;
  targets: WorkoutSetTarget[];
}

export interface WorkoutRoutine {
  id: string;
  userId: string;
  name: string;
  description: string;
  collection: RoutineCollection;
  estimatedMinutes: number;
  scheduledWeekdays: WeekdayNumber[];
  isPremade?: boolean;
  archived: boolean;
  exercises: WorkoutRoutineExercise[];
  createdAt: string;
  updatedAt: string;
}

export interface WorkoutSetLog {
  id: string;
  setNumber: number;
  isWarmup: boolean;
  reps: number | null;
  weightKg: number | null;
  durationSec: number | null;
  distanceKm: number | null;
  completed: boolean;
  completedAt: string | null;
}

export interface WorkoutSessionExercise {
  id: string;
  exerciseId: string;
  exerciseNameSnapshot: string;
  primaryMusclesSnapshot: MuscleGroup[];
  secondaryMusclesSnapshot: MuscleGroup[];
  trackingTypeSnapshot: TrackingType;
  orderIndex: number;
  supersetGroupId: string | null;
  supersetRounds: number;
  restSec: number;
  notes: string;
  sets: WorkoutSetLog[];
}

export interface WorkoutSession {
  id: string;
  userId: string;
  routineId: string | null;
  routineNameSnapshot: string;
  scheduleDateKey: string;
  startedAt: string;
  endedAt: string | null;
  elapsedActiveSec: number;
  pausedAtMs: number | null;
  resumedAtMs: number | null;
  status: 'in_progress' | 'completed' | 'cancelled';
  notes: string;
  linkedHabitId: string | null;
  exercises: WorkoutSessionExercise[];
  updatedAt: string;
}

export interface WorkoutScheduleEntry {
  id: string; // dateKey YYYY-MM-DD
  userId: string;
  dateKey: string;
  routineId: string | null;
  routineNameSnapshot: string;
  status: 'planned' | 'completed' | 'skipped' | 'postponed';
  sessionId: string | null;
  updatedAt: string;
}

export interface ActiveRestTimerState {
  exerciseId: string;
  exerciseName: string;
  setNumber: number;
  totalSec: number;
  deadlineMs: number | null;
  pausedRemainingSec: number | null;
}

export interface PersonalRecord {
  exerciseId: string;
  exerciseName: string;
  maxWeightKg: number | null;
  maxReps: number | null;
  bestSetVolumeKg: number | null;
  longestDurationSec: number | null;
  longestDistanceKm: number | null;
  achievedAt: string;
}

export type HomeWidgetId =
  | 'daily_progress'
  | 'habits_today'
  | 'today_plan'
  | 'ai_coach'
  | 'health_wellness'
  | 'streaks'
  | 'community'
  | 'workout_today';

export interface HomeWidgetConfig {
  id: HomeWidgetId;
  label: string;
  visible: boolean;
  compact: boolean;
  order: number;
}

export const DEFAULT_HOME_WIDGETS: HomeWidgetConfig[] = [
  { id: 'daily_progress', label: 'Daily Progress', visible: true, compact: false, order: 0 },
  { id: 'habits_today', label: "Today's Habits", visible: true, compact: false, order: 1 },
  { id: 'today_plan', label: "Today's Plan & Flow", visible: true, compact: false, order: 2 },
  { id: 'health_wellness', label: 'Health & Wellness', visible: true, compact: true, order: 3 },
  { id: 'workout_today', label: 'Gym & Workouts', visible: true, compact: true, order: 4 },
  { id: 'ai_coach', label: 'AI Coach Insights', visible: false, compact: true, order: 5 },
  { id: 'community', label: 'Groups & Community', visible: false, compact: true, order: 6 },
  { id: 'streaks', label: 'Active Streaks', visible: false, compact: true, order: 7 },
];

const LEGACY_WIDGET_MAP: Record<string, HomeWidgetId> = {
  hydration_steps: 'health_wellness',
  daily_flow: 'today_plan',
};

export function mergeHomeWidgets(
  saved?: Array<Omit<Partial<HomeWidgetConfig>, 'id'> & { id: string }> | null
): HomeWidgetConfig[] {
  if (!saved || saved.length === 0) return DEFAULT_HOME_WIDGETS;

  const resolvedMap = new Map<HomeWidgetId, HomeWidgetConfig>();
  const defaultById = new Map(DEFAULT_HOME_WIDGETS.map((d) => [d.id, d]));

  for (const item of saved) {
    const mappedId = (LEGACY_WIDGET_MAP[item.id] ?? item.id) as HomeWidgetId;
    const def = defaultById.get(mappedId);
    if (!def) continue;
    if (!resolvedMap.has(mappedId)) {
      resolvedMap.set(mappedId, {
        id: mappedId,
        label: def.label,
        visible: typeof item.visible === 'boolean' ? item.visible : def.visible,
        compact: typeof item.compact === 'boolean' ? item.compact : def.compact,
        order: typeof item.order === 'number' && Number.isFinite(item.order) ? item.order : def.order,
      });
    }
  }

  let nextOrder = resolvedMap.size;
  for (const def of DEFAULT_HOME_WIDGETS) {
    if (!resolvedMap.has(def.id)) {
      resolvedMap.set(def.id, { ...def, order: nextOrder++ });
    }
  }

  return Array.from(resolvedMap.values())
    .sort((a, b) => a.order - b.order)
    .map((w, idx) => ({ ...w, order: idx }));
}

export const FITNESS_SAFETY_DISCLAIMER =
  'Habimora provides general workout organization and educational form cues—not medical, physical therapy, or clinical exercise prescription. Warm up thoughtfully, choose manageable resistance, and stop if you feel sharp pain or dizziness.';

export const MUSCLE_MAP_DISCLAIMER =
  'Muscle involvement highlights are educational estimates derived from the exercises you logged—not physiological tissue measurement, muscle growth scans, or medical advice.';

/* ---------- Weight & Formatting Helpers ---------- */

const KG_TO_LBS = 2.2046226218;

export function kgToLbs(kg: number): number {
  return Math.round(kg * KG_TO_LBS * 10) / 10;
}

export function lbsToKg(lbs: number): number {
  return Math.round((lbs / KG_TO_LBS) * 100) / 100;
}

export function convertWeightFromKg(kg: number, unit: WeightUnit): number {
  return unit === 'lbs' ? kgToLbs(kg) : Math.round(kg * 10) / 10;
}

export function convertWeightToKg(value: number, unit: WeightUnit): number {
  return unit === 'lbs' ? lbsToKg(value) : Math.round(value * 100) / 100;
}

export function formatWeight(
  kg: number | null | undefined,
  unit: WeightUnit,
  lang: 'English' | 'Español' | 'Français' | 'Deutsch' | 'Hausa' | 'العربية' = 'English'
): string {
  if (kg === null || kg === undefined || !Number.isFinite(kg)) return '—';
  const val = convertWeightFromKg(kg, unit);
  const rounded = val % 1 === 0 ? Math.round(val) : Math.round(val * 10) / 10;
  const code = lang === 'Español' ? 'es' : lang === 'Français' ? 'fr' : lang === 'Deutsch' ? 'de' : lang === 'Hausa' ? 'ha' : lang === 'العربية' ? 'ar' : 'en-US';
  return `${new Intl.NumberFormat(code, { maximumFractionDigits: val % 1 === 0 ? 0 : 1 }).format(rounded)} ${unit}`;
}

export function formatVolume(volumeKg: number, unit: WeightUnit, lang: 'English' | 'Español' | 'Français' | 'Deutsch' | 'Hausa' | 'العربية' = 'English'): string {
  const val = unit === 'lbs' ? Math.round(volumeKg * KG_TO_LBS) : Math.round(volumeKg);
  const code = lang === 'Español' ? 'es' : lang === 'Français' ? 'fr' : lang === 'Deutsch' ? 'de' : lang === 'Hausa' ? 'ha' : lang === 'العربية' ? 'ar' : 'en-US';
  return `${new Intl.NumberFormat(code).format(val)} ${unit}`;
}

export function formatDurationCompact(totalSec: number): string {
  const clamped = Math.max(0, Math.round(totalSec));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  if (mins >= 60) {
    const hrs = Math.floor(mins / 60);
    const remMins = mins % 60;
    return `${hrs}h ${remMins}m`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/* ---------- Volume, Elapsed Time & Rest Timer Math ---------- */

export function calculateSetVolumeKg(set: WorkoutSetLog, trackingType: TrackingType): number {
  if (!set.completed || set.isWarmup) return 0;
  if (trackingType !== 'weight_reps') return 0;
  const w = set.weightKg ?? 0;
  const r = set.reps ?? 0;
  if (w <= 0 || r <= 0) return 0;
  return w * r;
}

export function calculateSessionVolumeKg(session: WorkoutSession): number {
  let total = 0;
  for (const ex of session.exercises) {
    for (const s of ex.sets) {
      total += calculateSetVolumeKg(s, ex.trackingTypeSnapshot);
    }
  }
  return Math.round(total * 10) / 10;
}

export function calculateSessionCompletedSets(session: WorkoutSession): number {
  let count = 0;
  for (const ex of session.exercises) {
    for (const s of ex.sets) {
      if (s.completed) count += 1;
    }
  }
  return count;
}

export function calculateSessionTotalSets(session: WorkoutSession): number {
  let count = 0;
  for (const ex of session.exercises) {
    count += ex.sets.length;
  }
  return count;
}

export function calculateSessionElapsedSec(session: WorkoutSession, nowMs: number): number {
  if (session.status !== 'in_progress') {
    return Math.max(0, Math.round(session.elapsedActiveSec));
  }
  if (session.pausedAtMs !== null) {
    return Math.max(0, Math.round(session.elapsedActiveSec));
  }
  const anchor = session.resumedAtMs ?? Date.parse(session.startedAt);
  const deltaSec = Number.isFinite(anchor) ? Math.max(0, Math.floor((nowMs - anchor) / 1000)) : 0;
  return Math.max(0, Math.round(session.elapsedActiveSec) + deltaSec);
}

export function calculateRestRemainingSec(
  timer: ActiveRestTimerState | null,
  nowMs: number
): number {
  if (!timer) return 0;
  if (timer.pausedRemainingSec !== null) {
    return Math.max(0, Math.ceil(timer.pausedRemainingSec));
  }
  if (timer.deadlineMs === null) return 0;
  return Math.max(0, Math.ceil((timer.deadlineMs - nowMs) / 1000));
}

/* ---------- Real-Data Personal Records & Progression ---------- */

export function computePersonalRecords(sessions: WorkoutSession[]): Record<string, PersonalRecord> {
  const completed = sessions
    .filter((s) => s.status === 'completed')
    .slice()
    .sort((a, b) => (a.endedAt ?? a.startedAt).localeCompare(b.endedAt ?? b.startedAt));

  const map: Record<string, PersonalRecord> = {};

  for (const s of completed) {
    const achievedAt = s.endedAt ?? s.startedAt;
    for (const ex of s.exercises) {
      let existing = map[ex.exerciseId];
      if (!existing) {
        existing = {
          exerciseId: ex.exerciseId,
          exerciseName: ex.exerciseNameSnapshot,
          maxWeightKg: null,
          maxReps: null,
          bestSetVolumeKg: null,
          longestDurationSec: null,
          longestDistanceKm: null,
          achievedAt,
        };
      }

      for (const set of ex.sets) {
        if (!set.completed || set.isWarmup) continue;
        if (set.weightKg !== null && set.weightKg > 0) {
          if (existing.maxWeightKg === null || set.weightKg > existing.maxWeightKg) {
            existing.maxWeightKg = set.weightKg;
            existing.achievedAt = achievedAt;
          }
        }
        if (set.reps !== null && set.reps > 0) {
          if (existing.maxReps === null || set.reps > existing.maxReps) {
            existing.maxReps = set.reps;
            existing.achievedAt = achievedAt;
          }
        }
        const setVol = calculateSetVolumeKg(set, ex.trackingTypeSnapshot);
        if (setVol > 0) {
          if (existing.bestSetVolumeKg === null || setVol > existing.bestSetVolumeKg) {
            existing.bestSetVolumeKg = Math.round(setVol * 10) / 10;
            existing.achievedAt = achievedAt;
          }
        }
        if (set.durationSec !== null && set.durationSec > 0) {
          if (existing.longestDurationSec === null || set.durationSec > existing.longestDurationSec) {
            existing.longestDurationSec = set.durationSec;
            existing.achievedAt = achievedAt;
          }
        }
        if (set.distanceKm !== null && set.distanceKm > 0) {
          if (existing.longestDistanceKm === null || set.distanceKm > existing.longestDistanceKm) {
            existing.longestDistanceKm = set.distanceKm;
            existing.achievedAt = achievedAt;
          }
        }
      }

      if (
        existing.maxWeightKg !== null ||
        existing.maxReps !== null ||
        existing.bestSetVolumeKg !== null ||
        existing.longestDurationSec !== null ||
        existing.longestDistanceKm !== null
      ) {
        map[ex.exerciseId] = existing;
      }
    }
  }

  return map;
}

export interface DetectedRecordBreak {
  exerciseId: string;
  exerciseName: string;
  metric: 'weight' | 'reps' | 'volume' | 'duration' | 'distance';
  newValue: number;
}

export function detectNewRecordsForSession(
  completedSession: WorkoutSession,
  priorSessions: WorkoutSession[]
): DetectedRecordBreak[] {
  const priorOnly = priorSessions.filter(
    (s) => s.status === 'completed' && s.id !== completedSession.id
  );
  if (priorOnly.length === 0) {
    return [];
  }
  const priorPrs = computePersonalRecords(priorOnly);
  const broken: DetectedRecordBreak[] = [];

  for (const ex of completedSession.exercises) {
    const prev = priorPrs[ex.exerciseId];
    if (!prev) continue;
    let bestWeight = prev.maxWeightKg ?? 0;
    let bestReps = prev.maxReps ?? 0;
    let bestVol = prev.bestSetVolumeKg ?? 0;
    let bestDur = prev.longestDurationSec ?? 0;
    let bestDist = prev.longestDistanceKm ?? 0;

    let brokeWeight = false;
    let brokeReps = false;
    let brokeVol = false;
    let brokeDur = false;
    let brokeDist = false;

    for (const s of ex.sets) {
      if (!s.completed || s.isWarmup) continue;
      if (prev.maxWeightKg !== null && s.weightKg !== null && s.weightKg > bestWeight) {
        bestWeight = s.weightKg;
        brokeWeight = true;
      }
      if (prev.maxReps !== null && s.reps !== null && s.reps > bestReps) {
        bestReps = s.reps;
        brokeReps = true;
      }
      const vol = calculateSetVolumeKg(s, ex.trackingTypeSnapshot);
      if (prev.bestSetVolumeKg !== null && vol > bestVol) {
        bestVol = vol;
        brokeVol = true;
      }
      if (prev.longestDurationSec !== null && s.durationSec !== null && s.durationSec > bestDur) {
        bestDur = s.durationSec;
        brokeDur = true;
      }
      if (prev.longestDistanceKm !== null && s.distanceKm !== null && s.distanceKm > bestDist) {
        bestDist = s.distanceKm;
        brokeDist = true;
      }
    }

    if (brokeWeight) {
      broken.push({ exerciseId: ex.exerciseId, exerciseName: ex.exerciseNameSnapshot, metric: 'weight', newValue: bestWeight });
    } else if (brokeVol) {
      broken.push({ exerciseId: ex.exerciseId, exerciseName: ex.exerciseNameSnapshot, metric: 'volume', newValue: bestVol });
    } else if (brokeReps) {
      broken.push({ exerciseId: ex.exerciseId, exerciseName: ex.exerciseNameSnapshot, metric: 'reps', newValue: bestReps });
    } else if (brokeDur) {
      broken.push({ exerciseId: ex.exerciseId, exerciseName: ex.exerciseNameSnapshot, metric: 'duration', newValue: bestDur });
    } else if (brokeDist) {
      broken.push({ exerciseId: ex.exerciseId, exerciseName: ex.exerciseNameSnapshot, metric: 'distance', newValue: bestDist });
    }
  }

  return broken;
}

export function getPreviousExerciseLogs(
  exerciseId: string,
  sessions: WorkoutSession[]
): WorkoutSetLog[] {
  const completed = sessions
    .filter((s) => s.status === 'completed')
    .slice()
    .sort((a, b) => (b.endedAt ?? b.startedAt).localeCompare(a.endedAt ?? a.startedAt));

  for (const s of completed) {
    const match = s.exercises.find((e) => e.exerciseId === exerciseId);
    if (match && match.sets.some((set) => set.completed)) {
      return match.sets;
    }
  }
  return [];
}

/**
 * Only suggests progressive increment if user has >=2 completed sessions for this exercise
 * and completed all working sets in the last session. Returns null otherwise.
 */
export function getProgressiveSuggestionText(
  exerciseId: string,
  sessions: WorkoutSession[],
  unit: WeightUnit
): string | null {
  const recentWithExercise = sessions
    .filter((s) => s.status === 'completed' && s.exercises.some((e) => e.exerciseId === exerciseId))
    .slice()
    .sort((a, b) => (b.endedAt ?? b.startedAt).localeCompare(a.endedAt ?? a.startedAt));
  if (recentWithExercise.length < 2) return null;

  const lastEx = recentWithExercise[0].exercises.find((e) => e.exerciseId === exerciseId);
  if (!lastEx || lastEx.trackingTypeSnapshot !== 'weight_reps') return null;
  const workingSets = lastEx.sets.filter((s) => !s.isWarmup);
  if (workingSets.length === 0 || !workingSets.every((s) => s.completed && (s.weightKg ?? 0) > 0)) {
    return null;
  }
  return unit === 'lbs' ? '+5 lbs' : '+2.5 kg';
}

/* ---------- Analytics, Heatmaps & Muscle Involvement ---------- */

export interface WorkoutRangeStats {
  workoutCount: number;
  totalMinutes: number;
  totalSets: number;
  totalReps: number;
  totalVolumeKg: number;
  avgDurationMin: number;
  dailyVolumeSeries: Array<{ dateKey: string; volumeKg: number; durationMin: number; count: number }>;
}

export function computeWorkoutStats(
  sessions: WorkoutSession[],
  startDateKey: string,
  endDateKey: string
): WorkoutRangeStats {
  const completed = sessions.filter(
    (s) =>
      s.status === 'completed' &&
      s.scheduleDateKey >= startDateKey &&
      s.scheduleDateKey <= endDateKey
  );

  let totalSec = 0;
  let totalSets = 0;
  let totalReps = 0;
  let totalVolumeKg = 0;
  const byDay = new Map<string, { volumeKg: number; durationMin: number; count: number }>();

  for (const s of completed) {
    totalSec += s.elapsedActiveSec;
    const vol = calculateSessionVolumeKg(s);
    totalVolumeKg += vol;
    for (const ex of s.exercises) {
      for (const set of ex.sets) {
        if (!set.completed) continue;
        totalSets += 1;
        if (set.reps && set.reps > 0) totalReps += set.reps;
      }
    }
    const prev = byDay.get(s.scheduleDateKey) ?? { volumeKg: 0, durationMin: 0, count: 0 };
    byDay.set(s.scheduleDateKey, {
      volumeKg: Math.round((prev.volumeKg + vol) * 10) / 10,
      durationMin: prev.durationMin + Math.round(s.elapsedActiveSec / 60),
      count: prev.count + 1,
    });
  }

  const dailyVolumeSeries = Array.from(byDay.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([dateKey, d]) => ({ dateKey, ...d }));

  const totalMinutes = Math.round(totalSec / 60);
  return {
    workoutCount: completed.length,
    totalMinutes,
    totalSets,
    totalReps,
    totalVolumeKg: Math.round(totalVolumeKg),
    avgDurationMin: completed.length > 0 ? Math.round(totalMinutes / completed.length) : 0,
    dailyVolumeSeries,
  };
}

export interface HeatmapDayCell {
  dateKey: string;
  dayNumber: number;
  sessionsCount: number;
  intensity: 0 | 1 | 2 | 3;
}

export function buildWorkoutMonthHeatmap(
  sessions: WorkoutSession[],
  yearMonth: string // YYYY-MM
): HeatmapDayCell[] {
  const [yStr, mStr] = yearMonth.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  if (!Number.isFinite(y) || !Number.isFinite(m) || m < 1 || m > 12) return [];

  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const counts = new Map<string, number>();
  for (const s of sessions) {
    if (s.status === 'completed' && s.scheduleDateKey.startsWith(yearMonth)) {
      counts.set(s.scheduleDateKey, (counts.get(s.scheduleDateKey) ?? 0) + 1);
    }
  }

  const cells: HeatmapDayCell[] = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const dateKey = `${yearMonth}-${String(d).padStart(2, '0')}`;
    const c = counts.get(dateKey) ?? 0;
    const intensity: 0 | 1 | 2 | 3 = c === 0 ? 0 : c === 1 ? 2 : 3;
    cells.push({ dateKey, dayNumber: d, sessionsCount: c, intensity });
  }
  return cells;
}

export interface MuscleActivityEntry {
  muscle: MuscleGroup;
  label: string;
  sessionCount: number;
  setCount: number;
  lastTrainedDate: string | null;
  tier: 'none' | 'wood' | 'bronze' | 'gold';
  exerciseNames: string[];
}

export type MuscleActivityRange = 'this_week' | 'last_week' | 'this_month';

export function computeMuscleActivityMap(
  sessions: WorkoutSession[],
  exercisesById: Map<string, ExerciseDefinition>,
  range: MuscleActivityRange,
  todayKey: string
): Record<MuscleGroup, MuscleActivityEntry> {
  const dayOfWeek = new Date(`${todayKey}T12:00:00Z`).getUTCDay(); // 0=Sun..6=Sat
  const offsetFromMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
  const thisWeekStart = addDays(todayKey, -offsetFromMonday);

  let startKey = thisWeekStart;
  let endKey = todayKey;
  if (range === 'last_week') {
    startKey = addDays(thisWeekStart, -7);
    endKey = addDays(thisWeekStart, -1);
  } else if (range === 'this_month') {
    startKey = `${todayKey.slice(0, 7)}-01`;
    endKey = todayKey;
  }

  const filtered = sessions.filter(
    (s) =>
      s.status === 'completed' &&
      s.scheduleDateKey >= startKey &&
      s.scheduleDateKey <= endKey
  );

  const acc = new Map<
    MuscleGroup,
    { sessionIds: Set<string>; setCount: number; lastDate: string | null; exercises: Set<string> }
  >();
  for (const m of ALL_MUSCLE_GROUPS) {
    acc.set(m, { sessionIds: new Set(), setCount: 0, lastDate: null, exercises: new Set() });
  }

  for (const s of filtered) {
    for (const ex of s.exercises) {
      const completedSets = ex.sets.filter((st) => st.completed && !st.isWarmup).length;
      if (completedSets === 0) continue;

      const def = exercisesById.get(ex.exerciseId);
      const primaries = ex.primaryMusclesSnapshot.length
        ? ex.primaryMusclesSnapshot
        : def?.primaryMuscles ?? [];
      const secondaries = ex.secondaryMusclesSnapshot.length
        ? ex.secondaryMusclesSnapshot
        : def?.secondaryMuscles ?? [];

      const applyMuscle = (muscle: MuscleGroup, sets: number) => {
        const bucket = acc.get(muscle);
        if (!bucket) return;
        bucket.sessionIds.add(s.id);
        bucket.setCount += sets;
        bucket.exercises.add(ex.exerciseNameSnapshot);
        if (!bucket.lastDate || s.scheduleDateKey > bucket.lastDate) {
          bucket.lastDate = s.scheduleDateKey;
        }
      };

      for (const m of primaries) applyMuscle(m, completedSets);
      for (const m of secondaries) applyMuscle(m, Math.max(1, Math.round(completedSets * 0.5)));
    }
  }

  const result = {} as Record<MuscleGroup, MuscleActivityEntry>;
  for (const m of ALL_MUSCLE_GROUPS) {
    const b = acc.get(m)!;
    const sc = b.sessionIds.size;
    const tier: MuscleActivityEntry['tier'] =
      sc === 0 ? 'none' : sc >= 3 || b.setCount >= 10 ? 'gold' : sc >= 2 || b.setCount >= 5 ? 'bronze' : 'wood';
    result[m] = {
      muscle: m,
      label: MUSCLE_GROUP_LABELS[m],
      sessionCount: sc,
      setCount: b.setCount,
      lastTrainedDate: b.lastDate,
      tier,
      exerciseNames: Array.from(b.exercises),
    };
  }
  return result;
}

/* ---------- Curated Exercise Library (42+ real exercises) ---------- */

export const CURATED_EXERCISES: ExerciseDefinition[] = [
  {
    id: 'ex_bench_press',
    name: 'Barbell Bench Press',
    primaryMuscles: ['chest'],
    secondaryMuscles: ['shoulders', 'triceps'],
    equipment: 'barbell',
    trackingType: 'weight_reps',
    category: 'strength',
    difficulty: 'intermediate',
    instructions: [
      'Lie flat on a bench with eyes directly beneath the bar and feet planted firmly.',
      'Grip slightly wider than shoulder width, retract your shoulder blades onto the bench.',
      'Lower the bar under control to your mid-chest, keeping elbows tucked around 45 degrees.',
      'Press straight up until elbows lock smoothly without bouncing off the chest.',
    ],
    formCues: ['Keep wrists stacked over forearms', 'Drive feet lightly into the floor', 'Control the 2-second descent'],
    variations: ['Dumbbell Bench Press', 'Incline Barbell Press', 'Push-ups'],
    isCustom: false,
  },
  {
    id: 'ex_incline_db_press',
    name: 'Dumbbell Incline Press',
    primaryMuscles: ['chest'],
    secondaryMuscles: ['shoulders', 'triceps'],
    equipment: 'dumbbell',
    trackingType: 'weight_reps',
    category: 'strength',
    difficulty: 'beginner',
    instructions: [
      'Set an adjustable bench to a 30-degree incline.',
      'Press dumbbells upward over your upper chest, then lower with elbows at 45 degrees.',
    ],
    formCues: ['Avoid flaring elbows to 90 degrees', 'Stop just outside upper chest before pressing'],
    variations: ['Flat Dumbbell Press', 'Cable Incline Fly'],
    isCustom: false,
  },
  {
    id: 'ex_pushups',
    name: 'Push-Ups',
    primaryMuscles: ['chest'],
    secondaryMuscles: ['shoulders', 'triceps', 'core'],
    equipment: 'bodyweight',
    trackingType: 'bodyweight_reps',
    category: 'bodyweight',
    difficulty: 'beginner',
    instructions: [
      'Start in a strong plank with hands slightly wider than shoulders.',
      'Lower chest toward the floor while keeping ribs tucked and hips aligned.',
      'Press away cleanly through your palms to full extension.',
    ],
    formCues: ['Squeeze glutes and brace core throughout', 'Elevate hands on a bench to scale easier'],
    variations: ['Incline Push-Ups', 'Knee Push-Ups', 'Tempo Push-Ups'],
    isCustom: false,
  },
  {
    id: 'ex_cable_chest_fly',
    name: 'Cable Chest Fly',
    primaryMuscles: ['chest'],
    secondaryMuscles: ['shoulders'],
    equipment: 'cable',
    trackingType: 'weight_reps',
    category: 'strength',
    difficulty: 'beginner',
    instructions: [
      'Set cable pulleys to chest height and step forward into a staggered stance.',
      'Bring handles together in a wide arc with a soft elbow bend.',
    ],
    formCues: ['Keep chest lifted and shoulders down', 'Control the stretch at the back'],
    variations: ['Dumbbell Chest Fly', 'Pec Deck Machine'],
    isCustom: false,
  },
  {
    id: 'ex_dips',
    name: 'Chest & Tricep Dips',
    primaryMuscles: ['chest', 'triceps'],
    secondaryMuscles: ['shoulders'],
    equipment: 'bodyweight',
    trackingType: 'bodyweight_reps',
    category: 'bodyweight',
    difficulty: 'intermediate',
    instructions: [
      'Grip parallel dip bars securely with shoulders pressed down away from ears.',
      'Lower until upper arms are roughly parallel to the floor, then press back up.',
    ],
    formCues: ['Use band assistance if depth compromises shoulder comfort', 'Keep torso steady'],
    variations: ['Bench Dips', 'Assisted Dip Machine'],
    isCustom: false,
  },
  {
    id: 'ex_pullups',
    name: 'Pull-Ups',
    primaryMuscles: ['upper_back'],
    secondaryMuscles: ['biceps', 'forearms', 'core'],
    equipment: 'bodyweight',
    trackingType: 'bodyweight_reps',
    category: 'bodyweight',
    difficulty: 'intermediate',
    instructions: [
      'Hang from a bar with palms facing away slightly wider than shoulders.',
      'Drive elbows toward your ribs until chin clears bar height, then lower under control.',
    ],
    formCues: ['Avoid swinging legs for momentum', 'Initiate with shoulder blades down'],
    variations: ['Band-Assisted Pull-Ups', 'Chin-Ups', 'Lat Pulldown'],
    isCustom: false,
  },
  {
    id: 'ex_lat_pulldown',
    name: 'Lat Pulldown',
    primaryMuscles: ['upper_back'],
    secondaryMuscles: ['biceps', 'forearms'],
    equipment: 'cable',
    trackingType: 'weight_reps',
    category: 'strength',
    difficulty: 'beginner',
    instructions: [
      'Secure knees under the pad and grip the bar wider than shoulder width.',
      'Pull the bar toward your upper collarbone while keeping chest tall.',
    ],
    formCues: ['Lead with elbows moving down', 'Avoid leaning excessively backward'],
    variations: ['Neutral-Grip Pulldown', 'Single-Arm Cable Pulldown'],
    isCustom: false,
  },
  {
    id: 'ex_barbell_row',
    name: 'Barbell Bent-Over Row',
    primaryMuscles: ['upper_back'],
    secondaryMuscles: ['lower_back', 'biceps', 'forearms'],
    equipment: 'barbell',
    trackingType: 'weight_reps',
    category: 'strength',
    difficulty: 'intermediate',
    instructions: [
      'Hinge at the hips with a flat spine and grip the bar shoulder-width apart.',
      'Row the bar smoothly toward your lower ribs and pause briefly before lowering.',
    ],
    formCues: ['Maintain a neutral neck and braced trunk', 'Pull elbows behind the torso'],
    variations: ['Dumbbell One-Arm Row', 'Chest-Supported Row'],
    isCustom: false,
  },
  {
    id: 'ex_seated_cable_row',
    name: 'Seated Cable Row',
    primaryMuscles: ['upper_back'],
    secondaryMuscles: ['biceps', 'forearms', 'lower_back'],
    equipment: 'cable',
    trackingType: 'weight_reps',
    category: 'strength',
    difficulty: 'beginner',
    instructions: [
      'Sit upright with feet braced and slight knee bend.',
      'Pull the handle to your lower abdomen, squeezing shoulder blades together.',
    ],
    formCues: ['Keep torso tall without jerking backward', 'Allow shoulder blades to glide forward slowly'],
    variations: ['Dumbbell Row', 'Resistance Band Row'],
    isCustom: false,
  },
  {
    id: 'ex_db_row',
    name: 'Single-Arm Dumbbell Row',
    primaryMuscles: ['upper_back'],
    secondaryMuscles: ['biceps', 'forearms', 'core'],
    equipment: 'dumbbell',
    trackingType: 'weight_reps',
    category: 'strength',
    difficulty: 'beginner',
    instructions: [
      'Brace one hand and knee on a flat bench with a neutral spine.',
      'Row the dumbbell toward your hip pocket, then lower cleanly to a full stretch.',
    ],
    formCues: ['Avoid twisting your torso upward', 'Keep shoulder pulled away from ear'],
    variations: ['Chest-Supported Dumbbell Row', 'Cable Single-Arm Row'],
    isCustom: false,
  },
  {
    id: 'ex_back_extension',
    name: 'Back Extension',
    primaryMuscles: ['lower_back'],
    secondaryMuscles: ['glutes', 'hamstrings'],
    equipment: 'bodyweight',
    trackingType: 'bodyweight_reps',
    category: 'strength',
    difficulty: 'beginner',
    instructions: [
      'Align hips comfortably over a 45-degree hyperextension pad.',
      'Hinge slowly at the hips, then extend smoothly until your body forms a straight line.',
    ],
    formCues: ['Stop at neutral alignment—do not over-arch', 'Brace glutes at the top'],
    variations: ['Bird Dog', 'Superman Hold'],
    isCustom: false,
  },
  {
    id: 'ex_deadlift',
    name: 'Barbell Deadlift',
    primaryMuscles: ['lower_back', 'hamstrings', 'glutes'],
    secondaryMuscles: ['upper_back', 'forearms', 'quads'],
    equipment: 'barbell',
    trackingType: 'weight_reps',
    category: 'strength',
    difficulty: 'advanced',
    instructions: [
      'Stand with feet hip-width apart and the barbell over mid-foot.',
      'Hinge hips back, brace your core, take slack out of the bar, and drive feet into the floor.',
    ],
    formCues: ['Keep bar close to shins and thighs', 'Lock hips cleanly without leaning back'],
    variations: ['Trap Bar Deadlift', 'Romanian Deadlift'],
    isCustom: false,
  },
  {
    id: 'ex_ohp',
    name: 'Overhead Shoulder Press',
    primaryMuscles: ['shoulders'],
    secondaryMuscles: ['triceps', 'core'],
    equipment: 'barbell',
    trackingType: 'weight_reps',
    category: 'strength',
    difficulty: 'intermediate',
    instructions: [
      'Hold the bar at upper chest height just outside shoulder width.',
      'Brace core and glutes, then press straight overhead until arms are locked beside ears.',
    ],
    formCues: ['Keep ribcage stacked over pelvis', 'Move chin slightly back as bar passes'],
    variations: ['Seated Dumbbell Shoulder Press', 'Arnold Press'],
    isCustom: false,
  },
  {
    id: 'ex_db_shoulder_press',
    name: 'Dumbbell Shoulder Press',
    primaryMuscles: ['shoulders'],
    secondaryMuscles: ['triceps', 'core'],
    equipment: 'dumbbell',
    trackingType: 'weight_reps',
    category: 'strength',
    difficulty: 'beginner',
    instructions: [
      'Hold dumbbells at shoulder height with elbows slightly angled forward.',
      'Press smoothly overhead without clanking weights together, then lower under control.',
    ],
    formCues: ['Keep core braced to avoid lower-back arching', 'Lower to ear level'],
    variations: ['Seated Overhead Press', 'Landmine Press'],
    isCustom: false,
  },
  {
    id: 'ex_lateral_raise',
    name: 'Dumbbell Lateral Raises',
    primaryMuscles: ['shoulders'],
    secondaryMuscles: ['forearms'],
    equipment: 'dumbbell',
    trackingType: 'weight_reps',
    category: 'strength',
    difficulty: 'beginner',
    instructions: [
      'Stand tall with light dumbbells at your sides and soft elbow bend.',
      'Raise arms out to shoulder height in the scapular plane, then lower slowly.',
    ],
    formCues: ['Use controlled light weights', 'Avoid shrugging traps upward'],
    variations: ['Cable Lateral Raise', 'Band Lateral Raise'],
    isCustom: false,
  },
  {
    id: 'ex_face_pull',
    name: 'Cable Face Pull',
    primaryMuscles: ['shoulders', 'upper_back'],
    secondaryMuscles: ['biceps'],
    equipment: 'cable',
    trackingType: 'weight_reps',
    category: 'strength',
    difficulty: 'beginner',
    instructions: [
      'Set a rope attachment at eye height and step back until arms extend.',
      'Pull rope handles toward your forehead while rotating hands outward.',
    ],
    formCues: ['Keep elbows high and proud', 'Pause briefly at peak contraction'],
    variations: ['Band Pull-Apart', 'Rear Delt Fly'],
    isCustom: false,
  },
  {
    id: 'ex_barbell_curl',
    name: 'Barbell / EZ-Bar Curl',
    primaryMuscles: ['biceps'],
    secondaryMuscles: ['forearms'],
    equipment: 'barbell',
    trackingType: 'weight_reps',
    category: 'strength',
    difficulty: 'beginner',
    instructions: [
      'Hold the bar shoulder-width apart with elbows tucked near your ribs.',
      'Curl up smoothly without swinging torso, then lower slowly to full extension.',
    ],
    formCues: ['Keep elbows stationary at sides', 'Control the lowering phase'],
    variations: ['Dumbbell Alternating Curl', 'Hammer Curl'],
    isCustom: false,
  },
  {
    id: 'ex_hammer_curl',
    name: 'Dumbbell Hammer Curl',
    primaryMuscles: ['biceps', 'forearms'],
    secondaryMuscles: [],
    equipment: 'dumbbell',
    trackingType: 'weight_reps',
    category: 'strength',
    difficulty: 'beginner',
    instructions: [
      'Hold dumbbells at your sides with palms facing inward (neutral grip).',
      'Curl smoothly toward shoulders while keeping elbows locked by your ribs.',
    ],
    formCues: ['Avoid swinging hips', 'Maintain neutral wrist alignment'],
    variations: ['Cross-Body Hammer Curl', 'Cable Rope Hammer Curl'],
    isCustom: false,
  },
  {
    id: 'ex_tricep_pushdown',
    name: 'Cable Tricep Pushdown',
    primaryMuscles: ['triceps'],
    secondaryMuscles: ['forearms'],
    equipment: 'cable',
    trackingType: 'weight_reps',
    category: 'strength',
    difficulty: 'beginner',
    instructions: [
      'Pin elbows against your sides holding a rope or straight bar at chest level.',
      'Extend forearms downward until arms straighten cleanly.',
    ],
    formCues: ['Keep upper arms glued in place', 'Return slowly to 90 degrees'],
    variations: ['Overhead Cable Extension', 'Dumbbell Skull Crusher'],
    isCustom: false,
  },
  {
    id: 'ex_db_tricep_ext',
    name: 'Overhead Dumbbell Tricep Extension',
    primaryMuscles: ['triceps'],
    secondaryMuscles: ['shoulders'],
    equipment: 'dumbbell',
    trackingType: 'weight_reps',
    category: 'strength',
    difficulty: 'beginner',
    instructions: [
      'Hold one dumbbell overhead with both palms cupping the top plate.',
      'Bend elbows cleanly behind your head for a stretch, then press back up.',
    ],
    formCues: ['Keep elbows pointing forward rather than flaring wide', 'Brace ribs down'],
    variations: ['Lying Tricep Extension', 'Resistance Band Overhead Extension'],
    isCustom: false,
  },
  {
    id: 'ex_wrist_curl',
    name: 'Farmer Carry & Grip Walk',
    primaryMuscles: ['forearms'],
    secondaryMuscles: ['core', 'upper_back'],
    equipment: 'dumbbell',
    trackingType: 'duration',
    category: 'strength',
    difficulty: 'beginner',
    instructions: [
      'Pick up a balanced dumbbell or kettlebell in each hand with tall posture.',
      'Walk steadily for the target duration without letting weights swing against thighs.',
    ],
    formCues: ['Keep shoulders packed down', 'Breathe steadily under tension'],
    variations: ['Dead Hang', 'Wrist Curls'],
    isCustom: false,
  },
  {
    id: 'ex_plank',
    name: 'Forearm Plank',
    primaryMuscles: ['core'],
    secondaryMuscles: ['shoulders', 'glutes'],
    equipment: 'bodyweight',
    trackingType: 'duration',
    category: 'bodyweight',
    difficulty: 'beginner',
    instructions: [
      'Support yourself on forearms and toes with elbows stacked directly beneath shoulders.',
      'Maintain a straight line from head to heels while breathing smoothly.',
    ],
    formCues: ['Squeeze glutes gently to protect lower back', 'Avoid letting hips sag'],
    variations: ['Side Plank', 'Dead Bug'],
    isCustom: false,
  },
  {
    id: 'ex_dead_bug',
    name: 'Dead Bug',
    primaryMuscles: ['core'],
    secondaryMuscles: ['quads'],
    equipment: 'bodyweight',
    trackingType: 'bodyweight_reps',
    category: 'bodyweight',
    difficulty: 'beginner',
    instructions: [
      'Lie on your back with arms pointed straight up and knees bent 90 degrees over hips.',
      'Slowly extend opposite arm and leg close to the floor while keeping your lower back pressed flat.',
    ],
    formCues: ['Exhale as limb extends', 'Move slowly and deliberately'],
    variations: ['Hollow Body Hold', 'Bicycle Crunch'],
    isCustom: false,
  },
  {
    id: 'ex_hanging_knee_raise',
    name: 'Hanging Knee / Leg Raise',
    primaryMuscles: ['core'],
    secondaryMuscles: ['forearms', 'quads'],
    equipment: 'bodyweight',
    trackingType: 'bodyweight_reps',
    category: 'bodyweight',
    difficulty: 'intermediate',
    instructions: [
      'Hang calmly from a pull-up bar or use a captain’s chair.',
      'Curl knees or straight legs upward by tilting your pelvis slightly, then lower slowly.',
    ],
    formCues: ['Eliminate swinging between reps', 'Lead the lift with abdominal bracing'],
    variations: ['Captain’s Chair Knee Raise', 'Lying Leg Raise'],
    isCustom: false,
  },
  {
    id: 'ex_barbell_squat',
    name: 'Barbell Back Squat',
    primaryMuscles: ['quads', 'glutes'],
    secondaryMuscles: ['hamstrings', 'core', 'lower_back'],
    equipment: 'barbell',
    trackingType: 'weight_reps',
    category: 'strength',
    difficulty: 'intermediate',
    instructions: [
      'Set the bar securely across your upper back and take a shoulder-width stance.',
      'Brace core, sit hips back and down until thighs are at least parallel, and drive back up.',
    ],
    formCues: ['Track knees comfortably over toes', 'Keep heels flat on the ground'],
    variations: ['Goblet Squat', 'Front Squat', 'Bodyweight Squat'],
    isCustom: false,
  },
  {
    id: 'ex_goblet_squat',
    name: 'Dumbbell Goblet Squat',
    primaryMuscles: ['quads', 'glutes'],
    secondaryMuscles: ['core', 'upper_back'],
    equipment: 'dumbbell',
    trackingType: 'weight_reps',
    category: 'strength',
    difficulty: 'beginner',
    instructions: [
      'Hold one dumbbell vertically against your upper chest.',
      'Lower smoothly between your knees keeping torso upright, then stand tall.',
    ],
    formCues: ['Elbows brush inside thighs at depth', 'Even pressure through whole foot'],
    variations: ['Bodyweight Squat', 'Kettlebell Goblet Squat'],
    isCustom: false,
  },
  {
    id: 'ex_bodyweight_squat',
    name: 'Bodyweight Squat',
    primaryMuscles: ['quads', 'glutes'],
    secondaryMuscles: ['core', 'hamstrings'],
    equipment: 'bodyweight',
    trackingType: 'bodyweight_reps',
    category: 'bodyweight',
    difficulty: 'beginner',
    instructions: [
      'Stand shoulder-width apart with toes turned slightly outward.',
      'Sit hips back and bend knees cleanly, keeping chest proud, then stand back up.',
    ],
    formCues: ['Squat to a comfortable, controlled depth', 'Keep heels planted'],
    variations: ['Box Squat', 'Split Squat'],
    isCustom: false,
  },
  {
    id: 'ex_leg_press',
    name: 'Leg Press',
    primaryMuscles: ['quads', 'glutes'],
    secondaryMuscles: ['hamstrings'],
    equipment: 'machine',
    trackingType: 'weight_reps',
    category: 'strength',
    difficulty: 'beginner',
    instructions: [
      'Place feet shoulder-width apart in the middle of the sled and release safeties.',
      'Lower the sled smoothly until knees approach 90 degrees without pelvis lifting, then press up.',
    ],
    formCues: ['Keep lower back pressed against backrest', 'Avoid locking knees abruptly at top'],
    variations: ['Goblet Squat', 'Hack Squat'],
    isCustom: false,
  },
  {
    id: 'ex_walking_lunge',
    name: 'Walking Lunges',
    primaryMuscles: ['quads', 'glutes'],
    secondaryMuscles: ['hamstrings', 'core', 'calves'],
    equipment: 'dumbbell',
    trackingType: 'weight_reps',
    category: 'strength',
    difficulty: 'beginner',
    instructions: [
      'Step forward smoothly and lower back knee gently toward the floor.',
      'Drive through front heel to step into the next stride.',
    ],
    formCues: ['Keep front knee stacked cleanly', 'Take balanced stride length'],
    variations: ['Bodyweight Reverse Lunge', 'Bulgarian Split Squat'],
    isCustom: false,
  },
  {
    id: 'ex_rdl',
    name: 'Romanian Deadlift (RDL)',
    primaryMuscles: ['hamstrings', 'glutes'],
    secondaryMuscles: ['lower_back', 'forearms'],
    equipment: 'barbell',
    trackingType: 'weight_reps',
    category: 'strength',
    difficulty: 'intermediate',
    instructions: [
      'Stand holding barbell or dumbbells at thigh height with soft knee bend.',
      'Push hips straight back while gliding weights down your shins until a clear hamstring stretch, then drive hips forward.',
    ],
    formCues: ['Keep spine neutral and weights close to legs', 'Movement comes from hip hinge, not knee bend'],
    variations: ['Dumbbell RDL', 'Single-Leg RDL'],
    isCustom: false,
  },
  {
    id: 'ex_leg_curl',
    name: 'Seated / Lying Leg Curl',
    primaryMuscles: ['hamstrings'],
    secondaryMuscles: ['calves'],
    equipment: 'machine',
    trackingType: 'weight_reps',
    category: 'strength',
    difficulty: 'beginner',
    instructions: [
      'Adjust pad just above your heels and stabilize thighs.',
      'Curl smoothly through full range and return slowly.',
    ],
    formCues: ['Avoid lifting hips off pad', 'Control the eccentric return'],
    variations: ['Swiss Ball Hamstring Curl', 'Nordic Curl Regression'],
    isCustom: false,
  },
  {
    id: 'ex_hip_thrust',
    name: 'Barbell / Dumbbell Hip Thrust',
    primaryMuscles: ['glutes'],
    secondaryMuscles: ['hamstrings', 'core'],
    equipment: 'barbell',
    trackingType: 'weight_reps',
    category: 'strength',
    difficulty: 'beginner',
    instructions: [
      'Rest mid-shoulder blades comfortably against a sturdy bench with feet flat.',
      'Drive hips up until shins are vertical and torso aligns with thighs, squeezing glutes at top.',
    ],
    formCues: ['Keep chin tucked gently forward', 'Avoid hyperextending the lower back'],
    variations: ['Bodyweight Glute Bridge', 'Single-Leg Glute Bridge'],
    isCustom: false,
  },
  {
    id: 'ex_glute_bridge',
    name: 'Bodyweight Glute Bridge',
    primaryMuscles: ['glutes'],
    secondaryMuscles: ['hamstrings', 'core'],
    equipment: 'bodyweight',
    trackingType: 'bodyweight_reps',
    category: 'bodyweight',
    difficulty: 'beginner',
    instructions: [
      'Lie on your back with knees bent and heels close to glutes.',
      'Press through heels to lift hips to a flat bridge, hold 1 second, and lower cleanly.',
    ],
    formCues: ['Brace core gently so lower back stays neutral'],
    variations: ['Marching Glute Bridge', 'Banded Hip Thrust'],
    isCustom: false,
  },
  {
    id: 'ex_calf_raise',
    name: 'Standing Calf Raise',
    primaryMuscles: ['calves'],
    secondaryMuscles: [],
    equipment: 'bodyweight',
    trackingType: 'bodyweight_reps',
    category: 'strength',
    difficulty: 'beginner',
    instructions: [
      'Stand with balls of feet on a step or flat floor and lightly balance.',
      'Press high onto toes with a 1-second pause, then lower smoothly to a full stretch.',
    ],
    formCues: ['Avoid bouncing at the bottom', 'Full slow range matters most'],
    variations: ['Seated Calf Raise', 'Single-Leg Calf Raise'],
    isCustom: false,
  },
  {
    id: 'ex_kb_swing',
    name: 'Kettlebell Swing',
    primaryMuscles: ['full_body', 'glutes', 'hamstrings'],
    secondaryMuscles: ['core', 'lower_back', 'shoulders'],
    equipment: 'kettlebell',
    trackingType: 'reps',
    category: 'strength',
    difficulty: 'intermediate',
    instructions: [
      'Hinge hips back with kettlebell slightly in front of stance.',
      'Snap hips forward briskly so bell floats to chest height while arms stay relaxed.',
    ],
    formCues: ['Power comes from hips, not shoulders', 'Keep spine long throughout'],
    variations: ['Dumbbell Swing', 'Goblet Squat'],
    isCustom: false,
  },
  {
    id: 'ex_burpees',
    name: 'Step-Back or Standard Burpees',
    primaryMuscles: ['full_body'],
    secondaryMuscles: ['chest', 'quads', 'core'],
    equipment: 'bodyweight',
    trackingType: 'bodyweight_reps',
    category: 'cardio',
    difficulty: 'beginner',
    instructions: [
      'Squat down to place hands on the floor, step or jump back into a solid plank.',
      'Step or hop feet forward and stand tall with an optional low hop.',
    ],
    formCues: ['Step back calmly to keep joints comfortable', 'Maintain steady breathing'],
    variations: ['Low-Impact Step Burpee', 'Mountain Climbers'],
    isCustom: false,
  },
  {
    id: 'ex_outdoor_run',
    name: 'Outdoor Run / Jog',
    primaryMuscles: ['full_body', 'quads', 'hamstrings', 'calves'],
    secondaryMuscles: ['glutes', 'core'],
    equipment: 'outdoor',
    trackingType: 'distance',
    category: 'cardio',
    difficulty: 'beginner',
    instructions: [
      'Start with a 5-minute brisk walk or easy pace to warm joints.',
      'Run at a conversational pace focusing on light, relaxed strides.',
    ],
    formCues: ['Keep cadence smooth', 'Slow down to a walk whenever needed'],
    variations: ['Treadmill Run', 'Brisk Walk'],
    isCustom: false,
  },
  {
    id: 'ex_stationary_bike',
    name: 'Stationary Cycling',
    primaryMuscles: ['quads', 'hamstrings', 'calves'],
    secondaryMuscles: ['glutes'],
    equipment: 'cardio_machine',
    trackingType: 'duration',
    category: 'cardio',
    difficulty: 'beginner',
    instructions: [
      'Adjust seat height so knee maintains a gentle bend at the bottom of the stroke.',
      'Pedal at steady Zone 2 or interval resistance for target duration.',
    ],
    formCues: ['Keep shoulders relaxed off handlebars', 'Maintain smooth pedal circles'],
    variations: ['Outdoor Cycling', 'Elliptical'],
    isCustom: false,
  },
  {
    id: 'ex_rowing_machine',
    name: 'Rowing Ergometer',
    primaryMuscles: ['full_body', 'upper_back', 'quads'],
    secondaryMuscles: ['hamstrings', 'core', 'biceps'],
    equipment: 'cardio_machine',
    trackingType: 'intervals',
    category: 'cardio',
    difficulty: 'beginner',
    instructions: [
      'Drive back through legs first, lean slightly at hips, then pull handle toward lower ribs.',
      'Return arms, hinge hips, then bend knees on the recovery.',
    ],
    formCues: ['60% legs, 20% hinge, 20% pull', 'Avoid rounding shoulders'],
    variations: ['Jump Rope Intervals', 'Assault Bike'],
    isCustom: false,
  },
  {
    id: 'ex_brisk_walk',
    name: 'Incline or Brisk Walk',
    primaryMuscles: ['quads', 'glutes', 'calves'],
    secondaryMuscles: ['hamstrings'],
    equipment: 'outdoor',
    trackingType: 'duration',
    category: 'cardio',
    difficulty: 'beginner',
    instructions: [
      'Walk at a purposeful pace with natural arm swing and tall posture.',
    ],
    formCues: ['Accessible recovery and aerobic base builder'],
    variations: ['Outdoor Trail Walk', 'Treadmill Incline Walk'],
    isCustom: false,
  },
  {
    id: 'ex_cat_cow_thoracic',
    name: 'Cat-Cow & Thoracic Mobility',
    primaryMuscles: ['lower_back', 'upper_back', 'core'],
    secondaryMuscles: ['shoulders'],
    equipment: 'bodyweight',
    trackingType: 'duration',
    category: 'mobility',
    difficulty: 'beginner',
    instructions: [
      'Start on hands and knees with neutral spine.',
      'Slowly cycle between arching gently upward and softening chest downward with steady breaths.',
    ],
    formCues: ['Move slowly within comfortable range only'],
    variations: ['World’s Greatest Stretch', 'Thread the Needle'],
    isCustom: false,
  },
  {
    id: 'ex_hip_90_90',
    name: '90/90 Hip Mobility & Pigeon Stretch',
    primaryMuscles: ['glutes', 'hamstrings'],
    secondaryMuscles: ['lower_back', 'quads'],
    equipment: 'bodyweight',
    trackingType: 'duration',
    category: 'mobility',
    difficulty: 'beginner',
    instructions: [
      'Sit upright with front and back legs bent at 90 degrees.',
      'Hinge gently forward over the front shin for 30–45 seconds per side.',
    ],
    formCues: ['Support hands on the floor if tight', 'Breathe deeply without forcing depth'],
    variations: ['Figure-4 Supine Stretch', 'Frog Stretch'],
    isCustom: false,
  },
];

export const CURATED_EXERCISES_BY_ID: Map<string, ExerciseDefinition> = new Map(
  CURATED_EXERCISES.map((ex) => [ex.id, ex])
);

function buildPremadeExercise(
  id: string,
  orderIndex: number,
  setsCount: number,
  reps: number | null,
  durationSec: number | null,
  restSec: number
): WorkoutRoutineExercise {
  const def = CURATED_EXERCISES_BY_ID.get(id)!;
  const targets: WorkoutSetTarget[] = Array.from({ length: setsCount }, (_, idx) => ({
    id: `${id}_t_${idx + 1}`,
    setNumber: idx + 1,
    targetReps: reps,
    targetWeightKg: null,
    targetDurationSec: durationSec,
    targetDistanceKm: null,
    isWarmup: false,
  }));
  return {
    id: `re_${id}_${orderIndex}`,
    exerciseId: def.id,
    exerciseNameSnapshot: def.name,
    primaryMusclesSnapshot: def.primaryMuscles,
    secondaryMusclesSnapshot: def.secondaryMuscles,
    trackingTypeSnapshot: def.trackingType,
    orderIndex,
    supersetGroupId: null,
    supersetRounds: 1,
    restSec,
    notes: def.formCues[0] ?? '',
    targets,
  };
}

export const PREMADE_WORKOUT_ROUTINES: WorkoutRoutine[] = [
  {
    id: 'premade_full_body',
    userId: 'system',
    name: 'Full Body Foundation',
    description: 'Balanced compound session suitable for beginners and consistent general strength (3 days/week).',
    collection: 'gym_sessions',
    estimatedMinutes: 45,
    scheduledWeekdays: [1, 3, 5],
    isPremade: true,
    archived: false,
    exercises: [
      buildPremadeExercise('ex_goblet_squat', 0, 3, 10, null, 90),
      buildPremadeExercise('ex_bench_press', 1, 3, 8, null, 90),
      buildPremadeExercise('ex_seated_cable_row', 2, 3, 10, null, 75),
      buildPremadeExercise('ex_db_shoulder_press', 3, 3, 10, null, 75),
      buildPremadeExercise('ex_plank', 4, 3, null, 45, 45),
    ],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'premade_push_day',
    userId: 'system',
    name: 'Push Day',
    description: 'Chest, shoulders, and triceps strength progression with manageable working volume.',
    collection: 'gym_sessions',
    estimatedMinutes: 50,
    scheduledWeekdays: [1, 4],
    isPremade: true,
    archived: false,
    exercises: [
      buildPremadeExercise('ex_bench_press', 0, 4, 8, null, 90),
      buildPremadeExercise('ex_incline_db_press', 1, 3, 10, null, 75),
      buildPremadeExercise('ex_db_shoulder_press', 2, 3, 10, null, 75),
      buildPremadeExercise('ex_lateral_raise', 3, 3, 12, null, 60),
      buildPremadeExercise('ex_tricep_pushdown', 4, 3, 12, null, 60),
    ],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'premade_pull_day',
    userId: 'system',
    name: 'Pull Day',
    description: 'Upper back, rear delts, and arms for balanced posture and pulling strength.',
    collection: 'gym_sessions',
    estimatedMinutes: 45,
    scheduledWeekdays: [2, 5],
    isPremade: true,
    archived: false,
    exercises: [
      buildPremadeExercise('ex_lat_pulldown', 0, 4, 10, null, 90),
      buildPremadeExercise('ex_db_row', 1, 3, 10, null, 75),
      buildPremadeExercise('ex_face_pull', 2, 3, 15, null, 60),
      buildPremadeExercise('ex_barbell_curl', 3, 3, 10, null, 60),
      buildPremadeExercise('ex_hammer_curl', 4, 2, 12, null, 60),
    ],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'premade_legs',
    userId: 'system',
    name: 'Leg Day',
    description: 'Quads, hamstrings, glutes, and calves with controlled tempo and steady rest.',
    collection: 'gym_sessions',
    estimatedMinutes: 50,
    scheduledWeekdays: [3, 6],
    isPremade: true,
    archived: false,
    exercises: [
      buildPremadeExercise('ex_barbell_squat', 0, 3, 8, null, 120),
      buildPremadeExercise('ex_rdl', 1, 3, 10, null, 90),
      buildPremadeExercise('ex_walking_lunge', 2, 3, 12, null, 75),
      buildPremadeExercise('ex_leg_curl', 3, 3, 12, null, 60),
      buildPremadeExercise('ex_calf_raise', 4, 3, 15, null, 45),
    ],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'premade_upper_body',
    userId: 'system',
    name: 'Upper Body',
    description: 'Efficient push + pull upper body workout ideal for 4-day Upper/Lower splits.',
    collection: 'gym_sessions',
    estimatedMinutes: 45,
    scheduledWeekdays: [1, 4],
    isPremade: true,
    archived: false,
    exercises: [
      buildPremadeExercise('ex_incline_db_press', 0, 3, 10, null, 90),
      buildPremadeExercise('ex_seated_cable_row', 1, 3, 10, null, 90),
      buildPremadeExercise('ex_ohp', 2, 3, 8, null, 90),
      buildPremadeExercise('ex_lat_pulldown', 3, 3, 10, null, 75),
      buildPremadeExercise('ex_tricep_pushdown', 4, 2, 12, null, 60),
    ],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'premade_lower_body',
    userId: 'system',
    name: 'Lower Body',
    description: 'Beginner-friendly lower body strength targeting glutes, quads, and posterior chain.',
    collection: 'gym_sessions',
    estimatedMinutes: 45,
    scheduledWeekdays: [2, 5],
    isPremade: true,
    archived: false,
    exercises: [
      buildPremadeExercise('ex_leg_press', 0, 3, 10, null, 90),
      buildPremadeExercise('ex_rdl', 1, 3, 10, null, 90),
      buildPremadeExercise('ex_hip_thrust', 2, 3, 12, null, 75),
      buildPremadeExercise('ex_calf_raise', 3, 3, 15, null, 45),
    ],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'premade_bodyweight',
    userId: 'system',
    name: 'Bodyweight Home',
    description: 'Zero-equipment total-body session you can complete in a bedroom or living room.',
    collection: 'home_workouts',
    estimatedMinutes: 25,
    scheduledWeekdays: [1, 3, 5],
    isPremade: true,
    archived: false,
    exercises: [
      buildPremadeExercise('ex_bodyweight_squat', 0, 3, 15, null, 45),
      buildPremadeExercise('ex_pushups', 1, 3, 10, null, 45),
      buildPremadeExercise('ex_glute_bridge', 2, 3, 15, null, 45),
      buildPremadeExercise('ex_dead_bug', 3, 3, 12, null, 45),
      buildPremadeExercise('ex_plank', 4, 2, null, 45, 45),
    ],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'premade_mobility',
    userId: 'system',
    name: 'Mobility Reset',
    description: 'Gentle spine, hip, and shoulder mobility routine for stiff mornings or post-desk posture.',
    collection: 'mobility',
    estimatedMinutes: 15,
    scheduledWeekdays: [0, 3],
    isPremade: true,
    archived: false,
    exercises: [
      buildPremadeExercise('ex_cat_cow_thoracic', 0, 2, null, 60, 20),
      buildPremadeExercise('ex_hip_90_90', 1, 2, null, 90, 20),
      buildPremadeExercise('ex_dead_bug', 2, 2, 10, null, 30),
    ],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'premade_cardio',
    userId: 'system',
    name: 'Cardio Aerobic Base',
    description: 'Steady-state heart-healthy cardio adaptable for running, cycling, or brisk walking.',
    collection: 'cardio',
    estimatedMinutes: 30,
    scheduledWeekdays: [2, 6],
    isPremade: true,
    archived: false,
    exercises: [
      buildPremadeExercise('ex_stationary_bike', 0, 1, null, 1500, 60),
      buildPremadeExercise('ex_plank', 1, 2, null, 40, 30),
    ],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'premade_general_fitness',
    userId: 'system',
    name: 'General Fitness Mix',
    description: 'Approachable mix of strength, steady movement, and core stability.',
    collection: 'weekly_routine',
    estimatedMinutes: 30,
    scheduledWeekdays: [1, 4],
    isPremade: true,
    archived: false,
    exercises: [
      buildPremadeExercise('ex_bodyweight_squat', 0, 3, 12, null, 45),
      buildPremadeExercise('ex_pushups', 1, 3, 10, null, 45),
      buildPremadeExercise('ex_kb_swing', 2, 3, 12, null, 60),
      buildPremadeExercise('ex_brisk_walk', 3, 1, null, 900, 30),
    ],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'premade_recovery',
    userId: 'system',
    name: 'Recovery & Stretching',
    description: 'Low-strain restorative session for rest days and sore muscles.',
    collection: 'recovery',
    estimatedMinutes: 20,
    scheduledWeekdays: [0],
    isPremade: true,
    archived: false,
    exercises: [
      buildPremadeExercise('ex_brisk_walk', 0, 1, null, 600, 30),
      buildPremadeExercise('ex_cat_cow_thoracic', 1, 2, null, 60, 20),
      buildPremadeExercise('ex_hip_90_90', 2, 2, null, 90, 20),
    ],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
];
