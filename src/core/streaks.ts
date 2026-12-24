/**
 * Habimora streak & consistency engine.
 * Pure, tested business logic handling daily streaks, weekly targets, rest days,
 * streak protection, paused habits, and historical corrections without fabricating completions.
 */

import { addDays, getWeekDates, getWeekStart, getWeekdayLetter } from './dates';
import { translate, type AppLanguage } from './i18n';
import {
  indexEntriesById,
  isEntryCompleted,
  isEntryProtected,
  isHabitActiveForDailyDenominator,
  isHabitScheduledOnDate,
} from './scheduling';
import type {
  DailyProgressSummary,
  DayCellSummary,
  Habit,
  HabitEntry,
  HabitStreakResult,
} from './types';

export const STREAK_MILESTONES = [3, 7, 14, 21, 30, 60, 100, 365] as const;

function buildMilestones(current: number, longest: number): { reached: number[]; next: number | null } {
  const best = Math.max(current, longest);
  const reached = STREAK_MILESTONES.filter((m) => best >= m);
  const next = STREAK_MILESTONES.find((m) => m > current) ?? null;
  return { reached: [...reached], next };
}

export function calculateHabitStreak(
  habit: Habit,
  entries: HabitEntry[],
  referenceDate: string,
  weekStartsOn: 0 | 1 = 1
): HabitStreakResult {
  const entriesById = indexEntriesById(entries.filter((e) => e.habitId === habit.id));
  const completedEntries = entries.filter(
    (e) => e.habitId === habit.id && e.completionStatus === 'completed'
  );
  const protectedDaysUsed = entries.filter(
    (e) => e.habitId === habit.id && e.completionStatus === 'protected'
  ).length;
  const totalCompletions = completedEntries.length;

  // Weekly target streak calculation
  if (habit.frequencyType === 'times_per_week') {
    const weeklyTarget = Math.max(1, Math.min(7, habit.scheduleConfig.timesPerWeek ?? 3));
    const currentWeekDates = getWeekDates(referenceDate, weekStartsOn);
    const weeklyCompletedCount = currentWeekDates.filter((d) =>
      isEntryCompleted(entriesById.get(`${habit.id}_${d}`))
    ).length;
    const weeklyTargetMet = weeklyCompletedCount >= weeklyTarget;

    // Walk backward week by week from reference week (grace period on current incomplete week)
    const refWeekStart = getWeekStart(referenceDate, weekStartsOn);
    const startWeek = getWeekStart(habit.startDate, weekStartsOn);
    let currentStreak = 0;
    let cursor = refWeekStart;
    let checked = 0;

    while (cursor >= startWeek && checked < 104) {
      const wDates = getWeekDates(cursor, weekStartsOn);
      const count = wDates.filter((d) => isEntryCompleted(entriesById.get(`${habit.id}_${d}`))).length;
      const hasProtected = wDates.some((d) => isEntryProtected(entriesById.get(`${habit.id}_${d}`)));

      if (count >= weeklyTarget || hasProtected) {
        currentStreak += 1;
      } else if (cursor === refWeekStart) {
        // Current week is still in progress — do not prematurely break streak
      } else {
        break;
      }
      cursor = addDays(cursor, -7);
      checked += 1;
    }

    // Compute longest weekly streak across full span
    let longestStreak = currentStreak;
    let running = 0;
    cursor = startWeek;
    checked = 0;
    while (cursor <= refWeekStart && checked < 104) {
      const wDates = getWeekDates(cursor, weekStartsOn);
      const count = wDates.filter((d) => isEntryCompleted(entriesById.get(`${habit.id}_${d}`))).length;
      const hasProtected = wDates.some((d) => isEntryProtected(entriesById.get(`${habit.id}_${d}`)));
      if (count >= weeklyTarget || hasProtected) {
        running += 1;
        longestStreak = Math.max(longestStreak, running);
      } else if (cursor !== refWeekStart) {
        running = 0;
      }
      cursor = addDays(cursor, 7);
      checked += 1;
    }

    // 30-day rate compared against expected weekly pace
    const rate30d = calculateWeeklyRate30d(habit, entriesById, referenceDate);
    const { reached, next } = buildMilestones(currentStreak, longestStreak);

    return {
      currentStreak,
      longestStreak,
      unit: 'weeks',
      totalCompletions,
      completionRate30d: rate30d,
      weeklyTargetMet,
      weeklyCompletedCount,
      weeklyTargetCount: weeklyTarget,
      protectedDaysUsed,
      reachedMilestones: reached,
      nextMilestone: next,
    };
  }

  // Daily / specific-days / interval / one-time streak calculation
  let currentStreak = 0;
  let cursor = referenceDate;
  const maxLookback = 730;
  let looked = 0;

  while (cursor >= habit.startDate && looked < maxLookback) {
    const scheduled = isHabitScheduledOnDate(habit, cursor);
    if (!scheduled) {
      // Unscheduled rest day or paused period never breaks the streak
      cursor = addDays(cursor, -1);
      looked += 1;
      continue;
    }
    const entry = entriesById.get(`${habit.id}_${cursor}`);
    if (isEntryCompleted(entry)) {
      currentStreak += 1;
    } else if (isEntryProtected(entry)) {
      // Protected day keeps the streak intact without inflating completed count
    } else if (cursor === referenceDate) {
      // Today is still in progress — keep yesterday's active streak visible
    } else {
      break;
    }
    cursor = addDays(cursor, -1);
    looked += 1;
  }

  // Compute longest streak from startDate -> referenceDate
  let longestStreak = currentStreak;
  let running = 0;
  cursor = habit.startDate;
  looked = 0;
  while (cursor <= referenceDate && looked < 1095) {
    if (isHabitScheduledOnDate(habit, cursor)) {
      const entry = entriesById.get(`${habit.id}_${cursor}`);
      if (isEntryCompleted(entry)) {
        running += 1;
        longestStreak = Math.max(longestStreak, running);
      } else if (isEntryProtected(entry)) {
        // Maintain running streak
      } else if (cursor !== referenceDate) {
        running = 0;
      }
    }
    cursor = addDays(cursor, 1);
    looked += 1;
  }

  // 30-day completion rate
  let scheduled30 = 0;
  let completed30 = 0;
  for (let i = 0; i < 30; i++) {
    const d = addDays(referenceDate, -i);
    if (d < habit.startDate) break;
    if (isHabitScheduledOnDate(habit, d)) {
      scheduled30 += 1;
      if (isEntryCompleted(entriesById.get(`${habit.id}_${d}`))) {
        completed30 += 1;
      }
    }
  }
  const completionRate30d = scheduled30 > 0 ? Math.round((completed30 / scheduled30) * 100) : null;
  const { reached, next } = buildMilestones(currentStreak, longestStreak);

  return {
    currentStreak,
    longestStreak,
    unit: 'days',
    totalCompletions,
    completionRate30d,
    weeklyTargetMet: false,
    weeklyCompletedCount: 0,
    weeklyTargetCount: 0,
    protectedDaysUsed,
    reachedMilestones: reached,
    nextMilestone: next,
  };
}

