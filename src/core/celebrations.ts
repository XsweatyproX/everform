/**
 * Habimora Celebration & Confetti domain types and pure rules.
 * Zero React or DOM dependencies.
 */

export type CelebrationLevel = 'micro' | 'standard' | 'major';

export type CelebrationTriggerType =
  | 'habit_completed'
  | 'workout_set_completed'
  | 'routine_step_completed'
  | 'all_daily_habits'
  | 'workout_completed'
  | 'focus_completed'
  | 'routine_completed'
  | 'weekly_challenge'
  | 'streak_milestone'
  | 'goal_completed'
  | 'workout_pr'
  | 'daily_flow_completed'
  | 'onboarding_completed';

export interface CelebrationPreferences {
  enabled: boolean;
  intensity: 'subtle' | 'full';
  soundEnabled: boolean;
}

export const DEFAULT_CELEBRATION_PREFS: CelebrationPreferences = {
  enabled: true,
  intensity: 'full',
  soundEnabled: false,
};

export interface CelebrationOrigin {
  x: number;
  y: number;
}

export interface CelebrationEvent {
  id: string;
  level: CelebrationLevel;
  trigger: CelebrationTriggerType;
  title: string;
  subtitle?: string;
  origin?: CelebrationOrigin;
  createdAt: number;
}

export function getDefaultCelebrationLevel(trigger: CelebrationTriggerType): CelebrationLevel {
  switch (trigger) {
    case 'habit_completed':
    case 'workout_set_completed':
    case 'routine_step_completed':
      return 'micro';
    case 'all_daily_habits':
    case 'workout_completed':
    case 'focus_completed':
    case 'routine_completed':
    case 'weekly_challenge':
      return 'standard';
    case 'streak_milestone':
    case 'goal_completed':
    case 'workout_pr':
    case 'daily_flow_completed':
    case 'onboarding_completed':
      return 'major';
  }
}

export function getCelebrationCopy(
  trigger: CelebrationTriggerType,
  meta?: { label?: string; streakDays?: number }
): { title: string; subtitle?: string } {
  switch (trigger) {
    case 'habit_completed':
      return { title: 'Completed', subtitle: meta?.label };
    case 'workout_set_completed':
      return { title: 'Set logged', subtitle: meta?.label };
    case 'routine_step_completed':
      return { title: 'Step complete', subtitle: meta?.label };
    case 'all_daily_habits':
      return { title: 'All habits done today', subtitle: 'Clean sweep on your daily rhythm' };
    case 'workout_completed':
      return { title: 'Workout complete', subtitle: meta?.label ?? 'Session recorded cleanly' };
    case 'focus_completed':
      return { title: 'Focus session complete', subtitle: meta?.label ?? 'Time well spent' };
    case 'routine_completed':
      return { title: 'Routine finished', subtitle: meta?.label };
    case 'weekly_challenge':
      return { title: 'Weekly challenge completed', subtitle: meta?.label };
    case 'streak_milestone':
      return {
        title: meta?.streakDays ? `${meta.streakDays}-day streak reached` : 'Streak milestone reached',
        subtitle: meta?.label ?? 'Steady consistency paying off',
      };
    case 'goal_completed':
      return { title: 'Goal achieved', subtitle: meta?.label };
    case 'workout_pr':
      return { title: 'New personal record', subtitle: meta?.label };
    case 'daily_flow_completed':
      return { title: 'Daily flow complete', subtitle: 'Every scheduled rhythm finished' };
    case 'onboarding_completed':
      return { title: 'Welcome to Habimora', subtitle: 'Your workspace is ready' };
  }
}

export function getEffectiveParticleCount(
  level: CelebrationLevel,
  intensity: CelebrationPreferences['intensity']
): number {
  const base = level === 'major' ? 92 : level === 'standard' ? 54 : 22;
  return intensity === 'subtle' ? Math.max(12, Math.round(base * 0.55)) : base;
}

export function getCelebrationDurationMs(level: CelebrationLevel): number {
  if (level === 'major') return 2600;
  if (level === 'standard') return 1400;
  return 750;
}

/**
 * Deduplicates rapid taps or double triggers within cooldownMs.
 */
export function shouldTriggerCelebration(
  signature: string,
  nowMs: number,
  recentMap: Map<string, number>,
  cooldownMs = 1500
): boolean {
  const prev = recentMap.get(signature);
  if (prev !== undefined && nowMs - prev < cooldownMs) {
    return false;
  }
  recentMap.set(signature, nowMs);
  // Keep map bounded
  if (recentMap.size > 40) {
    for (const [k, ts] of recentMap.entries()) {
      if (nowMs - ts > 10_000) recentMap.delete(k);
    }
  }
  return true;
}

export const STREAK_CELEBRATION_MILESTONES = [7, 14, 30, 50, 100, 180, 365] as const;

export function isStreakMilestone(streakDays: number): boolean {
  return (STREAK_CELEBRATION_MILESTONES as readonly number[]).includes(streakDays);
}
