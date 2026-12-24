/**
 * Habimora extended domain types & pure helpers for:
 * - My Spaces (private physical belongings location tracker)
 * - Guided Routines & Steps
 * - Goals & Milestones
 * - Focus Timer Sessions
 * - Personal Journal (private-by-default)
 * - Reminders & Quiet Hours
 * - Subscription Management
 * - Private Groups & Habit Connections (opt-in, zero private data exposure)
 */

import type { HabitCategoryId, HabitEntry, Habit, WeekdayNumber } from './types';
import { getLangHtmlCode, getLocalizedAchievement, type AppLanguage } from './i18n';

/* ---------- 1. My Spaces (Item Location Tracker) ---------- */

export const SPACE_ROOMS = [
  'Bedroom',
  'Living room',
  'Kitchen',
  'Study / Desk',
  'Bathroom',
  'Hallway / Entry',
  'Garage / Storage',
  'Bag / Travel',
  'Other',
] as const;

export const SPACE_CATEGORIES = [
  'Documents',
  'Electronics',
  'Keys & Cards',
  'Clothing',
  'Books & Study',
  'Tools',
  'Health & Care',
  'Accessories',
  'Keepsakes',
  'Other',
] as const;

export interface SpaceItem {
  id: string;
  userId: string;
  name: string;
  room: string;
  location: string;
  category: string;
  notes: string;
  /** Optional compressed thumbnail data URL (strictly bounded <= 180KB for Firestore) */
  imageUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

export function filterSpaceItems(items: SpaceItem[], query: string, roomFilter = 'all'): SpaceItem[] {
  const q = query.trim().toLowerCase();
  return items
    .filter((item) => {
      if (roomFilter !== 'all' && item.room !== roomFilter) return false;
      if (!q) return true;
      const haystack = `${item.name} ${item.room} ${item.location} ${item.category} ${item.notes}`.toLowerCase();
      return q.split(/\s+/).every((tok) => haystack.includes(tok));
    })
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

/* ---------- 2. Guided Routines ---------- */

export interface RoutineStep {
  id: string;
  title: string;
  durationSec: number;
  linkedHabitId: string | null;
}

export interface Routine {
  id: string;
  userId: string;
  name: string;
  timeOfDay: 'morning' | 'afternoon' | 'evening' | 'anytime';
  daysOfWeek: WeekdayNumber[];
  steps: RoutineStep[]; // bounded <= 20
  lastCompletedDate: string | null;
  totalCompletions: number;
  createdAt: string;
  updatedAt: string;
}

export function getRoutineTotalMinutes(routine: Routine): number {
  const secs = routine.steps.reduce((sum, s) => sum + Math.max(0, s.durationSec), 0);
  return Math.max(1, Math.round(secs / 60));
}

/* ---------- 3. Goals & Milestones ---------- */

export interface GoalMilestone {
  id: string;
  title: string;
  completed: boolean;
}

export interface Goal {
  id: string;
  userId: string;
  name: string;
  description: string;
  categoryId: HabitCategoryId;
  goalType: 'measurable' | 'milestone';
  targetValue: number;
  currentValue: number;
  unit: string;
  deadline: string | null; // YYYY-MM-DD
  milestones: GoalMilestone[]; // bounded <= 20
  linkedHabitIds: string[]; // bounded <= 10
  status: 'active' | 'completed' | 'archived';
  createdAt: string;
  updatedAt: string;
}

export function calculateGoalProgress(goal: Goal): number {
  if (goal.goalType === 'milestone') {
    if (goal.milestones.length === 0) return goal.status === 'completed' ? 100 : 0;
    const done = goal.milestones.filter((m) => m.completed).length;
    return Math.round((done / goal.milestones.length) * 100);
  }
  if (goal.targetValue <= 0) return 0;
  return Math.min(100, Math.round((goal.currentValue / goal.targetValue) * 100));
}

/* ---------- 4. Focus Sessions ---------- */

export type FocusMode = 'focus' | 'short_break' | 'long_break' | 'custom';

export interface FocusSession {
  id: string;
  userId: string;
  habitId: string | null;
  mode: FocusMode;
  durationSec: number;
  startedAt: string;
  endedAt: string;
  status: 'completed' | 'cancelled';
}

export function calculateTotalFocusMinutes(sessions: FocusSession[]): number {
  const sec = sessions
    .filter((s) => s.status === 'completed' && (s.mode === 'focus' || s.mode === 'custom'))
    .reduce((sum, s) => sum + s.durationSec, 0);
  return Math.round(sec / 60);
}

/* ---------- 5. Personal Journal (Strictly Private) ---------- */

export const JOURNAL_PROMPTS = [
  'What went well today?',
  'What did you learn?',
  'What was difficult?',
  'What can you improve tomorrow?',
  'What are you grateful for?',
  'What helped you stay focused?',
] as const;

export interface JournalEntry {
  id: string;
  userId: string;
  entryDate: string; // YYYY-MM-DD
  mood: 1 | 2 | 3 | 4 | 5;
  energy: 1 | 2 | 3 | 4 | 5;
  prompt: string;
  content: string;
  createdAt: string;
  updatedAt: string;
}

/* ---------- 6. Reminders & Notifications ---------- */

export interface NotificationCategoryPrefs {
  habits: boolean;
  water: boolean;
  exercise: boolean;
  workouts?: boolean;
  sleep: boolean;
  hygiene: boolean;
  medication: boolean;
  routines: boolean;
}

export interface ReminderSettings {
  browserEnabled: boolean;
  dailyReviewEnabled: boolean;
  dailyReviewTime: string; // HH:MM
  weeklyReviewEnabled: boolean;
  quietHoursStart: string; // HH:MM
  quietHoursEnd: string; // HH:MM
  categories?: NotificationCategoryPrefs;
  waterIntervalMin?: number; // e.g. 120
  movementBreakTime?: string; // HH:MM
  bedtimeReminderTime?: string; // HH:MM
  privacyHideMedNames?: boolean;
}

export const DEFAULT_NOTIFICATION_CATEGORIES: NotificationCategoryPrefs = {
  habits: true,
  water: false,
  exercise: false,
  workouts: true,
  sleep: true,
  hygiene: false,
  medication: true,
  routines: true,
};

export const DEFAULT_REMINDER_SETTINGS: ReminderSettings = {
  browserEnabled: false,
  dailyReviewEnabled: true,
  dailyReviewTime: '20:30',
  weeklyReviewEnabled: true,
  quietHoursStart: '22:30',
  quietHoursEnd: '07:00',
  categories: DEFAULT_NOTIFICATION_CATEGORIES,
  waterIntervalMin: 120,
  movementBreakTime: '14:30',
  bedtimeReminderTime: '22:00',
  privacyHideMedNames: true,
};

/* ---------- 7. Subscription Management ---------- */

export type SubscriptionPlanId = 'free' | 'pro_monthly' | 'pro_yearly';
export type SubscriptionStatus = 'active' | 'canceling' | 'canceled';

export interface SubscriptionPlanConfig {
  id: SubscriptionPlanId;
  name: string;
  priceAmount: number;
  intervalLabel: string;
  description: string;
  features: string[];
}

export const SUBSCRIPTION_PLANS: SubscriptionPlanConfig[] = [
  {
    id: 'free',
    name: 'Habimora Free — Full Access',
    priceAmount: 0,
    intervalLabel: 'Free for everyone',
    description: 'Every currently implemented Habimora feature is unlocked at no cost.',
    features: [
      'Unlimited habits, streaks, routines, goals & focus sessions',
      'AI Coach reviews & personalized habit check-ins',
      'Private journaling, My Spaces & offline-first sync',
      'Health tracking, medication vault, water, steps & sleep',
      'Full gym workouts, exercise library & muscle maps',
      'Accountability groups, insights, recaps & JSON exports',
    ],
  },
];

// Preserved catalog structure for future paid tiers (inactive for initial free release)
export const FUTURE_PAID_PLANS: SubscriptionPlanConfig[] = [
  {
    id: 'pro_monthly',
    name: 'Habimora Pro Monthly',
    priceAmount: 3.99,
    intervalLabel: 'per month',
    description: 'Future optional paid tier — currently free for all users.',
    features: [],
  },
  {
    id: 'pro_yearly',
    name: 'Habimora Pro Yearly',
    priceAmount: 24.99,
    intervalLabel: 'per year',
    description: 'Future optional paid tier — currently free for all users.',
    features: [],
  },
];

export interface UserSubscription {
  userId: string;
  planId: SubscriptionPlanId;
  status: SubscriptionStatus;
  priceAmount: number;
  currency: string;
  renewsAt: string | null; // ISO date
  cancelAtPeriodEnd: boolean;
  provider: 'free_release' | 'web_sandbox' | 'app_store' | 'google_play';
  updatedAt: string;
}

/* ---------- 8. Private Groups & Habit Connections ---------- */

export interface PublicProfile {
  userId: string;
  displayName: string;
  bio: string;
  /** Strictly non-sensitive habit names (max 10) — never journals, spaces, emails, or logs */
  sharedHabits: string[];
  goals: string[];
  ageGroup: 'teen' | 'adult';
  discoverable: boolean;
  updatedAt: string;
}

export interface ConnectionRequest {
  id: string;
  fromUserId: string;
  fromDisplayName: string;
  toUserId: string;
  status: 'pending' | 'accepted' | 'declined';
  createdAt: string;
  updatedAt: string;
}

export interface AccountabilityGroup {
  id: string;
  ownerId: string;
  name: string;
  description: string;
  inviteCode: string;
  memberIds: string[]; // bounded <= 30
  challengeName: string;
  challengeDays: number;
  createdAt: string;
}

export interface GroupMessage {
  id: string;
  groupId: string;
  senderId: string;
  senderName: string;
  content: string;
  createdAt: string;
}

export interface SafetyReport {
  id: string;
  reporterId: string;
  targetType: 'user' | 'group' | 'message';
  targetId: string;
  reason: string;
  details: string;
  createdAt: string;
}

export function generateInviteCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const length = 8;
  const c = globalThis.crypto;
  if (c && typeof c.getRandomValues === 'function') {
    const maxValid = Math.floor(256 / chars.length) * chars.length;
    const buf = new Uint8Array(24);
    let out = '';
    while (out.length < length) {
      c.getRandomValues(buf);
      for (let i = 0; i < buf.length && out.length < length; i++) {
        const byte = buf[i];
        if (byte < maxValid) {
          out += chars[byte % chars.length];
        }
      }
    }
    return out;
  }
  let out = '';
  for (let i = 0; i < length; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export function computeConnectionMatches(
  myHabits: Habit[],
  myGoals: string[],
  candidates: PublicProfile[],
  myUserId: string,
  blockedIds: Set<string>
): Array<{ profile: PublicProfile; sharedHabitMatches: string[]; sharedGoalMatches: string[]; score: number }> {
  const habitTokens = new Set(
    myHabits
      .filter((h) => h.status !== 'archived')
      .map((h) => h.name.trim().toLowerCase())
  );
  const goalSet = new Set(myGoals.map((g) => g.toLowerCase()));

  return candidates
    .filter((c) => c.discoverable && c.userId !== myUserId && !blockedIds.has(c.userId))
    .map((c) => {
      const sharedHabitMatches = c.sharedHabits.filter((sh) => habitTokens.has(sh.trim().toLowerCase()));
      const sharedGoalMatches = c.goals.filter((g) => goalSet.has(g.toLowerCase()));
      const score = sharedHabitMatches.length * 3 + sharedGoalMatches.length * 2;
      return { profile: c, sharedHabitMatches, sharedGoalMatches, score };
    })
    .sort((a, b) => b.score - a.score);
}

/* ---------- 9. Yearly Recap Calculator ---------- */

export interface YearlyRecapSummary {
  year: string;
  totalCompletions: number;
  activeDays: number;
  mostConsistentMonth: string | null;
  mostCompletedHabit: { name: string; count: number } | null;
  goalsAchieved: number;
  totalFocusMinutes: number;
  longestStreak: number;
  unlockedAchievements: Array<{ id: string; title: string; subtitle: string }>;
}

export function calculateYearlyRecap(
  year: string,
  habits: Habit[],
  entries: HabitEntry[],
  goals: Goal[],
  focusSessions: FocusSession[],
  longestStreak: number,
  lang: AppLanguage = 'English'
): YearlyRecapSummary {
  const yearEntries = entries.filter(
    (e) => e.completionStatus === 'completed' && e.entryDate.startsWith(`${year}-`)
  );
  const activeDaySet = new Set(yearEntries.map((e) => e.entryDate));
  const monthCounts = new Map<string, number>();
  const habitCounts = new Map<string, number>();

  for (const e of yearEntries) {
    const m = e.entryDate.slice(0, 7);
    monthCounts.set(m, (monthCounts.get(m) ?? 0) + 1);
    habitCounts.set(e.habitId, (habitCounts.get(e.habitId) ?? 0) + 1);
  }

  let bestMonth: string | null = null;
  let bestMonthCount = 0;
  for (const [m, count] of monthCounts.entries()) {
    if (count > bestMonthCount) {
      bestMonthCount = count;
      const monthIdx = Number(m.slice(5, 7)) - 1;
      bestMonth = new Intl.DateTimeFormat(getLangHtmlCode(lang), { month: 'long' }).format(new Date(2026, monthIdx, 15));
    }
  }

  let bestHabit: { name: string; count: number } | null = null;
  for (const [hId, count] of habitCounts.entries()) {
    if (!bestHabit || count > bestHabit.count) {
      const h = habits.find((x) => x.id === hId);
      if (h) bestHabit = { name: h.name, count };
    }
  }

  const goalsAchieved = goals.filter((g) => g.status === 'completed' || calculateGoalProgress(g) >= 100).length;
  const totalFocusMinutes = calculateTotalFocusMinutes(
    focusSessions.filter((s) => s.startedAt.startsWith(`${year}-`))
  );

  const achievements: Array<{ id: string; title: string; subtitle: string }> = [];
  if (habits.length >= 1) {
    const a = getLocalizedAchievement(lang, 'first_step', 'First step', 'Created your first habit');
    achievements.push({ id: 'first_habit', title: a.title, subtitle: a.description });
  }
  if (yearEntries.length >= 1) {
    const a = getLocalizedAchievement(lang, 'checkins_10', 'Showing up', 'Logged your first completion');
    achievements.push({ id: 'first_log', title: a.title, subtitle: a.description });
  }
  if (longestStreak >= 3) {
    const a = getLocalizedAchievement(lang, 'streak_3', 'Three-day rhythm', 'Reached a 3-day streak');
    achievements.push({ id: 'streak_3', title: a.title, subtitle: a.description });
  }
  if (longestStreak >= 7) {
    const a = getLocalizedAchievement(lang, 'streak_7', 'Full week', 'Reached a 7-day streak');
    achievements.push({ id: 'streak_7', title: a.title, subtitle: a.description });
  }
  if (longestStreak >= 30) {
    const a = getLocalizedAchievement(lang, 'streak_30', 'Steady formation', 'Reached a 30-day streak');
    achievements.push({ id: 'streak_30', title: a.title, subtitle: a.description });
  }
  if (activeDaySet.size >= 30) {
    const a = getLocalizedAchievement(lang, 'checkins_50', 'Thirty active days', 'Logged habits consistently');
    achievements.push({ id: 'active_30', title: a.title, subtitle: a.description });
  }
  if (goalsAchieved >= 1) {
    const a = getLocalizedAchievement(lang, 'routine_5', 'Goal achieved', 'Completed a personal goal');
    achievements.push({ id: 'goal_1', title: a.title, subtitle: a.description });
  }

  return {
    year,
    totalCompletions: yearEntries.length,
    activeDays: activeDaySet.size,
    mostConsistentMonth: bestMonth,
    mostCompletedHabit: bestHabit,
    goalsAchieved,
    totalFocusMinutes,
    longestStreak,
    unlockedAchievements: achievements,
  };
}
