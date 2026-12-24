import React, { useEffect, useMemo, useState } from 'react';
import { Pause, Play, RotateCcw, Square } from 'lucide-react';
import { calculateTotalFocusMinutes, type FocusMode, type TranslationKey } from '../core';
import { useApp } from '../context/AppContext';
import { useCelebration } from '../context/CelebrationContext';
import { useFeatures } from '../context/FeaturesContext';
import { useI18n } from '../context/I18nContext';
import { useUserDraft } from '../hooks/useUserDraft';
import { trackEvent } from '../services/analytics';

const PRESETS: Array<{ mode: FocusMode; labelKey: TranslationKey; minutes: number }> = [
  { mode: 'focus', labelKey: 'focus.modeFocus', minutes: 25 },
  { mode: 'short_break', labelKey: 'focus.modeShortBreak', minutes: 5 },
  { mode: 'long_break', labelKey: 'focus.modeLongBreak', minutes: 15 },
  { mode: 'custom', labelKey: 'focus.modeCustom', minutes: 45 },
];

interface FocusTimerDraft {
  mode: FocusMode;
  totalSec: number;
  pausedRemainingSec: number;
  deadlineMs: number | null;
  startedAtIso: string | null;
  running: boolean;
  linkedHabitId: string;
  customMinutes: number;
}

const DEFAULT_FOCUS_DRAFT: FocusTimerDraft = {
  mode: 'focus',
  totalSec: 25 * 60,
  pausedRemainingSec: 25 * 60,
  deadlineMs: null,
  startedAtIso: null,
  running: false,
  linkedHabitId: '',
  customMinutes: 45,
};

