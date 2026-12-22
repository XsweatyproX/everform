import React, { useEffect, useMemo, useState } from 'react';
import { CalendarDays, Check, Plus, User as UserIcon } from 'lucide-react';
import {
  formatFrequencySummary,
  getShortDateLabel,
  getWeekDates,
  getWeekdayLetter,
  HABIT_TEMPLATES,
  indexEntriesById,
  isHabitScheduledOnDate,
  type HabitTemplate,
} from '../core';
import { useApp } from '../context/AppContext';
import { useUserDraft } from '../hooks/useUserDraft';
import { HabitIcon } from '../components/AppIcons';
import { DailyRoutineBuilderView } from '../components/DailyRoutineBuilderView';
import { EverydayEssentialsView } from '../components/EverydayEssentialsView';
import { FocusView } from '../components/FocusView';
import { GoalsView } from '../components/GoalsView';
import { RoutinesView } from '../components/RoutinesView';
import { SpacesView } from '../components/SpacesView';

export type PlanSubTab = 'flow' | 'essentials' | 'week' | 'routines' | 'goals' | 'focus' | 'spaces';

export const PlanScreen: React.FC<{
  onOpenSettings: () => void;
  onSelectDate: (d: string) => void;
  onOpenHealth?: () => void;
  requestedSubTab?: PlanSubTab | null;
  requestedToken?: number;
  embedded?: boolean;
}> = ({
  onOpenSettings,
  onSelectDate,
  onOpenHealth,
  requestedSubTab,
  requestedToken,
  embedded = false,
}) => {
  const { user, profile, habits, entries, todayKey, createHabit } = useApp();
  const [subTab, setSubTab] = useUserDraft<PlanSubTab>(user?.uid, 'plan_subtab', 'week', 'ui');

  useEffect(() => {
    if (requestedSubTab) {
      setSubTab(requestedSubTab);
    }
  }, [requestedSubTab, requestedToken, setSubTab]);
  const weekStartsOn = profile?.weekStartsOn ?? 1;
  const weekDates = useMemo(() => getWeekDates(todayKey, weekStartsOn), [todayKey, weekStartsOn]);
  const entriesById = useMemo(() => indexEntriesById(entries), [entries]);
  const activeHabits = useMemo(() => habits.filter((h) => h.status !== 'archived'), [habits]);
  const [addingId, setAddingId] = useState<string | null>(null);

  const existingNames = useMemo(() => new Set(activeHabits.map((h) => h.name.toLowerCase())), [activeHabits]);

  const handleAddTemplate = async (tpl: HabitTemplate) => {
    if (existingNames.has(tpl.name.toLowerCase())) return;
    setAddingId(tpl.id);
    try {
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
        reminderEnabled: Boolean(tpl.scheduleConfig.reminderTime),
        reminderTime: tpl.scheduleConfig.reminderTime ?? null,
      });
    } finally {
      setAddingId(null);
    }
  };

  return (
    <div className={embedded ? 'text-[var(--ef-ink)]' : 'min-h-screen bg-[var(--ef-canvas)] text-[var(--ef-ink)] pb-nav'}>
      {!embedded && (
        <header className="sticky top-0 z-30 bg-[var(--ef-canvas)]/92 backdrop-blur-md pt-safe">
          <div className="max-w-md lg:max-w-4xl mx-auto px-5 h-[56px] flex items-center justify-between">
            <h1 className="font-editorial text-[26px] font-semibold tracking-tight">Plan</h1>
            <button
              type="button"
              onClick={onOpenSettings}
              aria-label="Settings"
              className="tap-press w-[38px] h-[38px] rounded-full border border-[var(--ef-border)] bg-[var(--ef-surface)] flex items-center justify-center overflow-hidden text-[var(--ef-ink-secondary)]"
            >
              {profile?.avatarUrl && /^https:\/\//.test(profile.avatarUrl) ? (
                <img src={profile.avatarUrl} alt={profile.displayName} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
              ) : (
                <UserIcon className="w-4 h-4" />
              )}
            </button>
          </div>
        </header>
      )}

      <main className={embedded ? 'space-y-4' : 'max-w-md lg:max-w-4xl mx-auto px-5 pt-2 space-y-5'}>
        {/* Sub-tab bar */}
        <div className="flex gap-1 p-1 rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)] overflow-x-auto no-scrollbar">
          {([
            ['week', 'Week'],
            ['flow', 'Flow'],
            ['essentials', 'Essentials'],
            ['routines', 'Routines'],
            ['goals', 'Goals'],
            ['focus', 'Focus'],
            ['spaces', 'Spaces'],
          ] as Array<[PlanSubTab, string]>).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id)}
              className={`tap-press flex-1 min-w-[60px] min-h-[36px] px-2.5 rounded-xl text-[12px] font-medium whitespace-nowrap transition-colors ${
                subTab === id
                  ? 'bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] font-semibold'
                  : 'text-[var(--ef-ink-secondary)] hover:text-[var(--ef-ink)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {subTab === 'flow' && (
          <DailyRoutineBuilderView
            onOpenEssentials={() => setSubTab('essentials')}
            onOpenHealth={onOpenHealth}
          />
        )}
        {subTab === 'essentials' && <EverydayEssentialsView />}
        {subTab === 'routines' && <RoutinesView />}
        {subTab === 'goals' && <GoalsView />}
        {subTab === 'focus' && <FocusView />}
        {subTab === 'spaces' && <SpacesView />}

        {subTab === 'week' && (
          <>
        {/* This Week Overview */}
        <section className="rounded-[24px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-editorial text-xl font-semibold">This week</h2>
            <span className="text-xs text-[var(--ef-ink-secondary)] tabular-nums">
              {getShortDateLabel(weekDates[0])} – {getShortDateLabel(weekDates[6])}
            </span>
          </div>

          <div className="grid grid-cols-7 gap-1.5">
            {weekDates.map((d) => {
              const sched = activeHabits.filter((h) => isHabitScheduledOnDate(h, d));
              const done = sched.filter((h) => entriesById.get(`${h.id}_${d}`)?.completionStatus === 'completed');
              const isToday = d === todayKey;
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => onSelectDate(d)}
                  className={`tap-press rounded-2xl border py-2.5 flex flex-col items-center gap-1 ${
                    isToday
                      ? 'bg-[var(--ef-elevated)] border-[var(--ef-coral)]'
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

        {/* Scheduled Habit Roster */}
        <section className="space-y-3">
          <h2 className="font-editorial text-xl font-semibold">Schedule</h2>
          {activeHabits.length === 0 ? (
            <div className="rounded-[24px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-5 text-sm text-[var(--ef-ink-secondary)]">
              No active habits scheduled yet. Add one below or from Today.
            </div>
          ) : (
            <div className="rounded-[24px] border border-[var(--ef-border)] bg-[var(--ef-surface)] divide-y divide-[var(--ef-border)]/60">
              {activeHabits.map((h) => (
                <div key={h.id} className="px-4 py-3.5 flex items-center gap-3.5">
                  <span className="w-10 h-10 rounded-xl bg-[var(--ef-elevated)] flex items-center justify-center shrink-0">
                    <HabitIcon name={h.icon} className="w-[18px] h-[18px]" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="font-editorial text-[17px] font-semibold truncate">
                      {h.name}
                      {h.status === 'paused' && (
                        <span className="font-sans font-normal text-xs text-[var(--ef-coral)] ml-2">paused</span>
                      )}
                    </div>
                    <div className="text-xs text-[var(--ef-ink-secondary)] truncate">
                      {formatFrequencySummary(h)}
                      {h.reminderEnabled && h.reminderTime ? ` · ${h.reminderTime}` : ''}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Ready-made Habit Library */}
        <section className="space-y-3">
          <div className="flex items-baseline justify-between">
            <h2 className="font-editorial text-xl font-semibold">Template library</h2>
            <span className="text-xs text-[var(--ef-ink-secondary)]">Tap to add</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {HABIT_TEMPLATES.map((tpl) => {
              const added = existingNames.has(tpl.name.toLowerCase());
              return (
                <div
                  key={tpl.id}
                  className="rounded-[20px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-3.5 flex items-center gap-3"
                >
                  <span className="w-10 h-10 rounded-xl bg-[var(--ef-elevated)] flex items-center justify-center shrink-0">
                    <HabitIcon name={tpl.icon} className="w-[18px] h-[18px]" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="font-editorial text-[16px] font-semibold truncate">{tpl.name}</div>
                    <div className="text-[11px] text-[var(--ef-ink-secondary)] truncate">
                      {tpl.habitType === 'check' ? 'daily check' : `${tpl.targetValue} ${tpl.targetUnit}`}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={added || addingId === tpl.id}
                    onClick={() => void handleAddTemplate(tpl)}
                    aria-label={added ? `${tpl.name} already added` : `Add ${tpl.name}`}
                    className={`tap-press w-9 h-9 rounded-full border flex items-center justify-center shrink-0 ${
                      added
                        ? 'bg-[var(--ef-elevated)] border-[var(--ef-border)] text-[var(--ef-coral)]'
                        : 'border-[var(--ef-border)] text-[var(--ef-ink)] hover:border-[var(--ef-coral)]'
                    }`}
                  >
                    {added ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {/* Quick tip */}
        <section className="rounded-[24px] border border-[var(--ef-border)] bg-[var(--ef-bg)] p-5 space-y-1.5">
          <div className="inline-flex items-center gap-2 text-sm font-medium text-[var(--ef-ink)]">
            <CalendarDays className="w-4 h-4 text-[var(--ef-coral)]" />
            Keep it repeatable
          </div>
          <p className="text-xs text-[var(--ef-ink-secondary)] leading-relaxed">
            Use Routines, Goals, Focus, and My Spaces in the tabs above to organize your daily rhythm and belongings privately.
          </p>
        </section>
          </>
        )}
      </main>
    </div>
  );
};
