import React from 'react';
import { Check, Droplets, Footprints, Info, Lock, Moon, X } from 'lucide-react';
import { formatWaterVolume } from '../core';
import { useI18n } from '../context/I18nContext';
import { useWellness } from '../context/WellnessContext';
import { formatStepSourceLabel } from '../services/activityBridge';

/**
 * Live previews of Habimora's privacy-safe native widget snapshot (`HabimoraWidgetSnapshot`).
 * Clearly explains that genuine iOS WidgetKit / Android App Widgets require a native shell.
 */
export const WidgetShowcaseSheet: React.FC<{ open: boolean; onClose: () => void }> = ({
  open,
  onClose,
}) => {
  const { widgetSnapshot, logWater } = useWellness();
  const { language, tx, formatNumber } = useI18n();

  if (!open) return null;

  const { dailyProgress, nextHabits, water, steps, medication, sleep } = widgetSnapshot;

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full max-w-md max-h-[92vh] overflow-y-auto rounded-t-[28px] sm:rounded-[28px] border border-[var(--ef-border)] bg-[var(--ef-canvas)] p-5 pb-safe space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-editorial text-[24px] font-semibold leading-tight">{tx('widgetsUI.sheetTitle')}</h2>
            <p className="text-[12px] text-[var(--ef-ink-secondary)]">{tx('widgetsUI.sheetSub')}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={tx('widgetsUI.closeAria')}
            className="tap-press w-9 h-9 rounded-full border border-[var(--ef-border)] flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)] p-3.5 flex gap-2.5 text-[12px] text-[var(--ef-ink-secondary)]">
          <Info className="w-4 h-4 text-[var(--ef-coral)] shrink-0 mt-0.5" />
          <p>{tx('widgetsUI.honestPwaNote')}</p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          {/* Daily Progress */}
          <div className="rounded-[22px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-3.5 space-y-2">
            <span className="text-[11px] text-[var(--ef-ink-secondary)]">{tx('widgetsUI.dailyProgress')}</span>
            <div className="font-editorial text-[28px] font-semibold tabular-nums leading-none">
              {dailyProgress.percentage !== null ? `${formatNumber(dailyProgress.percentage)}%` : '—'}
            </div>
            <p className="text-[11px] text-[var(--ef-ink-secondary)] tabular-nums">
              {tx('widgetsUI.dailyStreakCount', {
                done: formatNumber(dailyProgress.completed),
                total: formatNumber(dailyProgress.total),
                streak: formatNumber(dailyProgress.currentStreak),
              })}
            </p>
          </div>

          {/* Water (interactive preview!) */}
          <div className="rounded-[22px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-3.5 space-y-2">
            <div className="flex items-center justify-between text-[11px] text-[var(--ef-ink-secondary)]">
              <span className="inline-flex items-center gap-1"><Droplets className="w-3 h-3 text-[var(--ef-coral)]" />{tx('widgetsUI.water')}</span>
              <span className="tabular-nums">{formatNumber(water.pct)}%</span>
            </div>
            <div className="font-editorial text-[22px] font-semibold tabular-nums leading-none">
              {formatWaterVolume(water.loggedMl)}
            </div>
            <button
              type="button"
              onClick={() => void logWater(250)}
              className="tap-press w-full min-h-[28px] rounded-full border border-[var(--ef-border)] text-[11px] font-medium tabular-nums"
            >
              +{formatNumber(250)} ml
            </button>
          </div>

          {/* Steps */}
          <div className="rounded-[22px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-3.5 space-y-1.5">
            <span className="inline-flex items-center gap-1 text-[11px] text-[var(--ef-ink-secondary)]">
              <Footprints className="w-3 h-3 text-[var(--ef-coral)]" />{tx('widgetsUI.steps')}
            </span>
            <div className="font-editorial text-[24px] font-semibold tabular-nums leading-none">
              {formatNumber(steps.count)}
            </div>
            <p className="text-[10px] text-[var(--ef-ink-muted)] truncate">
              {tx('widgetsUI.ofGoalSteps', {
                goal: formatNumber(steps.goal),
                source: formatStepSourceLabel(steps.source, language),
              })}
            </p>
          </div>

          {/* Medication (privacy-safe lock-screen card) */}
          <div className="rounded-[22px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-3.5 space-y-1.5">
            <span className="inline-flex items-center gap-1 text-[11px] text-[var(--ef-ink-secondary)]">
              <Lock className="w-3 h-3 text-[var(--ef-coral)]" />{tx('widgetsUI.health')}
            </span>
            <div className="font-editorial text-[18px] font-semibold leading-tight">
              {medication.status === 'due'
                ? tx('widgetsUI.statusDue')
                : medication.status === 'upcoming'
                ? tx('widgetsUI.statusUpcoming')
                : medication.status === 'done'
                ? tx('widgetsUI.statusDone')
                : tx('widgetsUI.statusNone')}
            </div>
            <p className="text-[10px] text-[var(--ef-ink-muted)]">
              {medication.nextTimeLabel
                ? tx('widgetsUI.nextPrivate', { time: medication.nextTimeLabel })
                : tx('widgetsUI.namesHidden')}
            </p>
          </div>
        </div>

        {/* Today's Habits Medium Widget */}
        <div className="rounded-[22px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-4 space-y-2">
          <div className="flex items-center justify-between text-[11px] text-[var(--ef-ink-secondary)]">
            <span>{tx('widgetsUI.todaysHabits')}</span>
            <span>{tx('widgetsUI.shownCount', { count: formatNumber(nextHabits.length) })}</span>
          </div>
          {nextHabits.length === 0 ? (
            <p className="text-[12px] text-[var(--ef-ink-muted)]">{tx('widgetsUI.noHabitsToday')}</p>
          ) : (
            <div className="space-y-1.5">
              {nextHabits.map((h) => (
                <div key={h.id} className="flex items-center gap-2 text-[13px]">
                  <span className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${h.completed ? 'bg-[var(--ef-check-bg)] border-[var(--ef-check-bg)] text-[var(--ef-check-fg)]' : 'border-[var(--ef-border)]'}`}>
                    {h.completed && <Check className="w-2.5 h-2.5" />}
                  </span>
                  <span className={`truncate ${h.completed ? 'line-through text-[var(--ef-ink-muted)]' : ''}`}>{h.name}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Sleep Compact Widget */}
        <div className="rounded-[22px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Moon className="w-4 h-4 text-[var(--ef-coral)]" />
            <div>
              <p className="text-[13px] font-medium">{tx('widgetsUI.sleepTargetTime', { time: sleep.targetBedtime })}</p>
              <p className="text-[11px] text-[var(--ef-ink-secondary)]">
                {sleep.windDownDone ? tx('widgetsUI.windDownLoggedToday') : tx('widgetsUI.windDownPending')}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
