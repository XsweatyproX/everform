import { describe, expect, it } from 'vitest';
import {
  calculateAchievements,
  DEFAULT_HOME_WIDGETS,
  detectHabitRecoveryCandidates,
  getLangHtmlCode,
  isRtlLanguage,
  normalizeAppLanguage,
  translate,
  type Habit,
  type HabitEntry,
} from '../index';

function makeHabit(overrides: Partial<Habit> = {}): Habit {
  return {
    id: 'h_1',
    userId: 'u_1',
    name: 'read',
    description: '',
    reason: '',
    categoryId: 'reading',
    icon: 'book-open',
    accent: 'coral',
    habitType: 'quantity',
    targetValue: 20,
    targetUnit: 'pages',
    frequencyType: 'daily',
    scheduleConfig: { timeOfDay: 'evening' },
    startDate: '2026-12-01',
    endDate: null,
    status: 'active',
    pausedFrom: null,
    isFavorite: false,
    reminderEnabled: false,
    reminderTime: null,
    sortOrder: 0,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    ...overrides,
  };
}

function makeEntry(habitId: string, entryDate: string, status: HabitEntry['completionStatus'] = 'completed'): HabitEntry {
  return {
    id: `${habitId}_${entryDate}`,
    habitId,
    userId: 'u_1',
    entryDate,
    completionStatus: status,
    recordedValue: status === 'completed' ? 20 : 0,
    targetValueSnapshot: 20,
    note: '',
    completedAt: status === 'completed' ? `${entryDate}T10:00:00.000Z` : null,
    updatedAt: `${entryDate}T10:00:00.000Z`,
  };
}

describe('i18n & RTL helpers', () => {
  it('normalizes unknown languages safely to English', () => {
    expect(normalizeAppLanguage('unknown')).toBe('English');
    expect(normalizeAppLanguage(null)).toBe('English');
    expect(normalizeAppLanguage('العربية')).toBe('العربية');
  });

  it('flags Arabic as RTL and other languages as LTR', () => {
    expect(isRtlLanguage('العربية')).toBe(true);
    expect(getLangHtmlCode('العربية')).toBe('ar');
    expect(isRtlLanguage('English')).toBe(false);
    expect(isRtlLanguage('Hausa')).toBe(false);
    expect(getLangHtmlCode('Español')).toBe('es');
  });

  it('translates core navigation labels across supported languages', () => {
    expect(translate('English', 'nav.habits')).toBe('Habits');
    expect(translate('Español', 'nav.habits')).toBe('Hábitos');
    expect(translate('Français', 'nav.stats')).toBe('Stats');
    expect(translate('Deutsch', 'nav.plan')).toBe('Plan');
    expect(translate('Hausa', 'nav.home')).toBe('Gida');
    expect(translate('العربية', 'nav.home')).toBe('الرئيسية');
  });
});

describe('calculateAchievements', () => {
  it('computes real unlocked milestones without fabricating progress', () => {
    const empty = calculateAchievements({
      activeHabitsCount: 0,
      totalCompletions: 0,
      longestStreak: 0,
      completedWorkouts: 0,
      totalFocusMinutes: 0,
      goalsCount: 0,
      waterGoalDays: 0,
      stepGoalDays: 0,
      sleepLoggedNights: 0,
    });
    expect(empty.every((a) => !a.unlocked)).toBe(true);

    const active = calculateAchievements({
      activeHabitsCount: 2,
      totalCompletions: 12,
      longestStreak: 7,
      completedWorkouts: 1,
      totalFocusMinutes: 65,
      goalsCount: 1,
      waterGoalDays: 5,
      stepGoalDays: 2,
      sleepLoggedNights: 7,
    });
    const byId = new Map(active.map((a) => [a.id, a]));
    expect(byId.get('first_habit')?.unlocked).toBe(true);
    expect(byId.get('check_10')?.unlocked).toBe(true);
    expect(byId.get('check_50')?.unlocked).toBe(false);
    expect(byId.get('streak_7')?.unlocked).toBe(true);
    expect(byId.get('workout_1')?.unlocked).toBe(true);
    expect(byId.get('focus_60')?.unlocked).toBe(true);
    expect(byId.get('water_5')?.unlocked).toBe(true);
    expect(byId.get('steps_5')?.unlocked).toBe(false);
    expect(byId.get('sleep_7')?.unlocked).toBe(true);
  });
});

describe('detectHabitRecoveryCandidates', () => {
  it('flags active habits missed 2+ scheduled days in the last 7 days', () => {
    const h = makeHabit({ id: 'h_miss', name: 'reading', targetValue: 20, targetUnit: 'pages' });
    const entries: HabitEntry[] = [
      makeEntry('h_miss', '2026-12-15', 'completed'),
      makeEntry('h_miss', '2026-12-16', 'completed'),
      makeEntry('h_miss', '2026-12-17', 'completed'),
      makeEntry('h_miss', '2026-12-18', 'completed'),
      makeEntry('h_miss', '2026-12-19', 'completed'),
    ];
    // 2026-12-20 and 2026-12-21 are missed relative to today 2026-12-22
    const found = detectHabitRecoveryCandidates([h], entries, '2026-12-22');
    expect(found).toHaveLength(1);
    expect(found[0].missedCount).toBe(2);
    expect(found[0].lastCompletedDate).toBe('2026-12-19');
    expect(found[0].suggestion).toContain('10 pages');
  });

  it('skips paused, weekly-flex, and protected habits', () => {
    const paused = makeHabit({ id: 'h_p', status: 'paused' });
    const weekly = makeHabit({ id: 'h_w', frequencyType: 'times_per_week', scheduleConfig: { timesPerWeek: 3 } });
    const ok = makeHabit({ id: 'h_ok', startDate: '2026-12-20' });
    const entries: HabitEntry[] = [
      makeEntry('h_ok', '2026-12-20', 'protected'),
      makeEntry('h_ok', '2026-12-21', 'completed'),
    ];
    expect(detectHabitRecoveryCandidates([paused, weekly, ok], entries, '2026-12-22')).toHaveLength(0);
  });
});

describe('DEFAULT_HOME_WIDGETS simplification', () => {
  it('keeps all 8 customizable widgets intact with core 5 visible by default', () => {
    expect(DEFAULT_HOME_WIDGETS).toHaveLength(8);
    expect(DEFAULT_HOME_WIDGETS.filter((w) => w.visible)).toHaveLength(5);
  });
});
