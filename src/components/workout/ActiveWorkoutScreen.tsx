import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Award,
  Check,
  ChevronDown,
  Dumbbell,
  Info,
  Link2,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  SkipForward,
  StickyNote,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  calculateRestRemainingSec,
  calculateSessionCompletedSets,
  calculateSessionElapsedSec,
  calculateSessionTotalSets,
  calculateSessionVolumeKg,
  convertWeightFromKg,
  convertWeightToKg,
  formatDurationCompact,
  formatVolume,
  formatWeight,
  getPreviousExerciseLogs,
  type ExerciseDefinition,
} from '../../core';
import { useApp } from '../../context/AppContext';
import { useI18n } from '../../context/I18nContext';
import { useWorkouts } from '../../context/WorkoutContext';
import { ConfirmDialog } from '../ConfirmDialog';
import { triggerHaptic } from '../../services/nativeBridge';
import { OnyxIcon } from '../ui/Icon';
import { ExerciseDetailSheet } from './ExerciseDetailSheet';
import { ExerciseLibrarySheet } from './ExerciseLibrarySheet';

export const ActiveWorkoutScreen: React.FC = () => {
  const { t, tx, language, formatNumber } = useI18n();
  const {
    weightUnit,
    sessions,
    exercisesById,
    activeSession,
    workoutOverlayOpen,
    restTimer,
    restSoundEnabled,
    setRestSoundEnabled,
    pauseActiveWorkout,
    resumeActiveWorkout,
    minimizeWorkoutOverlay,
    cancelActiveWorkout,
    addExerciseToActiveWorkout,
    removeExerciseFromActiveWorkout,
    replaceExerciseInActiveWorkout,
    reorderActiveExercises,
    updateActiveExerciseNotes,
    toggleSupersetWithNext,
    updateSupersetRounds,
    addSetToActiveExercise,
    removeSetFromActiveExercise,
    updateActiveSet,
    toggleActiveSetComplete,
    adjustRestTimer,
    pauseRestTimer,
    resumeRestTimer,
    skipRestTimer,
    restartRestTimer,
    finishActiveWorkout,
  } = useWorkouts();

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [selectedExIdx, setSelectedExIdx] = useState(0);
  const [notesOpenId, setNotesOpenId] = useState<string | null>(null);
  const [libraryMode, setLibraryMode] = useState<'add' | { replaceId: string } | null>(null);
  const [inspectEx, setInspectEx] = useState<ExerciseDefinition | null>(null);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [finishing, setFinishing] = useState(false);

  useEffect(() => {
    if (!activeSession || !workoutOverlayOpen) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [activeSession, workoutOverlayOpen]);

  useEffect(() => {
    if (!activeSession) return;
    if (selectedExIdx >= activeSession.exercises.length) {
      setSelectedExIdx(Math.max(0, activeSession.exercises.length - 1));
    }
  }, [activeSession, selectedExIdx]);

  if (!activeSession || !workoutOverlayOpen) return null;

  const isPaused = activeSession.pausedAtMs !== null;
  const elapsedSec = calculateSessionElapsedSec(activeSession, nowMs);
  const doneSets = calculateSessionCompletedSets(activeSession);
  const totalSets = calculateSessionTotalSets(activeSession);
  const liveVolumeKg = calculateSessionVolumeKg(activeSession);
  const restRemainingSec = calculateRestRemainingSec(restTimer, nowMs);
  const currentEx = activeSession.exercises[selectedExIdx] ?? null;

  const handleFinish = async () => {
    setFinishing(true);
    try {
      await finishActiveWorkout();
    } finally {
      setFinishing(false);
    }
  };

  return (
    <>
      <div
        className="fixed inset-0 z-50 bg-[var(--ef-canvas)] text-[var(--ef-ink)] flex flex-col"
        role="dialog"
        aria-modal="true"
        aria-label={tx('workoutUI.activeSessionAria')}
      >
        {/* Top Control Bar */}
        <header className="px-4 pt-safe px-safe pb-3 border-b border-[var(--ef-border)] bg-[var(--ef-canvas)] shrink-0">
          <div className="max-w-2xl mx-auto flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={minimizeWorkoutOverlay}
                aria-label={t('workout.minimize')}
                className="tap-press min-w-[40px] min-h-[40px] rounded-full border border-[var(--ef-border)] bg-[var(--ef-surface)] flex items-center justify-center shrink-0"
              >
                <OnyxIcon icon={ChevronDown} size={18} />
              </button>
              <div className="min-w-0">
                <h1 className="text-[15px] font-semibold truncate">{activeSession.routineNameSnapshot}</h1>
                <div className="flex items-center gap-2 text-[12px] text-[var(--ef-ink-secondary)] tabular-nums">
                  <span className={isPaused ? 'text-[var(--hm-amber)] font-medium' : 'text-[var(--hm-green)] font-medium'}>
                    {isPaused ? tx('workoutUI.pausedState') : formatDurationCompact(elapsedSec)}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {formatNumber(doneSets)}/{formatNumber(totalSets)} {tx('workoutUI.setsUnit')}
                  </span>
                  {liveVolumeKg > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{formatVolume(liveVolumeKg, weightUnit, language)}</span>
                    </>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={isPaused ? resumeActiveWorkout : pauseActiveWorkout}
                aria-label={isPaused ? tx('workoutUI.resumeClockAria') : tx('workoutUI.pauseClockAria')}
                className="tap-press min-w-[38px] min-h-[38px] rounded-full border border-[var(--ef-border)] bg-[var(--ef-surface)] flex items-center justify-center"
              >
                <OnyxIcon icon={isPaused ? Play : Pause} size={15} />
              </button>
              <button
                type="button"
                onClick={() => setDiscardOpen(true)}
                aria-label={t('workout.cancelWorkout')}
                className="tap-press min-w-[38px] min-h-[38px] rounded-full border border-[var(--ef-border)] bg-[var(--ef-surface)] text-[var(--hm-red)] flex items-center justify-center"
              >
                <OnyxIcon icon={Trash2} size={15} />
              </button>
              <button
                type="button"
                disabled={finishing}
                onClick={handleFinish}
                className="tap-press min-h-[38px] px-4 rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-[12px] font-semibold"
              >
                {finishing ? tx('workoutUI.savingBtn') : tx('workoutUI.finishBtn')}
              </button>
            </div>
          </div>

          {/* Compact Horizontal Step / Exercise Navigator */}
          {activeSession.exercises.length > 0 && (
            <div className="max-w-2xl mx-auto mt-3 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {activeSession.exercises.map((ex, idx) => {
                const exDone = ex.sets.length > 0 && ex.sets.every((s) => s.completed);
                const isCurrent = idx === selectedExIdx;
                return (
                  <button
                    key={ex.id}
                    type="button"
                    onClick={() => setSelectedExIdx(idx)}
                    className={`tap-press min-h-[34px] px-3 rounded-full text-[12px] font-medium whitespace-nowrap inline-flex items-center gap-1.5 shrink-0 border transition-colors ${
                      isCurrent
                        ? 'bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] border-transparent font-semibold'
                        : exDone
                          ? 'bg-[var(--hm-green)]/15 border-[var(--hm-green)]/40 text-[var(--hm-green)]'
                          : 'bg-[var(--ef-surface)] border-[var(--ef-border)] text-[var(--ef-ink-secondary)]'
                    }`}
                  >
                    <span className="tabular-nums text-[11px] opacity-75">{formatNumber(idx + 1)}.</span>
                    <span className="max-w-[130px] truncate">{ex.exerciseNameSnapshot}</span>
                    {ex.supersetGroupId && <OnyxIcon icon={Link2} size={11} />}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setLibraryMode('add')}
                className="tap-press min-h-[34px] px-3 rounded-full border border-dashed border-[var(--ef-border-strong)] text-[12px] text-[var(--ef-ink-secondary)] inline-flex items-center gap-1 shrink-0"
              >
                <OnyxIcon icon={Plus} size={13} />
                <span>{tx('workoutUI.addBtn')}</span>
              </button>
            </div>
          )}
        </header>

        {/* Main Workspace */}
        <main className="hm-scroll flex-1 overflow-y-auto px-4 px-safe py-4 pb-[calc(8.5rem+env(safe-area-inset-bottom))]">
          <div className="max-w-2xl mx-auto space-y-4">
            {!currentEx ? (
              <div className="rounded-[22px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-7 text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-elevated)] mx-auto flex items-center justify-center">
                  <OnyxIcon icon={Dumbbell} size={22} />
                </div>
                <p className="text-[16px] font-semibold">{tx('workoutUI.openWorkoutReady')}</p>
                <p className="text-[13px] text-[var(--ef-ink-secondary)] max-w-xs mx-auto">
                  {tx('workoutUI.openWorkoutReadySub')}
                </p>
                <button
                  type="button"
                  onClick={() => setLibraryMode('add')}
                  className="tap-press min-h-[44px] px-5 rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-[13px] font-semibold inline-flex items-center gap-2"
                >
                  <OnyxIcon icon={Plus} size={16} />
                  <span>{t('workout.addExercise')}</span>
                </button>
              </div>
            ) : (
              <ExerciseBlock
                ex={currentEx}
                exIndex={selectedExIdx}
                totalExercises={activeSession.exercises.length}
                weightUnit={weightUnit}
                prevLogs={getPreviousExerciseLogs(currentEx.exerciseId, sessions)}
                notesOpen={notesOpenId === currentEx.id}
                onToggleNotes={() =>
                  setNotesOpenId((curr) => (curr === currentEx.id ? null : currentEx.id))
                }
                onInspect={() => {
                  const def = exercisesById.get(currentEx.exerciseId);
                  if (def) setInspectEx(def);
                }}
                onReplace={() => setLibraryMode({ replaceId: currentEx.id })}
                onRemove={() => removeExerciseFromActiveWorkout(currentEx.id)}
                onMoveUp={() => {
                  if (selectedExIdx > 0) {
                    reorderActiveExercises(selectedExIdx, selectedExIdx - 1);
                    setSelectedExIdx(selectedExIdx - 1);
                  }
                }}
                onMoveDown={() => {
                  if (selectedExIdx < activeSession.exercises.length - 1) {
                    reorderActiveExercises(selectedExIdx, selectedExIdx + 1);
                    setSelectedExIdx(selectedExIdx + 1);
                  }
                }}
                onToggleSuperset={() => toggleSupersetWithNext(currentEx.id, 3)}
                onUpdateRounds={(r) =>
                  currentEx.supersetGroupId && updateSupersetRounds(currentEx.supersetGroupId, r)
                }
                onUpdateNotes={(txt) => updateActiveExerciseNotes(currentEx.id, txt)}
                onAddSet={(warmup) => addSetToActiveExercise(currentEx.id, warmup)}
                onRemoveSet={(sid) => removeSetFromActiveExercise(currentEx.id, sid)}
                onUpdateSet={(sid, patch) => updateActiveSet(currentEx.id, sid, patch)}
                onToggleSetComplete={(sid, el) => {
                  triggerHaptic('light');
                  toggleActiveSetComplete(currentEx.id, sid, el);
                }}
              />
            )}
          </div>
        </main>

        {/* Bottom Docked Rest Timer */}
        {restTimer && (
          <div className="hm-hide-on-kb fixed bottom-[calc(0.85rem+env(safe-area-inset-bottom))] left-4 right-4 z-50 max-w-xl mx-auto rounded-[24px] border border-[var(--ef-border-strong)] bg-[var(--ef-elevated)]/95 backdrop-blur-lg p-3.5 shadow-2xl space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] uppercase tracking-[0.12em] text-[var(--ef-ink-muted)] font-semibold">
                  {tx('workoutUI.restTimerBanner', { name: restTimer.exerciseName })}
                </p>
                <p className="text-[22px] font-semibold tabular-nums leading-tight">
                  {formatDurationCompact(restRemainingSec)}
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => adjustRestTimer(-15)}
                  className="tap-press min-h-[40px] px-2.5 rounded-full border border-[var(--ef-border)] bg-[var(--ef-surface)] text-[12px] font-medium tabular-nums"
                >
                  -15{tx('workoutUI.secPlaceholder')}
                </button>
                <button
                  type="button"
                  onClick={() => adjustRestTimer(15)}
                  className="tap-press min-h-[40px] px-2.5 rounded-full border border-[var(--ef-border)] bg-[var(--ef-surface)] text-[12px] font-medium tabular-nums"
                >
                  +15{tx('workoutUI.secPlaceholder')}
                </button>
                <button
                  type="button"
                  onClick={restTimer.pausedRemainingSec !== null ? resumeRestTimer : pauseRestTimer}
                  aria-label={restTimer.pausedRemainingSec !== null ? tx('workoutUI.resumeRestAria') : tx('workoutUI.pauseRestAria')}
                  className="tap-press min-w-[40px] min-h-[40px] rounded-full border border-[var(--ef-border)] bg-[var(--ef-surface)] flex items-center justify-center"
                >
                  <OnyxIcon icon={restTimer.pausedRemainingSec !== null ? Play : Pause} size={14} />
                </button>
                <button
                  type="button"
                  onClick={restartRestTimer}
                  aria-label={tx('workoutUI.restartRestAria')}
                  className="tap-press min-w-[40px] min-h-[40px] rounded-full border border-[var(--ef-border)] bg-[var(--ef-surface)] flex items-center justify-center"
                >
                  <OnyxIcon icon={RotateCcw} size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => setRestSoundEnabled(!restSoundEnabled)}
                  aria-label={restSoundEnabled ? tx('workoutUI.muteRestAria') : tx('workoutUI.enableRestAria')}
                  className="tap-press min-w-[40px] min-h-[40px] rounded-full border border-[var(--ef-border)] bg-[var(--ef-surface)] flex items-center justify-center"
                >
                  <OnyxIcon icon={restSoundEnabled ? Volume2 : VolumeX} size={14} />
                </button>
                <button
                  type="button"
                  onClick={skipRestTimer}
                  className="tap-press min-h-[40px] px-3 rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-[12px] font-semibold inline-flex items-center gap-1"
                >
                  <OnyxIcon icon={SkipForward} size={13} />
                  <span>{tx('workoutUI.skipBtn')}</span>
                </button>
              </div>
            </div>
            <div className="h-1.5 rounded-full bg-[var(--ef-canvas)] overflow-hidden">
              <div
                className="h-full rounded-full bg-[var(--ef-ink)] transition-all duration-300"
                style={{
                  width: `${Math.max(4, Math.min(100, (restRemainingSec / Math.max(1, restTimer.totalSec)) * 100))}%`,
                }}
              />
            </div>
          </div>
        )}
      </div>

      <ExerciseLibrarySheet
        open={libraryMode !== null}
        onClose={() => setLibraryMode(null)}
        selectActionLabel={libraryMode === 'add' ? tx('workoutUI.addBtn') : tx('workoutUI.replaceBtn')}
        onSelectExercise={(exDef) => {
          if (libraryMode === 'add') {
            addExerciseToActiveWorkout(exDef);
            setSelectedExIdx(activeSession.exercises.length);
          } else if (libraryMode && typeof libraryMode === 'object') {
            replaceExerciseInActiveWorkout(libraryMode.replaceId, exDef);
          }
          setLibraryMode(null);
        }}
      />

      <ExerciseDetailSheet exercise={inspectEx} onClose={() => setInspectEx(null)} />

      <ConfirmDialog
        open={discardOpen}
        title={tx('workoutUI.discardModalTitle')}
        description={tx('workoutUI.discardModalBody')}
        confirmLabel={tx('workoutUI.discardSessionBtn')}
        destructive
        onCancel={() => setDiscardOpen(false)}
        onConfirm={() => {
          setDiscardOpen(false);
          cancelActiveWorkout();
        }}
      />
    </>
  );
};

