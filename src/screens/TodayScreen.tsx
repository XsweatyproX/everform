import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BarChart3,
  Bell,
  BookOpen,
  Calendar as CalendarIcon,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  CloudOff,
  Compass,
  Droplets,
  Dumbbell,
  Eye,
  EyeOff,
  Flame,
  FolderHeart,
  Footprints,
  HeartPulse,
  LayoutGrid,
  Moon,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Settings,
  Sparkles,
  Sun,
  Target,
  Timer,
  User as UserIcon,
  Users,
} from 'lucide-react';
import {
  DEFAULT_HOME_WIDGETS,
  HABIT_TEMPLATES,
  addDays,
  calculateDailyProgress,
  calculateOverallDailyStreak,
  calculateOverallStats,
  calculateSleepDurationMinutes,
  getMonthDayLabel,
  getWeekdayName,
  isHabitScheduledOnDate,
  mergeHomeWidgets,
  type Habit,
  type HabitTemplate,
  type HomeWidgetConfig,
} from '../core';
import { useApp } from '../context/AppContext';
import { useFeatures } from '../context/FeaturesContext';
import { useHealth } from '../context/HealthContext';
import { useI18n } from '../context/I18nContext';
import { useWellness } from '../context/WellnessContext';
import { useWorkouts } from '../context/WorkoutContext';
import { useUserDraft } from '../hooks/useUserDraft';
import { trackEvent } from '../services/analytics';
import { HabitIcon } from '../components/AppIcons';
import { ErrorCard } from '../components/ErrorCard';
import { HabimoraWordmark } from '../components/HabimoraLogo';
import { HabitCard } from '../components/HabitCard';
import { HabitDetailSheet } from '../components/HabitDetailSheet';
import { HabitEditorSheet } from '../components/HabitEditorSheet';
import { DashboardSkeleton } from '../components/Skeleton';
import { BentoCard } from '../components/ui/BentoCard';
import { BottomSheet } from '../components/ui/BottomSheet';
import { OnyxIcon } from '../components/ui/Icon';
import type { InsightsSubTab } from './InsightsScreen';
import type { PlanSubTab } from './PlanScreen';