function calculateWeeklyRate30d(
  habit: Habit,
  entriesById: Map<string, HabitEntry>,
  referenceDate: string
): number | null {
  const target = Math.max(1, Math.min(7, habit.scheduleConfig.timesPerWeek ?? 3));
  let completed = 0;
  let activeDays = 0;
  for (let i = 0; i < 28; i++) {
    const d = addDays(referenceDate, -i);
    if (d < habit.startDate) break;
    activeDays += 1;
    if (isEntryCompleted(entriesById.get(`${habit.id}_${d}`))) {
      completed += 1;
    }
  }
  if (activeDays === 0) return null;
  const expected = Math.max(1, (activeDays / 7) * target);
  return Math.min(100, Math.round((completed / expected) * 100));
}

export function buildWeekStrip(
  habit: Habit,
  entriesById: Map<string, HabitEntry>,
  selectedDate: string,
  todayKey: string,
  weekStartsOn: 0 | 1 = 1,
  lang: AppLanguage = 'English'
): DayCellSummary[] {
  const dates = getWeekDates(selectedDate, weekStartsOn);
  return dates.map((date) => {
    const entry = entriesById.get(`${habit.id}_${date}`);
    const scheduled = isHabitScheduledOnDate(habit, date);
    let status: DayCellSummary['status'] = 'pending';

    if (entry?.completionStatus === 'completed') {
      status = 'completed';
    } else if (entry?.completionStatus === 'protected') {
      status = 'protected';
    } else if (entry?.completionStatus === 'partial') {
      status = 'partial';
    } else if (entry?.completionStatus === 'skipped') {
      status = 'skipped';
    } else if (!scheduled) {
      status = 'unscheduled';
    } else if (date > todayKey) {
      status = 'future';
    } else if (date < todayKey) {
      status = 'missed';
    } else {
      status = 'pending';
    }

    return {
      date,
      weekdayShort: getWeekdayLetter(date, lang),
      scheduled,
      status,
      recordedValue: entry?.recordedValue ?? 0,
      targetValue: entry?.targetValueSnapshot ?? habit.targetValue,
      isSelectedDay: date === selectedDate,
      isToday: date === todayKey,
    };
  });
}

