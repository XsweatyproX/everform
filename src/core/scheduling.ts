/**
 * Habimora scheduling engine.
 * Evaluates whether a habit is scheduled on any calendar date and resolves weekly targets.
 */

import { diffDays, getWeekday, getWeekDates } from './dates';
import { getLocalizedWeekdayShort, translate, type AppLanguage } from './i18n';
import type { Habit, HabitEntry, WeekdayNumber } from './types';

export function isHabitScheduledOnDate(habit: Habit, dateKey: string): boolean {
  if (habit.status === 'archived') return false;
  if (dateKey < habit.startDate) return false;
  if (habit.endDate && dateKey > habit.endDate) return false;

  // Respect paused period without erasing earlier historical entries
  if (habit.status === 'paused' && habit.pausedFrom && dateKey >= habit.pausedFrom) {
    return false;
  }

  switch (habit.frequencyType) {
    case 'daily':
      return true;
    case 'specific_days': {
      const days: WeekdayNumber[] = habit.scheduleConfig.daysOfWeek ?? [1, 2, 3, 4, 5];
      return days.includes(getWeekday(dateKey));
    }
    case 'times_per_week':
      // Weekly-target habits appear every day during the week so the user can choose which days to fulfill them,
      // unless they've been specifically restricted.
      return true;
    case 'interval': {
      const step = Math.max(1, Math.floor(habit.scheduleConfig.intervalDays ?? 2));
      const elapsed = diffDays(dateKey, habit.startDate);
      return elapsed >= 0 && elapsed % step === 0;
    }
    case 'one_time':
      return dateKey === habit.startDate;
    default:
      return true;
  }
}

export function isHabitActiveForDailyDenominator(
  habit: Habit,
  dateKey: string,
  entriesById: Map<string, HabitEntry>,
  weekStartsOn: 0 | 1 = 1
): boolean {
  if (!isHabitScheduledOnDate(habit, dateKey)) return false;

  if (habit.frequencyType === 'times_per_week') {
    const target = Math.max(1, Math.min(7, habit.scheduleConfig.timesPerWeek ?? 3));
    const weekDates = getWeekDates(dateKey, weekStartsOn);
    const completedOnDate = isEntryCompleted(entriesById.get(`${habit.id}_${dateKey}`));
    const completedThisWeek = weekDates.filter((d) =>
      isEntryCompleted(entriesById.get(`${habit.id}_${d}`))
    ).length;
    // Once the weekly target is already met on other days, don't penalize remaining days of the week
    if (completedThisWeek >= target && !completedOnDate) {
      return false;
    }
  }

  return true;
}

export function isEntryCompleted(entry: HabitEntry | undefined): boolean {
  return entry?.completionStatus === 'completed';
}

export function isEntryProtected(entry: HabitEntry | undefined): boolean {
  return entry?.completionStatus === 'protected';
}

export function formatHabitTargetLabel(habit: Habit, lang: AppLanguage = 'English'): string {
  if (habit.frequencyType === 'times_per_week') {
    const count = habit.scheduleConfig.timesPerWeek ?? 3;
    const base = translate(lang, 'habitsx.timesAWeekShort', { count });
    if (habit.habitType === 'check') return base;
    return `${habit.targetValue} ${habit.targetUnit} · ${base}`;
  }
  if (habit.habitType === 'check') {
    if (habit.frequencyType === 'specific_days') {
      const days = habit.scheduleConfig.daysOfWeek ?? [];
      if (days.length === 5 && [1, 2, 3, 4, 5].every((d) => days.includes(d as WeekdayNumber))) {
        return translate(lang, 'habitsx.weekdaysLabel');
      }
      if (days.length === 2 && days.includes(0) && days.includes(6)) {
        return translate(lang, 'habitsx.weekendsLabel');
      }
      return days.map((d) => getLocalizedWeekdayShort(lang, d).toLowerCase()).join(', ');
    }
    if (habit.frequencyType === 'interval') {
      const n = Math.max(1, habit.scheduleConfig.intervalDays ?? 2);
      return translate(lang, 'habitsx.everyNDaysShort', { count: n });
    }
    if (habit.frequencyType === 'one_time') return translate(lang, 'habitsx.onceLabel');
    return translate(lang, 'habitsx.dailyLabel');
  }
  return `${habit.targetValue} ${habit.targetUnit}`;
}

export function formatFrequencySummary(habit: Habit, lang: AppLanguage = 'English'): string {
  switch (habit.frequencyType) {
    case 'daily':
      return translate(lang, 'habitsx.everyDay');
    case 'times_per_week':
      return translate(lang, 'habitsx.timesPerWeekFull', { count: habit.scheduleConfig.timesPerWeek ?? 3 });
    case 'specific_days': {
      const days = (habit.scheduleConfig.daysOfWeek ?? []).slice().sort((a, b) => a - b);
      if (days.length === 0) return translate(lang, 'habitsx.noDaysSelected');
      if (days.length === 7) return translate(lang, 'habitsx.everyDay');
      return days.map((d) => getLocalizedWeekdayShort(lang, d)).join(', ');
    }
    case 'interval':
      return translate(lang, 'habitsx.everyNDaysShort', { count: habit.scheduleConfig.intervalDays ?? 2 });
    case 'one_time':
      return translate(lang, 'habitsx.oneTimeOn', { date: habit.startDate });
    default:
      return translate(lang, 'habitsx.everyDay');
  }
}

export function getSuggestedIncrement(habit: Habit): number {
  if (habit.habitType === 'check') return 1;
  if (habit.habitType === 'duration') {
    if (habit.targetValue <= 10) return 5;
    if (habit.targetValue <= 30) return 5;
    return 15;
  }
  if (habit.targetValue <= 5) return 1;
  if (habit.targetValue <= 20) return 5;
  if (habit.targetValue <= 100) return 10;
  return Math.max(1, Math.round(habit.targetValue / 4));
}

export function indexEntriesById(entries: HabitEntry[]): Map<string, HabitEntry> {
  const map = new Map<string, HabitEntry>();
  for (const entry of entries) {
    map.set(entry.id, entry);
  }
  return map;
}
