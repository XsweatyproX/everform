import React, { useMemo, useState } from 'react';
import { ArrowUp, Calendar, Clock, Play, Plus, RefreshCw, SkipForward, SlidersHorizontal, TrendingUp } from 'lucide-react';
import {
  MUSCLE_GROUP_LABELS,
  addDays,
  computeMuscleActivityMap,
  getProgressiveSuggestionText,
  getShortDateLabel,
  getWeekDates,
  getWeekdayLetter,
  getWeekdayName,
  type ExerciseDefinition,
  type MuscleGroup,
  type WorkoutRoutine,
} from '../../core';
import { useApp } from '../../context/AppContext';
import { useWorkouts } from '../../context/WorkoutContext';
import { ConfirmDialog } from '../ConfirmDialog';
import { BentoCard } from '../ui/BentoCard';
import { BottomSheet } from '../ui/BottomSheet';
import { OnyxIcon } from '../ui/Icon';
import { MuscleThumbnailSvg } from './AnatomicalMuscleSvg';
import { ExerciseDetailSheet } from './ExerciseDetailSheet';
import { ExerciseLibrarySheet } from './ExerciseLibrarySheet';
import { WorkoutRoutineEditorModal } from './WorkoutRoutineEditorModal';

interface WorkoutPlannerViewProps {
  onOpenLibrary?: () => void;
}

