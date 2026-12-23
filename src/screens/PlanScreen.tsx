import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CalendarDays,
  Check,
  Clock,
  Sparkles,
  User as UserIcon,
} from 'lucide-react';
import {
  addDays,
  formatFrequencySummary,
  getShortDateLabel,
  getWeekDates,
  getWeekdayLetter,
  indexEntriesById,
  isHabitScheduledOnDate,
  type Habit,
} from '../core';
import { useApp } from '../context/AppContext';
import { useI18n } from '../context/I18nContext';
import { useUserDraft } from '../hooks/useUserDraft';
import { HabitIcon } from '../components/AppIcons';
import { DailyRoutineBuilderView } from '../components/DailyRoutineBuilderView';
import { FocusView } from '../components/FocusView';
import { GoalsView } from '../components/GoalsView';
import { RoutinesView } from '../components/RoutinesView';
import { SpacesView } from '../components/SpacesView';
import { TemplateLibrarySheet } from '../components/TemplateLibrarySheet';

export type PlanSubTab =
  | 'schedule'
  | 'routines'
  | 'goals_focus'
  | 'spaces'
  // Legacy aliases accepted for seamless deep links & saved state
  | 'flow'
  | 'essentials'
  | 'week'
  | 'goals'
  | 'focus';

type NormalizedPlanTab = 'schedule' | 'routines' | 'goals_focus' | 'spaces';

function normalizePlanTab(raw: unknown): NormalizedPlanTab {
  if (raw === 'schedule' || raw === 'routines' || raw === 'goals_focus' || raw === 'spaces') return raw;
  if (raw === 'flow') return 'routines';
  if (raw === 'goals' || raw === 'focus') return 'goals_focus';
  return 'schedule';
}

