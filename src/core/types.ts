/**
 * Habimora portable domain types.
 * Zero React, DOM, or browser dependencies — safe to reuse verbatim in React Native / Expo.
 */

export type ThemePreference = 'dark' | 'light' | 'system';

export type HabitType = 'check' | 'quantity' | 'duration' | 'repetition';

export type FrequencyType = 'daily' | 'specific_days' | 'times_per_week' | 'interval' | 'one_time';

export type HabitStatus = 'active' | 'paused' | 'archived';

export type CompletionStatus = 'completed' | 'partial' | 'skipped' | 'protected' | 'missed';

export type HabitCategoryId =
  | 'learning'
  | 'productivity'
  | 'growth'
  | 'mindfulness'
  | 'activity'
  | 'sleep'
  | 'reading'
  | 'creativity'
  | 'school'
  | 'work'
  | 'relationships'
  | 'digital_wellbeing'
  | 'hydration'
  | 'custom';

export type HabitIconName =
  | 'book-open'
  | 'dumbbell'
  | 'droplets'
  | 'pen-line'
  | 'brain'
  | 'moon'
  | 'sun'
  | 'clock'
  | 'target'
  | 'sparkles'
  | 'heart'
  | 'footprints'
  | 'headphones'
  | 'code'
  | 'compass'
  | 'leaf'
  | 'flame'
  | 'check-circle'
  | 'smartphone-off'
  | 'graduation-cap';

export type HabitAccentKey = 'ivory' | 'coral' | 'sage' | 'amber' | 'slate';

export type WeekdayNumber = 0 | 1 | 2 | 3 | 4 | 5 | 6; // 0 = Sun, 1 = Mon, ... 6 = Sat

export interface ScheduleConfiguration {
  /** For 'specific_days' (0 = Sunday ... 6 = Saturday) */
  daysOfWeek?: WeekdayNumber[];
  /** For 'times_per_week' (1..7) */
  timesPerWeek?: number;
  /** For 'interval' (every N days from startDate) */
  intervalDays?: number;
  /** Optional preferred reminder time (HH:MM 24h local) */
  reminderTime?: string | null;
  /** Optional preferred time of day bucket */
  timeOfDay?: 'morning' | 'afternoon' | 'evening' | 'anytime';
}

import type { CelebrationPreferences } from './celebrations';
import type { HomeWidgetConfig, WeightUnit } from './workouts';

export interface UserProfile {
  userId: string;
  displayName: string;
  avatarUrl?: string | null;
  timezone: string;
  weekStartsOn: 0 | 1; // 0 = Sun, 1 = Mon
  theme: ThemePreference;
  onboardingCompleted: boolean;
  goals: string[];
  preferredStartTime: string; // HH:MM
  preferredTimeOfDay: 'morning' | 'afternoon' | 'evening' | 'anytime';
  startingHabitCount: number;
  aiCoachingEnabled: boolean;
  aiAllowHabitContext: boolean;
  aiAllowJournalContext: boolean;
  aiAllowHealthContext?: boolean;
  restDaysPerWeek: number;
  streakProtectionsRemaining: number;
  username?: string | null;
  authProvider?: 'google' | 'apple' | 'password';
  acceptedTermsVersion?: string | null;
  acceptedPrivacyVersion?: string | null;
  acceptedLegalAt?: string | null;
  analyticsOptOut?: boolean;
  weightUnit?: WeightUnit;
  celebrationPrefs?: CelebrationPreferences;
  prNotificationsEnabled?: boolean;
  homeWidgets?: HomeWidgetConfig[];
  linkedWorkoutHabitId?: string | null;
  createdAt: string; // ISO string
  updatedAt: string; // ISO string
}

export interface AppUser {
  uid: string;
  email?: string | null;
  displayName?: string | null;
  photoURL?: string | null;
  username?: string | null;
  authProvider: 'google' | 'apple' | 'password';
}

export interface Habit {
  id: string;
  userId: string;
  name: string;
  description: string;
  reason: string;
  categoryId: HabitCategoryId;
  icon: HabitIconName;
  accent: HabitAccentKey;
  habitType: HabitType;
  targetValue: number;
  targetUnit: string;
  frequencyType: FrequencyType;
  scheduleConfig: ScheduleConfiguration;
  startDate: string; // YYYY-MM-DD local
  endDate: string | null; // YYYY-MM-DD local or null
  status: HabitStatus;
  sortOrder: number;
  isFavorite: boolean;
  pausedFrom: string | null;
  reminderEnabled: boolean;
  reminderTime: string | null; // HH:MM
  createdAt: string; // ISO
  updatedAt: string; // ISO
}

