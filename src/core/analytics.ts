/**
 * Everform analytics & AI context builder.
 * All numerical statistics are computed deterministically here — never delegated to an LLM.
 */

import { addDays, getShortDateLabel } from './dates';
import { indexEntriesById, isEntryCompleted, isHabitScheduledOnDate } from './scheduling';
import { calculateHabitStreak, calculateOverallDailyStreak } from './streaks';
import type {
  Habit,
  HabitCategoryId,
  HabitEntry,
  OverallConsistencyStats,
} from './types';

export function calculateOverallStats(
  habits: Habit[],
  entries: HabitEntry[],
  todayKey: string,
  rangeDays: 7 | 30 | 90 = 7,
  weekStartsOn: 0 | 1 = 1
): OverallConsistencyStats {
  const activeHabits = habits.filter((h) => h.status !== 'archived');
  const entriesById = indexEntriesById(entries);
  const { current, longest } = calculateOverallDailyStreak(activeHabits, entries, todayKey, weekStartsOn);

  const countWindow = (endOffset: number, days: number) => {
    let completed = 0;
    let scheduled = 0;
    for (let i = endOffset; i < endOffset + days; i++) {
      const d = addDays(todayKey, -i);
      for (const h of activeHabits) {
        if (isHabitScheduledOnDate(h, d)) {
          scheduled += 1;
          if (isEntryCompleted(entriesById.get(`${h.id}_${d}`))) {
            completed += 1;
          }
        }
      }
    }
    return {
      completed,
      scheduled,
      rate: scheduled > 0 ? Math.round((completed / scheduled) * 100) : null,
    };
  };

  const w7 = countWindow(0, 7);
  const prev7 = countWindow(7, 7);
  const w30 = countWindow(0, 30);

  const activeDaySet = new Set(
    entries.filter((e) => e.completionStatus === 'completed').map((e) => e.entryDate)
  );
  const totalCompletions = entries.filter((e) => e.completionStatus === 'completed').length;

  // Per-habit consistency over last 14 days (minimum 3 scheduled days to avoid misleading %)
  const habitRates = activeHabits
    .map((h) => {
      let sched = 0;
      let comp = 0;
      for (let i = 0; i < 14; i++) {
        const d = addDays(todayKey, -i);
        if (isHabitScheduledOnDate(h, d)) {
          sched += 1;
          if (isEntryCompleted(entriesById.get(`${h.id}_${d}`))) comp += 1;
        }
      }
      if (sched < 2) return null;
      return { habitId: h.id, name: h.name, rate: Math.round((comp / sched) * 100), sched };
    })
    .filter((x): x is { habitId: string; name: string; rate: number; sched: number } => x !== null);

  habitRates.sort((a, b) => b.rate - a.rate);
  const mostConsistentHabit = habitRates.length > 0 ? { habitId: habitRates[0].habitId, name: habitRates[0].name, rate: habitRates[0].rate } : null;
  const worst = habitRates.length > 1 ? habitRates[habitRates.length - 1] : null;
  const needsAttentionHabit =
    worst && worst.rate < 80
      ? { habitId: worst.habitId, name: worst.name, rate: worst.rate }
      : null;

  // Category breakdown across selected range
  const catMap = new Map<HabitCategoryId, { completed: number; scheduled: number }>();
  for (let i = 0; i < rangeDays; i++) {
    const d = addDays(todayKey, -i);
    for (const h of activeHabits) {
      if (isHabitScheduledOnDate(h, d)) {
        const prev = catMap.get(h.categoryId) ?? { completed: 0, scheduled: 0 };
        prev.scheduled += 1;
        if (isEntryCompleted(entriesById.get(`${h.id}_${d}`))) prev.completed += 1;
        catMap.set(h.categoryId, prev);
      }
    }
  }
  const categoryBreakdown = [...catMap.entries()]
    .map(([categoryId, v]) => ({
      categoryId,
      completed: v.completed,
      scheduled: v.scheduled,
      rate: v.scheduled > 0 ? Math.round((v.completed / v.scheduled) * 100) : 0,
    }))
    .sort((a, b) => b.scheduled - a.scheduled);

  // Daily series for chart (capped nicely to display)
  const seriesDays = rangeDays === 90 ? 14 : rangeDays;
  const dailySeries = Array.from({ length: seriesDays }, (_, idx) => {
    const d = addDays(todayKey, -(seriesDays - 1 - idx));
    let sched = 0;
    let comp = 0;
    for (const h of activeHabits) {
      if (isHabitScheduledOnDate(h, d)) {
        sched += 1;
        if (isEntryCompleted(entriesById.get(`${h.id}_${d}`))) comp += 1;
      }
    }
    return {
      date: d,
      label: getShortDateLabel(d),
      completed: comp,
      scheduled: sched,
      rate: sched > 0 ? Math.round((comp / sched) * 100) : null,
    };
  });

  // 16-week (112-day) activity heatmap for crisp mobile readability
  const heatmapDays = 112;
  const heatmap = Array.from({ length: heatmapDays }, (_, idx) => {
    const d = addDays(todayKey, -(heatmapDays - 1 - idx));
    let sched = 0;
    let comp = 0;
    for (const h of activeHabits) {
      if (isHabitScheduledOnDate(h, d)) {
        sched += 1;
        if (isEntryCompleted(entriesById.get(`${h.id}_${d}`))) comp += 1;
      }
    }
    let level: 0 | 1 | 2 | 3 | 4 = 0;
    if (comp > 0 && sched > 0) {
      const ratio = comp / sched;
      if (ratio >= 1) level = 4;
      else if (ratio >= 0.7) level = 3;
      else if (ratio >= 0.4) level = 2;
      else level = 1;
    }
    return { date: d, completed: comp, scheduled: sched, level };
  });

  return {
    currentDailyStreak: current,
    longestDailyStreak: longest,
    totalActiveDays: activeDaySet.size,
    totalCompletions,
    rate7d: w7.rate,
    rate30d: w30.rate,
    prevRate7d: prev7.rate,
    mostConsistentHabit,
    needsAttentionHabit,
    categoryBreakdown,
    dailySeries,
    heatmap,
  };
}

