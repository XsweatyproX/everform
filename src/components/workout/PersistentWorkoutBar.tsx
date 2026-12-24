import React, { useEffect, useState } from 'react';
import { Maximize2, Pause, Play } from 'lucide-react';
import {
  calculateRestRemainingSec,
  calculateSessionCompletedSets,
  calculateSessionElapsedSec,
  calculateSessionTotalSets,
  formatDurationCompact,
} from '../../core';
import { useI18n } from '../../context/I18nContext';
import { useWorkouts } from '../../context/WorkoutContext';
import { OnyxIcon } from '../ui/Icon';

/**
 * Persistent minimized workout pill docked cleanly above the floating bottom nav
 * whenever a session is running and the full overlay is minimized.
 */
export const PersistentWorkoutBar: React.FC = () => {
  const { tx, formatNumber } = useI18n();
  const {
    activeSession,
    workoutOverlayOpen,
    restTimer,
    expandWorkoutOverlay,
    pauseActiveWorkout,
    resumeActiveWorkout,
  } = useWorkouts();

  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!activeSession || workoutOverlayOpen) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [activeSession, workoutOverlayOpen]);

  if (!activeSession || workoutOverlayOpen) return null;

  const isPaused = activeSession.pausedAtMs !== null;
  const elapsedSec = calculateSessionElapsedSec(activeSession, nowMs);
  const doneSets = calculateSessionCompletedSets(activeSession);
  const totalSets = calculateSessionTotalSets(activeSession);
  const restSec = calculateRestRemainingSec(restTimer, nowMs);

  return (
    <div className="hm-hide-on-kb px-safe fixed left-4 right-4 z-40 bottom-[calc(5.2rem+env(safe-area-inset-bottom))] lg:bottom-6 lg:start-auto lg:end-6 lg:w-96 pointer-events-none">
      <div className="pointer-events-auto max-w-md mx-auto rounded-full border border-[var(--ef-border-strong)] bg-[var(--ef-elevated)]/95 backdrop-blur-lg px-3.5 py-2 shadow-2xl flex items-center justify-between gap-2.5">
        <button
          type="button"
          onClick={expandWorkoutOverlay}
          className="flex-1 min-w-0 min-h-[40px] text-start flex items-center gap-2.5"
        >
          <span
            className={`w-2.5 h-2.5 rounded-full shrink-0 ${
              isPaused ? 'bg-[var(--hm-amber)]' : 'bg-[var(--hm-green)] animate-pulse'
            }`}
            aria-hidden="true"
          />
          <div className="min-w-0">
            <p className="text-[13px] font-semibold truncate leading-tight">
              {activeSession.routineNameSnapshot}
            </p>
            <p className="text-[11px] text-[var(--ef-ink-secondary)] tabular-nums leading-tight">
              {formatDurationCompact(elapsedSec)} · {formatNumber(doneSets)}/{formatNumber(totalSets)} {tx('workoutUI.setsUnit')}
              {restSec > 0 ? ` · ${tx('workoutUI.restLabel')} ${formatDurationCompact(restSec)}` : ''}
            </p>
          </div>
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={isPaused ? resumeActiveWorkout : pauseActiveWorkout}
            aria-label={isPaused ? tx('workoutUI.resumeClockAria') : tx('workoutUI.pauseClockAria')}
            className="tap-press w-10 h-10 rounded-full border border-[var(--ef-border)] bg-[var(--ef-surface)] flex items-center justify-center"
          >
            <OnyxIcon icon={isPaused ? Play : Pause} size={14} />
          </button>
          <button
            type="button"
            onClick={expandWorkoutOverlay}
            aria-label={tx('workoutUI.openActiveAria')}
            className="tap-press h-10 px-3.5 rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-[12px] font-semibold inline-flex items-center gap-1"
          >
            <OnyxIcon icon={Maximize2} size={12} />
            <span>{tx('workoutUI.resumeBtn')}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
