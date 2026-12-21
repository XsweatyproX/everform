import { describe, expect, it } from 'vitest';
import { addDays, diffDays, getWeekDates, isHabitScheduledOnDate, type Habit } from '../index';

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
    habitType: 'quantity',
    targetValue: 20,
    targetUnit: 'pages',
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

describe('dates & scheduling', () => {
  it('handles DST transitions without shifting calendar dates', () => {
    // US spring-forward weekend in March 2026
    expect(addDays('2026-03-07', 1)).toBe('2026-03-08');
    expect(addDays('2026-03-08', 1)).toBe('2026-03-09');
    expect(diffDays('2026-03-09', '2026-03-07')).toBe(2);
    // US fall-back weekend in November 2026
    expect(addDays('2026-11-01', 1)).toBe('2026-11-02');
    expect(diffDays('2026-11-02', '2026-10-31')).toBe(2);
  });

  it('computes Monday-first week boundaries accurately', () => {
    // 2026-12-21 is Monday
    const week = getWeekDates('2026-12-24', 1);
    expect(week[0]).toBe('2026-12-21');
    expect(week[6]).toBe('2026-12-27');
  });

  it('respects specific weekday schedules', () => {
    const mwf = makeHabit({
      frequencyType: 'specific_days',
      scheduleConfig: { daysOfWeek: [1, 3, 5] },
    });
    expect(isHabitScheduledOnDate(mwf, '2026-12-21')).toBe(true); // Monday
    expect(isHabitScheduledOnDate(mwf, '2026-12-22')).toBe(false); // Tuesday
    expect(isHabitScheduledOnDate(mwf, '2026-12-23')).toBe(true); // Wednesday
    expect(isHabitScheduledOnDate(mwf, '2026-12-27')).toBe(false); // Sunday
  });

  it('respects interval schedules starting from startDate', () => {
    const everyThree = makeHabit({
      startDate: '2026-12-10',
      frequencyType: 'interval',
      scheduleConfig: { intervalDays: 3 },
    });
    expect(isHabitScheduledOnDate(everyThree, '2026-12-10')).toBe(true);
    expect(isHabitScheduledOnDate(everyThree, '2026-12-11')).toBe(false);
    expect(isHabitScheduledOnDate(everyThree, '2026-12-13')).toBe(true);
  });

  it('preserves history before pausedFrom and hides from pausedFrom onward', () => {
    const paused = makeHabit({
      status: 'paused',
      pausedFrom: '2026-12-15',
    });
    expect(isHabitScheduledOnDate(paused, '2026-12-14')).toBe(true);
    expect(isHabitScheduledOnDate(paused, '2026-12-15')).toBe(false);
  });

  it('excludes archived habits from all dates', () => {
    const archived = makeHabit({ status: 'archived' });
    expect(isHabitScheduledOnDate(archived, '2026-12-21')).toBe(false);
  });
});
