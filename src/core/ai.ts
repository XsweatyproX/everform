/**
 * Habimora portable AI contracts & factual local fallback formatter.
 * Note: Never produces fake AI commentary — offline fallback reports strictly computed statistics.
 */

import type { AISuggestedAction, Habit, HabitEntry, WeekdayNumber } from './types';
import { buildAIContextPayload } from './analytics';

import type { AppLanguage } from './i18n';
import type { buildHealthContextForAI } from './health';

export type HealthAIContext = ReturnType<typeof buildHealthContextForAI>;

export interface AIReviewRequest {
  reviewType: 'daily' | 'weekly' | 'monthly';
  context: ReturnType<typeof buildAIContextPayload>;
  healthContext?: HealthAIContext | null;
  language?: AppLanguage;
}

export interface AIReviewResponse {
  title: string;
  summary: string;
  observations: string[];
  recommendations: string[];
  tomorrowFocus: string;
  suggestedActions: AISuggestedAction[];
  source: 'gemini';
}

export interface AIChatRequest {
  message: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  context: ReturnType<typeof buildAIContextPayload>;
  healthContext?: HealthAIContext | null;
  language?: AppLanguage;
}

export interface AIChatResponse {
  reply: string;
  suggestedActions: AISuggestedAction[];
  source: 'gemini';
}

/**
 * Produces a strictly factual, non-AI summary from computed local statistics when the user
 * is offline or the AI endpoint cannot be reached. Clearly marked as a local statistical summary.
 */
export function buildFactualLocalSummary(
  habits: Habit[],
  entries: HabitEntry[],
  todayKey: string,
  weekStartsOn: 0 | 1 = 1,
  healthContext?: HealthAIContext | null
) {
  const ctx = buildAIContextPayload(habits, entries, todayKey, weekStartsOn);
  const parts: string[] = [];
  if (ctx.totalActiveHabits === 0) {
    parts.push('No active habits recorded yet. Add your first habit to begin tracking.');
  } else {
    if (ctx.completionRate7d !== null) {
      parts.push(`You completed ${ctx.completionRate7d}% of scheduled habits over the past 7 days.`);
      if (ctx.previousCompletionRate7d !== null) {
        const diff = ctx.completionRate7d - ctx.previousCompletionRate7d;
        if (diff > 0) parts.push(`Up ${diff} points from the previous week.`);
        else if (diff < 0) parts.push(`Down ${Math.abs(diff)} points from the previous week.`);
      }
    }
    if (ctx.currentDailyStreak > 0) {
      parts.push(`Current consistency streak: ${ctx.currentDailyStreak} ${ctx.currentDailyStreak === 1 ? 'day' : 'days'}.`);
    }
    if (ctx.mostConsistentHabit) {
      parts.push(`Most consistent: ${ctx.mostConsistentHabit.name} (${ctx.mostConsistentHabit.rate}%).`);
    }
    if (ctx.needsAttentionHabit) {
      parts.push(`Needs attention: ${ctx.needsAttentionHabit.name} (${ctx.needsAttentionHabit.rate}%).`);
    }
  }
  if (healthContext && healthContext.adherenceRate7d !== null) {
    parts.push(
      `Health routine adherence (7d): ${healthContext.adherenceRate7d}% (${healthContext.takenLast7d} logged taken, ${healthContext.missedLast7d} missed).`
    );
  }
  return {
    title: 'Local stats summary',
    summary: parts.join(' '),
    statsSnapshot: {
      completed: ctx.totalCompletions,
      scheduled: ctx.totalActiveHabits,
      rate: ctx.completionRate7d,
      currentStreak: ctx.currentDailyStreak,
    },
  };
}

export function applyAISuggestionToHabits(
  habits: Habit[],
  action: AISuggestedAction,
  todayKey: string,
  userId: string
): { updated?: Habit; created?: Habit } {
  const now = new Date().toISOString();
  const changes = action?.proposedChanges && typeof action.proposedChanges === 'object' ? action.proposedChanges : {};
  if (action.actionType === 'create_habit' && typeof changes.name === 'string' && changes.name.trim()) {
    const newHabit: Habit = {
      id: `hab_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
      userId,
      name: changes.name.trim().toLowerCase(),
      description: changes.description ?? '',
      reason: action.reason || '',
      categoryId: changes.categoryId ?? 'growth',
      icon: changes.icon ?? 'target',
      accent: 'ivory',
      habitType: changes.targetValue && changes.targetValue > 1 ? 'quantity' : 'check',
      targetValue: changes.targetValue ?? 1,
      targetUnit: changes.targetUnit ?? 'session',
      frequencyType: changes.frequencyType ?? 'daily',
      scheduleConfig: {
        daysOfWeek: changes.daysOfWeek as WeekdayNumber[] | undefined,
        timesPerWeek: changes.timesPerWeek,
        reminderTime: changes.reminderTime ?? null,
      },
      startDate: todayKey,
      endDate: null,
      status: 'active',
      sortOrder: habits.length,
      isFavorite: false,
      pausedFrom: null,
      reminderEnabled: Boolean(changes.reminderTime),
      reminderTime: changes.reminderTime ?? null,
      createdAt: now,
      updatedAt: now,
    };
    return { created: newHabit };
  }

  if (!action.habitId) return {};
  const existing = habits.find((h) => h.id === action.habitId);
  if (!existing) return {};

  const updated: Habit = {
    ...existing,
    targetValue: changes.targetValue ?? existing.targetValue,
    targetUnit: changes.targetUnit ?? existing.targetUnit,
    frequencyType: changes.frequencyType ?? existing.frequencyType,
    scheduleConfig: {
      ...existing.scheduleConfig,
      ...(changes.daysOfWeek ? { daysOfWeek: changes.daysOfWeek } : {}),
      ...(changes.timesPerWeek ? { timesPerWeek: changes.timesPerWeek } : {}),
    },
    reminderEnabled:
      changes.reminderTime !== undefined
        ? Boolean(changes.reminderTime)
        : existing.reminderEnabled,
    reminderTime:
      changes.reminderTime !== undefined
        ? changes.reminderTime
        : existing.reminderTime,
    status: changes.status ?? existing.status,
    pausedFrom:
      changes.status === 'paused' ? todayKey : changes.status === 'active' ? null : existing.pausedFrom,
    updatedAt: now,
  };
  return { updated };
}