export const PlanScreen: React.FC<{
  onOpenSettings: () => void;
  onSelectDate: (d: string) => void;
  onOpenHealth?: () => void;
  onOpenCoach?: () => void;
  onOpenWorkouts?: () => void;
  onOpenGroups?: () => void;
  requestedSubTab?: PlanSubTab | null;
  requestedToken?: number;
  embedded?: boolean;
}> = ({
  onOpenSettings,
  onSelectDate,
  onOpenHealth,
  onOpenCoach,
  onOpenWorkouts,
  onOpenGroups,
  requestedSubTab,
  requestedToken,
  embedded = false,
}) => {
  const { user, profile, habits, entries, todayKey, toggleHabitCompletion, updateHabit, showToast } = useApp();
  const { t } = useI18n();
  const [rawSubTab, setRawSubTab] = useUserDraft<PlanSubTab>(user?.uid, 'plan_subtab', 'schedule', 'ui');
  const subTab = normalizePlanTab(rawSubTab);

  const [routinesMode, setRoutinesMode] = useState<'flow' | 'timed'>('flow');
  const [goalsFocusMode, setGoalsFocusMode] = useState<'goals' | 'focus'>('goals');
  const [scheduleScope, setScheduleScope] = useState<'today' | 'tomorrow' | 'week'>('today');
  const [templatesOpen, setTemplatesOpen] = useState(false);

  useEffect(() => {
    if (!requestedSubTab) return;
    if (requestedSubTab === 'essentials') {
      setTemplatesOpen(true);
      return;
    }
    if (requestedSubTab === 'flow') setRoutinesMode('flow');
    if (requestedSubTab === 'routines') setRoutinesMode('timed');
    if (requestedSubTab === 'goals') setGoalsFocusMode('goals');
    if (requestedSubTab === 'focus') setGoalsFocusMode('focus');
    setRawSubTab(normalizePlanTab(requestedSubTab));
  }, [requestedSubTab, requestedToken, setRawSubTab]);

  const weekStartsOn = profile?.weekStartsOn ?? 1;
  const tomorrowKey = useMemo(() => addDays(todayKey, 1), [todayKey]);
  const yesterdayKey = useMemo(() => addDays(todayKey, -1), [todayKey]);
  const weekDates = useMemo(() => getWeekDates(todayKey, weekStartsOn), [todayKey, weekStartsOn]);
  const entriesById = useMemo(() => indexEntriesById(entries), [entries]);
  const activeHabits = useMemo(() => habits.filter((h) => h.status !== 'archived'), [habits]);

  const todayHabits = useMemo(
    () => activeHabits.filter((h) => h.status === 'active' && isHabitScheduledOnDate(h, todayKey)),
    [activeHabits, todayKey]
  );

  const tomorrowHabits = useMemo(
    () => activeHabits.filter((h) => h.status === 'active' && isHabitScheduledOnDate(h, tomorrowKey)),
    [activeHabits, tomorrowKey]
  );

  // Unfinished habits from yesterday that can be completed late or gently moved to tomorrow
  const unfinishedYesterday = useMemo(() => {
    return activeHabits.filter((h) => {
      if (h.status !== 'active') return false;
      if (h.startDate > yesterdayKey) return false;
      if (!isHabitScheduledOnDate(h, yesterdayKey)) return false;
      const entry = entriesById.get(`${h.id}_${yesterdayKey}`);
      return entry?.completionStatus !== 'completed' && entry?.completionStatus !== 'protected' && entry?.completionStatus !== 'skipped';
    });
  }, [activeHabits, entriesById, yesterdayKey]);

  const handleMoveToTomorrow = async (habit: Habit) => {
    if (habit.frequencyType === 'one_time') {
      await updateHabit(habit.id, { startDate: tomorrowKey });
      showToast(`Moved "${habit.name}" to tomorrow.`);
      return;
    }
    await updateHabit(habit.id, {
      scheduleConfig: {
        ...habit.scheduleConfig,
        reminderTime: habit.scheduleConfig.reminderTime ?? undefined,
      },
      startDate: habit.startDate > tomorrowKey ? habit.startDate : habit.startDate,
    });
    showToast(`Kept "${habit.name}" on tomorrow's schedule (${getShortDateLabel(tomorrowKey)}).`);
  };

  return (
    <div className={embedded ? 'text-[var(--ef-ink)]' : 'min-h-screen bg-[var(--ef-canvas)] text-[var(--ef-ink)] pb-nav'}>
      {!embedded && (
        <header className="sticky top-0 z-30 bg-[var(--ef-canvas)]/92 backdrop-blur-md pt-safe">
          <div className="max-w-md lg:max-w-4xl mx-auto px-5 h-[56px] flex items-center justify-between gap-2">
            <h1 className="font-editorial text-[26px] font-semibold tracking-tight">{t('plan.title')}</h1>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setTemplatesOpen(true)}
                className="tap-press min-h-[40px] px-3.5 rounded-full border border-[var(--ef-border)] bg-[var(--ef-surface)] text-xs font-medium inline-flex items-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5 text-[var(--ef-coral)]" />
                <span>{t('hub.templates')}</span>
              </button>
              <button
                type="button"
                onClick={onOpenSettings}
                aria-label={t('profile.title')}
                className="tap-press w-[40px] h-[40px] rounded-full border border-[var(--ef-border)] bg-[var(--ef-surface)] flex items-center justify-center overflow-hidden text-[var(--ef-ink-secondary)]"
              >
                {profile?.avatarUrl && /^https:\/\//.test(profile.avatarUrl) ? (
                  <img src={profile.avatarUrl} alt={profile.displayName} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                ) : (
                  <UserIcon className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>
        </header>
      )}

      <main className={embedded ? 'space-y-4' : 'max-w-md lg:max-w-4xl mx-auto px-5 pt-2 space-y-5'}>
        {/* Quick Hub shortcuts so every major feature stays 1 tap away */}
        {!embedded && (onOpenCoach || onOpenHealth || onOpenWorkouts || onOpenGroups) && (
          <div className="flex gap-2 overflow-x-auto no-scrollbar pb-0.5">
            {onOpenCoach && (
              <button
                type="button"
                onClick={onOpenCoach}
                className="tap-press min-h-[38px] px-3.5 rounded-full border border-[var(--ef-coral)]/40 bg-[var(--ef-coral)]/10 text-[var(--ef-coral)] text-xs font-semibold whitespace-nowrap"
              >
                {t('hub.coach')}
              </button>
            )}
            {onOpenWorkouts && (
              <button
                type="button"
                onClick={onOpenWorkouts}
                className="tap-press min-h-[38px] px-3.5 rounded-full border border-[var(--ef-slate)]/40 bg-[var(--ef-surface)] text-[var(--ef-ink)] text-xs font-medium whitespace-nowrap"
              >
                {t('hub.gym')}
              </button>
            )}
            {onOpenHealth && (
              <button
                type="button"
                onClick={onOpenHealth}
                className="tap-press min-h-[38px] px-3.5 rounded-full border border-[var(--ef-sage)]/40 bg-[var(--ef-sage)]/10 text-[var(--ef-sage)] text-xs font-semibold whitespace-nowrap"
              >
                {t('hub.health')}
              </button>
            )}
            {onOpenGroups && (
              <button
                type="button"
                onClick={onOpenGroups}
                className="tap-press min-h-[38px] px-3.5 rounded-full border border-[var(--ef-amber)]/40 bg-[var(--ef-amber)]/10 text-[var(--ef-amber)] text-xs font-semibold whitespace-nowrap"
              >
                {t('hub.groups')}
              </button>
            )}
          </div>
        )}

        {/* Consolidated 4-tab bar */}
        <div className="grid grid-cols-4 gap-1 p-1 rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)]">
          {([
            ['schedule', t('plan.schedule')],
            ['routines', t('plan.routines')],
            ['goals_focus', t('plan.goalsFocus')],
            ['spaces', t('plan.spaces')],
          ] as Array<[NormalizedPlanTab, string]>).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setRawSubTab(id)}
              className={`tap-press min-h-[40px] px-2 rounded-xl text-[12px] font-medium whitespace-nowrap truncate transition-colors ${
                subTab === id
                  ? 'bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] font-semibold'
                  : 'text-[var(--ef-ink-secondary)] hover:text-[var(--ef-ink)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* ---- 1. SCHEDULE (Today / Tomorrow / Week + Rollover) ---- */}
        {subTab === 'schedule' && (
          <div className="space-y-4">
            <div className="flex gap-1.5">
              {([
                ['today', t('plan.today')],
                ['tomorrow', t('plan.tomorrow')],
                ['week', t('plan.week')],
              ] as const).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setScheduleScope(id)}
                  className={`tap-press min-h-[38px] px-4 rounded-full text-xs font-medium border transition-colors ${
                    scheduleScope === id
                      ? 'border-[var(--ef-coral)] bg-[var(--ef-coral)]/12 text-[var(--ef-coral)] font-semibold'
                      : 'border-[var(--ef-border)] bg-[var(--ef-surface)] text-[var(--ef-ink-secondary)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {scheduleScope === 'week' && (
              <section className="rounded-[24px] hm-squircle border border-[var(--ef-border)] bg-[var(--ef-surface)] p-4 sm:p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-editorial text-xl font-semibold">{t('plan.week')}</h2>
                  <span className="text-xs text-[var(--ef-ink-secondary)] tabular-nums">
                    {getShortDateLabel(weekDates[0])} – {getShortDateLabel(weekDates[6])}
                  </span>
                </div>
                <div className="grid grid-cols-7 gap-1.5">
                  {weekDates.map((d) => {
                    const sched = activeHabits.filter((h) => isHabitScheduledOnDate(h, d));
                    const done = sched.filter((h) => entriesById.get(`${h.id}_${d}`)?.completionStatus === 'completed');
                    const isToday = d === todayKey;
                    const isTomorrow = d === tomorrowKey;
                    return (
                      <button
                        key={d}
                        type="button"
                        onClick={() => onSelectDate(d)}
                        className={`tap-press rounded-2xl border py-2.5 flex flex-col items-center gap-1 ${
                          isToday
                            ? 'bg-[var(--ef-elevated)] border-[var(--ef-coral)]'
                            : isTomorrow
                            ? 'bg-[var(--ef-sage)]/10 border-[var(--ef-sage)]/40'
                            : 'border-[var(--ef-border)]/70 bg-[var(--ef-bg)]'
                        }`}
                      >
                        <span className="text-[10px] uppercase text-[var(--ef-ink-muted)]">{getWeekdayLetter(d)}</span>
                        <span className="font-editorial text-[16px] font-semibold tabular-nums">{Number(d.slice(8, 10))}</span>
                        <span className="text-[10px] text-[var(--ef-ink-secondary)] tabular-nums">
                          {sched.length > 0 ? `${done.length}/${sched.length}` : '—'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Unfinished task/habit rollover */}
            {scheduleScope === 'today' && unfinishedYesterday.length > 0 && (
              <section className="rounded-[24px] hm-squircle border border-[var(--ef-amber)]/40 bg-[var(--ef-surface)] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-2">
                    <Clock className="w-4 h-4 text-[var(--ef-amber)]" />
                    <h2 className="font-editorial text-lg font-semibold">{t('plan.unfinishedTitle')}</h2>
                  </div>
                  <span className="text-[11px] text-[var(--ef-ink-muted)] tabular-nums">
                    {getShortDateLabel(yesterdayKey)}
                  </span>
                </div>
                <div className="space-y-2">
                  {unfinishedYesterday.slice(0, 5).map((h) => (
                    <div
                      key={h.id}
                      className="rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-bg)] px-3.5 py-2.5 flex items-center gap-3"
                    >
                      <span className="w-9 h-9 rounded-xl bg-[var(--ef-amber)]/12 text-[var(--ef-amber)] flex items-center justify-center shrink-0">
                        <HabitIcon name={h.icon} className="w-4 h-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-medium capitalize truncate">{h.name}</div>
                        <div className="text-[11px] text-[var(--ef-ink-muted)]">{formatFrequencySummary(h)}</div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => void toggleHabitCompletion(h.id, yesterdayKey)}
                          className="tap-press min-h-[36px] px-3 rounded-full bg-[var(--ef-sage)]/15 text-[var(--ef-sage)] text-xs font-semibold inline-flex items-center gap-1"
                        >
                          <Check className="w-3.5 h-3.5" /> Done
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleMoveToTomorrow(h)}
                          className="tap-press min-h-[36px] px-3 rounded-full border border-[var(--ef-border)] text-xs text-[var(--ef-ink-secondary)] inline-flex items-center gap-1"
                        >
                          <span>{t('plan.moveToTomorrow')}</span>
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Selected day roster */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-editorial text-xl font-semibold inline-flex items-center gap-2">
                  <CalendarDays className="w-4 h-4 text-[var(--ef-coral)]" />
                  <span>
                    {scheduleScope === 'tomorrow'
                      ? `${t('plan.tomorrow')} · ${getShortDateLabel(tomorrowKey)}`
                      : scheduleScope === 'today'
                      ? `${t('plan.today')} · ${getShortDateLabel(todayKey)}`
                      : t('plan.schedule')}
                  </span>
                </h2>
                <button
                  type="button"
                  onClick={() => setTemplatesOpen(true)}
                  className="text-xs font-medium text-[var(--ef-coral)] hover:underline"
                >
                  + {t('hub.templates')}
                </button>
              </div>
              {(() => {
                const list =
                  scheduleScope === 'tomorrow'
                    ? tomorrowHabits
                    : scheduleScope === 'today'
                    ? todayHabits
                    : activeHabits;
                if (list.length === 0) {
                  return (
                    <div className="rounded-[24px] hm-squircle border border-[var(--ef-border)] bg-[var(--ef-surface)] p-5 text-sm text-[var(--ef-ink-secondary)] space-y-2">
                      <p>Nothing scheduled for this view yet.</p>
                      <button
                        type="button"
                        onClick={() => setTemplatesOpen(true)}
                        className="text-xs font-semibold text-[var(--ef-coral)] hover:underline"
                      >
                        Browse the unified Template Library →
                      </button>
                    </div>
                  );
                }
                return (
                  <div className="rounded-[24px] hm-squircle border border-[var(--ef-border)] bg-[var(--ef-surface)] divide-y divide-[var(--ef-border)]/60">
                    {list.map((h) => {
                      const checkDate = scheduleScope === 'tomorrow' ? tomorrowKey : todayKey;
                      const isDone = entriesById.get(`${h.id}_${checkDate}`)?.completionStatus === 'completed';
                      return (
                        <div key={h.id} className="px-4 py-3.5 flex items-center gap-3.5">
                          <span className="w-10 h-10 rounded-xl bg-[var(--ef-elevated)] flex items-center justify-center shrink-0">
                            <HabitIcon name={h.icon} className="w-[18px] h-[18px]" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="font-editorial text-[17px] font-semibold capitalize truncate">
                              {h.name}
                              {h.status === 'paused' && (
                                <span className="font-sans font-normal text-xs text-[var(--ef-amber)] ms-2">paused</span>
                              )}
                            </div>
                            <div className="text-xs text-[var(--ef-ink-secondary)] truncate">
                              {formatFrequencySummary(h)}
                              {h.reminderEnabled && h.reminderTime ? ` · ${h.reminderTime}` : ''}
                            </div>
                          </div>
                          {scheduleScope === 'today' && (
                            <button
                              type="button"
                              onClick={() => void toggleHabitCompletion(h.id, todayKey)}
                              aria-label={isDone ? 'Mark incomplete' : 'Mark complete'}
                              className={`tap-press w-10 h-10 rounded-full border flex items-center justify-center shrink-0 ${
                                isDone
                                  ? 'bg-[var(--ef-sage)] border-[var(--ef-sage)] text-white'
                                  : 'border-[var(--ef-border)] text-[var(--ef-ink-muted)]'
                              }`}
                            >
                              <Check className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </section>
          </div>
        )}

        {/* ---- 2. ROUTINES (Daily Flow + Timed Routines) ---- */}
        {subTab === 'routines' && (
          <div className="space-y-4">
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => setRoutinesMode('flow')}
                className={`tap-press min-h-[38px] px-4 rounded-full text-xs font-medium border ${
                  routinesMode === 'flow'
                    ? 'border-[var(--ef-coral)] bg-[var(--ef-coral)]/12 text-[var(--ef-coral)] font-semibold'
                    : 'border-[var(--ef-border)] bg-[var(--ef-surface)] text-[var(--ef-ink-secondary)]'
                }`}
              >
                Daily flow
              </button>
              <button
                type="button"
                onClick={() => setRoutinesMode('timed')}
                className={`tap-press min-h-[38px] px-4 rounded-full text-xs font-medium border ${
                  routinesMode === 'timed'
                    ? 'border-[var(--ef-coral)] bg-[var(--ef-coral)]/12 text-[var(--ef-coral)] font-semibold'
                    : 'border-[var(--ef-border)] bg-[var(--ef-surface)] text-[var(--ef-ink-secondary)]'
                }`}
              >
                Guided routines
              </button>
            </div>
            {routinesMode === 'flow' ? (
              <DailyRoutineBuilderView
                onOpenEssentials={() => setTemplatesOpen(true)}
                onOpenHealth={onOpenHealth}
              />
            ) : (
              <RoutinesView />
            )}
          </div>
        )}

        {/* ---- 3. GOALS & FOCUS ---- */}
        {subTab === 'goals_focus' && (
          <div className="space-y-4">
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => setGoalsFocusMode('goals')}
                className={`tap-press min-h-[38px] px-4 rounded-full text-xs font-medium border ${
                  goalsFocusMode === 'goals'
                    ? 'border-[var(--ef-sage)] bg-[var(--ef-sage)]/12 text-[var(--ef-sage)] font-semibold'
                    : 'border-[var(--ef-border)] bg-[var(--ef-surface)] text-[var(--ef-ink-secondary)]'
                }`}
              >
                Goals
              </button>
              <button
                type="button"
                onClick={() => setGoalsFocusMode('focus')}
                className={`tap-press min-h-[38px] px-4 rounded-full text-xs font-medium border ${
                  goalsFocusMode === 'focus'
                    ? 'border-[var(--ef-slate)] bg-[var(--ef-slate)]/15 text-[var(--ef-ink)] font-semibold'
                    : 'border-[var(--ef-border)] bg-[var(--ef-surface)] text-[var(--ef-ink-secondary)]'
                }`}
              >
                Focus timer
              </button>
            </div>
            {goalsFocusMode === 'goals' ? <GoalsView /> : <FocusView />}
          </div>
        )}

        {/* ---- 4. SPACES ---- */}
        {subTab === 'spaces' && <SpacesView />}
      </main>

      <TemplateLibrarySheet open={templatesOpen} onClose={() => setTemplatesOpen(false)} />
    </div>
  );
};
