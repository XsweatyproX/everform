import React, { useMemo, useState } from 'react';
import { CalendarArrowUp, Check, Dumbbell, HeartPulse, Moon, Play, SkipForward, Sun, Sunrise } from 'lucide-react';
import { addDays, inferHabitPeriod, isHabitScheduledOnDate, type DailyPeriod } from '../core';
import { useApp } from '../context/AppContext';
import { useCelebration } from '../context/CelebrationContext';
import { useHealth } from '../context/HealthContext';
import { useI18n } from '../context/I18nContext';
import { useWorkouts } from '../context/WorkoutContext';
import { HabitIcon } from './AppIcons';

export const DailyRoutineBuilderView: React.FC<{
  onOpenEssentials: () => void;
  onOpenHealth?: () => void;
  onOpenWorkouts?: () => void;
}> = ({ onOpenEssentials, onOpenHealth, onOpenWorkouts }) => {
  const { habits, entries, todayKey, toggleHabitCompletion, showToast } = useApp();
  const { tx, formatNumber } = useI18n();
  const { triggerCelebration } = useCelebration();
  const { todaySlots } = useHealth();
  const { getPlannedForDate, startWorkout, skipPlannedWorkout, postponePlannedWorkout } = useWorkouts();
  const [rescheduleConfirm, setRescheduleConfirm] = useState(false);

  const periods = useMemo<
    Array<{
      id: DailyPeriod;
      title: string;
      hint: string;
      emptyText: string;
      icon: React.FC<{ className?: string }>;
    }>
  >(
    () => [
      {
        id: 'morning',
        title: tx('flowUI.morning'),
        hint: tx('flowUI.morningHint'),
        emptyText: tx('flowUI.nothingMorning'),
        icon: Sunrise,
      },
      {
        id: 'afternoon',
        title: tx('flowUI.afternoon'),
        hint: tx('flowUI.afternoonHint'),
        emptyText: tx('flowUI.nothingAfternoon'),
        icon: Sun,
      },
      {
        id: 'evening',
        title: tx('flowUI.evening'),
        hint: tx('flowUI.eveningHint'),
        emptyText: tx('flowUI.nothingEvening'),
        icon: Moon,
      },
    ],
    [tx]
  );

  const plannedWorkout = useMemo(() => getPlannedForDate(todayKey), [getPlannedForDate, todayKey]);

  const grouped = useMemo(() => {
    const out: Record<DailyPeriod, typeof habits> = { morning: [], afternoon: [], evening: [] };
    for (const h of habits) {
      if (h.status !== 'active' || !isHabitScheduledOnDate(h, todayKey)) continue;
      out[inferHabitPeriod(h)].push(h);
    }
    return out;
  }, [habits, todayKey]);

  const totalScheduledToday = useMemo(
    () => grouped.morning.length + grouped.afternoon.length + grouped.evening.length,
    [grouped]
  );

  const handleHabitToggle = async (habitId: string, el: HTMLElement | null) => {
    const wasDone = entries.some((e) => e.id === `${habitId}_${todayKey}` && e.completionStatus === 'completed');
    await toggleHabitCompletion(habitId, todayKey, el);
    if (!wasDone && totalScheduledToday > 0) {
      const allIds = [...grouped.morning, ...grouped.afternoon, ...grouped.evening].map((h) => h.id);
      const completedCount = allIds.filter((id) =>
        id === habitId
          ? true
          : entries.some((e) => e.id === `${id}_${todayKey}` && e.completionStatus === 'completed')
      ).length;
      if (completedCount === allIds.length) {
        triggerCelebration({
          trigger: 'daily_flow_completed',
          level: 'major',
          element: el,
          dedupeKey: `daily_flow_${todayKey}`,
        });
      }
    }
  };

  const healthCountsByPeriod = useMemo(() => {
    const counts: Record<DailyPeriod, number> = { morning: 0, afternoon: 0, evening: 0 };
    for (const slot of todaySlots) {
      if (slot.scheduledTime === 'as_needed') continue;
      const h = Number(slot.scheduledTime.slice(0, 2));
      if (!Number.isFinite(h)) continue;
      if (h < 12) counts.morning += 1;
      else if (h < 17) counts.afternoon += 1;
      else counts.evening += 1;
    }
    return counts;
  }, [todaySlots]);

  const workoutStatus = plannedWorkout.scheduleEntry?.status ?? 'planned';
  const hasPlannedWorkout = Boolean(plannedWorkout.routine || plannedWorkout.scheduleEntry?.routineNameSnapshot);

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="font-editorial text-[24px] font-semibold leading-tight">{tx('flowUI.dailyFlowTitle')}</h2>
          <p className="text-[12px] text-[var(--ef-ink-secondary)] mt-0.5">
            {tx('flowUI.dailyFlowSub')}
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenEssentials}
          className="tap-press min-h-[36px] px-3 rounded-full border border-[var(--ef-border)] bg-[var(--ef-surface)] text-[12px] font-medium shrink-0"
        >
          {tx('flowUI.browseEssentials')}
        </button>
      </div>

      {/* Scheduled Workout Integration */}
      <section className="rounded-[22px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-[10px] border border-[var(--ef-border)] bg-[var(--ef-elevated)] flex items-center justify-center shrink-0">
              <Dumbbell className="w-4 h-4 text-[var(--ef-ink)]" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] uppercase tracking-wider text-[var(--ef-ink-muted)] font-medium">
                {tx('flowUI.plannedWorkout')}
              </p>
              {hasPlannedWorkout ? (
                <>
                  <h3 className="text-[16px] font-semibold truncate mt-0.5">
                    {plannedWorkout.scheduleEntry?.routineNameSnapshot ?? plannedWorkout.routine?.name}
                  </h3>
                  <p className="text-[12px] text-[var(--ef-ink-secondary)] mt-0.5">
                    {workoutStatus === 'completed'
                      ? tx('flowUI.completedToday')
                      : workoutStatus === 'skipped'
                        ? tx('flowUI.skippedToday')
                        : workoutStatus === 'postponed'
                          ? tx('flowUI.movedTomorrow')
                          : tx('flowUI.readyMin', { min: formatNumber(plannedWorkout.routine?.estimatedMinutes ?? 30) })}
                  </p>
                </>
              ) : (
                <>
                  <h3 className="text-[15px] font-semibold mt-0.5">{tx('flowUI.restDayTitle')}</h3>
                  <p className="text-[12px] text-[var(--ef-ink-secondary)] mt-0.5">
                    {tx('flowUI.restDaySub')}
                  </p>
                </>
              )}
            </div>
          </div>

          {onOpenWorkouts && (
            <button
              type="button"
              onClick={onOpenWorkouts}
              className="tap-press min-h-[34px] px-3 rounded-full border border-[var(--ef-border)] text-[11px] font-medium text-[var(--ef-ink-secondary)] hover:text-[var(--ef-ink)] shrink-0"
            >
              {tx('flowUI.workoutsBtn')}
            </button>
          )}
        </div>

        {hasPlannedWorkout && workoutStatus === 'planned' && (
          <div className="mt-3 pt-3 border-t border-[var(--ef-border)]/60 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const res = startWorkout({ routine: plannedWorkout.routine, dateKey: todayKey });
                if (res === 'conflict') {
                  showToast(tx('flowUI.activeWorkoutConflict'));
                }
              }}
              className="tap-press min-h-[38px] px-4 rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-[12px] font-semibold inline-flex items-center gap-1.5"
            >
              <Play className="w-3.5 h-3.5" />
              {tx('flowUI.startWorkout')}
            </button>
            <button
              type="button"
              onClick={() => {
                if (rescheduleConfirm) {
                  void postponePlannedWorkout(todayKey, addDays(todayKey, 1));
                  setRescheduleConfirm(false);
                } else {
                  setRescheduleConfirm(true);
                }
              }}
              className="tap-press min-h-[38px] px-3 rounded-full border border-[var(--ef-border)] text-[12px] text-[var(--ef-ink-secondary)] inline-flex items-center gap-1.5"
            >
              <CalendarArrowUp className="w-3.5 h-3.5" />
              {rescheduleConfirm ? tx('flowUI.confirmMove') : tx('flowUI.reschedule')}
            </button>
            <button
              type="button"
              onClick={() => void skipPlannedWorkout(todayKey)}
              className="tap-press min-h-[38px] px-3 rounded-full border border-[var(--ef-border)] text-[12px] text-[var(--ef-ink-secondary)] inline-flex items-center gap-1.5"
            >
              <SkipForward className="w-3.5 h-3.5" />
              {tx('workoutUI.skipBtn')}
            </button>
          </div>
        )}
      </section>

      {periods.map(({ id, title, hint, emptyText, icon: Icon }) => {
        const list = grouped[id];
        const healthCount = healthCountsByPeriod[id];
        return (
          <section
            key={id}
            className="rounded-[22px] border border-[var(--ef-border)] bg-[var(--ef-surface)] overflow-hidden"
          >
            <div className="px-4 py-3.5 border-b border-[var(--ef-border)]/60 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <Icon className="w-4 h-4 text-[var(--ef-ink)] shrink-0" />
                <div className="min-w-0">
                  <h3 className="font-editorial text-[19px] font-semibold leading-none">{title}</h3>
                  <p className="text-[11px] text-[var(--ef-ink-secondary)] truncate mt-1">{hint}</p>
                </div>
              </div>
              <span className="text-[11px] text-[var(--ef-ink-muted)] tabular-nums shrink-0">
                {list.length === 1
                  ? tx('flowUI.habitCount', { count: formatNumber(list.length) })
                  : tx('flowUI.habitsCount', { count: formatNumber(list.length) })}
              </span>
            </div>

            {list.length === 0 && healthCount === 0 ? (
              <div className="px-4 py-4 text-[12px] text-[var(--ef-ink-muted)]">
                {emptyText}
              </div>
            ) : (
              <div className="divide-y divide-[var(--ef-border)]/50">
                {list.map((h) => {
                  const done = entries.some(
                    (e) => e.id === `${h.id}_${todayKey}` && e.completionStatus === 'completed'
                  );
                  return (
                    <button
                      key={h.id}
                      type="button"
                      onClick={(e) => void handleHabitToggle(h.id, e.currentTarget)}
                      className="tap-press w-full px-4 py-3 flex items-center gap-3 text-start"
                    >
                      <span
                        className={`w-6 h-6 rounded-full border flex items-center justify-center shrink-0 ${
                          done
                            ? 'bg-[var(--ef-check-bg)] border-[var(--ef-check-bg)] text-[var(--ef-check-fg)]'
                            : 'border-[var(--ef-border)]'
                        }`}
                      >
                        {done && <Check className="w-3.5 h-3.5" />}
                      </span>
                      <HabitIcon name={h.icon} className="w-4 h-4 text-[var(--ef-ink-secondary)] shrink-0" />
                      <span className={`text-[14px] flex-1 truncate ${done ? 'line-through text-[var(--ef-ink-muted)]' : ''}`}>
                        {h.name}
                      </span>
                      {h.reminderTime && (
                        <span className="text-[11px] text-[var(--ef-ink-muted)] tabular-nums shrink-0">
                          {h.reminderTime}
                        </span>
                      )}
                    </button>
                  );
                })}

                {healthCount > 0 && (
                  <button
                    type="button"
                    onClick={() => onOpenHealth?.()}
                    className="tap-press w-full px-4 py-3 flex items-center justify-between gap-2 text-start bg-[var(--ef-bg)]/50"
                  >
                    <span className="inline-flex items-center gap-2 text-[13px] text-[var(--ef-ink-secondary)]">
                      <HeartPulse className="w-4 h-4 text-[var(--ef-ink)]" />
                      {healthCount === 1
                        ? tx('flowUI.healthReminderOne', { count: formatNumber(healthCount) })
                        : tx('flowUI.healthReminderMany', { count: formatNumber(healthCount) })}
                    </span>
                    <span className="text-[11px] text-[var(--ef-ink)] font-medium">{tx('flowUI.openHealth')}</span>
                  </button>
                )}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
};