export function calculateDailyProgress(
  habits: Habit[],
  entries: HabitEntry[],
  dateKey: string,
  weekStartsOn: 0 | 1 = 1
): DailyProgressSummary {
  const entriesById = indexEntriesById(entries);
  const activeHabits = habits.filter((h) => h.status !== 'archived');

  let scheduledCount = 0;
  let completedCount = 0;
  let partialCount = 0;
  let protectedCount = 0;

  for (const habit of activeHabits) {
    const countsToday = isHabitActiveForDailyDenominator(habit, dateKey, entriesById, weekStartsOn);
    const entry = entriesById.get(`${habit.id}_${dateKey}`);
    if (entry?.completionStatus === 'protected') {
      protectedCount += 1;
      continue;
    }
    if (!countsToday) continue;

    scheduledCount += 1;
    if (entry?.completionStatus === 'completed') {
      completedCount += 1;
    } else if (entry?.completionStatus === 'partial' && entry.recordedValue > 0) {
      partialCount += 1;
    }
  }

  const isRestDay = scheduledCount === 0;
  const percentage = isRestDay ? null : Math.round((completedCount / scheduledCount) * 100);

  return {
    date: dateKey,
    scheduledCount,
    completedCount,
    partialCount,
    protectedCount,
    percentage,
    isRestDay,
  };
}

export function calculateOverallDailyStreak(
  habits: Habit[],
  entries: HabitEntry[],
  referenceDate: string,
  weekStartsOn: 0 | 1 = 1
): { current: number; longest: number } {
  const active = habits.filter((h) => h.status !== 'archived');
  if (active.length === 0) return { current: 0, longest: 0 };

  const earliestStart = active.reduce(
    (min, h) => (h.startDate < min ? h.startDate : min),
    active[0].startDate
  );

  let current = 0;
  let cursor = referenceDate;
  let looked = 0;

  while (cursor >= earliestStart && looked < 730) {
    const day = calculateDailyProgress(active, entries, cursor, weekStartsOn);
    if (day.isRestDay) {
      cursor = addDays(cursor, -1);
      looked += 1;
      continue;
    }
    if (day.completedCount === day.scheduledCount && day.scheduledCount > 0) {
      current += 1;
    } else if (day.protectedCount > 0 && day.completedCount + day.protectedCount >= day.scheduledCount) {
      // Day kept via protection — do not increment or break
    } else if (cursor === referenceDate) {
      // Today is still open
    } else {
      break;
    }
    cursor = addDays(cursor, -1);
    looked += 1;
  }

  let longest = current;
  let running = 0;
  cursor = earliestStart;
  looked = 0;
  while (cursor <= referenceDate && looked < 1095) {
    const day = calculateDailyProgress(active, entries, cursor, weekStartsOn);
    if (!day.isRestDay) {
      if (day.completedCount === day.scheduledCount && day.scheduledCount > 0) {
        running += 1;
        longest = Math.max(longest, running);
      } else if (cursor !== referenceDate && day.protectedCount === 0) {
        running = 0;
      }
    }
    cursor = addDays(cursor, 1);
    looked += 1;
  }

  return { current, longest };
}

export interface HabitRecoveryCandidate {
  habit: Habit;
  missedCount: number;
  lastCompletedDate: string | null;
  suggestion: string;
}

/**
 * Finds active habits with 2+ missed scheduled days over the last 7 days
 * so the UI can offer gentle, non-punishing recovery actions (smaller target,
 * reschedule, or pause) without shaming the user.
 */
export function detectHabitRecoveryCandidates(
  habits: Habit[],
  entries: HabitEntry[],
  todayKey: string,
  maxItems = 3,
  lang: AppLanguage = 'English'
): HabitRecoveryCandidate[] {
  const entriesById = indexEntriesById(entries);
  const candidates: HabitRecoveryCandidate[] = [];

  for (const habit of habits) {
    if (habit.status !== 'active') continue;
    if (habit.frequencyType === 'times_per_week' || habit.frequencyType === 'one_time') continue;
    let missed = 0;
    let scheduled = 0;
    for (let i = 1; i <= 7; i += 1) {
      const d = addDays(todayKey, -i);
      if (d < habit.startDate) break;
      if (!isHabitScheduledOnDate(habit, d)) continue;
      scheduled += 1;
      const entry = entriesById.get(`${habit.id}_${d}`);
      if (!isEntryCompleted(entry) && !isEntryProtected(entry) && entry?.completionStatus !== 'skipped') {
        missed += 1;
      }
    }
    if (missed >= 2 && scheduled >= 2) {
      let lastCompletedDate: string | null = null;
      for (const e of entries) {
        if (e.habitId === habit.id && e.completionStatus === 'completed') {
          if (!lastCompletedDate || e.entryDate > lastCompletedDate) {
            lastCompletedDate = e.entryDate;
          }
        }
      }
      const smallerText =
        habit.habitType === 'quantity' || habit.habitType === 'duration' || habit.habitType === 'repetition'
          ? `${translate(lang, 'action.smallerStep')} (${Math.max(1, Math.round(habit.targetValue / 2))} ${habit.targetUnit})`
          : translate(lang, 'habits.recoverySubtitle');
      candidates.push({
        habit,
        missedCount: missed,
        lastCompletedDate,
        suggestion: smallerText,
      });
    }
  }

  return candidates.sort((a, b) => b.missedCount - a.missedCount).slice(0, maxItems);
}

