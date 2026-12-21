import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  CloudOff,
  HeartPulse,
  Plus,
  RefreshCw,
  User as UserIcon,
} from 'lucide-react';
import {
  addDays,
  calculateDailyProgress,
  calculateOverallDailyStreak,
  calculateOverallStats,
  getMonthDayLabel,
  getWeekdayName,
  HABIT_TEMPLATES,
  isHabitScheduledOnDate,
  type Habit,
  type HabitTemplate,
} from '../core';
import { useApp } from '../context/AppContext';
import { useHealth } from '../context/HealthContext';
import { useUserDraft } from '../hooks/useUserDraft';
import { trackEvent } from '../services/analytics';
import { ErrorCard } from '../components/ErrorCard';
import { HabimoraWordmark } from '../components/HabimoraLogo';
import { HabitCard } from '../components/HabitCard';
import { HabitDetailSheet } from '../components/HabitDetailSheet';
import { HabitEditorSheet } from '../components/HabitEditorSheet';
import { DashboardSkeleton } from '../components/Skeleton';
import { HabitIcon } from '../components/AppIcons';

export const TodayScreen: React.FC<{
  onOpenSettings: () => void;
  onOpenCoach: () => void;
  onOpenHealth?: () => void;
  onOpenPlan?: () => void;
}> = ({
  onOpenSettings,
  onOpenCoach,
  onOpenHealth,
  onOpenPlan,
}) => {
  const {
    user,
    profile,
    habits,
    entries,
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
  } = useApp();
  const { todaySlots, currentTimeHHMM } = useHealth();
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
  const maxPreview = isDesktop ? Infinity : viewport.h >= 760 ? 4 : 3;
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

  return (
    <div className="min-h-[100dvh] bg-[var(--ef-canvas)] text-[var(--ef-ink)] pb-nav">
      {/* Compact Header */}
      <header className="sticky top-0 z-30 bg-[var(--ef-canvas)]/95 backdrop-blur-md pt-safe border-b border-[var(--ef-border)]/40">
        <div className="max-w-md lg:max-w-5xl mx-auto px-4 sm:px-5 h-[46px] flex items-center justify-between gap-2">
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
              aria-label="Add habit"
              className="tap-press w-9 h-9 rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] flex items-center justify-center"
            >
              <Plus className="w-[18px] h-[18px]" strokeWidth={2} />
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              aria-label="Profile and settings"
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

      {/* Main Content: One-viewport mobile first screen; balanced 2-column companion on desktop */}
      <main className="max-w-md lg:max-w-5xl mx-auto px-4 sm:px-5 pt-2.5 lg:pt-6 lg:grid lg:grid-cols-12 lg:gap-10 items-start">
        <div className="lg:col-span-7 space-y-2.5 sm:space-y-3">
          {/* 1. Compact Greeting + Date Navigation + Progress Summary */}
          <section className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-[12px] text-[var(--ef-ink-secondary)]">
              <span className="truncate font-medium text-[var(--ef-ink-secondary)]">{greeting}</span>

              <div className="flex items-center gap-0.5 shrink-0">
                {!isToday && (
                  <button
                    type="button"
                    onClick={() => setSelectedDate(todayKey)}
                    className="tap-press text-[11px] font-medium text-[var(--ef-coral)] min-h-[36px] px-1.5"
                  >
                    today
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedDate(addDays(selectedDate, -1))}
                  aria-label="Previous day"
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
                  aria-label="Choose date"
                />
                <button
                  type="button"
                  onClick={() => setSelectedDate(addDays(selectedDate, 1))}
                  aria-label="Next day"
                  className="tap-press w-9 h-9 -mr-1.5 rounded-full flex items-center justify-center hover:bg-[var(--ef-elevated)]"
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

            {/* Subtle horizontal progress hairline */}
            <div className="pt-0.5 pb-2 flex items-center gap-3 border-b border-[var(--ef-border)]/70">
              <div className="h-[3px] flex-1 rounded-full bg-[var(--ef-bar-track)] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[var(--ef-bar-fill)] transition-all duration-300 ease-out"
                  style={{ width: `${pctValue}%` }}
                />
              </div>
              <span className="text-[12px] font-medium tabular-nums text-[var(--ef-ink-secondary)] min-w-[32px] text-right">
                {progress.isRestDay ? '—' : `${pctValue}%`}
              </span>
            </div>

            {isToday && pendingHealthToday > 0 && onOpenHealth && (
              <button
                type="button"
                onClick={onOpenHealth}
                className="tap-press w-full flex items-center justify-between gap-2 rounded-[12px] border border-[var(--ef-border)]/70 bg-[var(--ef-surface)] px-3 py-1.5 text-[12px] text-[var(--ef-ink-secondary)] hover:border-[var(--ef-coral)]/60"
              >
                <span className="inline-flex items-center gap-1.5">
                  <HeartPulse className="w-3.5 h-3.5 text-[var(--ef-coral)]" />
                  <span>Health · {pendingHealthToday} due now</span>
                </span>
                <ChevronRight className="w-3.5 h-3.5 opacity-60" />
              </button>
            )}
          </section>

          {dataLoadError && habits.length === 0 && (
            <ErrorCard error={dataLoadError} context="load" onRetry={() => void retryLoadData()} />
          )}

          {/* Loading Skeleton */}
          {loadingData && habits.length === 0 && <DashboardSkeleton />}

          {/* 3. Today's Habits (compact preview on small screens, full list on tap/edit/desktop) */}
          {!loadingData && visibleHabits.length > 0 && (
            <section className="space-y-2 pt-0.5" aria-label="Daily habits">
              {displayedHabits.map((habit, idx) => (
                <HabitCard
                  key={habit.id}
                  habit={habit}
                  entries={entries}
                  selectedDate={selectedDate}
                  todayKey={todayKey}
                  weekStartsOn={weekStartsOn}
                  editMode={editMode}
                  showWeekStrip={!isShortScreen && !editMode}
                  canMoveUp={idx > 0}
                  canMoveDown={idx < visibleHabits.length - 1}
                  onToggleComplete={() => void toggleHabitCompletion(habit.id, selectedDate)}
                  onQuickIncrement={(val) => void logHabitProgress(habit.id, selectedDate, val)}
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

              {!editMode && onOpenPlan && (
                <button
                  type="button"
                  onClick={() => {
                    void trackEvent('feature_discovered', { target: 'plan_flow' });
                    onOpenPlan();
                  }}
                  className="tap-press w-full flex items-center justify-between gap-2 rounded-[14px] border border-[var(--ef-border)]/60 bg-[var(--ef-surface)]/60 px-3.5 py-2.5 text-left text-[12px] text-[var(--ef-ink-secondary)] hover:border-[var(--ef-coral)]/50"
                >
                  <span>Build a guided flow, focus timer, or space</span>
                  <ChevronRight className="w-3.5 h-3.5 shrink-0 text-[var(--ef-coral)]" aria-hidden="true" />
                </button>
              )}
            </section>
          )}

          {/* Empty State — calm, compact single-viewport fit */}
          {!loadingData && visibleHabits.length === 0 && (
            <section className="rounded-[18px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-5 text-center space-y-4 mt-1">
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
                <div className="pt-3 border-t border-[var(--ef-border)]/70 space-y-1.5 text-left">
                  <div className="text-[11px] uppercase tracking-wider text-[var(--ef-ink-muted)]">Quick starters</div>
                  <div className="grid grid-cols-1 gap-1.5">
                    {HABIT_TEMPLATES.slice(0, 3).map((tpl) => (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => void handleQuickTemplate(tpl)}
                        className="tap-press flex items-center gap-2.5 rounded-[12px] border border-[var(--ef-border)] bg-[var(--ef-bg)] px-3 py-2 text-left"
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
        </div>

        {/* Desktop companion panel — keeps wide viewports balanced while remaining purely mobile-first */}
        <aside className="hidden lg:block lg:col-span-5 space-y-5 sticky top-[80px]">
          <div className="rounded-[24px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-6 space-y-5">
            <div className="space-y-1">
              <h2 className="font-editorial text-xl font-semibold">Consistency</h2>
              <p className="text-xs text-[var(--ef-ink-secondary)]">
                Calculated from your real scheduled habits
              </p>
            </div>
            <div className="grid grid-cols-2 gap-4 pt-1 border-t border-[var(--ef-border)]/60">
              <div>
                <div className="text-xs text-[var(--ef-ink-secondary)]">7-day rate</div>
                <div className="font-editorial text-3xl font-semibold tabular-nums mt-0.5">
                  {stats.rate7d !== null ? `${stats.rate7d}%` : '—'}
                </div>
              </div>
              <div>
                <div className="text-xs text-[var(--ef-ink-secondary)]">Best streak</div>
                <div className="font-editorial text-3xl font-semibold tabular-nums mt-0.5">
                  {overallStreak.longest}
                  <span className="text-xs font-sans font-normal text-[var(--ef-ink-secondary)] ml-1">days</span>
                </div>
              </div>
              <div>
                <div className="text-xs text-[var(--ef-ink-secondary)]">Total logged</div>
                <div className="font-editorial text-2xl font-semibold tabular-nums mt-0.5">
                  {stats.totalCompletions}
                </div>
              </div>
              <div>
                <div className="text-xs text-[var(--ef-ink-secondary)]">Protections</div>
                <div className="font-editorial text-2xl font-semibold tabular-nums mt-0.5">
                  {profile?.streakProtectionsRemaining ?? 0}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenCoach}
              className="tap-press w-full min-h-[44px] rounded-full border border-[var(--ef-border)] bg-[var(--ef-elevated)] text-sm font-medium text-[var(--ef-ink)]"
            >
              Open Habimora AI review
            </button>
          </div>
        </aside>
      </main>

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
