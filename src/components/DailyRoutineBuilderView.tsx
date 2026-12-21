import React, { useMemo } from 'react';
import { Check, HeartPulse, Moon, Sun, Sunrise } from 'lucide-react';
import { inferHabitPeriod, isHabitScheduledOnDate, type DailyPeriod } from '../core';
import { useApp } from '../context/AppContext';
import { useHealth } from '../context/HealthContext';
import { HabitIcon } from './AppIcons';

const PERIODS: Array<{
  id: DailyPeriod;
  title: string;
  hint: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'morning', title: 'Morning', hint: 'Wake-up, hydration, hygiene & movement', icon: Sunrise },
  { id: 'afternoon', title: 'Afternoon', hint: 'Hydration check-ins, exercise & focus', icon: Sun },
  { id: 'evening', title: 'Evening', hint: 'Hygiene, wind-down & tomorrow’s plan', icon: Moon },
];

export const DailyRoutineBuilderView: React.FC<{
  onOpenEssentials: () => void;
  onOpenHealth?: () => void;
}> = ({ onOpenEssentials, onOpenHealth }) => {
  const { habits, entries, todayKey, toggleHabitCompletion } = useApp();
  const { todaySlots } = useHealth();

  const grouped = useMemo(() => {
    const out: Record<DailyPeriod, typeof habits> = { morning: [], afternoon: [], evening: [] };
    for (const h of habits) {
      if (h.status !== 'active' || !isHabitScheduledOnDate(h, todayKey)) continue;
      out[inferHabitPeriod(h)].push(h);
    }
    return out;
  }, [habits, todayKey]);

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

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="font-editorial text-[24px] font-semibold leading-tight">Daily flow</h2>
          <p className="text-[12px] text-[var(--ef-ink-secondary)] mt-0.5">
            Your active habits organized gently by time of day.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenEssentials}
          className="tap-press min-h-[36px] px-3 rounded-full border border-[var(--ef-border)] bg-[var(--ef-surface)] text-[12px] font-medium shrink-0"
        >
          Browse essentials
        </button>
      </div>

      {PERIODS.map(({ id, title, hint, icon: Icon }) => {
        const list = grouped[id];
        const healthCount = healthCountsByPeriod[id];
        return (
          <section
            key={id}
            className="rounded-[24px] border border-[var(--ef-border)] bg-[var(--ef-surface)] overflow-hidden"
          >
            <div className="px-4 py-3.5 border-b border-[var(--ef-border)]/60 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <Icon className="w-4 h-4 text-[var(--ef-coral)] shrink-0" />
                <div className="min-w-0">
                  <h3 className="font-editorial text-[19px] font-semibold leading-none">{title}</h3>
                  <p className="text-[11px] text-[var(--ef-ink-secondary)] truncate mt-1">{hint}</p>
                </div>
              </div>
              <span className="text-[11px] text-[var(--ef-ink-muted)] tabular-nums shrink-0">
                {list.length} {list.length === 1 ? 'habit' : 'habits'}
              </span>
            </div>

            {list.length === 0 && healthCount === 0 ? (
              <div className="px-4 py-4 text-[12px] text-[var(--ef-ink-muted)]">
                Nothing scheduled for {title.toLowerCase()} yet.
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
                      onClick={() => void toggleHabitCompletion(h.id, todayKey)}
                      className="tap-press w-full px-4 py-3 flex items-center gap-3 text-left"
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
                    className="tap-press w-full px-4 py-3 flex items-center justify-between gap-2 text-left bg-[var(--ef-bg)]/50"
                  >
                    <span className="inline-flex items-center gap-2 text-[13px] text-[var(--ef-ink-secondary)]">
                      <HeartPulse className="w-4 h-4 text-[var(--ef-coral)]" />
                      {healthCount} private health {healthCount === 1 ? 'reminder' : 'reminders'} scheduled
                    </span>
                    <span className="text-[11px] text-[var(--ef-coral)] font-medium">Open Health</span>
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
