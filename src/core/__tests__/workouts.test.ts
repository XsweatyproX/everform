import { describe, it, expect } from 'vitest';
import {
  ALL_MUSCLE_GROUPS,
  CURATED_EXERCISES,
  CURATED_EXERCISES_BY_ID,
  PREMADE_WORKOUT_ROUTINES,
  buildWorkoutMonthHeatmap,
  calculateRestRemainingSec,
  calculateSessionCompletedSets,
  calculateSessionElapsedSec,
  calculateSessionTotalSets,
  calculateSessionVolumeKg,
  calculateSetVolumeKg,
  computeMuscleActivityMap,
  computePersonalRecords,
  computeWorkoutStats,
  convertWeightFromKg,
  convertWeightToKg,
  detectNewRecordsForSession,
  formatDurationCompact,
  formatVolume,
  formatWeight,
  getPreviousExerciseLogs,
  getProgressiveSuggestionText,
  kgToLbs,
  lbsToKg,
  type ActiveRestTimerState,
  type WorkoutSession,
  type WorkoutSetLog,
} from '../workouts';

function makeSet(overrides: Partial<WorkoutSetLog> = {}): WorkoutSetLog {
  return {
    id: overrides.id ?? 's1',
    setNumber: overrides.setNumber ?? 1,
    isWarmup: overrides.isWarmup ?? false,
    reps: overrides.reps ?? 8,
    weightKg: overrides.weightKg ?? 80,
    durationSec: overrides.durationSec ?? null,
    distanceKm: overrides.distanceKm ?? null,
    completed: overrides.completed ?? true,
    completedAt: overrides.completedAt ?? '2026-05-10T10:15:00.000Z',
  };
}

function makeSession(overrides: Partial<WorkoutSession> = {}): WorkoutSession {
  return {
    id: overrides.id ?? 'ws_1',
    userId: overrides.userId ?? 'user_1',
    routineId: overrides.routineId ?? 'premade_push_day',
    routineNameSnapshot: overrides.routineNameSnapshot ?? 'Push Day',
    scheduleDateKey: overrides.scheduleDateKey ?? '2026-05-10',
    startedAt: overrides.startedAt ?? '2026-05-10T10:00:00.000Z',
    endedAt: overrides.endedAt === undefined ? '2026-05-10T10:45:00.000Z' : overrides.endedAt,
    elapsedActiveSec: overrides.elapsedActiveSec ?? 2700,
    pausedAtMs: overrides.pausedAtMs === undefined ? null : overrides.pausedAtMs,
    resumedAtMs: overrides.resumedAtMs === undefined ? null : overrides.resumedAtMs,
    status: overrides.status ?? 'completed',
    notes: overrides.notes ?? '',
    linkedHabitId: overrides.linkedHabitId ?? null,
    exercises: overrides.exercises ?? [
      {
        id: 'ex_1',
        exerciseId: 'ex_bench_press',
        exerciseNameSnapshot: 'Barbell Bench Press',
        primaryMusclesSnapshot: ['chest'],
        secondaryMusclesSnapshot: ['shoulders', 'triceps'],
        trackingTypeSnapshot: 'weight_reps',
        orderIndex: 0,
        supersetGroupId: null,
        supersetRounds: 1,
        restSec: 90,
        notes: '',
        sets: [makeSet({ id: 's1', setNumber: 1, weightKg: 80, reps: 8 })],
      },
    ],
    updatedAt: overrides.updatedAt ?? '2026-05-10T10:45:00.000Z',
  };
}