export interface HabitEntry {
  /** Deterministic ID: `${habitId}_${entryDate}` prevents duplicate records */
  id: string;
  userId: string;
  habitId: string;
  entryDate: string; // YYYY-MM-DD local
  recordedValue: number;
  targetValueSnapshot: number;
  completionStatus: CompletionStatus;
  completedAt: string | null; // ISO
  note: string;
  updatedAt: string; // ISO
}

export interface HabitScheduleVersion {
  id: string;
  habitId: string;
  userId: string;
  frequencyType: FrequencyType;
  scheduleConfig: ScheduleConfiguration;
  targetValue: number;
  targetUnit: string;
  effectiveFrom: string; // YYYY-MM-DD
}

export interface DayCellSummary {
  date: string; // YYYY-MM-DD
  weekdayShort: string; // single letter lowercase: m, t, w, t, f, s, s
  scheduled: boolean;
  status: CompletionStatus | 'future' | 'unscheduled' | 'pending';
  recordedValue: number;
  targetValue: number;
  isSelectedDay: boolean;
  isToday: boolean;
}

export interface HabitStreakResult {
  currentStreak: number;
  longestStreak: number;
  unit: 'days' | 'weeks';
  totalCompletions: number;
  completionRate30d: number | null; // null when insufficient scheduled days
  weeklyTargetMet: boolean;
  weeklyCompletedCount: number;
  weeklyTargetCount: number;
  protectedDaysUsed: number;
  reachedMilestones: number[];
  nextMilestone: number | null;
}

export interface DailyProgressSummary {
  date: string;
  scheduledCount: number;
  completedCount: number;
  partialCount: number;
  protectedCount: number;
  percentage: number | null; // null if rest day (0 scheduled habits)
  isRestDay: boolean;
}

export interface OverallConsistencyStats {
  currentDailyStreak: number;
  longestDailyStreak: number;
  totalActiveDays: number;
  totalCompletions: number;
  rate7d: number | null;
  rate30d: number | null;
  prevRate7d: number | null;
  mostConsistentHabit: { habitId: string; name: string; rate: number } | null;
  needsAttentionHabit: { habitId: string; name: string; rate: number } | null;
  categoryBreakdown: Array<{
    categoryId: HabitCategoryId;
    completed: number;
    scheduled: number;
    rate: number;
  }>;
  dailySeries: Array<{
    date: string;
    label: string;
    completed: number;
    scheduled: number;
    rate: number | null;
  }>;
  heatmap: Array<{
    date: string;
    completed: number;
    scheduled: number;
    level: 0 | 1 | 2 | 3 | 4; // 0 = no activity/unscheduled, 4 = 100%
  }>;
}

export type SyncOperationType =
  | 'upsert_profile'
  | 'upsert_habit'
  | 'delete_habit'
  | 'upsert_entry'
  | 'delete_entry'
  | 'batch_reorder';

export interface SyncOperation {
  /** Unique idempotent operation ID */
  opId: string;
  userId: string;
  type: SyncOperationType;
  entityId: string;
  payload: Record<string, unknown>;
  createdAt: string; // ISO
  attempts: number;
  lastError: string | null;
}

export type SyncState = 'idle' | 'syncing' | 'offline' | 'error' | 'synced';

export interface AISuggestedAction {
  id: string;
  actionType: 'adjust_target' | 'change_reminder' | 'pause_habit' | 'create_habit' | 'change_schedule';
  habitId?: string;
  title: string;
  summary: string;
  reason: string;
  proposedChanges: {
    name?: string;
    description?: string;
    categoryId?: HabitCategoryId;
    icon?: HabitIconName;
    targetValue?: number;
    targetUnit?: string;
    frequencyType?: FrequencyType;
    daysOfWeek?: WeekdayNumber[];
    timesPerWeek?: number;
    reminderTime?: string | null;
    status?: HabitStatus;
  };
  status: 'pending' | 'applied' | 'dismissed';
}

export interface AIReviewRecord {
  id: string;
  userId: string;
  reviewType: 'daily' | 'weekly' | 'monthly';
  periodStart: string;
  periodEnd: string;
  title: string;
  summary: string;
  observations: string[];
  recommendations: string[];
  tomorrowFocus: string;
  suggestedActions: AISuggestedAction[];
  statsSnapshot: {
    completed: number;
    scheduled: number;
    rate: number | null;
    currentStreak: number;
  };
  createdAt: string;
}

export interface AIChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  suggestedActions?: AISuggestedAction[];
  createdAt: string;
}

export interface HabitTemplate {
  id: string;
  collection: 'student' | 'morning' | 'evening' | 'reading' | 'focus' | 'wellbeing' | 'growth';
  name: string;
  description: string;
  categoryId: HabitCategoryId;
  icon: HabitIconName;
  accent: HabitAccentKey;
  habitType: HabitType;
  targetValue: number;
  targetUnit: string;
  frequencyType: FrequencyType;
  scheduleConfig: ScheduleConfiguration;
  goalTags: string[];
}