export const FocusView: React.FC = () => {
  const { user, habits } = useApp();
  const { t, tx, formatDate, formatNumber } = useI18n();
  const { triggerCelebration } = useCelebration();
  const { focusSessions, recordFocusSession } = useFeatures();

  const [timer, setTimer] = useUserDraft<FocusTimerDraft>(
    user?.uid,
    'focus_timer',
    DEFAULT_FOCUS_DRAFT,
    'draft'
  );

  const [remainingSec, setRemainingSec] = useState<number>(() => {
    if (timer.running && timer.deadlineMs) {
      return Math.max(0, Math.ceil((timer.deadlineMs - Date.now()) / 1000));
    }
    return timer.pausedRemainingSec;
  });

  // Sync ticking display & automatic completion across refreshes
  useEffect(() => {
    if (!timer.running || !timer.deadlineMs) {
      setRemainingSec(timer.pausedRemainingSec);
      return;
    }

    const tick = () => {
      const left = Math.max(0, Math.ceil((timer.deadlineMs! - Date.now()) / 1000));
      setRemainingSec(left);
      if (left === 0) {
        const startedAt = timer.startedAtIso ?? new Date(Date.now() - timer.totalSec * 1000).toISOString();
        setTimer((prev) => ({
          ...prev,
          running: false,
          deadlineMs: null,
          startedAtIso: null,
          pausedRemainingSec: 0,
        }));
        void recordFocusSession({
          habitId: timer.linkedHabitId || null,
          mode: timer.mode,
          durationSec: timer.totalSec,
          startedAt,
          endedAt: new Date().toISOString(),
          status: 'completed',
        });
        if (timer.mode === 'focus' || timer.mode === 'custom') {
          triggerCelebration({
            trigger: 'focus_completed',
            level: 'standard',
            subtitle: `${Math.round(timer.totalSec / 60)} min focused`,
            dedupeKey: `focus_${startedAt}`,
          });
        }
      }
    };

    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [
    recordFocusSession,
    setTimer,
    timer.deadlineMs,
    timer.linkedHabitId,
    timer.mode,
    timer.pausedRemainingSec,
    timer.running,
    timer.startedAtIso,
    timer.totalSec,
    triggerCelebration,
  ]);

  const selectPreset = (m: FocusMode, mins: number) => {
    const secs = Math.max(60, Math.min(180 * 60, mins * 60));
    setRemainingSec(secs);
    setTimer((prev) => ({
      ...prev,
      mode: m,
      totalSec: secs,
      pausedRemainingSec: secs,
      deadlineMs: null,
      startedAtIso: null,
      running: false,
    }));
  };

  const toggleRun = () => {
    if (timer.running) {
      const left = timer.deadlineMs
        ? Math.max(0, Math.ceil((timer.deadlineMs - Date.now()) / 1000))
        : remainingSec;
      setRemainingSec(left);
      setTimer((prev) => ({
        ...prev,
        running: false,
        deadlineMs: null,
        pausedRemainingSec: left,
      }));
    } else {
      const activeRem = remainingSec > 0 ? remainingSec : timer.totalSec;
      const startedAtIso = timer.startedAtIso ?? new Date().toISOString();
      if (!timer.startedAtIso) {
        void trackEvent('focus_session_started', { mode: timer.mode });
      }
      setRemainingSec(activeRem);
      setTimer((prev) => ({
        ...prev,
        running: true,
        pausedRemainingSec: activeRem,
        startedAtIso,
        deadlineMs: Date.now() + activeRem * 1000,
      }));
    }
  };

  const resetTimer = () => {
    setRemainingSec(timer.totalSec);
    setTimer((prev) => ({
      ...prev,
      running: false,
      deadlineMs: null,
      startedAtIso: null,
      pausedRemainingSec: prev.totalSec,
    }));
  };

  const stopAndLog = () => {
    const elapsed = Math.max(0, timer.totalSec - remainingSec);
    if (elapsed >= 10 && timer.startedAtIso) {
      void recordFocusSession({
        habitId: timer.linkedHabitId || null,
        mode: timer.mode,
        durationSec: elapsed,
        startedAt: timer.startedAtIso,
        endedAt: new Date().toISOString(),
        status: 'cancelled',
      });
    }
    setRemainingSec(timer.totalSec);
    setTimer((prev) => ({
      ...prev,
      running: false,
      deadlineMs: null,
      startedAtIso: null,
      pausedRemainingSec: prev.totalSec,
    }));
  };

  const totalFocusMins = useMemo(() => calculateTotalFocusMinutes(focusSessions), [focusSessions]);
  const progress = timer.totalSec > 0 ? 1 - remainingSec / timer.totalSec : 0;
  const radius = 84;
  const circ = 2 * Math.PI * radius;
  const mins = Math.floor(remainingSec / 60);
  const secs = remainingSec % 60;

  return (
    <div className="space-y-5">
      <div className="flex items-end justify-between">
        <div>
          <h2 className="font-editorial text-[24px] font-semibold leading-tight">{tx('focusUI.title')}</h2>
          <p className="text-[12px] text-[var(--ef-ink-secondary)] mt-0.5">
            {tx('focusUI.subtitle')}
          </p>
        </div>
        <span className="text-[12px] tabular-nums text-[var(--ef-coral)]">
          {tx('focusUI.totalMins', { min: formatNumber(totalFocusMins) })}
        </span>
      </div>

      {/* Mode selector */}
      <div className="grid grid-cols-4 gap-1.5">
        {PRESETS.map((p) => (
          <button
            key={p.mode}
            type="button"
            disabled={timer.running}
            onClick={() => selectPreset(p.mode, p.mode === 'custom' ? timer.customMinutes : p.minutes)}
            className={`tap-press min-h-[38px] rounded-full text-[12px] border disabled:opacity-50 ${
              timer.mode === p.mode
                ? 'bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] border-transparent font-medium'
                : 'border-[var(--ef-border)] text-[var(--ef-ink-secondary)]'
            }`}
          >
            {t(p.labelKey)}
          </button>
        ))}
      </div>

      {timer.mode === 'custom' && !timer.running && (
        <div className="flex items-center justify-center gap-3 text-[13px]">
          <span className="text-[var(--ef-ink-secondary)]">{tx('focusUI.durationMin')}</span>
          <input
            type="number"
            min={1}
            max={180}
            value={timer.customMinutes}
            onChange={(e) => {
              const v = Math.max(1, Math.min(180, Number(e.target.value) || 1));
              setRemainingSec(v * 60);
              setTimer((prev) => ({
                ...prev,
                customMinutes: v,
                totalSec: v * 60,
                pausedRemainingSec: v * 60,
              }));
            }}
            className="w-20 min-h-[38px] rounded-xl border border-[var(--ef-border)] bg-[var(--ef-surface)] px-2 text-center tabular-nums"
          />
        </div>
      )}

      {/* Circular Timer */}
      <div className="rounded-[28px] border border-[var(--ef-border)] bg-[var(--ef-surface)] py-8 px-4 flex flex-col items-center gap-5">
        <div className="relative w-52 h-52 flex items-center justify-center">
          <svg className="w-full h-full -rotate-90" viewBox="0 0 200 200">
            <circle
              cx="100"
              cy="100"
              r={radius}
              fill="none"
              stroke="var(--ef-elevated)"
              strokeWidth="6"
            />
            <circle
              cx="100"
              cy="100"
              r={radius}
              fill="none"
              stroke="var(--ef-coral)"
              strokeWidth="6"
              strokeLinecap="round"
              strokeDasharray={circ}
              strokeDashoffset={circ * (1 - progress)}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="font-editorial text-[48px] tabular-nums leading-none">
              {String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
            </span>
            <span className="text-[11px] uppercase tracking-wider text-[var(--ef-ink-muted)] mt-2">
              {timer.running ? tx('focusUI.inSession') : remainingSec === 0 ? tx('views.complete') : timer.mode.replace('_', ' ')}
            </span>
          </div>
        </div>

        {habits.filter((h) => h.status !== 'archived').length > 0 && (
          <select
            value={timer.linkedHabitId}
            disabled={timer.running}
            onChange={(e) => setTimer((prev) => ({ ...prev, linkedHabitId: e.target.value }))}
            className="w-full max-w-[260px] min-h-[40px] rounded-xl border border-[var(--ef-border)] bg-[var(--ef-canvas)] px-3 text-[12px] text-[var(--ef-ink-secondary)]"
          >
            <option value="">{tx('focusUI.noLinkedHabit')}</option>
            {habits.filter((h) => h.status !== 'archived').map((h) => (
              <option key={h.id} value={h.id}>{tx('focusUI.focusOnHabit', { name: h.name })}</option>
            ))}
          </select>
        )}

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={resetTimer}
            aria-label={tx('focusUI.resetAria')}
            className="tap-press w-12 h-12 rounded-full border border-[var(--ef-border)] flex items-center justify-center text-[var(--ef-ink-secondary)]"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={toggleRun}
            className="tap-press min-w-[140px] min-h-[50px] rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-[14px] font-semibold flex items-center justify-center gap-2"
          >
            {timer.running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            {timer.running ? tx('views.pause') : tx('views.start')}
          </button>
          {remainingSec < timer.totalSec && (
            <button
              type="button"
              onClick={stopAndLog}
              aria-label={tx('focusUI.stopSaveAria')}
              className="tap-press w-12 h-12 rounded-full border border-[var(--ef-border)] flex items-center justify-center text-[var(--ef-coral)]"
            >
              <Square className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Session history */}
      {focusSessions.length > 0 && (
        <div className="space-y-2">
          <p className="text-[11px] uppercase tracking-wider text-[var(--ef-ink-muted)]">{tx('focusUI.recentSessions')}</p>
          <div className="rounded-[20px] border border-[var(--ef-border)] bg-[var(--ef-surface)] divide-y divide-[var(--ef-border)]/50">
            {focusSessions.slice(0, 6).map((s) => (
              <div key={s.id} className="px-4 py-3 flex items-center justify-between text-[13px]">
                <div className="min-w-0">
                  <p className="capitalize truncate">
                    {s.mode.replace('_', ' ')}
                    {s.habitId ? ` · ${habits.find((h) => h.id === s.habitId)?.name ?? ''}` : ''}
                  </p>
                  <p className="text-[11px] text-[var(--ef-ink-muted)]">{formatDate(s.startedAt)}</p>
                </div>
                <span className="tabular-nums text-[12px] text-[var(--ef-coral)] shrink-0 ms-2">
                  {formatNumber(Math.round(s.durationSec / 60))}m · {s.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