describe('workouts, strength progression & muscle activity engine', () => {
  it('ships valid curated exercises and premade starter templates with zero broken references', () => {
    expect(CURATED_EXERCISES.length).toBeGreaterThanOrEqual(40);
    expect(PREMADE_WORKOUT_ROUTINES.length).toBeGreaterThanOrEqual(10);
    for (const routine of PREMADE_WORKOUT_ROUTINES) {
      expect(routine.exercises.length).toBeGreaterThan(0);
      for (const ex of routine.exercises) {
        expect(CURATED_EXERCISES_BY_ID.has(ex.exerciseId)).toBe(true);
      }
    }
  });

  it('converts and formats weights, volumes, and durations cleanly', () => {
    expect(kgToLbs(100)).toBeCloseTo(220.5, 1);
    expect(lbsToKg(220.46)).toBeCloseTo(100, 0);
    expect(convertWeightFromKg(60, 'kg')).toBe(60);
    expect(convertWeightToKg(135, 'lbs')).toBeCloseTo(61.23, 1);
    expect(formatWeight(80, 'kg')).toBe('80 kg');
    expect(formatWeight(null, 'kg')).toBe('—');
    expect(formatVolume(1500, 'kg')).toContain('1,500 kg');
    expect(formatDurationCompact(95)).toBe('01:35');
    expect(formatDurationCompact(3900)).toBe('1h 5m');
  });

  it('computes volume strictly for completed weight_reps working sets and excludes warmup or unlogged sets', () => {
    const working = makeSet({ weightKg: 80, reps: 8, isWarmup: false, completed: true });
    const warmup = makeSet({ weightKg: 40, reps: 10, isWarmup: true, completed: true });
    const incomplete = makeSet({ weightKg: 90, reps: 5, isWarmup: false, completed: false });

    expect(calculateSetVolumeKg(working, 'weight_reps')).toBe(640);
    expect(calculateSetVolumeKg(warmup, 'weight_reps')).toBe(0);
    expect(calculateSetVolumeKg(incomplete, 'weight_reps')).toBe(0);
    expect(calculateSetVolumeKg(working, 'bodyweight_reps')).toBe(0);
    expect(calculateSetVolumeKg(working, 'duration')).toBe(0);

    const session = makeSession({
      exercises: [
        {
          id: 'e1',
          exerciseId: 'ex_bench_press',
          exerciseNameSnapshot: 'Barbell Bench Press',
          primaryMusclesSnapshot: ['chest'],
          secondaryMusclesSnapshot: ['shoulders', 'triceps'],
          trackingTypeSnapshot: 'weight_reps',
          orderIndex: 0,
          supersetGroupId: null,
          supersetRounds: 1,
          restSec: 90,
          notes: '',
          sets: [warmup, working, incomplete],
        },
      ],
    });
    expect(calculateSessionVolumeKg(session)).toBe(640);
    expect(calculateSessionCompletedSets(session)).toBe(2);
    expect(calculateSessionTotalSets(session)).toBe(3);
  });

  it('calculates timestamp-safe active workout duration and rest timer remaining seconds across pause/resume', () => {
    const startMs = Date.parse('2026-05-10T10:00:00.000Z');
    const runningSession = makeSession({
      status: 'in_progress',
      endedAt: null,
      elapsedActiveSec: 120,
      pausedAtMs: null,
      resumedAtMs: startMs,
    });
    expect(calculateSessionElapsedSec(runningSession, startMs + 45_000)).toBe(165);

    const pausedSession = makeSession({
      status: 'in_progress',
      endedAt: null,
      elapsedActiveSec: 165,
      pausedAtMs: startMs + 45_000,
      resumedAtMs: null,
    });
    expect(calculateSessionElapsedSec(pausedSession, startMs + 120_000)).toBe(165);

    const runningTimer: ActiveRestTimerState = {
      exerciseId: 'ex_bench_press',
      exerciseName: 'Barbell Bench Press',
      setNumber: 1,
      totalSec: 90,
      deadlineMs: startMs + 90_000,
      pausedRemainingSec: null,
    };
    expect(calculateRestRemainingSec(runningTimer, startMs + 30_000)).toBe(60);

    const pausedTimer: ActiveRestTimerState = {
      ...runningTimer,
      deadlineMs: null,
      pausedRemainingSec: 42,
    };
    expect(calculateRestRemainingSec(pausedTimer, startMs + 80_000)).toBe(42);
    expect(calculateRestRemainingSec(null, startMs)).toBe(0);
  });

  it('never fabricates PRs on the very first session and detects legitimate record breaks later', () => {
    const first = makeSession({
      id: 'ws_1',
      scheduleDateKey: '2026-05-03',
      endedAt: '2026-05-03T10:45:00.000Z',
    });
    expect(detectNewRecordsForSession(first, [])).toEqual([]);

    const second = makeSession({
      id: 'ws_2',
      scheduleDateKey: '2026-05-10',
      endedAt: '2026-05-10T10:45:00.000Z',
      exercises: [
        {
          id: 'ex_2',
          exerciseId: 'ex_bench_press',
          exerciseNameSnapshot: 'Barbell Bench Press',
          primaryMusclesSnapshot: ['chest'],
          secondaryMusclesSnapshot: ['shoulders', 'triceps'],
          trackingTypeSnapshot: 'weight_reps',
          orderIndex: 0,
          supersetGroupId: null,
          supersetRounds: 1,
          restSec: 90,
          notes: '',
          sets: [makeSet({ weightKg: 85, reps: 8 })],
        },
      ],
    });

    const broken = detectNewRecordsForSession(second, [first]);
    expect(broken).toHaveLength(1);
    expect(broken[0]).toMatchObject({
      exerciseId: 'ex_bench_press',
      metric: 'weight',
      newValue: 85,
    });

    const prs = computePersonalRecords([first, second]);
    expect(prs.ex_bench_press?.maxWeightKg).toBe(85);
    expect(prs.ex_bench_press?.bestSetVolumeKg).toBe(680);
  });

  it('gates progressive overload indicator to verified >=2 completed sessions with all working sets finished', () => {
    const s1 = makeSession({ id: 'ws_1', endedAt: '2026-05-03T10:45:00.000Z' });
    expect(getProgressiveSuggestionText('ex_bench_press', [s1], 'kg')).toBeNull();

    const s2 = makeSession({ id: 'ws_2', endedAt: '2026-05-10T10:45:00.000Z' });
    expect(getProgressiveSuggestionText('ex_bench_press', [s1, s2], 'kg')).toBe('+2.5 kg');
    expect(getProgressiveSuggestionText('ex_bench_press', [s1, s2], 'lbs')).toBe('+5 lbs');

    const s2Incomplete = makeSession({
      id: 'ws_2_inc',
      endedAt: '2026-05-10T10:45:00.000Z',
      exercises: [
        {
          ...s2.exercises[0],
          sets: [makeSet({ completed: false, weightKg: 80, reps: 8 })],
        },
      ],
    });
    expect(getProgressiveSuggestionText('ex_bench_press', [s1, s2Incomplete], 'kg')).toBeNull();
    expect(getPreviousExerciseLogs('ex_bench_press', [s1, s2])).toHaveLength(1);
  });

  it('computes honest zeroed muscle activity when empty and accurate weekly tiers when trained', () => {
    const emptyMap = computeMuscleActivityMap([], CURATED_EXERCISES_BY_ID, 'this_week', '2026-05-10');
    for (const m of ALL_MUSCLE_GROUPS) {
      expect(emptyMap[m].sessionCount).toBe(0);
      expect(emptyMap[m].tier).toBe('none');
    }

    const s1 = makeSession({
      id: 'ws_a',
      scheduleDateKey: '2026-05-05',
      exercises: [
        {
          id: 'e1',
          exerciseId: 'ex_bench_press',
          exerciseNameSnapshot: 'Barbell Bench Press',
          primaryMusclesSnapshot: ['chest'],
          secondaryMusclesSnapshot: ['shoulders', 'triceps'],
          trackingTypeSnapshot: 'weight_reps',
          orderIndex: 0,
          supersetGroupId: null,
          supersetRounds: 1,
          restSec: 90,
          notes: '',
          sets: [
            makeSet({ id: 's1', setNumber: 1, weightKg: 80, reps: 8 }),
            makeSet({ id: 's2', setNumber: 2, weightKg: 80, reps: 8 }),
            makeSet({ id: 's3', setNumber: 3, weightKg: 80, reps: 8 }),
          ],
        },
      ],
    });
    const s2 = makeSession({
      ...s1,
      id: 'ws_b',
      scheduleDateKey: '2026-05-08',
    });

    const weekMap = computeMuscleActivityMap([s1, s2], CURATED_EXERCISES_BY_ID, 'this_week', '2026-05-10');
    expect(weekMap.chest.sessionCount).toBe(2);
    expect(weekMap.chest.setCount).toBe(6);
    expect(weekMap.chest.tier).toBe('bronze');
    expect(weekMap.shoulders.sessionCount).toBe(2);
    expect(weekMap.quads.tier).toBe('none');

    const heatmap = buildWorkoutMonthHeatmap([s1, s2], '2026-05');
    expect(heatmap).toHaveLength(31);
    expect(heatmap[4].sessionsCount).toBe(1);
    expect(heatmap[4].intensity).toBe(2);

    const stats = computeWorkoutStats([s1, s2], '2026-05-04', '2026-05-10');
    expect(stats.workoutCount).toBe(2);
    expect(stats.totalSets).toBe(6);
    expect(stats.totalVolumeKg).toBe(3840);
  });
});
