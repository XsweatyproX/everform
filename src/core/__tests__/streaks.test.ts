import { describe, expect, it } from 'vitest';
import {
  calculateDailyProgress,
  calculateHabitStreak,
  calculateOverallDailyStreak,
  formatEntryId,
  type Habit,
  type HabitEntry,
} from '../index';

function makeHabit(overrides: Partial<Habit> = {}): Habit {
  return {
    id: 'h1',
    userId: 'u1',
    name: 'reading',
    description: '',
    reason: '',
    categoryId: 'reading',
    icon: 'book-open',
    accent: 'ivory',
    habitType: 'check',
    targetValue: 1,
    targetUnit: 'session',
    frequencyType: 'daily',
    scheduleConfig: {},
    startDate: '2026-12-01',
    endDate: null,
    status: 'active',
    sortOrder: 0,
    isFavorite: false,
    pausedFrom: null,
    reminderEnabled: false,
    reminderTime: null,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    ...overrides,
  };
}

function makeEntry(
  habitId: string,
  entryDate: string,
  status: HabitEntry['completionStatus'] = 'completed',
  recordedValue = 1
): HabitEntry {
  return {
    id: formatEntryId(habitId, entryDate),
    userId: 'u1',
    habitId,
    entryDate,
    recordedValue,
    targetValueSnapshot: 1,
    completionStatus: status,
    completedAt: status === 'completed' ? `${entryDate}T18:00:00.000Z` : null,
    note: '',
    updatedAt: `${entryDate}T18:00:00.000Z`,
  };
}

describe('streak & consistency engine', () => {
  it('calculates consecutive daily streaks and keeps yesterday active when today is pending', () => {
    const habit = makeHabit({ startDate: '2026-12-15' });
    const entries = [
      makeEntry('h1', '2026-12-18'),
      makeEntry('h1', '2026-12-19'),
      makeEntry('h1', '2026-12-20'),
    ];
    const res = calculateHabitStreak(habit, entries, '2026-12-21');
    expect(res.currentStreak).toBe(3);
    expect(res.longestStreak).toBe(3);
    expect(res.unit).toBe('days');
    expect(res.reachedMilestones).toEqual([3]);
    expect(res.nextMilestone).toBe(7);

    // Completing today extends streak to 4
    const resDone = calculateHabitStreak(habit, [...entries, makeEntry('h1', '2026-12-21')], '2026-12-21');
    expect(resDone.currentStreak).toBe(4);
    expect(resDone.totalCompletions).toBe(4);
  });

  it('breaks streak on missed scheduled day and recovers cleanly via historical correction', () => {
    const habit = makeHabit({ startDate: '2026-12-15' });
    const entries = [
      makeEntry('h1', '2026-12-18'),
      // 19th missed
      makeEntry('h1', '2026-12-20'),
      makeEntry('h1', '2026-12-21'),
    ];
    expect(calculateHabitStreak(habit, entries, '2026-12-21').currentStreak).toBe(2);

    // User corrects missed 19th entry
    const corrected = [...entries, makeEntry('h1', '2026-12-19')];
    expect(calculateHabitStreak(habit, corrected, '2026-12-21').currentStreak).toBe(4);
  });

  it('never breaks streak on unscheduled rest days', () => {
    // Mon, Wed, Fri habit
    const mwf = makeHabit({
      startDate: '2026-12-14',
      frequencyType: 'specific_days',
      scheduleConfig: { daysOfWeek: [1, 3, 5] },
    });
    const entries = [
      makeEntry('h1', '2026-12-14'), // Mon
      makeEntry('h1', '2026-12-16'), // Wed
      makeEntry('h1', '2026-12-18'), // Fri
      makeEntry('h1', '2026-12-21'), // Mon
    ];
    expect(calculateHabitStreak(mwf, entries, '2026-12-21').currentStreak).toBe(4);
  });

  it('distinguishes streak protection from actual completions', () => {
    const habit = makeHabit({ startDate: '2026-12-15' });
    const entries = [
      makeEntry('h1', '2026-12-18', 'completed'),
      makeEntry('h1', '2026-12-19', 'protected', 0),
      makeEntry('h1', '2026-12-20', 'completed'),
    ];
    const res = calculateHabitStreak(habit, entries, '2026-12-21');
    expect(res.currentStreak).toBe(2); // protected preserves streak without inflating count
    expect(res.totalCompletions).toBe(2);
    expect(res.protectedDaysUsed).toBe(1);
  });

  it('evaluates weekly target habits in weeks without demanding daily completion', () => {
    const gym = makeHabit({
      id: 'gym',
      frequencyType: 'times_per_week',
      scheduleConfig: { timesPerWeek: 3 },
      startDate: '2026-12-07',
    });
    const entries = [
      // Week of Dec 7-13: 3 sessions (met)
      makeEntry('gym', '2026-12-07'),
      makeEntry('gym', '2026-12-09'),
      makeEntry('gym', '2026-12-11'),
      // Week of Dec 14-20: 3 sessions (met)
      makeEntry('gym', '2026-12-14'),
      makeEntry('gym', '2026-12-16'),
      makeEntry('gym', '2026-12-19'),
      // Week of Dec 21: 1 so far (in progress)
      makeEntry('gym', '2026-12-21'),
    ];
    const res = calculateHabitStreak(gym, entries, '2026-12-21', 1);
    expect(res.unit).toBe('weeks');
    expect(res.currentStreak).toBe(2);
    expect(res.weeklyCompletedCount).toBe(1);
    expect(res.weeklyTargetCount).toBe(3);
    expect(res.weeklyTargetMet).toBe(false);
  });

  it('treats days with zero scheduled habits as rest days and preserves overall streak', () => {
    const mwf = makeHabit({
      startDate: '2026-12-18',
      frequencyType: 'specific_days',
      scheduleConfig: { daysOfWeek: [1, 5] }, // Fri & Mon
    });
    const entries = [
      makeEntry('h1', '2026-12-18'), // Fri
      makeEntry('h1', '2026-12-21'), // Mon
    ];
    const sat = calculateDailyProgress([mwf], entries, '2026-12-19', 1);
    expect(sat.isRestDay).toBe(true);
    expect(sat.percentage).toBeNull();
    expect(calculateOverallDailyStreak([mwf], entries, '2026-12-21', 1).current).toBe(2);
  });
});
