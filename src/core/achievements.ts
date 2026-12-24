/**
 * Real-data Achievements & Milestones engine.
 * Every unlocked badge is derived strictly from the user's recorded history.
 */

import { getLocalizedAchievement, type AppLanguage } from './i18n';

export interface AchievementItem {
  id: string;
  title: string;
  description: string;
  category: 'consistency' | 'habits' | 'fitness' | 'wellness' | 'focus';
  accent: 'coral' | 'sage' | 'amber' | 'slate';
  progress: number;
  target: number;
  unlocked: boolean;
}

export interface AchievementInputs {
  activeHabitsCount: number;
  totalCompletions: number;
  longestStreak: number;
  completedWorkouts: number;
  totalFocusMinutes: number;
  goalsCount: number;
  waterGoalDays: number;
  stepGoalDays: number;
  sleepLoggedNights: number;
}

export function calculateAchievements(input: AchievementInputs, lang: AppLanguage = 'English'): AchievementItem[] {
  const make = (
    id: string,
    title: string,
    description: string,
    category: AchievementItem['category'],
    accent: AchievementItem['accent'],
    rawProgress: number,
    target: number
  ): AchievementItem => {
    const loc = getLocalizedAchievement(lang, id, title, description);
    return {
      id,
      title: loc.title,
      description: loc.description,
      category,
      accent,
      progress: Math.min(target, Math.max(0, Math.round(rawProgress))),
      target,
      unlocked: rawProgress >= target,
    };
  };

  return [
    make('first_habit', 'First seed', 'Create your first active habit.', 'habits', 'sage', input.activeHabitsCount, 1),
    make('check_10', 'Getting moving', 'Complete 10 habit check-ins.', 'habits', 'coral', input.totalCompletions, 10),
    make('check_50', 'Momentum builder', 'Complete 50 habit check-ins.', 'habits', 'coral', input.totalCompletions, 50),
    make('check_150', 'Habit architect', 'Complete 150 habit check-ins.', 'habits', 'amber', input.totalCompletions, 150),
    make('streak_3', '3-day spark', 'Reach a 3-day habit streak.', 'consistency', 'amber', input.longestStreak, 3),
    make('streak_7', 'Full week rhythm', 'Reach a 7-day habit streak.', 'consistency', 'coral', input.longestStreak, 7),
    make('streak_30', 'Unshakable month', 'Reach a 30-day habit streak.', 'consistency', 'sage', input.longestStreak, 30),
    make('workout_1', 'First session', 'Finish 1 tracked workout.', 'fitness', 'coral', input.completedWorkouts, 1),
    make('workout_10', 'Gym regular', 'Finish 10 tracked workouts.', 'fitness', 'slate', input.completedWorkouts, 10),
    make('focus_60', 'Deep hour', 'Log 60 minutes of focused work.', 'focus', 'slate', input.totalFocusMinutes, 60),
    make('water_5', 'Hydrated week', 'Hit your water goal on 5 days.', 'wellness', 'sage', input.waterGoalDays, 5),
    make('steps_5', 'Active walker', 'Hit your step goal on 5 days.', 'wellness', 'amber', input.stepGoalDays, 5),
    make('sleep_7', 'Rest tracker', 'Log 7 nights of sleep.', 'wellness', 'slate', input.sleepLoggedNights, 7),
    make('goal_1', 'Clear target', 'Save your first personal goal.', 'habits', 'sage', input.goalsCount, 1),
  ];
}
