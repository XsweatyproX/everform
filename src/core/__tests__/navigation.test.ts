import { describe, expect, it } from 'vitest';
import { normalizeNavTab } from '../../components/BottomNav';
import { DEFAULT_HOME_WIDGETS, mergeHomeWidgets } from '../workouts';

describe('navigation and simplified Home widget layout', () => {
  it('normalizes 5-tab and legacy navigation tabs without dropping users', () => {
    expect(normalizeNavTab('home')).toBe('home');
    expect(normalizeNavTab('habits')).toBe('habits');
    expect(normalizeNavTab('plan')).toBe('plan');
    expect(normalizeNavTab('stats')).toBe('stats');
    expect(normalizeNavTab('profile')).toBe('profile');

    // Legacy 4-tab and 6-tab values map cleanly
    expect(normalizeNavTab('today')).toBe('home');
    expect(normalizeNavTab('insights')).toBe('stats');
    expect(normalizeNavTab('activity')).toBe('plan');
    expect(normalizeNavTab('health')).toBe('plan');
    expect(normalizeNavTab('coach')).toBe('plan');
    expect(normalizeNavTab('groups')).toBe('plan');

    expect(normalizeNavTab(undefined)).toBe('home');
    expect(normalizeNavTab('unknown_tab')).toBe('home');
  });

  it('includes balanced Habimora ecosystem widgets within Firestore profile rules limit (<= 12)', () => {
    const ids = DEFAULT_HOME_WIDGETS.map((w) => w.id);
    expect(DEFAULT_HOME_WIDGETS.length).toBe(8);
    expect(DEFAULT_HOME_WIDGETS.length).toBeLessThanOrEqual(12);
    expect(DEFAULT_HOME_WIDGETS.filter((w) => w.visible).length).toBe(5);
    expect(ids).toEqual(
      expect.arrayContaining([
        'daily_progress',
        'habits_today',
        'today_plan',
        'ai_coach',
        'health_wellness',
        'workout_today',
        'community',
        'streaks',
      ])
    );
  });

  it('migrates legacy Home widget IDs while preserving visibility, compact density, and custom order', () => {
    const merged = mergeHomeWidgets([
      { id: 'habits_today', visible: true, compact: false, order: 0 },
      { id: 'hydration_steps', visible: false, compact: true, order: 1 },
      { id: 'daily_flow', visible: true, compact: true, order: 2 },
      { id: 'workout_today', visible: false, compact: true, order: 3 },
    ]);

    expect(merged).toHaveLength(DEFAULT_HOME_WIDGETS.length);

    const health = merged.find((w) => w.id === 'health_wellness');
    const plan = merged.find((w) => w.id === 'today_plan');
    const workout = merged.find((w) => w.id === 'workout_today');
    const coach = merged.find((w) => w.id === 'ai_coach');

    expect(health?.visible).toBe(false);
    expect(health?.compact).toBe(true);
    expect(plan?.visible).toBe(true);
    expect(plan?.compact).toBe(true);
    expect(workout?.visible).toBe(false);
    expect(coach?.visible).toBe(false);

    // Order values should be cleanly sequential 0..N-1
    expect(merged.map((w) => w.order)).toEqual(merged.map((_, idx) => idx));
  });
});