export const TodayScreen: React.FC<{
  onOpenSettings: () => void;
  onOpenCoach: () => void;
  onOpenHealth?: () => void;
  onOpenPlan?: (subTab?: PlanSubTab) => void;
  onOpenWorkouts?: () => void;
  onOpenGroups?: () => void;
  onOpenInsights?: (subTab?: InsightsSubTab) => void;
  onOpenReminders?: () => void;
}> = ({
  onOpenSettings,
  onOpenCoach,
  onOpenHealth,
  onOpenPlan,
  onOpenWorkouts,
  onOpenGroups,
  onOpenInsights,
  onOpenReminders,
}) => {
  const {
    user,
    profile,
    habits,
    entries,
    aiReviews,
    todayKey,
    selectedDate,
    setSelectedDate,
    isOnline,
    syncState,
    pendingOpsCount,
    dataLoadError,
    retryLoadData,
    loadingData,
    createHabit,
    updateHabit,
    deleteHabit,
    pauseHabit,
    resumeHabit,
    archiveHabit,
    duplicateHabit,
    reorderHabits,
    toggleHabitCompletion,
    logHabitProgress,
    protectHabitDay,
    triggerSyncNow,
    updateProfile,
  } = useApp();
  const { t, tx, formatNumber } = useI18n();
  const { routines, goals, focusSessions, spaces, groups, journalEntries } = useFeatures();
  const { items: healthItems, todaySlots, adherence7d, currentTimeHHMM } = useHealth();
  const { wellnessProfile, todayWater, todaySteps, todaySleep } = useWellness();
  const { activeSession, sessions, expandWorkoutOverlay, getPlannedForDate, startWorkout } = useWorkouts();

  const pendingHealthToday = useMemo(
    () => todaySlots.filter((s) => s.state === 'due' || s.state === 'missed').length,
    [todaySlots]
  );

  const weekStartsOn = profile?.weekStartsOn ?? 1;
  const [editMode, setEditMode] = useState(false);
  const [showAllHabits, setShowAllHabits] = useUserDraft<boolean>(user?.uid, 'today_show_all', false, 'ui');
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingHabit, setEditingHabit] = useState<Habit | null>(null);
  const [detailHabitId, setDetailHabitId] = useState<string | null>(null);
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [exploreOpen, setExploreOpen] = useState(false);
  const dateInputRef = useRef<HTMLInputElement | null>(null);

  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 390,
    h: typeof window !== 'undefined' ? window.innerHeight : 844,
  }));

  useEffect(() => {
    void trackEvent('dashboard_opened');
  }, []);

  useEffect(() => {
    const onResize = () => setViewport({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const homeWidgets: HomeWidgetConfig[] = useMemo(
    () => mergeHomeWidgets(profile?.homeWidgets),
    [profile?.homeWidgets]
  );

  const updateWidgets = async (next: HomeWidgetConfig[]) => {
    const normalized = next.map((w, idx) => ({ ...w, order: idx }));
    await updateProfile({ homeWidgets: normalized });
  };

  const visibleHabits = useMemo(() => {
    const activeOrPaused = habits.filter((h) => h.status !== 'archived');
    if (editMode) return activeOrPaused;
    return activeOrPaused.filter((h) => {
      if (h.status === 'paused') return h.pausedFrom ? selectedDate >= h.pausedFrom : false;
      return isHabitScheduledOnDate(h, selectedDate);
    });
  }, [editMode, habits, selectedDate]);

  const progress = useMemo(
    () => calculateDailyProgress(habits, entries, selectedDate, weekStartsOn),
    [habits, entries, selectedDate, weekStartsOn]
  );

  const overallStreak = useMemo(
    () => calculateOverallDailyStreak(habits, entries, todayKey, weekStartsOn),
    [habits, entries, todayKey, weekStartsOn]
  );

  const stats = useMemo(
    () => calculateOverallStats(habits, entries, todayKey, 7, weekStartsOn),
    [habits, entries, todayKey, weekStartsOn]
  );

  const detailHabit = useMemo(
    () => habits.find((h) => h.id === detailHabitId) ?? null,
    [habits, detailHabitId]
  );

  const plannedWorkout = useMemo(
    () => getPlannedForDate(selectedDate),
    [getPlannedForDate, selectedDate]
  );

  const sleepLabel = useMemo(() => {
    const mins = todaySleep
      ? todaySleep.durationMinutes
      : calculateSleepDurationMinutes(wellnessProfile.preferredBedtime, wellnessProfile.preferredWakeTime);
    return `${Math.round((mins / 60) * 10) / 10}h`;
  }, [todaySleep, wellnessProfile.preferredBedtime, wellnessProfile.preferredWakeTime]);

  const completedFocusCount = useMemo(
    () => focusSessions.filter((s) => s.status === 'completed' && (s.mode === 'focus' || s.mode === 'custom')).length,
    [focusSessions]
  );

  const completedWorkoutsCount = useMemo(
    () => sessions.filter((s) => s.status === 'completed').length,
    [sessions]
  );

  const handleMove = async (index: number, delta: -1 | 1) => {
    const allIds = habits.filter((h) => h.status !== 'archived').map((h) => h.id);
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= allIds.length) return;
    const copy = allIds.slice();
    const [item] = copy.splice(index, 1);
    copy.splice(targetIdx, 0, item);
    await reorderHabits(copy);
  };

  const handleQuickTemplate = async (tpl: HabitTemplate) => {
    await createHabit({
      name: tpl.name.toLowerCase(),
      description: tpl.description,
      reason: '',
      categoryId: tpl.categoryId,
      icon: tpl.icon,
      accent: tpl.accent,
      habitType: tpl.habitType,
      targetValue: tpl.targetValue,
      targetUnit: tpl.targetUnit,
      frequencyType: tpl.frequencyType,
      scheduleConfig: tpl.scheduleConfig,
      startDate: todayKey,
      endDate: null,
      status: 'active',
      isFavorite: false,
      reminderEnabled: false,
      reminderTime: null,
    });
  };

  const statusHeadline = progress.isRestDay
    ? 'rest day'
    : progress.completedCount === progress.scheduledCount && progress.scheduledCount > 0
      ? 'all kept'
      : `${progress.completedCount} of ${progress.scheduledCount} kept`;

  const isToday = selectedDate === todayKey;
  const pctValue = progress.percentage ?? 0;

  const isDesktop = viewport.w >= 1024;
  const isShortScreen = !isDesktop && viewport.h < 640;
  const maxPreview = isDesktop ? Infinity : viewport.h >= 760 ? 5 : 4;
  const canExpand = !editMode && !isDesktop && visibleHabits.length > maxPreview;
  const displayedHabits = canExpand && !showAllHabits ? visibleHabits.slice(0, maxPreview) : visibleHabits;
  const hiddenCount = Math.max(0, visibleHabits.length - displayedHabits.length);

  const greeting = useMemo(() => {
    const parsedHour = Number((currentTimeHHMM || '09:00').split(':')[0]);
    const hour = Number.isFinite(parsedHour) ? parsedHour : 9;
    const prefix = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
    const first = (profile?.displayName ?? '').trim().split(/\s+/)[0];
    return first && first.toLowerCase() !== 'habimora' ? `${prefix}, ${first}` : prefix;
  }, [currentTimeHHMM, profile?.displayName]);

  const latestReview = aiReviews[0] ?? null;

  const renderWidget = (w: HomeWidgetConfig) => {
    if (!w.visible) return null;

    switch (w.id) {
      case 'daily_progress':
        return (
          <section key={w.id} className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-[12px] text-[var(--ef-ink-secondary)]">
              <span className="truncate font-medium text-[var(--ef-ink-secondary)]">{greeting}</span>

              <div className="flex items-center gap-0.5 shrink-0">
                {!isToday && (
                  <button
                    type="button"
                    onClick={() => setSelectedDate(todayKey)}
                    className="tap-press text-[11px] font-medium text-[var(--ef-coral)] min-h-[36px] px-1.5"
                  >
                    {tx('c.today')}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedDate(addDays(selectedDate, -1))}
                  aria-label={tx('screens.prevDay')}
                  className="tap-press w-9 h-9 -mx-1 rounded-full flex items-center justify-center hover:bg-[var(--ef-elevated)]"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => dateInputRef.current?.showPicker?.() ?? dateInputRef.current?.click()}
                  className="inline-flex items-center gap-1 font-medium tracking-wide text-[var(--ef-ink-secondary)] hover:text-[var(--ef-ink)] min-h-[36px] px-1.5"
                >
                  <span>{getWeekdayName(selectedDate)}</span>
                  <CalendarIcon className="w-3 h-3 opacity-60" />
                </button>
                <input
                  ref={dateInputRef}
                  type="date"
                  value={selectedDate}
                  onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
                  className="sr-only"
                  aria-label={tx('screens.chooseDate')}
                />
                <button
                  type="button"
                  onClick={() => setSelectedDate(addDays(selectedDate, 1))}
                  aria-label={tx('f.nextDayAria')}
                  className="tap-press w-9 h-9 -me-1.5 rounded-full flex items-center justify-center hover:bg-[var(--ef-elevated)]"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex items-baseline justify-between gap-3">
              <h1 className="font-editorial text-[26px] sm:text-[30px] leading-[1.08] font-semibold tracking-tight text-[var(--ef-ink)] truncate">
                {getMonthDayLabel(selectedDate)}
              </h1>
              <span className="text-[12px] text-[var(--ef-coral)] whitespace-nowrap shrink-0 tabular-nums font-medium">
                {statusHeadline}
              </span>
            </div>

            <div className="pt-0.5 pb-2 flex items-center gap-3 border-b border-[var(--ef-border)]/70">
              <div className="h-[4px] flex-1 rounded-full bg-[var(--ef-bar-track)] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[var(--ef-bar-fill)] transition-all duration-300 ease-out"
                  style={{ width: `${pctValue}%` }}
                />
              </div>
              <span className="text-[12px] font-medium tabular-nums text-[var(--ef-ink-secondary)] min-w-[32px] text-end">
                {progress.isRestDay ? '—' : `${pctValue}%`}
              </span>
            </div>

            {isToday && pendingHealthToday > 0 && onOpenHealth && (
              <button
                type="button"
                onClick={onOpenHealth}
                className="tap-press w-full flex items-center justify-between gap-2 rounded-[14px] border border-[var(--ef-border)]/70 bg-[var(--ef-surface)] px-3.5 py-2 text-[12px] text-[var(--ef-ink-secondary)] hover:border-[var(--ef-coral)]/60"
              >
                <span className="inline-flex items-center gap-1.5">
                  <HeartPulse className="w-3.5 h-3.5 text-[var(--ef-coral)]" />
                  <span>Health · {pendingHealthToday} due now</span>
                </span>
                <ChevronRight className="w-3.5 h-3.5 opacity-60" />
              </button>
            )}
          </section>
        );

      case 'habits_today':
        return (
          <React.Fragment key={w.id}>
            {!loadingData && visibleHabits.length > 0 && (
              <section className="space-y-2 pt-0.5" aria-label={tx('f.dailyHabitsAria')}>
                {displayedHabits.map((habit, idx) => (
                  <HabitCard
                    key={habit.id}
                    habit={habit}
                    entries={entries}
                    selectedDate={selectedDate}
                    todayKey={todayKey}
                    weekStartsOn={weekStartsOn}
                    editMode={editMode}
                    showWeekStrip={!w.compact && !isShortScreen && !editMode}
                    canMoveUp={idx > 0}
                    canMoveDown={idx < visibleHabits.length - 1}
                    onToggleComplete={(el) => void toggleHabitCompletion(habit.id, selectedDate, el)}
                    onQuickIncrement={(val, el) =>
                      void logHabitProgress(habit.id, selectedDate, val, undefined, el)
                    }
                    onOpenDetail={() => setDetailHabitId(habit.id)}
                    onEdit={() => {
                      setEditingHabit(habit);
                      setEditorOpen(true);
                    }}
                    onMoveUp={() => void handleMove(idx, -1)}
                    onMoveDown={() => void handleMove(idx, 1)}
                    onTogglePause={() =>
                      void (habit.status === 'paused' ? resumeHabit(habit.id) : pauseHabit(habit.id))
                    }
                  />
                ))}

                {canExpand && (
                  <button
                    type="button"
                    onClick={() => setShowAllHabits((v) => !v)}
                    className="tap-press w-full min-h-[36px] rounded-[12px] border border-[var(--ef-border)]/70 bg-transparent text-[12px] font-medium text-[var(--ef-ink-secondary)] hover:text-[var(--ef-ink)] hover:border-[var(--ef-border)]"
                  >
                    {showAllHabits ? 'Show fewer' : `View all ${visibleHabits.length} habits (${hiddenCount} more)`}
                  </button>
                )}
              </section>
            )}

            {!loadingData && visibleHabits.length === 0 && (
              <section className="rounded-[20px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-5 text-center space-y-4 mt-1">
                <div className="space-y-1">
                  <h2 className="font-editorial text-xl font-semibold">
                    {habits.filter((h) => h.status !== 'archived').length === 0
                      ? 'Your first habit starts here.'
                      : 'Nothing scheduled today.'}
                  </h2>
                  <p className="text-[13px] text-[var(--ef-ink-secondary)]">
                    {habits.filter((h) => h.status !== 'archived').length === 0
                      ? 'Begin with one small habit you can keep steadily.'
                      : 'Take the rest day, or adjust a schedule anytime.'}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setEditingHabit(null);
                    setEditorOpen(true);
                  }}
                  className="tap-press inline-flex items-center justify-center gap-1.5 min-h-[42px] px-6 rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-[13px] font-semibold"
                >
                  <Plus className="w-4 h-4" />
                  Create a habit
                </button>

                {habits.filter((h) => h.status !== 'archived').length === 0 && (
                  <div className="pt-3 border-t border-[var(--ef-border)]/70 space-y-1.5 text-start">
                    <div className="text-[11px] uppercase tracking-wider text-[var(--ef-ink-muted)]">
                      Quick starters
                    </div>
                    <div className="grid grid-cols-1 gap-1.5">
                      {HABIT_TEMPLATES.slice(0, 3).map((tpl) => (
                        <button
                          key={tpl.id}
                          type="button"
                          onClick={() => void handleQuickTemplate(tpl)}
                          className="tap-press flex items-center gap-2.5 rounded-[12px] border border-[var(--ef-border)] bg-[var(--ef-bg)] px-3 py-2 text-start"
                        >
                          <HabitIcon name={tpl.icon} className="w-4 h-4 text-[var(--ef-coral)] shrink-0" />
                          <span className="font-editorial text-[15px] font-semibold flex-1 truncate">{tpl.name}</span>
                          <span className="text-[11px] text-[var(--ef-ink-secondary)]">
                            {tpl.habitType === 'check' ? 'daily' : `${tpl.targetValue} ${tpl.targetUnit}`}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            )}
          </React.Fragment>
        );

      case 'today_plan':
        if (!onOpenPlan) return null;
        return (
          <BentoCard key={w.id} padding={w.compact ? 'sm' : 'md'} className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-9 h-9 rounded-2xl border border-[var(--ef-coral)]/35 bg-[var(--ef-coral-soft)] flex items-center justify-center text-[var(--ef-coral)] shrink-0">
                  <CalendarDays className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-[11px] uppercase tracking-[0.12em] text-[var(--ef-ink-muted)] font-semibold">
                    Today&apos;s Plan &amp; Flow
                  </p>
                  <p className="text-[13px] font-semibold truncate">
                    {routines.length} routine{routines.length === 1 ? '' : 's'} · {goals.length} goal{goals.length === 1 ? '' : 's'} · {spaces.length} space{spaces.length === 1 ? '' : 's'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  void trackEvent('feature_discovered', { target: 'plan_week' });
                  onOpenPlan('week');
                }}
                className="tap-press min-h-[34px] px-3 rounded-full border border-[var(--ef-border)] bg-[var(--ef-elevated)] text-[12px] font-medium shrink-0 hover:border-[var(--ef-coral)]"
              >
                View Plan
              </button>
            </div>

            {!w.compact && (
              <div className="grid grid-cols-4 gap-1.5 pt-0.5">
                {[
                  { id: 'flow' as PlanSubTab, label: 'Flow', icon: Sun, color: 'text-[var(--ef-amber)]' },
                  { id: 'routines' as PlanSubTab, label: 'Routines', icon: Flame, color: 'text-[var(--ef-coral)]' },
                  { id: 'goals' as PlanSubTab, label: 'Goals', icon: Target, color: 'text-[var(--ef-sage)]' },
                  { id: 'focus' as PlanSubTab, label: 'Focus', icon: Timer, color: 'text-[var(--ef-slate)]' },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onOpenPlan(item.id)}
                      className="tap-press rounded-xl border border-[var(--ef-border)]/80 bg-[var(--ef-bg)] py-2 px-1.5 flex flex-col items-center gap-1 hover:border-[var(--ef-coral)]/50"
                    >
                      <Icon className={`w-3.5 h-3.5 ${item.color}`} />
                      <span className="text-[11px] font-medium">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </BentoCard>
        );

      case 'ai_coach':
        return (
          <BentoCard key={w.id} padding={w.compact ? 'sm' : 'md'} className="space-y-2" onClick={onOpenCoach}>
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-9 h-9 rounded-2xl border border-[var(--ef-coral)]/35 bg-[var(--ef-coral-soft)] flex items-center justify-center text-[var(--ef-coral)] shrink-0">
                  <Sparkles className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-[11px] uppercase tracking-[0.12em] text-[var(--ef-coral)] font-semibold">
                    AI Coach
                  </p>
                  <p className="text-[13px] font-semibold truncate">
                    {profile?.aiCoachingEnabled === false
                      ? 'AI Coach paused in Settings'
                      : latestReview?.title || 'Weekly rhythm & habit check-in'}
                  </p>
                </div>
              </div>
              <span className="text-[12px] font-medium text-[var(--ef-coral)] shrink-0 inline-flex items-center gap-0.5 mt-1">
                <span>{tx('c.open')}</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </span>
            </div>
            {!w.compact && (
              <p className="text-[12px] text-[var(--ef-ink-secondary)] line-clamp-2 ps-[46px]">
                {profile?.aiCoachingEnabled === false
                  ? 'Re-enable Habimora AI Coach anytime in Profile & Settings.'
                  : latestReview?.summary ||
                    (stats.rate7d !== null
                      ? `Your 7-day consistency is ${stats.rate7d}% across ${stats.totalCompletions} logged completions. Ask Coach for schedule suggestions anytime.`
                      : 'Generate a personalized check-in or chat about schedules and obstacles.')}
              </p>
            )}
          </BentoCard>
        );

      case 'health_wellness':
        return (
          <BentoCard
            key={w.id}
            padding={w.compact ? 'sm' : 'md'}
            onClick={onOpenHealth}
            className="space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <HeartPulse className="w-4 h-4 text-[var(--ef-sage)] shrink-0" />
                <p className="text-[11px] uppercase tracking-[0.12em] text-[var(--ef-ink-muted)] font-semibold">
                  {tx('c.tdHealthWellness')}
                </p>
              </div>
              <span className="text-[11px] text-[var(--ef-sage)] font-medium tabular-nums">
                {healthItems.length > 0
                  ? pendingHealthToday > 0
                    ? `${pendingHealthToday} med due`
                    : adherence7d.adherenceRate !== null
                      ? `${adherence7d.adherenceRate}% med adherence`
                      : 'Meds tracked'
                  : 'Open Health'}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-7 h-7 rounded-lg bg-[var(--ef-slate-soft)] text-[var(--ef-slate)] flex items-center justify-center shrink-0">
                  <Droplets className="w-3.5 h-3.5" />
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] uppercase tracking-wider text-[var(--ef-ink-muted)]">{tx('views.water')}</p>
                  <p className="text-[12px] font-semibold tabular-nums truncate">
                    {formatNumber(todayWater?.totalMl ?? 0)}ml
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-7 h-7 rounded-lg bg-[var(--ef-sage-soft)] text-[var(--ef-sage)] flex items-center justify-center shrink-0">
                  <Footprints className="w-3.5 h-3.5" />
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] uppercase tracking-wider text-[var(--ef-ink-muted)]">{tx('wellnessUI.tabSteps')}</p>
                  <p className="text-[12px] font-semibold tabular-nums truncate">
                    {formatNumber(todaySteps?.steps ?? 0)}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-7 h-7 rounded-lg bg-[var(--ef-amber-soft)] text-[var(--ef-amber)] flex items-center justify-center shrink-0">
                  <Moon className="w-3.5 h-3.5" />
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] uppercase tracking-wider text-[var(--ef-ink-muted)]">{tx('wellnessUI.tabSleep')}</p>
                  <p className="text-[12px] font-semibold tabular-nums truncate">
                    {sleepLabel}
                  </p>
                </div>
              </div>
            </div>
          </BentoCard>
        );

      case 'workout_today': {
        const routine = plannedWorkout.routine;
        return (
          <BentoCard key={w.id} padding={w.compact ? 'sm' : 'md'} className="space-y-2">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-2xl border border-[var(--ef-slate)]/35 bg-[var(--ef-slate-soft)] text-[var(--ef-slate)] flex items-center justify-center shrink-0">
                  <Dumbbell className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] uppercase tracking-[0.12em] text-[var(--ef-ink-muted)] font-semibold">
                    {activeSession ? 'Active Workout' : 'Gym & Workouts'}
                  </p>
                  <p className="text-[13px] font-semibold truncate">
                    {activeSession
                      ? activeSession.routineNameSnapshot
                      : routine
                        ? `${routine.name} · ${routine.estimatedMinutes} min`
                        : plannedWorkout.scheduleEntry?.status === 'skipped'
                          ? 'Rest day · marked skipped'
                          : `${completedWorkoutsCount} session${completedWorkoutsCount === 1 ? '' : 's'} logged`}
                  </p>
                </div>
              </div>

              {activeSession ? (
                <button
                  type="button"
                  onClick={expandWorkoutOverlay}
                  className="tap-press min-h-[34px] px-3.5 rounded-full bg-[var(--hm-green)] text-black text-[12px] font-semibold shrink-0"
                >
                  {tx('c.resume')}
                </button>
              ) : routine ? (
                <button
                  type="button"
                  onClick={() => {
                    const res = startWorkout({ routine, dateKey: selectedDate });
                    if (res === 'conflict') expandWorkoutOverlay();
                  }}
                  className="tap-press min-h-[34px] px-3.5 rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-[12px] font-semibold inline-flex items-center gap-1 shrink-0"
                >
                  <Play className="w-3 h-3" />
                  <span>{tx('c.start')}</span>
                </button>
              ) : (
                onOpenWorkouts && (
                  <button
                    type="button"
                    onClick={onOpenWorkouts}
                    className="tap-press min-h-[34px] px-3 rounded-full border border-[var(--ef-border)] bg-[var(--ef-elevated)] text-[12px] font-medium shrink-0 hover:border-[var(--ef-coral)]"
                  >
                    {tx('c.tdOpenGym')}
                  </button>
                )
              )}
            </div>
          </BentoCard>
        );
      }

      case 'community':
        if (!onOpenGroups) return null;
        return (
          <BentoCard key={w.id} padding={w.compact ? 'sm' : 'md'} onClick={onOpenGroups}>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-2xl border border-[var(--ef-amber)]/35 bg-[var(--ef-amber-soft)] text-[var(--ef-amber)] flex items-center justify-center shrink-0">
                  <Users className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] uppercase tracking-[0.12em] text-[var(--ef-ink-muted)] font-semibold">
                    Groups &amp; Community
                  </p>
                  <p className="text-[13px] font-semibold truncate">
                    {groups.length > 0
                      ? `${groups[0].name}${groups.length > 1 ? ` +${groups.length - 1} more` : ''}`
                      : 'Challenges, partners & group check-ins'}
                  </p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-[var(--ef-ink-muted)] shrink-0" />
            </div>
          </BentoCard>
        );

      case 'streaks':
        return (
          <BentoCard
            key={w.id}
            padding={w.compact ? 'sm' : 'md'}
            onClick={onOpenInsights ? () => onOpenInsights('stats') : undefined}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-2xl border border-[var(--ef-coral)]/35 bg-[var(--ef-coral-soft)] text-[var(--ef-coral)] flex items-center justify-center shrink-0">
                  <Flame className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-[11px] uppercase tracking-[0.12em] text-[var(--ef-ink-muted)] font-semibold">
                    Daily Streak &amp; Stats
                  </p>
                  <p className="text-[13px] font-semibold tabular-nums">
                    {overallStreak.current} day{overallStreak.current === 1 ? '' : 's'} active
                  </p>
                </div>
              </div>
              <div className="text-end tabular-nums">
                <p className="text-[12px] text-[var(--ef-ink-secondary)]">Best: {overallStreak.longest}d</p>
                <p className="text-[11px] text-[var(--ef-coral)]">
                  7d rate: {stats.rate7d !== null ? `${stats.rate7d}%` : '—'}
                </p>
              </div>
            </div>
          </BentoCard>
        );
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[var(--ef-canvas)] text-[var(--ef-ink)] pb-nav">
      {/* Compact Header */}
      <header className="sticky top-0 z-30 bg-[var(--ef-canvas)]/95 backdrop-blur-md pt-safe border-b border-[var(--ef-border)]/40">
        <div className="max-w-md lg:max-w-5xl mx-auto px-4 sm:px-5 h-[48px] flex items-center justify-between gap-2">
          <HabimoraWordmark compact />

          <div className="flex items-center gap-1.5 shrink-0">
            {(!isOnline || pendingOpsCount > 0) && (
              <button
                type="button"
                onClick={() => void triggerSyncNow()}
                title={isOnline ? 'Sync pending changes' : 'Offline — queued locally'}
                className="tap-press inline-flex items-center gap-1 text-[11px] text-[var(--ef-coral)] px-1.5 min-h-[34px] whitespace-nowrap"
              >
                {isOnline ? (
                  <RefreshCw className={`w-3.5 h-3.5 ${syncState === 'syncing' ? 'animate-spin' : ''}`} />
                ) : (
                  <CloudOff className="w-3.5 h-3.5" />
                )}
                <span className="tabular-nums">{isOnline ? `${pendingOpsCount}` : 'offline'}</span>
              </button>
            )}
            {onOpenReminders && (
              <button
                type="button"
                onClick={onOpenReminders}
                aria-label={tx('screens.notificationCentre')}
                title={tx('f.notifTitle')}
                className="tap-press relative w-9 h-9 rounded-full border border-[var(--ef-border)] bg-[var(--ef-surface)] flex items-center justify-center text-[var(--ef-ink-secondary)] hover:text-[var(--ef-coral)]"
              >
                <OnyxIcon icon={Bell} size={15} />
                {pendingHealthToday > 0 && (
                  <span className="absolute top-1.5 end-1.5 w-1.5 h-1.5 rounded-full bg-[var(--ef-coral)]" aria-hidden="true" />
                )}
              </button>
            )}
            <button
              type="button"
              onClick={() => setExploreOpen(true)}
              aria-label={tx('f.exploreAllAria')}
              title={tx('f.exploreAllTitle')}
              className="tap-press w-9 h-9 rounded-full border border-[var(--ef-border)] bg-[var(--ef-surface)] flex items-center justify-center text-[var(--ef-coral)] hover:border-[var(--ef-coral)]"
            >
              <OnyxIcon icon={Compass} size={16} />
            </button>
            <button
              type="button"
              onClick={() => setCustomizeOpen(true)}
              aria-label={tx('f.customizeWidgets')}
              title={tx('f.customizeWidgets')}
              className="tap-press w-9 h-9 rounded-full border border-[var(--ef-border)] bg-[var(--ef-surface)] flex items-center justify-center text-[var(--ef-ink-secondary)] hover:text-[var(--ef-ink)]"
            >
              <OnyxIcon icon={LayoutGrid} size={15} />
            </button>
            <button
              type="button"
              onClick={() => setEditMode((v) => !v)}
              className={`tap-press min-h-[36px] px-3 rounded-full border text-[12px] font-medium whitespace-nowrap ${
                editMode
                  ? 'bg-[var(--ef-elevated)] border-[var(--ef-coral)] text-[var(--ef-coral)]'
                  : 'bg-transparent border-[var(--ef-border)] text-[var(--ef-ink-secondary)] hover:text-[var(--ef-ink)]'
              }`}
            >
              {editMode ? 'done' : 'edit'}
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingHabit(null);
                setEditorOpen(true);
              }}
              aria-label={tx('f.addHabitAria')}
              className="tap-press w-9 h-9 rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] flex items-center justify-center"
            >
              <Plus className="w-[18px] h-[18px]" strokeWidth={2} />
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              aria-label={tx('f.profileSettingsAria')}
              className="tap-press w-9 h-9 rounded-full border border-[var(--ef-border)] bg-[var(--ef-surface)] flex items-center justify-center overflow-hidden text-[var(--ef-ink-secondary)]"
            >
              {profile?.avatarUrl && /^https:\/\//.test(profile.avatarUrl) ? (
                <img
                  src={profile.avatarUrl}
                  alt={profile.displayName}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <UserIcon className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-md lg:max-w-5xl mx-auto px-4 sm:px-5 pt-3 lg:pt-6 lg:grid lg:grid-cols-12 lg:gap-10 items-start">
        <div className="lg:col-span-7 space-y-3">
          {dataLoadError && habits.length === 0 && (
            <ErrorCard error={dataLoadError} context="load" onRetry={() => void retryLoadData()} />
          )}

          {loadingData && habits.length === 0 && <DashboardSkeleton />}

          {/* Compact 1-tap Quick Hub so major features stay prominently accessible */}
          <nav aria-label={tx('f.quickToolsAria')} className="grid grid-cols-5 gap-1.5 pb-1">
            {[
              { id: 'coach', label: t('hub.coach'), icon: Sparkles, color: 'text-[var(--ef-coral)] bg-[var(--ef-coral)]/10 border-[var(--ef-coral)]/25', onClick: onOpenCoach },
              { id: 'health', label: t('hub.health'), icon: HeartPulse, color: 'text-[var(--ef-sage)] bg-[var(--ef-sage)]/10 border-[var(--ef-sage)]/25', onClick: onOpenHealth },
              { id: 'gym', label: t('hub.gym'), icon: Dumbbell, color: 'text-[var(--ef-ink)] bg-[var(--ef-slate)]/15 border-[var(--ef-slate)]/30', onClick: onOpenWorkouts },
              { id: 'groups', label: t('hub.groups'), icon: Users, color: 'text-[var(--ef-amber)] bg-[var(--ef-amber)]/12 border-[var(--ef-amber)]/30', onClick: onOpenGroups },
              { id: 'alerts', label: t('hub.reminders'), icon: Bell, color: 'text-[var(--ef-ink-secondary)] bg-[var(--ef-surface)] border-[var(--ef-border)]', onClick: onOpenReminders },
            ].map((hub) => {
              const Icon = hub.icon;
              return (
                <button
                  key={hub.id}
                  type="button"
                  onClick={hub.onClick}
                  className={`tap-press min-h-[54px] rounded-[16px] border px-1 py-1.5 flex flex-col items-center justify-center gap-1 transition-transform ${hub.color}`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="text-[10px] font-semibold leading-none whitespace-nowrap truncate max-w-full">
                    {hub.label}
                  </span>
                </button>
              );
            })}
          </nav>

          {homeWidgets.map((w) => renderWidget(w))}
        </div>

        {/* Desktop companion panel */}
        <aside className="hidden lg:block lg:col-span-5 space-y-5 sticky top-[80px]">
          <div className="rounded-[24px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-6 space-y-5">
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-1">
                <h2 className="font-editorial text-xl font-semibold">{tx('c.tdConsistency')}</h2>
                <p className="text-xs text-[var(--ef-ink-secondary)]">
                  Calculated from your real scheduled habits
                </p>
              </div>
              {onOpenInsights && (
                <button
                  type="button"
                  onClick={() => onOpenInsights('stats')}
                  className="text-xs font-medium text-[var(--ef-coral)] hover:underline shrink-0"
                >
                  {tx('c.tdFullStats')}
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-4 pt-1 border-t border-[var(--ef-border)]/60">
              <div>
                <div className="text-xs text-[var(--ef-ink-secondary)]">7-day rate</div>
                <div className="font-editorial text-3xl font-semibold tabular-nums mt-0.5 text-[var(--ef-coral)]">
                  {stats.rate7d !== null ? `${stats.rate7d}%` : '—'}
                </div>
              </div>
              <div>
                <div className="text-xs text-[var(--ef-ink-secondary)]">{tx('screens.bestStreak')}</div>
                <div className="font-editorial text-3xl font-semibold tabular-nums mt-0.5">
                  {overallStreak.longest}
                  <span className="text-xs font-sans font-normal text-[var(--ef-ink-secondary)] ms-1">{tx('c.days')}</span>
                </div>
              </div>
              <div>
                <div className="text-xs text-[var(--ef-ink-secondary)]">{tx('f.totalLogged')}</div>
                <div className="font-editorial text-2xl font-semibold tabular-nums mt-0.5">
                  {stats.totalCompletions}
                </div>
              </div>
              <div>
                <div className="text-xs text-[var(--ef-ink-secondary)]">{tx('f.focusSessions')}</div>
                <div className="font-editorial text-2xl font-semibold tabular-nums mt-0.5">
                  {completedFocusCount}
                </div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onOpenCoach}
                className="tap-press min-h-[42px] rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-xs font-semibold"
              >
                {tx('c.tdOpenCoach')}
              </button>
              <button
                type="button"
                onClick={() => setExploreOpen(true)}
                className="tap-press min-h-[42px] rounded-full border border-[var(--ef-border)] bg-[var(--ef-elevated)] text-xs font-medium text-[var(--ef-ink)]"
              >
                Explore All Tools
              </button>
            </div>
          </div>
        </aside>
      </main>

      {/* Explore All Habimora Features Sheet */}
      <BottomSheet
        open={exploreOpen}
        onClose={() => setExploreOpen(false)}
        title={tx('f.exploreHabimora')}
        subtitle={tx('f.exploreSubtitle')}
      >
        <div className="grid grid-cols-2 gap-2.5 pb-4">
          {[
            {
              label: 'Plan & Calendar',
              sub: 'Weekly view & templates',
              icon: CalendarDays,
              color: 'text-[var(--ef-coral)] bg-[var(--ef-coral-soft)]',
              action: () => onOpenPlan?.('week'),
            },
            {
              label: 'Daily Flow',
              sub: 'Morning & evening flow',
              icon: Sun,
              color: 'text-[var(--ef-amber)] bg-[var(--ef-amber-soft)]',
              action: () => onOpenPlan?.('flow'),
            },
            {
              label: 'Routines',
              sub: `${routines.length} saved`,
              icon: Flame,
              color: 'text-[var(--ef-coral)] bg-[var(--ef-coral-soft)]',
              action: () => onOpenPlan?.('routines'),
            },
            {
              label: 'Goals',
              sub: `${goals.length} active`,
              icon: Target,
              color: 'text-[var(--ef-sage)] bg-[var(--ef-sage-soft)]',
              action: () => onOpenPlan?.('goals'),
            },
            {
              label: 'Focus Timer',
              sub: `${completedFocusCount} completed`,
              icon: Timer,
              color: 'text-[var(--ef-slate)] bg-[var(--ef-slate-soft)]',
              action: () => onOpenPlan?.('focus'),
            },
            {
              label: 'My Spaces',
              sub: `${spaces.length} saved items`,
              icon: FolderHeart,
              color: 'text-[var(--ef-amber)] bg-[var(--ef-amber-soft)]',
              action: () => onOpenPlan?.('spaces'),
            },
            {
              label: 'Health & Meds',
              sub: `${healthItems.length} tracked`,
              icon: HeartPulse,
              color: 'text-[var(--ef-sage)] bg-[var(--ef-sage-soft)]',
              action: () => onOpenHealth?.(),
            },
            {
              label: 'AI Coach',
              sub: 'Reviews & chat',
              icon: Sparkles,
              color: 'text-[var(--ef-coral)] bg-[var(--ef-coral-soft)]',
              action: () => onOpenCoach(),
            },
            {
              label: 'Groups & Social',
              sub: `${groups.length} groups`,
              icon: Users,
              color: 'text-[var(--ef-amber)] bg-[var(--ef-amber-soft)]',
              action: () => onOpenGroups?.(),
            },
            {
              label: 'Gym & Workouts',
              sub: 'Splits & rest timer',
              icon: Dumbbell,
              color: 'text-[var(--ef-slate)] bg-[var(--ef-slate-soft)]',
              action: () => onOpenWorkouts?.(),
            },
            {
              label: 'Statistics',
              sub: 'Trends & heatmaps',
              icon: BarChart3,
              color: 'text-[var(--ef-coral)] bg-[var(--ef-coral-soft)]',
              action: () => onOpenInsights?.('stats'),
            },
            {
              label: 'Private Journal',
              sub: `${journalEntries.length} entries`,
              icon: BookOpen,
              color: 'text-[var(--ef-sage)] bg-[var(--ef-sage-soft)]',
              action: () => onOpenInsights?.('journal'),
            },
            {
              label: 'Yearly Recap',
              sub: 'Shareable summary',
              icon: Sparkles,
              color: 'text-[var(--ef-amber)] bg-[var(--ef-amber-soft)]',
              action: () => onOpenInsights?.('recap'),
            },
            {
              label: 'Muscle & Fitness',
              sub: 'Body map & PRs',
              icon: Dumbbell,
              color: 'text-[var(--ef-slate)] bg-[var(--ef-slate-soft)]',
              action: () => onOpenInsights?.('fitness'),
            },
            {
              label: 'Notifications',
              sub: 'Quiet hours & alerts',
              icon: Bell,
              color: 'text-[var(--ef-coral)] bg-[var(--ef-coral-soft)]',
              action: () => onOpenReminders?.(),
            },
            {
              label: 'Profile & Settings',
              sub: 'Theme, sync & export',
              icon: Settings,
              color: 'text-[var(--ef-ink)] bg-[var(--ef-elevated)]',
              action: () => onOpenSettings(),
            },
          ].map((tile) => {
            const Icon = tile.icon;
            return (
              <button
                key={tile.label}
                type="button"
                onClick={() => {
                  setExploreOpen(false);
                  tile.action();
                }}
                className="tap-press rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)] p-3 text-start flex items-start gap-2.5 hover:border-[var(--ef-coral)]/55"
              >
                <span className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${tile.color}`}>
                  <Icon className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold truncate">{tile.label}</p>
                  <p className="text-[11px] text-[var(--ef-ink-secondary)] truncate">{tile.sub}</p>
                </div>
              </button>
            );
          })}
        </div>
      </BottomSheet>

      {/* Customize Home Widgets Sheet */}
      <BottomSheet
        open={customizeOpen}
        onClose={() => setCustomizeOpen(false)}
        title={tx('f.customizeHome')}
        subtitle={tx('f.customizeHomeSub')}
      >
        <div className="space-y-3 pb-4">
          <div className="space-y-2">
            {homeWidgets.map((w, idx) => (
              <div
                key={w.id}
                className="flex items-center justify-between gap-2 rounded-[18px] border border-[var(--ef-border)] bg-[var(--ef-surface)] px-3.5 py-2.5"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-semibold truncate">{w.label}</p>
                  <button
                    type="button"
                    onClick={() =>
                      void updateWidgets(
                        homeWidgets.map((item) =>
                          item.id === w.id ? { ...item, compact: !item.compact } : item
                        )
                      )
                    }
                    className="text-[11px] text-[var(--ef-ink-secondary)] underline"
                  >
                    {w.compact ? 'Compact density' : 'Standard density'}
                  </button>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => {
                      const copy = homeWidgets.slice();
                      const [m] = copy.splice(idx, 1);
                      copy.splice(idx - 1, 0, m);
                      void updateWidgets(copy);
                    }}
                    aria-label={`Move ${w.label} up`}
                    className="tap-press p-1.5 rounded-lg border border-[var(--ef-border)] bg-[var(--ef-canvas)] disabled:opacity-30"
                  >
                    <OnyxIcon icon={ArrowUp} size={13} />
                  </button>
                  <button
                    type="button"
                    disabled={idx === homeWidgets.length - 1}
                    onClick={() => {
                      const copy = homeWidgets.slice();
                      const [m] = copy.splice(idx, 1);
                      copy.splice(idx + 1, 0, m);
                      void updateWidgets(copy);
                    }}
                    aria-label={`Move ${w.label} down`}
                    className="tap-press p-1.5 rounded-lg border border-[var(--ef-border)] bg-[var(--ef-canvas)] disabled:opacity-30"
                  >
                    <OnyxIcon icon={ArrowDown} size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void updateWidgets(
                        homeWidgets.map((item) =>
                          item.id === w.id ? { ...item, visible: !item.visible } : item
                        )
                      )
                    }
                    aria-label={w.visible ? `Hide ${w.label}` : `Show ${w.label}`}
                    className={`tap-press p-1.5 rounded-lg border ${
                      w.visible
                        ? 'border-[var(--ef-coral)] bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)]'
                        : 'border-[var(--ef-border)] bg-[var(--ef-canvas)] text-[var(--ef-ink-muted)]'
                    }`}
                  >
                    <OnyxIcon icon={w.visible ? Eye : EyeOff} size={13} />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={() => void updateWidgets(DEFAULT_HOME_WIDGETS)}
            className="tap-press w-full min-h-[42px] rounded-full border border-[var(--ef-border)] bg-[var(--ef-surface)] text-[12px] font-medium inline-flex items-center justify-center gap-1.5"
          >
            <OnyxIcon icon={RotateCcw} size={13} />
            <span>{tx('f.resetDefaultLayout')}</span>
          </button>
        </div>
      </BottomSheet>

      {/* Modals / Bottom Sheets */}
      {editorOpen && (
        <HabitEditorSheet
          initialHabit={editingHabit}
          todayKey={todayKey}
          onClose={() => {
            setEditorOpen(false);
            setEditingHabit(null);
          }}
          onSave={async (data, editingId) => {
            if (editingId) {
              await updateHabit(editingId, data);
            } else {
              await createHabit(data);
            }
          }}
        />
      )}

      {detailHabit && (
        <HabitDetailSheet
          habit={detailHabit}
          entries={entries}
          selectedDate={selectedDate}
          todayKey={todayKey}
          weekStartsOn={weekStartsOn}
          protectionsRemaining={profile?.streakProtectionsRemaining ?? 0}
          onClose={() => setDetailHabitId(null)}
          onEdit={() => {
            const target = detailHabit;
            setDetailHabitId(null);
            setEditingHabit(target);
            setEditorOpen(true);
          }}
          onToggleDate={(dateKey) => void toggleHabitCompletion(detailHabit.id, dateKey)}
          onLogValue={(dateKey, val) => void logHabitProgress(detailHabit.id, dateKey, val)}
          onProtectDate={(dateKey) => void protectHabitDay(detailHabit.id, dateKey)}
          onPauseToggle={() =>
            void (detailHabit.status === 'paused' ? resumeHabit(detailHabit.id) : pauseHabit(detailHabit.id))
          }
          onArchive={() => {
            void archiveHabit(detailHabit.id);
            setDetailHabitId(null);
          }}
          onDuplicate={() => void duplicateHabit(detailHabit.id)}
          onDelete={() => void deleteHabit(detailHabit.id)}
        />
      )}
    </div>
  );
};
