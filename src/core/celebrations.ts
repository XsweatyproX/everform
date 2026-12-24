/**
 * Habimora Celebration & Confetti domain types and pure rules.
 * Zero React or DOM dependencies.
 */

import { translate, type AppLanguage } from './i18n';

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
  meta?: { label?: string; streakDays?: number; lang?: AppLanguage }
): { title: string; subtitle?: string } {
  const lang = meta?.lang ?? 'English';
  switch (trigger) {
    case 'habit_completed':
      return { title: translate(lang, 'celebratex.completed'), subtitle: meta?.label };
    case 'workout_set_completed':
      return { title: translate(lang, 'celebratex.setLogged'), subtitle: meta?.label };
    case 'routine_step_completed':
      return { title: translate(lang, 'celebratex.stepComplete'), subtitle: meta?.label };
    case 'all_daily_habits':
      return { title: translate(lang, 'celebratex.allDailyTitle'), subtitle: translate(lang, 'celebratex.allDailySub') };
    case 'workout_completed':
      return { title: translate(lang, 'celebratex.workoutDoneTitle'), subtitle: meta?.label ?? translate(lang, 'celebratex.workoutDoneSub') };
    case 'focus_completed':
      return { title: translate(lang, 'celebratex.focusDoneTitle'), subtitle: meta?.label ?? translate(lang, 'celebratex.focusDoneSub') };
    case 'routine_completed':
      return { title: translate(lang, 'celebratex.routineDoneTitle'), subtitle: meta?.label };
    case 'weekly_challenge':
      return { title: translate(lang, 'celebratex.weeklyChallengeTitle'), subtitle: meta?.label };
    case 'streak_milestone':
      return {
        title: meta?.streakDays
          ? translate(lang, 'celebratex.streakDaysTitle', { days: meta.streakDays })
          : translate(lang, 'celebratex.streakGenericTitle'),
        subtitle: meta?.label ?? translate(lang, 'celebratex.streakSub'),
      };
    case 'goal_completed':
      return { title: translate(lang, 'celebratex.goalDoneTitle'), subtitle: meta?.label };
    case 'workout_pr':
      return { title: translate(lang, 'celebratex.prTitle'), subtitle: meta?.label };
    case 'daily_flow_completed':
      return { title: translate(lang, 'celebratex.dailyFlowTitle'), subtitle: translate(lang, 'celebratex.dailyFlowSub') };
    case 'onboarding_completed':
      return { title: translate(lang, 'celebratex.welcomeTitle'), subtitle: translate(lang, 'celebratex.welcomeSub') };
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
