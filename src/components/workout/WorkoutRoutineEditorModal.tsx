import React, { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Link2, Plus, Trash2 } from 'lucide-react';
import {
  ROUTINE_COLLECTION_LABELS,
  generateSafeId,
  getLocalizedRoutineCollectionLabel,
  getLocalizedWeekdayShort,
  type ExerciseDefinition,
  type RoutineCollection,
  type WeekdayNumber,
  type WorkoutRoutine,
  type WorkoutRoutineExercise,
  type WorkoutSetTarget,
} from '../../core';
import { useI18n } from '../../context/I18nContext';
import { useWorkouts } from '../../context/WorkoutContext';
import { BottomSheet } from '../ui/BottomSheet';
import { OnyxIcon } from '../ui/Icon';
import { ExerciseLibrarySheet } from './ExerciseLibrarySheet';

const WEEKDAY_ORDER: WeekdayNumber[] = [1, 2, 3, 4, 5, 6, 0];

interface WorkoutRoutineEditorModalProps {
  open: boolean;
  editingRoutine: WorkoutRoutine | null;
  onClose: () => void;
}

export const WorkoutRoutineEditorModal: React.FC<WorkoutRoutineEditorModalProps> = ({
  open,
  editingRoutine,
  onClose,
}) => {
  const { language, tx, formatNumber } = useI18n();
  const { createRoutine, saveRoutine, clonePremadeToCustom } = useWorkouts();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [collection, setCollection] = useState<RoutineCollection>('gym_sessions');
  const [estimatedMinutes, setEstimatedMinutes] = useState(45);
  const [weekdays, setWeekdays] = useState<WeekdayNumber[]>([]);
  const [exercises, setExercises] = useState<WorkoutRoutineExercise[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editingRoutine) {
      setName(editingRoutine.name);
      setDescription(editingRoutine.description);
      setCollection(editingRoutine.collection);
      setEstimatedMinutes(editingRoutine.estimatedMinutes);
      setWeekdays(editingRoutine.scheduledWeekdays);
      setExercises(editingRoutine.exercises);
    } else {
      setName('');
      setDescription('');
      setCollection('gym_sessions');
      setEstimatedMinutes(45);
      setWeekdays([]);
      setExercises([]);
    }
  }, [editingRoutine, open]);

  const toggleWeekday = (d: WeekdayNumber) => {
    setWeekdays((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]));
  };

  const handleAddExercise = (exDef: ExerciseDefinition) => {
    const defaultTargets: WorkoutSetTarget[] = [1, 2, 3].map((num) => ({
      id: generateSafeId('tgt'),
      setNumber: num,
      targetReps: exDef.trackingType === 'duration' || exDef.trackingType === 'distance' ? null : 10,
      targetWeightKg: null,
      targetDurationSec: exDef.trackingType === 'duration' ? 45 : null,
      targetDistanceKm: exDef.trackingType === 'distance' ? 1 : null,
      isWarmup: false,
    }));
    const item: WorkoutRoutineExercise = {
      id: generateSafeId('re'),
      exerciseId: exDef.id,
      exerciseNameSnapshot: exDef.name,
      primaryMusclesSnapshot: exDef.primaryMuscles,
      secondaryMusclesSnapshot: exDef.secondaryMuscles,
      trackingTypeSnapshot: exDef.trackingType,
      orderIndex: exercises.length,
      supersetGroupId: null,
      supersetRounds: 1,
      restSec: 75,
      notes: '',
      targets: defaultTargets,
    };
    setExercises((prev) => [...prev, item]);
  };

  const moveExercise = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= exercises.length) return;
    setExercises((prev) => {
      const copy = prev.slice();
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      return copy.map((e, i) => ({ ...e, orderIndex: i }));
    });
  };

  const updateSetsCount = (idx: number, nextCount: number) => {
    const clamped = Math.max(1, Math.min(12, nextCount));
    setExercises((prev) =>
      prev.map((e, i) => {
        if (i !== idx) return e;
        if (e.targets.length === clamped) return e;
        if (e.targets.length > clamped) {
          return { ...e, targets: e.targets.slice(0, clamped) };
        }
        const last = e.targets[e.targets.length - 1];
        const additions: WorkoutSetTarget[] = Array.from(
          { length: clamped - e.targets.length },
          (_, k) => ({
            id: generateSafeId('tgt'),
            setNumber: e.targets.length + k + 1,
            targetReps: last?.targetReps ?? 10,
            targetWeightKg: last?.targetWeightKg ?? null,
            targetDurationSec: last?.targetDurationSec ?? null,
            targetDistanceKm: last?.targetDistanceKm ?? null,
            isWarmup: false,
          })
        );
        return { ...e, targets: [...e.targets, ...additions] };
      })
    );
  };

  const toggleSuperset = (idx: number) => {
    if (idx >= exercises.length - 1) return;
    setExercises((prev) => {
      const curr = prev[idx];
      const next = prev[idx + 1];
      if (curr.supersetGroupId && curr.supersetGroupId === next.supersetGroupId) {
        const gid = curr.supersetGroupId;
        return prev.map((e) =>
          e.supersetGroupId === gid ? { ...e, supersetGroupId: null, supersetRounds: 1 } : e
        );
      }
      const gid = curr.supersetGroupId ?? generateSafeId('ss');
      return prev.map((e, i) =>
        i === idx || i === idx + 1 ? { ...e, supersetGroupId: gid, supersetRounds: 3 } : e
      );
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      const ordered = exercises.map((ex, i) => ({ ...ex, orderIndex: i }));
      if (!editingRoutine) {
        await createRoutine({
          name: name.trim(),
          description: description.trim(),
          collection,
          estimatedMinutes,
          scheduledWeekdays: weekdays,
          exercises: ordered,
        });
      } else if (editingRoutine.isPremade) {
        const cloned = await clonePremadeToCustom(editingRoutine.id);
        if (cloned) {
          await saveRoutine({
            ...cloned,
            name: name.trim(),
            description: description.trim(),
            collection,
            estimatedMinutes,
            scheduledWeekdays: weekdays,
            exercises: ordered,
          });
        }
      } else {
        await saveRoutine({
          ...editingRoutine,
          name: name.trim(),
          description: description.trim(),
          collection,
          estimatedMinutes,
          scheduledWeekdays: weekdays,
          exercises: ordered,
        });
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <BottomSheet
        open={open}
        onClose={onClose}
        title={
          editingRoutine
            ? editingRoutine.isPremade
              ? tx('workoutUI.customizeTitle', { name: editingRoutine.name })
              : tx('workoutUI.editRoutineTitle')
            : tx('workoutUI.createRoutineTitle')
        }
        subtitle={tx('workoutUI.routineSub')}
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={handleSave} className="space-y-4 pb-6">
          <div className="space-y-1.5">
            <label htmlFor="wr-name" className="text-[12px] text-[var(--ef-ink-secondary)]">
              {tx('workoutUI.routineNameLabel')}
            </label>
            <input
              id="wr-name"
              type="text"
              required
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={tx('workoutUI.routineNamePlaceholder')}
              className="w-full min-h-[44px] rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)] px-3.5 text-[14px]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="wr-col" className="text-[12px] text-[var(--ef-ink-secondary)]">
                {tx('workoutUI.collection')}
              </label>
              <select
                id="wr-col"
                value={collection}
                onChange={(e) => setCollection(e.target.value as RoutineCollection)}
                className="w-full min-h-[44px] rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)] px-3 text-[13px]"
              >
                {Object.keys(ROUTINE_COLLECTION_LABELS).map((k) => (
                  <option key={k} value={k}>
                    {getLocalizedRoutineCollectionLabel(language, k)}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="wr-min" className="text-[12px] text-[var(--ef-ink-secondary)]">
                {tx('workoutUI.estMinLabel')}
              </label>
              <input
                id="wr-min"
                type="number"
                min={5}
                max={240}
                value={estimatedMinutes}
                onChange={(e) => setEstimatedMinutes(Number(e.target.value) || 45)}
                className="w-full min-h-[44px] rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)] px-3.5 text-[14px] tabular-nums"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="wr-desc" className="text-[12px] text-[var(--ef-ink-secondary)]">
              {tx('workoutUI.descLabel')}
            </label>
            <input
              id="wr-desc"
              type="text"
              maxLength={240}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={tx('workoutUI.descPlaceholder')}
              className="w-full min-h-[44px] rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)] px-3.5 text-[13px]"
            />
          </div>

          {/* Weekly Schedule Days */}
          <div className="space-y-1.5">
            <span className="text-[12px] text-[var(--ef-ink-secondary)] block">
              {tx('workoutUI.scheduleDays')}
            </span>
            <div className="grid grid-cols-7 gap-1.5">
              {WEEKDAY_ORDER.map((dayId) => {
                const active = weekdays.includes(dayId);
                return (
                  <button
                    key={dayId}
                    type="button"
                    onClick={() => toggleWeekday(dayId)}
                    aria-pressed={active}
                    className={`tap-press min-h-[38px] rounded-xl text-[12px] font-medium ${
                      active
                        ? 'bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] font-semibold'
                        : 'border border-[var(--ef-border)] bg-[var(--ef-surface)] text-[var(--ef-ink-secondary)]'
                    }`}
                  >
                    {getLocalizedWeekdayShort(language, dayId)}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Exercises Builder */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[12px] uppercase tracking-[0.12em] text-[var(--ef-ink-muted)] font-semibold">
                {tx('workoutUI.exercisesCount', { count: formatNumber(exercises.length) })}
              </span>
              <button
                type="button"
                onClick={() => setPickerOpen(true)}
                className="tap-press min-h-[36px] px-3 rounded-full border border-[var(--ef-border)] bg-[var(--ef-surface)] text-[12px] font-medium inline-flex items-center gap-1.5"
              >
                <OnyxIcon icon={Plus} size={14} />
                <span>{tx('workoutUI.addExerciseBtn')}</span>
              </button>
            </div>

            {exercises.length === 0 ? (
              <div className="rounded-[18px] border border-dashed border-[var(--ef-border)] bg-[var(--ef-surface)] p-5 text-center space-y-2">
                <p className="text-[13px] text-[var(--ef-ink-secondary)]">
                  {tx('workoutUI.noExAdded')}
                </p>
                <button
                  type="button"
                  onClick={() => setPickerOpen(true)}
                  className="text-[13px] font-semibold underline"
                >
                  {tx('workoutUI.browseExLib')}
                </button>
              </div>
            ) : (
              <ul className="space-y-2">
                {exercises.map((ex, idx) => {
                  const nextPaired =
                    idx < exercises.length - 1 &&
                    ex.supersetGroupId !== null &&
                    ex.supersetGroupId === exercises[idx + 1].supersetGroupId;
                  return (
                    <li
                      key={ex.id}
                      className="rounded-[18px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-[13px] font-semibold truncate">
                              {ex.exerciseNameSnapshot}
                            </span>
                            {ex.supersetGroupId && (
                              <span className="text-[10px] px-2 py-0.5 rounded-full bg-[var(--hm-blue)]/20 text-[var(--hm-blue)] font-semibold">
                                {tx('workoutUI.superset')}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveExercise(idx, -1)}
                            aria-label={tx('workoutUI.moveExUpAria')}
                            className="tap-press p-1.5 rounded-lg text-[var(--ef-ink-muted)] disabled:opacity-30"
                          >
                            <OnyxIcon icon={ArrowUp} size={14} />
                          </button>
                          <button
                            type="button"
                            disabled={idx === exercises.length - 1}
                            onClick={() => moveExercise(idx, 1)}
                            aria-label={tx('workoutUI.moveExDownAria')}
                            className="tap-press p-1.5 rounded-lg text-[var(--ef-ink-muted)] disabled:opacity-30"
                          >
                            <OnyxIcon icon={ArrowDown} size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setExercises((prev) => prev.filter((item) => item.id !== ex.id))
                            }
                            aria-label={tx('workoutUI.removeExAria', { name: ex.exerciseNameSnapshot })}
                            className="tap-press p-1.5 rounded-lg text-[var(--ef-ink-muted)] hover:text-[var(--hm-red)]"
                          >
                            <OnyxIcon icon={Trash2} size={14} />
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2 text-[12px]">
                        <label className="flex items-center justify-between rounded-xl border border-[var(--ef-border)] bg-[var(--ef-canvas)] px-2.5 py-1.5">
                          <span className="text-[var(--ef-ink-muted)]">{tx('workoutUI.setsLabel')}</span>
                          <input
                            type="number"
                            min={1}
                            max={12}
                            value={ex.targets.length}
                            onChange={(e) => updateSetsCount(idx, Number(e.target.value) || 1)}
                            className="w-10 text-end bg-transparent tabular-nums font-medium"
                          />
                        </label>
                        <label className="flex items-center justify-between rounded-xl border border-[var(--ef-border)] bg-[var(--ef-canvas)] px-2.5 py-1.5">
                          <span className="text-[var(--ef-ink-muted)]">{tx('workoutUI.restSecLabel')}</span>
                          <input
                            type="number"
                            min={10}
                            max={300}
                            step={5}
                            value={ex.restSec}
                            onChange={(e) =>
                              setExercises((prev) =>
                                prev.map((it, i) =>
                                  i === idx ? { ...it, restSec: Number(e.target.value) || 60 } : it
                                )
                              )
                            }
                            className="w-12 text-end bg-transparent tabular-nums font-medium"
                          />
                        </label>
                        {idx < exercises.length - 1 ? (
                          <button
                            type="button"
                            onClick={() => toggleSuperset(idx)}
                            className={`tap-press rounded-xl border px-2 py-1.5 inline-flex items-center justify-center gap-1 ${
                              nextPaired
                                ? 'border-[var(--hm-blue)] bg-[var(--hm-blue)]/15 text-[var(--hm-blue)] font-semibold'
                                : 'border-[var(--ef-border)] bg-[var(--ef-canvas)] text-[var(--ef-ink-secondary)]'
                            }`}
                          >
                            <OnyxIcon icon={Link2} size={13} />
                            <span>{nextPaired ? tx('workoutUI.paired') : tx('workoutUI.superset')}</span>
                          </button>
                        ) : (
                          <div />
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <button
            type="submit"
            disabled={saving || !name.trim()}
            className="tap-press w-full min-h-[48px] rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-[14px] font-semibold disabled:opacity-50"
          >
            {saving
              ? tx('workoutUI.savingRoutineBtn')
              : editingRoutine?.isPremade
                ? tx('workoutUI.saveCustomCopy')
                : tx('workoutUI.saveRoutine')}
          </button>
        </form>
      </BottomSheet>

      <ExerciseLibrarySheet
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onSelectExercise={handleAddExercise}
        selectActionLabel={tx('workoutUI.addBtn')}
      />
    </>
  );
};