interface ExerciseBlockProps {
  ex: ReturnType<typeof useWorkouts>['activeSession'] extends infer S
    ? S extends { exercises: Array<infer E> }
      ? E
      : never
    : never;
  exIndex: number;
  totalExercises: number;
  weightUnit: 'kg' | 'lbs';
  prevLogs: ReturnType<typeof getPreviousExerciseLogs>;
  notesOpen: boolean;
  onToggleNotes: () => void;
  onInspect: () => void;
  onReplace: () => void;
  onRemove: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onToggleSuperset: () => void;
  onUpdateRounds: (rounds: number) => void;
  onUpdateNotes: (notes: string) => void;
  onAddSet: (warmup?: boolean) => void;
  onRemoveSet: (setId: string) => void;
  onUpdateSet: (setId: string, patch: { reps?: number | null; weightKg?: number | null; durationSec?: number | null; distanceKm?: number | null; isWarmup?: boolean }) => void;
  onToggleSetComplete: (setId: string, el: HTMLElement | null) => void;
}

const ExerciseBlock: React.FC<ExerciseBlockProps> = ({
  ex,
  exIndex,
  totalExercises,
  weightUnit,
  prevLogs,
  notesOpen,
  onToggleNotes,
  onInspect,
  onReplace,
  onRemove,
  onMoveUp,
  onMoveDown,
  onToggleSuperset,
  onUpdateRounds,
  onUpdateNotes,
  onAddSet,
  onRemoveSet,
  onUpdateSet,
  onToggleSetComplete,
}) => {
  const { language, tx, formatNumber } = useI18n();
  const showWeight = ex.trackingTypeSnapshot === 'weight_reps';
  const showReps =
    ex.trackingTypeSnapshot === 'weight_reps' ||
    ex.trackingTypeSnapshot === 'bodyweight_reps' ||
    ex.trackingTypeSnapshot === 'reps' ||
    ex.trackingTypeSnapshot === 'intervals';
  const showDuration =
    ex.trackingTypeSnapshot === 'duration' || ex.trackingTypeSnapshot === 'intervals';
  const showDistance = ex.trackingTypeSnapshot === 'distance';

  return (
    <div className="rounded-[24px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-4 space-y-3.5">
      {/* Exercise Title + Toolbar */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-[18px] font-semibold tracking-tight">{ex.exerciseNameSnapshot}</h2>
            <button
              type="button"
              onClick={onInspect}
              aria-label={tx('workoutUI.viewCuesAria', { name: ex.exerciseNameSnapshot })}
              className="tap-press w-6 h-6 rounded-full border border-[var(--ef-border)] bg-[var(--ef-elevated)] inline-flex items-center justify-center text-[var(--ef-ink-secondary)]"
            >
              <OnyxIcon icon={Info} size={13} />
            </button>
          </div>
          {ex.supersetGroupId && (
            <div className="flex items-center gap-2 text-[11px] text-[var(--hm-blue)]">
              <span className="inline-flex items-center gap-1 font-semibold">
                <OnyxIcon icon={Link2} size={12} /> {tx('workoutUI.supersetActive')}
              </span>
              <label className="inline-flex items-center gap-1">
                <span>{tx('workoutUI.roundsLabel')}</span>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={ex.supersetRounds}
                  onChange={(e) => onUpdateRounds(Number(e.target.value) || 1)}
                  className="w-10 rounded bg-[var(--ef-canvas)] border border-[var(--ef-border)] px-1.5 py-0.5 text-center tabular-nums text-[var(--ef-ink)]"
                />
              </label>
            </div>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            disabled={exIndex === 0}
            onClick={onMoveUp}
            aria-label={tx('workoutUI.moveExUpAria')}
            className="tap-press p-2 rounded-full border border-[var(--ef-border)] bg-[var(--ef-canvas)] text-[var(--ef-ink-secondary)] disabled:opacity-30"
          >
            <OnyxIcon icon={ArrowUp} size={13} />
          </button>
          <button
            type="button"
            disabled={exIndex >= totalExercises - 1}
            onClick={onMoveDown}
            aria-label={tx('workoutUI.moveExDownAria')}
            className="tap-press p-2 rounded-full border border-[var(--ef-border)] bg-[var(--ef-canvas)] text-[var(--ef-ink-secondary)] disabled:opacity-30"
          >
            <OnyxIcon icon={ArrowDown} size={13} />
          </button>
          <button
            type="button"
            onClick={onToggleNotes}
            aria-label={tx('workoutUI.toggleNotesAria')}
            className={`tap-press p-2 rounded-full border bg-[var(--ef-canvas)] ${
              notesOpen || ex.notes
                ? 'border-[var(--ef-ink)] text-[var(--ef-ink)]'
                : 'border-[var(--ef-border)] text-[var(--ef-ink-secondary)]'
            }`}
          >
            <OnyxIcon icon={StickyNote} size={13} />
          </button>
          <button
            type="button"
            onClick={onReplace}
            aria-label={tx('workoutUI.replaceExAria')}
            className="tap-press p-2 rounded-full border border-[var(--ef-border)] bg-[var(--ef-canvas)] text-[var(--ef-ink-secondary)]"
          >
            <OnyxIcon icon={RefreshCw} size={13} />
          </button>
          <button
            type="button"
            onClick={onRemove}
            aria-label={tx('workoutUI.removeExButtonAria')}
            className="tap-press p-2 rounded-full border border-[var(--ef-border)] bg-[var(--ef-canvas)] text-[var(--hm-red)]"
          >
            <OnyxIcon icon={Trash2} size={13} />
          </button>
        </div>
      </div>

      {notesOpen && (
        <textarea
          rows={2}
          maxLength={300}
          value={ex.notes}
          onChange={(e) => onUpdateNotes(e.target.value)}
          placeholder={tx('workoutUI.notesPlaceholder')}
          className="w-full rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-canvas)] p-3 text-[12px]"
        />
      )}

      {/* Sets Table */}
      <div className="space-y-2">
        <div className="grid grid-cols-[42px_minmax(60px,1fr)_repeat(2,minmax(64px,1fr))_46px] gap-2 px-2 text-[10px] uppercase tracking-[0.12em] text-[var(--ef-ink-muted)] font-semibold">
          <span>{tx('workoutUI.colSet')}</span>
          <span>{tx('workoutUI.colPrev')}</span>
          {showWeight && <span className="text-center">{weightUnit}</span>}
          {showDuration && <span className="text-center">{tx('workoutUI.colSec')}</span>}
          {showDistance && <span className="text-center">{tx('workoutUI.colKm')}</span>}
          {showReps && <span className="text-center">{tx('workoutUI.colReps')}</span>}
          {!showWeight && !showDuration && !showDistance && <span />}
          <span className="text-end">{tx('workoutUI.colLog')}</span>
        </div>

        {ex.sets.map((st, sIdx) => {
          const prev = prevLogs[sIdx];
          const prevText = prev
            ? ex.trackingTypeSnapshot === 'weight_reps'
              ? `${formatWeight(prev.weightKg, weightUnit, language).replace(` ${weightUnit}`, '')}×${formatNumber(prev.reps ?? 0)}`
              : ex.trackingTypeSnapshot === 'duration'
                ? `${formatNumber(prev.durationSec ?? 0)}${tx('workoutUI.secPlaceholder')}`
                : ex.trackingTypeSnapshot === 'distance'
                  ? `${formatNumber(prev.distanceKm ?? 0)}${tx('workoutUI.kmPlaceholder')}`
                  : `${formatNumber(prev.reps ?? 0)}`
            : '—';

          return (
            <div
              key={st.id}
              className={`grid grid-cols-[42px_minmax(60px,1fr)_repeat(2,minmax(64px,1fr))_46px] gap-2 items-center rounded-2xl border px-2.5 py-2 transition-colors tabular-nums ${
                st.completed
                  ? 'border-[var(--hm-green)]/45 bg-[var(--hm-green)]/10'
                  : 'border-[var(--ef-border)] bg-[var(--ef-canvas)]'
              }`}
            >
              <button
                type="button"
                onClick={() => onUpdateSet(st.id, { isWarmup: !st.isWarmup })}
                title={tx('workoutUI.warmupTooltip')}
                className={`text-start text-[12px] font-semibold ${
                  st.isWarmup ? 'text-[var(--hm-amber)]' : 'text-[var(--ef-ink-secondary)]'
                }`}
              >
                {st.isWarmup ? tx('workoutUI.warmupShort') : formatNumber(st.setNumber)}
              </button>

              <span className="text-[11px] text-[var(--ef-ink-muted)] truncate">{prevText}</span>

              {showWeight && (
                <input
                  type="number"
                  step="0.5"
                  min={0}
                  aria-label={tx('workoutUI.setWeightUnitAria', {
                    n: formatNumber(st.setNumber),
                    unit: weightUnit,
                  })}
                  value={st.weightKg !== null ? convertWeightFromKg(st.weightKg, weightUnit) : ''}
                  onChange={(e) => {
                    const val = e.target.value;
                    onUpdateSet(st.id, {
                      weightKg: val === '' ? null : convertWeightToKg(Math.max(0, Number(val)), weightUnit),
                    });
                  }}
                  placeholder="0"
                  className="w-full min-h-[36px] rounded-xl border border-[var(--ef-border)] bg-[var(--ef-surface)] px-2 text-center text-[13px] font-medium"
                />
              )}

              {showDuration && (
                <input
                  type="number"
                  min={0}
                  aria-label={tx('workoutUI.setDurSecAria', { n: formatNumber(st.setNumber) })}
                  value={st.durationSec ?? ''}
                  onChange={(e) =>
                    onUpdateSet(st.id, {
                      durationSec: e.target.value === '' ? null : Math.max(0, Number(e.target.value)),
                    })
                  }
                  placeholder={tx('workoutUI.secPlaceholder')}
                  className="w-full min-h-[36px] rounded-xl border border-[var(--ef-border)] bg-[var(--ef-surface)] px-2 text-center text-[13px] font-medium"
                />
              )}

              {showDistance && (
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  aria-label={tx('workoutUI.setDistKmAria', { n: formatNumber(st.setNumber) })}
                  value={st.distanceKm ?? ''}
                  onChange={(e) =>
                    onUpdateSet(st.id, {
                      distanceKm: e.target.value === '' ? null : Math.max(0, Number(e.target.value)),
                    })
                  }
                  placeholder={tx('workoutUI.kmPlaceholder')}
                  className="w-full min-h-[36px] rounded-xl border border-[var(--ef-border)] bg-[var(--ef-surface)] px-2 text-center text-[13px] font-medium"
                />
              )}

              {showReps && (
                <input
                  type="number"
                  min={0}
                  aria-label={tx('workoutUI.setRepsAria', { n: formatNumber(st.setNumber) })}
                  value={st.reps ?? ''}
                  onChange={(e) =>
                    onUpdateSet(st.id, {
                      reps: e.target.value === '' ? null : Math.max(0, Number(e.target.value)),
                    })
                  }
                  placeholder="0"
                  className="w-full min-h-[36px] rounded-xl border border-[var(--ef-border)] bg-[var(--ef-surface)] px-2 text-center text-[13px] font-medium"
                />
              )}

              {!showWeight && !showDuration && !showDistance && <div />}

              <div className="flex items-center justify-end gap-1">
                {ex.sets.length > 1 && !st.completed && (
                  <button
                    type="button"
                    onClick={() => onRemoveSet(st.id)}
                    aria-label={tx('workoutUI.removeSetAria', { n: formatNumber(st.setNumber) })}
                    className="text-[11px] text-[var(--ef-ink-muted)] hover:text-[var(--hm-red)] px-1"
                  >
                    ×
                  </button>
                )}
                <button
                  type="button"
                  onClick={(e) => onToggleSetComplete(st.id, e.currentTarget)}
                  aria-label={
                    st.completed
                      ? tx('workoutUI.markSetIncompleteAria', { n: formatNumber(st.setNumber) })
                      : tx('workoutUI.completeSetAria', { n: formatNumber(st.setNumber) })
                  }
                  className={`tap-press w-9 h-9 rounded-xl flex items-center justify-center transition-colors ${
                    st.completed
                      ? 'bg-[var(--hm-green)] text-black'
                      : 'border border-[var(--ef-border-strong)] bg-[var(--ef-surface)] text-[var(--ef-ink)]'
                  }`}
                >
                  <OnyxIcon icon={Check} size={15} active={st.completed} />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Exercise Footer Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onAddSet(false)}
            className="tap-press min-h-[36px] px-3.5 rounded-full border border-[var(--ef-border)] bg-[var(--ef-canvas)] text-[12px] font-medium inline-flex items-center gap-1"
          >
            <OnyxIcon icon={Plus} size={13} />
            <span>{tx('workoutUI.addSetBtn')}</span>
          </button>
          <button
            type="button"
            onClick={() => onAddSet(true)}
            className="tap-press min-h-[36px] px-3 rounded-full border border-[var(--ef-border)] bg-[var(--ef-canvas)] text-[12px] text-[var(--ef-ink-secondary)]"
          >
            {tx('workoutUI.plusWarmupBtn')}
          </button>
        </div>

        {exIndex < totalExercises - 1 && (
          <button
            type="button"
            onClick={onToggleSuperset}
            className={`tap-press min-h-[36px] px-3 rounded-full border text-[12px] inline-flex items-center gap-1 ${
              ex.supersetGroupId
                ? 'border-[var(--hm-blue)] text-[var(--hm-blue)] bg-[var(--hm-blue)]/10 font-medium'
                : 'border-[var(--ef-border)] bg-[var(--ef-canvas)] text-[var(--ef-ink-secondary)]'
            }`}
          >
            <OnyxIcon icon={Link2} size={13} />
            <span>{ex.supersetGroupId ? tx('workoutUI.unlinkSuperset') : tx('workoutUI.pairSuperset')}</span>
          </button>
        )}
      </div>
    </div>
  );
};

/**
 * Post-Workout Celebration Summary & Explicit Habit Link Consent Modal
 */
export const FinishedWorkoutModal: React.FC = () => {
  const { habits } = useApp();
  const { language, tx, formatNumber } = useI18n();
  const {
    weightUnit,
    lastFinishedSummary,
    dismissFinishedSummary,
    confirmHabitLinkForFinishedWorkout,
  } = useWorkouts();

  const activeHabits = useMemo(() => habits.filter((h) => h.status === 'active'), [habits]);
  const [selectedHabitId, setSelectedHabitId] = useState<string>('');
  const [rememberChoice, setRememberChoice] = useState(false);

  if (!lastFinishedSummary) return null;

  const { session, newRecords, offerHabitLink } = lastFinishedSummary;
  const vol = calculateSessionVolumeKg(session);
  const doneSets = calculateSessionCompletedSets(session);

  const metricLabel = (metric: string) => {
    switch (metric) {
      case 'weight':
        return tx('workoutUI.metricWeight');
      case 'reps':
        return tx('workoutUI.metricReps');
      case 'volume':
        return tx('workoutUI.metricVolume');
      case 'duration':
        return tx('workoutUI.metricDuration');
      case 'distance':
        return tx('workoutUI.metricDistance');
      default:
        return metric;
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={tx('workoutUI.completedSummaryAria')}
    >
      <div className="hm-sheet-in w-full max-w-md rounded-t-[28px] sm:rounded-[28px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-5 pb-safe space-y-4">
        <div className="space-y-1 text-center pt-1">
          <p className="text-[11px] uppercase tracking-[0.16em] text-[var(--hm-green)] font-semibold">
            {tx('workoutUI.workoutComplete')}
          </p>
          <h2 className="text-[22px] font-semibold tracking-tight">{session.routineNameSnapshot}</h2>
          <p className="text-[13px] text-[var(--ef-ink-secondary)]">
            {tx('workoutUI.greatWorkLogging')}
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-canvas)] py-3">
            <p className="text-[17px] font-semibold tabular-nums">
              {formatDurationCompact(session.elapsedActiveSec)}
            </p>
            <p className="text-[10px] uppercase tracking-wider text-[var(--ef-ink-muted)]">{tx('workoutUI.durationLabel')}</p>
          </div>
          <div className="rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-canvas)] py-3">
            <p className="text-[17px] font-semibold tabular-nums">{formatNumber(doneSets)}</p>
            <p className="text-[10px] uppercase tracking-wider text-[var(--ef-ink-muted)]">{tx('workoutUI.setsDone')}</p>
          </div>
          <div className="rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-canvas)] py-3">
            <p className="text-[17px] font-semibold tabular-nums">
              {vol > 0 ? formatVolume(vol, weightUnit, language) : '—'}
            </p>
            <p className="text-[10px] uppercase tracking-wider text-[var(--ef-ink-muted)]">{tx('workoutUI.volumeLabel')}</p>
          </div>
        </div>

        {newRecords.length > 0 && (
          <div className="rounded-2xl border border-[var(--hm-gold)]/45 bg-[var(--hm-gold)]/10 p-3.5 space-y-1.5">
            <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[var(--hm-gold)]">
              <OnyxIcon icon={Award} size={15} />
              <span>{tx('workoutUI.prBrokenTitle')}</span>
            </div>
            <ul className="space-y-1 text-[13px]">
              {newRecords.map((rec, i) => (
                <li key={i} className="font-medium">
                  {tx('workoutUI.newMetricBest', { name: rec.exerciseName, metric: metricLabel(rec.metric) })}
                </li>
              ))}
            </ul>
          </div>
        )}

        {offerHabitLink && activeHabits.length > 0 && (
          <div className="rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-canvas)] p-3.5 space-y-2.5">
            <p className="text-[13px] font-semibold">{tx('workoutUI.syncHabitQuestion')}</p>
            <p className="text-[11px] text-[var(--ef-ink-secondary)]">
              {tx('workoutUI.syncHabitHint')}
            </p>
            <select
              aria-label={tx('workoutUI.syncHabitSelectAria')}
              value={selectedHabitId}
              onChange={(e) => setSelectedHabitId(e.target.value)}
              className="w-full min-h-[40px] rounded-xl border border-[var(--ef-border)] bg-[var(--ef-surface)] px-3 text-[13px]"
            >
              <option value="">{tx('workoutUI.keepSeparateOption')}</option>
              {activeHabits.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name}
                </option>
              ))}
            </select>
            {selectedHabitId && (
              <label className="flex items-center gap-2 text-[12px] text-[var(--ef-ink-secondary)]">
                <input
                  type="checkbox"
                  checked={rememberChoice}
                  onChange={(e) => setRememberChoice(e.target.checked)}
                />
                <span>{tx('workoutUI.autoSyncFuture')}</span>
              </label>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={async () => {
            if (offerHabitLink && selectedHabitId) {
              await confirmHabitLinkForFinishedWorkout(selectedHabitId, rememberChoice);
            } else {
              dismissFinishedSummary();
            }
          }}
          className="tap-press w-full min-h-[48px] rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-[14px] font-semibold"
        >
          {offerHabitLink && selectedHabitId ? tx('workoutUI.syncHabitAndDone') : tx('workoutUI.doneBtn')}
        </button>
      </div>
    </div>
  );
};
