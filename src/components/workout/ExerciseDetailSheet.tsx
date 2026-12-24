import React from 'react';
import { Award, Plus, Star } from 'lucide-react';
import {
  formatDurationCompact,
  formatWeight,
  getLocalizedDisclaimer,
  getLocalizedEquipmentLabel,
  getLocalizedMuscleGroupLabel,
  getLocalizedTrackingTypeLabel,
  getLocalizedWorkoutMeta,
  type ExerciseDefinition,
} from '../../core';
import { useI18n } from '../../context/I18nContext';
import { useWorkouts } from '../../context/WorkoutContext';
import { BottomSheet } from '../ui/BottomSheet';
import { OnyxIcon } from '../ui/Icon';
import { MuscleThumbnailSvg } from './AnatomicalMuscleSvg';

interface ExerciseDetailSheetProps {
  exercise: ExerciseDefinition | null;
  onClose: () => void;
  onSelectForUse?: (exercise: ExerciseDefinition) => void;
  selectLabel?: string;
}

export const ExerciseDetailSheet: React.FC<ExerciseDetailSheetProps> = ({
  exercise,
  onClose,
  onSelectForUse,
  selectLabel,
}) => {
  const { language, tx, formatNumber } = useI18n();
  const {
    weightUnit,
    favoriteExerciseIds,
    toggleFavoriteExercise,
    personalRecords,
  } = useWorkouts();

  if (!exercise) return null;

  const isFav = favoriteExerciseIds.includes(exercise.id);
  const pr = personalRecords[exercise.id];
  const allTargets = [...exercise.primaryMuscles, ...exercise.secondaryMuscles];
  const resolvedSelectLabel = selectLabel ?? tx('workoutUI.addToWorkout');

  return (
    <BottomSheet
      open={Boolean(exercise)}
      onClose={onClose}
      title={exercise.name}
      subtitle={`${getLocalizedEquipmentLabel(language, exercise.equipment)} · ${getLocalizedTrackingTypeLabel(language, exercise.trackingType)}`}
    >
      <div className="space-y-4 pb-4">
        {/* Top muscle overview & favorite */}
        <div className="flex items-center gap-4 rounded-[20px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-4">
          <div className="rounded-2xl bg-[var(--ef-canvas)] border border-[var(--ef-border)] p-2 shrink-0">
            <MuscleThumbnailSvg highlightMuscles={allTargets} className="w-16 h-16" />
          </div>
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap gap-1.5">
              {exercise.primaryMuscles.map((m) => (
                <span
                  key={m}
                  className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)]"
                >
                  {getLocalizedMuscleGroupLabel(language, m)}
                </span>
              ))}
              {exercise.secondaryMuscles.map((m) => (
                <span
                  key={m}
                  className="text-[11px] px-2.5 py-0.5 rounded-full border border-[var(--ef-border)] text-[var(--ef-ink-secondary)]"
                >
                  {getLocalizedMuscleGroupLabel(language, m)}
                </span>
              ))}
            </div>
            <p className="text-[12px] text-[var(--ef-ink-secondary)]">
              {getLocalizedWorkoutMeta(language, exercise.category)} · {getLocalizedWorkoutMeta(language, exercise.difficulty)}
              {exercise.isCustom ? ` · ${tx('workoutUI.privateCustom')}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={() => toggleFavoriteExercise(exercise.id)}
            aria-label={isFav ? tx('workoutUI.unfavoriteAria') : tx('workoutUI.favoriteAria')}
            className={`tap-press min-w-[40px] min-h-[40px] rounded-full border flex items-center justify-center shrink-0 ${
              isFav
                ? 'border-[var(--hm-gold)] bg-[var(--hm-gold)]/15 text-[var(--hm-gold)]'
                : 'border-[var(--ef-border)] bg-[var(--ef-canvas)] text-[var(--ef-ink-secondary)]'
            }`}
          >
            <OnyxIcon icon={Star} size={18} active={isFav} />
          </button>
        </div>

        {/* Personal Record Summary (real sessions only) */}
        {pr && (
          <div className="rounded-[18px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-3.5 space-y-1.5">
            <div className="flex items-center gap-2 text-[12px] font-semibold text-[var(--hm-gold)]">
              <OnyxIcon icon={Award} size={15} />
              <span>{tx('workoutUI.personalBests')}</span>
            </div>
            <div className="flex flex-wrap gap-3 text-[13px] tabular-nums">
              {pr.maxWeightKg !== null && (
                <span>
                  {tx('workoutUI.maxWeight')} <strong>{formatWeight(pr.maxWeightKg, weightUnit, language)}</strong>
                </span>
              )}
              {pr.maxReps !== null && (
                <span>
                  {tx('workoutUI.bestReps')} <strong>{formatNumber(pr.maxReps)}</strong>
                </span>
              )}
              {pr.longestDurationSec !== null && (
                <span>
                  {tx('workoutUI.bestTime')} <strong>{formatDurationCompact(pr.longestDurationSec)}</strong>
                </span>
              )}
              {pr.longestDistanceKm !== null && (
                <span>
                  {tx('workoutUI.bestDistance')} <strong>{formatNumber(pr.longestDistanceKm)} {tx('workoutUI.kmUnit')}</strong>
                </span>
              )}
            </div>
          </div>
        )}

        {/* Instructions */}
        {exercise.instructions.length > 0 && (
          <div className="space-y-2">
            <h3 className="text-[12px] font-semibold uppercase tracking-[0.12em] text-[var(--ef-ink-muted)]">
              {tx('workoutUI.executionSteps')}
            </h3>
            <ol className="space-y-2">
              {exercise.instructions.map((step, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2.5 text-[13px] text-[var(--ef-ink)] leading-relaxed"
                >
                  <span className="w-5 h-5 rounded-full bg-[var(--ef-elevated)] border border-[var(--ef-border)] text-[11px] font-semibold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                    {formatNumber(idx + 1)}
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
          </div>
        )}

        {/* Form cues */}
        {exercise.formCues.length > 0 && (
          <div className="space-y-2">
            <h3 className="text-[12px] font-semibold uppercase tracking-[0.12em] text-[var(--ef-ink-muted)]">
              {tx('workoutUI.formSafetyCues')}
            </h3>
            <ul className="space-y-1.5">
              {exercise.formCues.map((cue, idx) => (
                <li
                  key={idx}
                  className="text-[13px] text-[var(--ef-ink-secondary)] rounded-xl border border-[var(--ef-border)] bg-[var(--ef-surface)] px-3 py-2"
                >
                  {cue}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Variations */}
        {exercise.variations.length > 0 && (
          <div className="space-y-1.5">
            <h3 className="text-[12px] font-semibold uppercase tracking-[0.12em] text-[var(--ef-ink-muted)]">
              {tx('workoutUI.variations')}
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {exercise.variations.map((v) => (
                <span
                  key={v}
                  className="text-[12px] px-3 py-1 rounded-full border border-[var(--ef-border)] bg-[var(--ef-surface)] text-[var(--ef-ink-secondary)]"
                >
                  {v}
                </span>
              ))}
            </div>
          </div>
        )}

        <p className="text-[11px] text-[var(--ef-ink-muted)] leading-relaxed">
          {getLocalizedDisclaimer(language, 'fitnessSafety')}
        </p>

        {onSelectForUse && (
          <button
            type="button"
            onClick={() => {
              onSelectForUse(exercise);
              onClose();
            }}
            className="tap-press w-full min-h-[48px] rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-[14px] font-semibold inline-flex items-center justify-center gap-2"
          >
            <OnyxIcon icon={Plus} size={17} />
            <span>{resolvedSelectLabel}</span>
          </button>
        )}
      </div>
    </BottomSheet>
  );
};
