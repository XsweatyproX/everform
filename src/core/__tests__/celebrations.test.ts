import { describe, it, expect } from 'vitest';
import {
  DEFAULT_CELEBRATION_PREFS,
  STREAK_CELEBRATION_MILESTONES,
  getCelebrationCopy,
  getCelebrationDurationMs,
  getDefaultCelebrationLevel,
  getEffectiveParticleCount,
  isStreakMilestone,
  shouldTriggerCelebration,
  type CelebrationTriggerType,
} from '../celebrations';

describe('celebrations domain engine', () => {
  it('maps all 13 trigger types to the expected micro, standard, or major intensity level', () => {
    const expectations: Record<CelebrationTriggerType, 'micro' | 'standard' | 'major'> = {
      habit_completed: 'micro',
      workout_set_completed: 'micro',
      routine_step_completed: 'micro',
      all_daily_habits: 'standard',
      workout_completed: 'standard',
      focus_completed: 'standard',
      routine_completed: 'standard',
      weekly_challenge: 'standard',
      streak_milestone: 'major',
      goal_completed: 'major',
      workout_pr: 'major',
      daily_flow_completed: 'major',
      onboarding_completed: 'major',
    };

    for (const [trigger, expected] of Object.entries(expectations)) {
      expect(getDefaultCelebrationLevel(trigger as CelebrationTriggerType)).toBe(expected);
    }
  });

  it('recognizes official streak milestones and rejects ordinary streak days', () => {
    for (const day of STREAK_CELEBRATION_MILESTONES) {
      expect(isStreakMilestone(day)).toBe(true);
    }
    expect(isStreakMilestone(1)).toBe(false);
    expect(isStreakMilestone(6)).toBe(false);
    expect(isStreakMilestone(8)).toBe(false);
    expect(isStreakMilestone(29)).toBe(false);
  });

  it('builds clean celebration copy for triggers and optional metadata', () => {
    expect(getCelebrationCopy('habit_completed', { label: 'Morning Walk' })).toEqual({
      title: 'Completed',
      subtitle: 'Morning Walk',
    });
    expect(getCelebrationCopy('streak_milestone', { streakDays: 30, label: 'Deep Work' })).toEqual({
      title: '30-day streak reached',
      subtitle: 'Deep Work',
    });
    expect(getCelebrationCopy('workout_pr', { label: 'Barbell Bench Press' })).toEqual({
      title: 'New personal record',
      subtitle: 'Barbell Bench Press',
    });
    expect(getCelebrationCopy('onboarding_completed')).toEqual({
      title: 'Welcome to Habimora',
      subtitle: 'Your workspace is ready',
    });
  });

  it('scales particle counts by level and subtle/full preference without dropping below minimum floor', () => {
    expect(DEFAULT_CELEBRATION_PREFS).toEqual({
      enabled: true,
      intensity: 'full',
      soundEnabled: false,
    });
    expect(getEffectiveParticleCount('micro', 'full')).toBe(22);
    expect(getEffectiveParticleCount('standard', 'full')).toBe(54);
    expect(getEffectiveParticleCount('major', 'full')).toBe(92);

    expect(getEffectiveParticleCount('micro', 'subtle')).toBe(12);
    expect(getEffectiveParticleCount('standard', 'subtle')).toBe(30);
    expect(getEffectiveParticleCount('major', 'subtle')).toBe(51);

    expect(getCelebrationDurationMs('micro')).toBe(750);
    expect(getCelebrationDurationMs('standard')).toBe(1400);
    expect(getCelebrationDurationMs('major')).toBe(2600);
  });

  it('deduplicates rapid repeated triggers within the cooldown window', () => {
    const recent = new Map<string, number>();
    expect(shouldTriggerCelebration('habit_h1', 1000, recent, 1500)).toBe(true);
    expect(shouldTriggerCelebration('habit_h1', 1800, recent, 1500)).toBe(false);
    expect(shouldTriggerCelebration('habit_h2', 1800, recent, 1500)).toBe(true);
    expect(shouldTriggerCelebration('habit_h1', 2600, recent, 1500)).toBe(true);

    // Prunes stale entries when map grows past 40 items
    for (let i = 0; i < 45; i++) {
      shouldTriggerCelebration(`sig_${i}`, 1000 + i, recent, 1500);
    }
    expect(shouldTriggerCelebration('fresh_sig', 50_000, recent, 1500)).toBe(true);
    expect(recent.has('sig_0')).toBe(false);
  });
});