export const WorkoutPlannerView: React.FC<WorkoutPlannerViewProps> = ({ onOpenLibrary }) => {
  const { todayKey } = useApp();
  const {
    weightUnit,
    routines,
    sessions,
    exercisesById,
    activeSession,
    expandWorkoutOverlay,
    getPlannedForDate,
    planWorkoutForDate,
    skipPlannedWorkout,
    postponePlannedWorkout,
    startWorkout,
  } = useWorkouts();

  const [selectedDate, setSelectedDate] = useState(todayKey);
  const [chooseRoutineOpen, setChooseRoutineOpen] = useState(false);
  const [editingRoutine, setEditingRoutine] = useState<WorkoutRoutine | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [inspectExercise, setInspectExercise] = useState<ExerciseDefinition | null>(null);
  const [libraryPickerOpen, setLibraryPickerOpen] = useState(false);
  const [conflictConfirmOpen, setConflictConfirmOpen] = useState(false);

  const weekDates = useMemo(() => getWeekDates(selectedDate, 1), [selectedDate]);
  const planned = useMemo(() => getPlannedForDate(selectedDate), [getPlannedForDate, selectedDate]);
  const routine = planned.routine;

  // Weekly logged muscle sets from real completed sessions this week
  const weeklyMuscleMap = useMemo(
    () => computeMuscleActivityMap(sessions, exercisesById, 'this_week', todayKey),
    [exercisesById, sessions, todayKey]
  );

  // Target muscle groups featured in the planned routine
  const plannedMuscleCards = useMemo(() => {
    if (!routine) return [];
    const map = new Map<MuscleGroup, number>();
    for (const ex of routine.exercises) {
      for (const m of ex.primaryMusclesSnapshot) {
        map.set(m, (map.get(m) ?? 0) + ex.targets.filter((t) => !t.isWarmup).length);
      }
    }
    return Array.from(map.entries()).map(([muscle, plannedSets]) => {
      const realActivity = weeklyMuscleMap[muscle];
      const loggedSets = realActivity?.setCount ?? 0;
      const totalDots = 18;
      const filledDots = Math.min(totalDots, loggedSets);
      return {
        muscle,
        label: MUSCLE_GROUP_LABELS[muscle],
        plannedSets,
        loggedSets,
        filledDots,
        totalDots,
      };
    });
  }, [routine, weeklyMuscleMap]);

  const weekdayLabel = useMemo(() => {
    const raw = getWeekdayName(selectedDate);
    return raw.charAt(0).toUpperCase() + raw.slice(1);
  }, [selectedDate]);

  const handleStartPlanned = (replaceExisting = false) => {
    const res = startWorkout({
      routine: routine ?? null,
      dateKey: selectedDate,
      customName: routine ? routine.name : 'Open Workout',
      replaceExisting,
    });
    if (res === 'conflict') {
      setConflictConfirmOpen(true);
    }
  };

  const activeRoutines = useMemo(() => routines.filter((r) => !r.archived), [routines]);

  const isSkipped = planned.scheduleEntry?.status === 'skipped';
  const isCompleted = planned.scheduleEntry?.status === 'completed';

  return (
    <div className="space-y-4">
      {/* Header matching Reference 1 ("Today's workout Wednesday") */}
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-baseline gap-2">
            <h2 className="text-[22px] font-semibold tracking-tight leading-tight">
              {selectedDate === todayKey ? "Today's workout" : 'Planned workout'}
            </h2>
            <span className="text-[22px] font-medium text-[var(--ef-ink-muted)] tracking-tight leading-tight">
              {weekdayLabel}
            </span>
          </div>
          {routine ? (
            <div className="flex items-center gap-2 mt-1 text-[13px] text-[var(--ef-ink-secondary)]">
              <span className="font-medium text-[var(--ef-ink)]">{routine.name}</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 tabular-nums">
                <OnyxIcon icon={Clock} size={13} />
                {routine.estimatedMinutes} min
              </span>
              {isCompleted && (
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[var(--hm-green)]/15 text-[var(--hm-green)]">
                  Completed
                </span>
              )}
              {isSkipped && (
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[var(--ef-elevated)] text-[var(--ef-ink-muted)]">
                  Skipped
                </span>
              )}
            </div>
          ) : (
            <p className="text-[13px] text-[var(--ef-ink-secondary)] mt-1">
              Rest day or unplanned · Pick a routine or start an open session
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={() => setChooseRoutineOpen(true)}
          aria-label="Choose or change workout plan"
          className="tap-press min-h-[38px] px-3 rounded-full border border-[var(--ef-border)] bg-[var(--ef-surface)] text-[12px] font-medium inline-flex items-center gap-1.5 shrink-0"
        >
          <OnyxIcon icon={SlidersHorizontal} size={14} />
          <span>{routine ? 'Switch' : 'Plan'}</span>
        </button>
      </div>

      {/* 7-Day Date Selector Strip */}
      <div className="grid grid-cols-7 gap-1.5">
        {weekDates.map((d) => {
          const isSelected = d === selectedDate;
          const isToday = d === todayKey;
          const dayNum = Number(d.slice(-2));
          const dayPlan = getPlannedForDate(d);
          const hasPlan = Boolean(dayPlan.routine);
          const done = dayPlan.scheduleEntry?.status === 'completed';
          return (
            <button
              key={d}
              type="button"
              onClick={() => setSelectedDate(d)}
              className={`tap-press flex flex-col items-center justify-center gap-1 py-2 rounded-2xl border transition-colors ${
                isSelected
                  ? 'border-[var(--ef-ink)] bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)]'
                  : 'border-[var(--ef-border)] bg-[var(--ef-surface)] text-[var(--ef-ink)]'
              }`}
            >
              <span
                className={`text-[10px] uppercase tracking-wider ${
                  isSelected ? 'opacity-75' : 'text-[var(--ef-ink-muted)]'
                }`}
              >
                {getWeekdayLetter(d)}
              </span>
              <span className="text-[13px] font-semibold tabular-nums">{dayNum}</span>
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  done
                    ? isSelected
                      ? 'bg-[var(--ef-check-fg)]'
                      : 'bg-[var(--hm-green)]'
                    : hasPlan
                      ? isSelected
                        ? 'bg-[var(--ef-check-fg)]/60'
                        : 'bg-[var(--ef-ink-muted)]'
                      : isToday
                        ? 'bg-[var(--hm-amber)]'
                        : 'bg-transparent'
                }`}
                aria-hidden="true"
              />
            </button>
          );
        })}
      </div>

      {activeSession && (
        <BentoCard elevated padding="sm" className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] uppercase tracking-[0.12em] text-[var(--hm-green)] font-semibold">
              Workout in progress
            </p>
            <p className="text-[13px] font-medium truncate">{activeSession.routineNameSnapshot}</p>
          </div>
          <button
            type="button"
            onClick={expandWorkoutOverlay}
            className="tap-press min-h-[36px] px-3.5 rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-[12px] font-semibold shrink-0"
          >
            Resume
          </button>
        </BentoCard>
      )}

      {/* Muscle Cards Horizontal Carousel (matches Reference 1 with honest real set dots) */}
      {plannedMuscleCards.length > 0 && (
        <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1 -mx-1 px-1">
          {plannedMuscleCards.map((card) => (
            <div
              key={card.muscle}
              className="min-w-[162px] max-w-[175px] shrink-0 rounded-[22px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-3.5 flex flex-col items-center text-center space-y-2"
            >
              <MuscleThumbnailSvg highlightMuscles={[card.muscle]} className="w-16 h-16" />
              <div className="space-y-0.5 w-full">
                <p className="text-[15px] font-semibold tracking-tight">{card.label}</p>
                <p className="text-[11px] text-[var(--ef-ink-secondary)] inline-flex items-center justify-center gap-1 tabular-nums">
                  <OnyxIcon icon={ArrowUp} size={11} className="text-[var(--ef-ink-muted)]" />
                  <span>{card.loggedSets} logged wk sets</span>
                </p>
              </div>

              {/* 18-dot weekly set gauge */}
              <div className="w-full space-y-1 pt-0.5">
                <div className="grid grid-cols-9 gap-1 justify-items-center" aria-hidden="true">
                  {Array.from({ length: card.totalDots }, (_, i) => (
                    <span
                      key={i}
                      className={`w-1.5 h-1.5 rounded-full ${
                        i < card.filledDots
                          ? 'bg-[var(--ef-ink)]'
                          : 'bg-[var(--ef-border-strong)]/60'
                      }`}
                    />
                  ))}
                </div>
                <div className="flex items-center justify-between text-[10px] text-[var(--ef-ink-muted)] tabular-nums">
                  <span>0</span>
                  <span className="text-[var(--ef-ink-secondary)]">+{card.plannedSets}</span>
                  <span>18</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Planned Exercise List */}
      {routine ? (
        <div className="space-y-2">
          {routine.exercises.map((ex) => {
            const suggestion = getProgressiveSuggestionText(ex.exerciseId, sessions, weightUnit);
            const def = exercisesById.get(ex.exerciseId);
            const workingSets = ex.targets.filter((t) => !t.isWarmup).length || ex.targets.length;
            return (
              <button
                key={ex.id}
                type="button"
                onClick={() => def && setInspectExercise(def)}
                className="tap-press w-full flex items-center justify-between gap-3 rounded-[18px] border border-[var(--ef-border)] bg-[var(--ef-surface)] px-4 py-3.5 text-left hover:border-[var(--ef-border-strong)]"
              >
                <div className="min-w-0 flex-1 flex items-center gap-2.5 flex-wrap">
                  <span className="text-[14px] font-medium truncate">{ex.exerciseNameSnapshot}</span>
                  {ex.supersetGroupId && (
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full border border-[var(--hm-blue)]/40 text-[var(--hm-blue)]">
                      Superset
                    </span>
                  )}
                  {suggestion && (
                    <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--hm-green)] tabular-nums">
                      <span className="w-4 h-4 rounded-full bg-[var(--hm-green)] text-black inline-flex items-center justify-center">
                        <OnyxIcon icon={TrendingUp} size={10} />
                      </span>
                      {suggestion}
                    </span>
                  )}
                </div>
                <span className="text-[13px] text-[var(--ef-ink-muted)] tabular-nums shrink-0">
                  {workingSets} {workingSets === 1 ? 'set' : 'sets'}
                </span>
              </button>
            );
          })}

          {/* Subtle quick actions bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setEditingRoutine(routine);
                  setEditorOpen(true);
                }}
                className="tap-press text-[12px] text-[var(--ef-ink-secondary)] underline px-1 py-1"
              >
                Customize routine
              </button>
              {!isCompleted && !isSkipped && (
                <>
                  <button
                    type="button"
                    onClick={() => postponePlannedWorkout(selectedDate, addDays(selectedDate, 1))}
                    className="tap-press text-[12px] text-[var(--ef-ink-secondary)] inline-flex items-center gap-1 px-2 py-1 rounded-full border border-[var(--ef-border)]"
                  >
                    <OnyxIcon icon={RefreshCw} size={12} />
                    <span>Move +1d</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => skipPlannedWorkout(selectedDate)}
                    className="tap-press text-[12px] text-[var(--ef-ink-secondary)] inline-flex items-center gap-1 px-2 py-1 rounded-full border border-[var(--ef-border)]"
                  >
                    <OnyxIcon icon={SkipForward} size={12} />
                    <span>Skip</span>
                  </button>
                </>
              )}
            </div>
            {onOpenLibrary && (
              <button
                type="button"
                onClick={onOpenLibrary}
                className="text-[12px] text-[var(--ef-ink-muted)] hover:text-[var(--ef-ink)]"
              >
                All routines →
              </button>
            )}
          </div>
        </div>
      ) : (
        <BentoCard className="text-center space-y-3 py-7">
          <div className="w-11 h-11 rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-elevated)] mx-auto flex items-center justify-center text-[var(--ef-ink-secondary)]">
            <OnyxIcon icon={Calendar} size={20} />
          </div>
          <div className="space-y-1">
            <p className="text-[15px] font-semibold">No workout scheduled for {getShortDateLabel(selectedDate)}</p>
            <p className="text-[12px] text-[var(--ef-ink-secondary)] max-w-xs mx-auto">
              Assign one of your routines, start an open freestyle workout, or take an intentional rest day.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => setChooseRoutineOpen(true)}
              className="tap-press min-h-[40px] px-4 rounded-full border border-[var(--ef-border)] bg-[var(--ef-elevated)] text-[13px] font-medium"
            >
              Assign Routine
            </button>
            <button
              type="button"
              onClick={() => setLibraryPickerOpen(true)}
              className="tap-press min-h-[40px] px-4 rounded-full border border-[var(--ef-border)] bg-[var(--ef-surface)] text-[13px] font-medium inline-flex items-center gap-1.5"
            >
              <OnyxIcon icon={Plus} size={14} />
              <span>Browse Exercises</span>
            </button>
          </div>
        </BentoCard>
      )}

      {/* Primary Centered Pill CTA ("Start workout") */}
      <div className="flex justify-center pt-1">
        <button
          type="button"
          onClick={() => handleStartPlanned(false)}
          className="tap-press min-h-[50px] px-7 rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-[15px] font-semibold inline-flex items-center justify-center gap-2 shadow-lg"
        >
          <OnyxIcon icon={Play} size={16} active />
          <span>{routine ? 'Start workout' : 'Start open workout'}</span>
        </button>
      </div>

      {/* Choose Routine Sheet */}
      <BottomSheet
        open={chooseRoutineOpen}
        onClose={() => setChooseRoutineOpen(false)}
        title={`Plan Workout · ${getShortDateLabel(selectedDate)}`}
        subtitle="Select a routine to assign to this date"
      >
        <div className="space-y-2 pb-4">
          {activeRoutines.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={async () => {
                await planWorkoutForDate(selectedDate, r.id);
                setChooseRoutineOpen(false);
              }}
              className="tap-press w-full flex items-center justify-between gap-3 rounded-[18px] border border-[var(--ef-border)] bg-[var(--ef-surface)] px-4 py-3 text-left hover:border-[var(--ef-border-strong)]"
            >
              <div className="min-w-0">
                <p className="text-[14px] font-semibold truncate">{r.name}</p>
                <p className="text-[12px] text-[var(--ef-ink-secondary)] truncate">
                  {r.exercises.length} exercises · {r.estimatedMinutes} min
                </p>
              </div>
              <span className="text-[12px] font-semibold px-3 py-1 rounded-full bg-[var(--ef-elevated)] border border-[var(--ef-border)] shrink-0">
                Assign
              </span>
            </button>
          ))}
        </div>
      </BottomSheet>

      <WorkoutRoutineEditorModal
        open={editorOpen}
        editingRoutine={editingRoutine}
        onClose={() => setEditorOpen(false)}
      />

      <ExerciseDetailSheet
        exercise={inspectExercise}
        onClose={() => setInspectExercise(null)}
      />

      <ExerciseLibrarySheet
        open={libraryPickerOpen}
        onClose={() => setLibraryPickerOpen(false)}
      />

      <ConfirmDialog
        open={conflictConfirmOpen}
        title="Workout already active"
        description={`"${activeSession?.routineNameSnapshot ?? 'Active workout'}" is currently in progress. Resume it or replace it with this new session?`}
        confirmLabel="Replace & Start New"
        destructive
        onCancel={() => setConflictConfirmOpen(false)}
        onConfirm={() => {
          setConflictConfirmOpen(false);
          handleStartPlanned(true);
        }}
      />
    </div>
  );
};