export function buildAIContextPayload(
  habits: Habit[],
  entries: HabitEntry[],
  todayKey: string,
  weekStartsOn: 0 | 1 = 1
) {
  const active = habits.filter((h) => h.status !== 'archived');
  const stats = calculateOverallStats(active, entries, todayKey, 30, weekStartsOn);
  const entriesById = indexEntriesById(entries);

  const habitSummaries = active.map((h) => {
    const streak = calculateHabitStreak(h, entries, todayKey, weekStartsOn);
    let last7Completed = 0;
    let last7Scheduled = 0;
    for (let i = 0; i < 7; i++) {
      const d = addDays(todayKey, -i);
      if (isHabitScheduledOnDate(h, d)) {
        last7Scheduled += 1;
        if (isEntryCompleted(entriesById.get(`${h.id}_${d}`))) last7Completed += 1;
      }
    }
    return {
      id: h.id,
      name: h.name,
      categoryId: h.categoryId,
      status: h.status,
      habitType: h.habitType,
      targetValue: h.targetValue,
      targetUnit: h.targetUnit,
      frequencyType: h.frequencyType,
      timesPerWeek: h.scheduleConfig.timesPerWeek ?? null,
      reminderTime: h.reminderEnabled ? h.reminderTime : null,
      currentStreak: streak.currentStreak,
      longestStreak: streak.longestStreak,
      streakUnit: streak.unit,
      last7Completed,
      last7Scheduled,
      totalCompletions: streak.totalCompletions,
      completionRate30d: streak.completionRate30d,
    };
  });

  return {
    todayKey,
    totalActiveHabits: active.filter((h) => h.status === 'active').length,
    totalPausedHabits: active.filter((h) => h.status === 'paused').length,
    currentDailyStreak: stats.currentDailyStreak,
    longestDailyStreak: stats.longestDailyStreak,
    totalActiveDays: stats.totalActiveDays,
    totalCompletions: stats.totalCompletions,
    completionRate7d: stats.rate7d,
    previousCompletionRate7d: stats.prevRate7d,
    completionRate30d: stats.rate30d,
    mostConsistentHabit: stats.mostConsistentHabit,
    needsAttentionHabit: stats.needsAttentionHabit,
    habits: habitSummaries,
  };
}
