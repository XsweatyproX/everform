import React, { useMemo, useState } from 'react';
import { ChevronRight, Plus, Search, Star, Trash2 } from 'lucide-react';
import {
  ALL_MUSCLE_GROUPS,
  EQUIPMENT_LABELS,
  TRACKING_TYPE_LABELS,
  getLocalizedEquipmentLabel,
  getLocalizedMuscleGroupLabel,
  getLocalizedTrackingTypeLabel,
  getLocalizedWorkoutMeta,
  type EquipmentType,
  type ExerciseDefinition,
  type ExerciseDifficulty,
  type MuscleGroup,
  type TrackingType,
  type WorkoutExerciseCategory,
} from '../../core';
import { useI18n } from '../../context/I18nContext';
import { useWorkouts } from '../../context/WorkoutContext';
import { ConfirmDialog } from '../ConfirmDialog';
import { BottomSheet } from '../ui/BottomSheet';
import { OnyxIcon } from '../ui/Icon';
import { ExerciseDetailSheet } from './ExerciseDetailSheet';

interface ExerciseLibrarySheetProps {
  open: boolean;
  onClose: () => void;
  onSelectExercise?: (exercise: ExerciseDefinition) => void;
  selectActionLabel?: string;
}

export const ExerciseLibrarySheet: React.FC<ExerciseLibrarySheetProps> = ({
  open,
  onClose,
  onSelectExercise,
  selectActionLabel,
}) => {
  const { language, tx, formatNumber } = useI18n();
  const {
    allExercises,
    favoriteExerciseIds,
    recentExerciseIds,
    toggleFavoriteExercise,
    createCustomExercise,
    deleteCustomExerciseById,
  } = useWorkouts();

  const [query, setQuery] = useState('');
  const [muscleFilter, setMuscleFilter] = useState<MuscleGroup | 'all'>('all');
  const [equipmentFilter, setEquipmentFilter] = useState<EquipmentType | 'all'>('all');
  const [categoryFilter, setCategoryFilter] = useState<WorkoutExerciseCategory | 'all'>('all');
  const [scopeTab, setScopeTab] = useState<'all' | 'favorites' | 'recent' | 'custom'>('all');
  const [inspecting, setInspecting] = useState<ExerciseDefinition | null>(null);
  const [creating, setCreating] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ExerciseDefinition | null>(null);

  // Custom exercise form state
  const [newName, setNewName] = useState('');
  const [newPrimary, setNewPrimary] = useState<MuscleGroup>('chest');
  const [newEquipment, setNewEquipment] = useState<EquipmentType>('dumbbell');
  const [newTracking, setNewTracking] = useState<TrackingType>('weight_reps');
  const [newCategory, setNewCategory] = useState<WorkoutExerciseCategory>('strength');
  const [newDifficulty, setNewDifficulty] = useState<ExerciseDifficulty>('beginner');
  const [newNotes, setNewNotes] = useState('');
  const [savingCustom, setSavingCustom] = useState(false);

  const resolvedSelectLabel = selectActionLabel ?? tx('workoutUI.selectBtn');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allExercises.filter((ex) => {
      if (scopeTab === 'favorites' && !favoriteExerciseIds.includes(ex.id)) return false;
      if (scopeTab === 'recent' && !recentExerciseIds.includes(ex.id)) return false;
      if (scopeTab === 'custom' && !ex.isCustom) return false;
      if (
        muscleFilter !== 'all' &&
        !ex.primaryMuscles.includes(muscleFilter) &&
        !ex.secondaryMuscles.includes(muscleFilter)
      ) {
        return false;
      }
      if (equipmentFilter !== 'all' && ex.equipment !== equipmentFilter) return false;
      if (categoryFilter !== 'all' && ex.category !== categoryFilter) return false;
      if (q) {
        const hay = `${ex.name} ${EQUIPMENT_LABELS[ex.equipment]} ${getLocalizedEquipmentLabel(language, ex.equipment)} ${ex.primaryMuscles.map((m) => getLocalizedMuscleGroupLabel(language, m)).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    allExercises,
    categoryFilter,
    equipmentFilter,
    favoriteExerciseIds,
    language,
    muscleFilter,
    query,
    recentExerciseIds,
    scopeTab,
  ]);

  const handleCreateCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newName.trim();
    if (cleaned.length < 2) return;
    setSavingCustom(true);
    try {
      const created = await createCustomExercise({
        name: cleaned.slice(0, 80),
        primaryMuscles: [newPrimary],
        secondaryMuscles: [],
        equipment: newEquipment,
        trackingType: newTracking,
        category: newCategory,
        difficulty: newDifficulty,
        instructions: newNotes.trim() ? [newNotes.trim()] : [],
        formCues: [],
        variations: [],
      });
      setCreating(false);
      setNewName('');
      setNewNotes('');
      if (created && onSelectExercise) {
        onSelectExercise(created);
        onClose();
      }
    } finally {
      setSavingCustom(false);
    }
  };

  return (
    <>
      <BottomSheet
        open={open}
        onClose={onClose}
        title={onSelectExercise ? tx('workoutUI.chooseExercise') : tx('workoutUI.exLibTitle')}
        subtitle={tx('workoutUI.exLibSubCreate', { count: formatNumber(allExercises.length) })}
        maxWidthClass="max-w-xl"
      >
        {creating ? (
          <form onSubmit={handleCreateCustom} className="space-y-4 pb-4">
            <div className="flex items-center justify-between">
              <h3 className="text-[15px] font-semibold">{tx('workoutUI.newCustomEx')}</h3>
              <button
                type="button"
                onClick={() => setCreating(false)}
                className="text-[12px] text-[var(--ef-ink-secondary)] underline"
              >
                {tx('workoutUI.backToList')}
              </button>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="cex-name" className="text-[12px] text-[var(--ef-ink-secondary)]">
                {tx('workoutUI.exName')}
              </label>
              <input
                id="cex-name"
                type="text"
                required
                maxLength={80}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder={tx('workoutUI.exNamePlaceholder')}
                className="w-full min-h-[44px] rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)] px-3.5 text-[14px]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="cex-muscle" className="text-[12px] text-[var(--ef-ink-secondary)]">
                  {tx('workoutUI.primaryMuscleSingle')}
                </label>
                <select
                  id="cex-muscle"
                  value={newPrimary}
                  onChange={(e) => setNewPrimary(e.target.value as MuscleGroup)}
                  className="w-full min-h-[44px] rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)] px-3 text-[13px]"
                >
                  {ALL_MUSCLE_GROUPS.map((m) => (
                    <option key={m} value={m}>
                      {getLocalizedMuscleGroupLabel(language, m)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <label htmlFor="cex-eq" className="text-[12px] text-[var(--ef-ink-secondary)]">
                  {tx('workoutUI.equipment')}
                </label>
                <select
                  id="cex-eq"
                  value={newEquipment}
                  onChange={(e) => setNewEquipment(e.target.value as EquipmentType)}
                  className="w-full min-h-[44px] rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)] px-3 text-[13px]"
                >
                  {Object.keys(EQUIPMENT_LABELS).map((k) => (
                    <option key={k} value={k}>
                      {getLocalizedEquipmentLabel(language, k)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div className="space-y-1.5">
                <label htmlFor="cex-trk" className="text-[12px] text-[var(--ef-ink-secondary)]">
                  {tx('workoutUI.trackingType')}
                </label>
                <select
                  id="cex-trk"
                  value={newTracking}
                  onChange={(e) => setNewTracking(e.target.value as TrackingType)}
                  className="w-full min-h-[44px] rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)] px-2.5 text-[12px]"
                >
                  {Object.keys(TRACKING_TYPE_LABELS).map((k) => (
                    <option key={k} value={k}>
                      {getLocalizedTrackingTypeLabel(language, k)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <label htmlFor="cex-cat" className="text-[12px] text-[var(--ef-ink-secondary)]">
                  {tx('workoutUI.category')}
                </label>
                <select
                  id="cex-cat"
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value as WorkoutExerciseCategory)}
                  className="w-full min-h-[44px] rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)] px-2.5 text-[12px]"
                >
                  <option value="strength">{getLocalizedWorkoutMeta(language, 'strength')}</option>
                  <option value="bodyweight">{getLocalizedWorkoutMeta(language, 'bodyweight')}</option>
                  <option value="cardio">{getLocalizedWorkoutMeta(language, 'cardio')}</option>
                  <option value="mobility">{getLocalizedWorkoutMeta(language, 'mobility')}</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <label htmlFor="cex-diff" className="text-[12px] text-[var(--ef-ink-secondary)]">
                  {tx('workoutUI.difficulty')}
                </label>
                <select
                  id="cex-diff"
                  value={newDifficulty}
                  onChange={(e) => setNewDifficulty(e.target.value as ExerciseDifficulty)}
                  className="w-full min-h-[44px] rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)] px-2.5 text-[12px]"
                >
                  <option value="beginner">{getLocalizedWorkoutMeta(language, 'beginner')}</option>
                  <option value="intermediate">{getLocalizedWorkoutMeta(language, 'intermediate')}</option>
                  <option value="advanced">{getLocalizedWorkoutMeta(language, 'advanced')}</option>
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="cex-notes" className="text-[12px] text-[var(--ef-ink-secondary)]">
                {tx('workoutUI.optionalCueLabel')}
              </label>
              <textarea
                id="cex-notes"
                rows={2}
                maxLength={250}
                value={newNotes}
                onChange={(e) => setNewNotes(e.target.value)}
                placeholder={tx('workoutUI.optionalCuePlaceholder')}
                className="w-full rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)] p-3 text-[13px]"
              />
            </div>

            <button
              type="submit"
              disabled={savingCustom || newName.trim().length < 2}
              className="tap-press w-full min-h-[48px] rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-[14px] font-semibold disabled:opacity-50"
            >
              {savingCustom ? tx('workoutUI.savingBtn') : tx('workoutUI.createPrivateEx')}
            </button>
          </form>
        ) : (
          <div className="space-y-3 pb-4">
            {/* Search + Create */}
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[var(--ef-ink-muted)] absolute start-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={tx('workoutUI.searchExLibPlaceholder')}
                  className="w-full min-h-[42px] rounded-full border border-[var(--ef-border)] bg-[var(--ef-surface)] ps-10 pe-4 text-[13px]"
                />
              </div>
              <button
                type="button"
                onClick={() => setCreating(true)}
                className="tap-press min-h-[42px] px-3.5 rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-[12px] font-semibold inline-flex items-center gap-1.5 shrink-0"
              >
                <OnyxIcon icon={Plus} size={15} />
                <span>{tx('workoutUI.customBadge')}</span>
              </button>
            </div>

            {/* Scope tabs */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {(
                [
                  { id: 'all', label: tx('workoutUI.allScope') },
                  { id: 'favorites', label: tx('workoutUI.favoritesScope', { count: formatNumber(favoriteExerciseIds.length) }) },
                  { id: 'recent', label: tx('workoutUI.recentScope') },
                  { id: 'custom', label: tx('workoutUI.customBadge') },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setScopeTab(tab.id)}
                  className={`tap-press min-h-[34px] px-3 rounded-full text-[12px] font-medium whitespace-nowrap ${
                    scopeTab === tab.id
                      ? 'bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)]'
                      : 'border border-[var(--ef-border)] bg-[var(--ef-surface)] text-[var(--ef-ink-secondary)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Filters */}
            <div className="grid grid-cols-3 gap-2">
              <select
                aria-label={tx('workoutUI.filterMuscleAria')}
                value={muscleFilter}
                onChange={(e) => setMuscleFilter(e.target.value as MuscleGroup | 'all')}
                className="min-h-[36px] rounded-xl border border-[var(--ef-border)] bg-[var(--ef-surface)] px-2.5 text-[12px]"
              >
                <option value="all">{tx('workoutUI.allMuscles')}</option>
                {ALL_MUSCLE_GROUPS.map((m) => (
                  <option key={m} value={m}>
                    {getLocalizedMuscleGroupLabel(language, m)}
                  </option>
                ))}
              </select>
              <select
                aria-label={tx('workoutUI.filterEquipmentAria')}
                value={equipmentFilter}
                onChange={(e) => setEquipmentFilter(e.target.value as EquipmentType | 'all')}
                className="min-h-[36px] rounded-xl border border-[var(--ef-border)] bg-[var(--ef-surface)] px-2.5 text-[12px]"
              >
                <option value="all">{tx('workoutUI.allEquipment')}</option>
                {Object.keys(EQUIPMENT_LABELS).map((k) => (
                  <option key={k} value={k}>
                    {getLocalizedEquipmentLabel(language, k)}
                  </option>
                ))}
              </select>
              <select
                aria-label={tx('workoutUI.filterCategoryAria')}
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value as WorkoutExerciseCategory | 'all')}
                className="min-h-[36px] rounded-xl border border-[var(--ef-border)] bg-[var(--ef-surface)] px-2.5 text-[12px]"
              >
                <option value="all">{tx('workoutUI.allTypes')}</option>
                <option value="strength">{getLocalizedWorkoutMeta(language, 'strength')}</option>
                <option value="bodyweight">{getLocalizedWorkoutMeta(language, 'bodyweight')}</option>
                <option value="cardio">{getLocalizedWorkoutMeta(language, 'cardio')}</option>
                <option value="mobility">{getLocalizedWorkoutMeta(language, 'mobility')}</option>
              </select>
            </div>

            {/* List */}
            {filtered.length === 0 ? (
              <div className="rounded-[20px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-6 text-center space-y-2">
                <p className="text-[14px] font-medium">{tx('workoutUI.noExMatchTitle')}</p>
                <p className="text-[12px] text-[var(--ef-ink-secondary)]">
                  {tx('workoutUI.noExMatchSub')}
                </p>
              </div>
            ) : (
              <ul className="space-y-2">
                {filtered.map((ex) => {
                  const isFav = favoriteExerciseIds.includes(ex.id);
                  return (
                    <li
                      key={ex.id}
                      className="flex items-center gap-2 rounded-[18px] border border-[var(--ef-border)] bg-[var(--ef-surface)] px-3.5 py-2.5"
                    >
                      <button
                        type="button"
                        onClick={() => setInspecting(ex)}
                        className="flex-1 min-w-0 text-start space-y-0.5 py-1"
                      >
                        <div className="flex items-center gap-1.5">
                          <span className="text-[14px] font-medium truncate">{ex.name}</span>
                          {ex.isCustom && (
                            <span className="text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-[var(--ef-elevated)] border border-[var(--ef-border)] text-[var(--ef-ink-secondary)]">
                              {tx('workoutUI.customBadge')}
                            </span>
                          )}
                        </div>
                        <p className="text-[12px] text-[var(--ef-ink-secondary)] truncate">
                          {ex.primaryMuscles.map((m) => getLocalizedMuscleGroupLabel(language, m)).join(', ')} ·{' '}
                          {getLocalizedEquipmentLabel(language, ex.equipment)}
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => toggleFavoriteExercise(ex.id)}
                        aria-label={isFav ? tx('workoutUI.unfavNamedAria', { name: ex.name }) : tx('workoutUI.favNamedAria', { name: ex.name })}
                        className={`tap-press min-w-[34px] min-h-[34px] rounded-full flex items-center justify-center ${
                          isFav ? 'text-[var(--hm-gold)]' : 'text-[var(--ef-ink-muted)] hover:text-[var(--ef-ink)]'
                        }`}
                      >
                        <OnyxIcon icon={Star} size={16} active={isFav} />
                      </button>

                      {ex.isCustom && !onSelectExercise && (
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(ex)}
                          aria-label={tx('workoutUI.delCustomNamedAria', { name: ex.name })}
                          className="tap-press min-w-[34px] min-h-[34px] rounded-full flex items-center justify-center text-[var(--ef-ink-muted)] hover:text-[var(--hm-red)]"
                        >
                          <OnyxIcon icon={Trash2} size={15} />
                        </button>
                      )}

                      {onSelectExercise ? (
                        <button
                          type="button"
                          onClick={() => {
                            onSelectExercise(ex);
                            onClose();
                          }}
                          className="tap-press min-h-[36px] px-3 rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-[12px] font-semibold shrink-0"
                        >
                          {resolvedSelectLabel}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setInspecting(ex)}
                          aria-label={tx('workoutUI.viewNamedAria', { name: ex.name })}
                          className="tap-press min-w-[32px] min-h-[32px] rounded-full flex items-center justify-center text-[var(--ef-ink-muted)]"
                        >
                          <OnyxIcon icon={ChevronRight} size={16} className="hm-rtl-flip" />
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}
      </BottomSheet>

      <ExerciseDetailSheet
        exercise={inspecting}
        onClose={() => setInspecting(null)}
        onSelectForUse={
          onSelectExercise
            ? (ex) => {
                onSelectExercise(ex);
                onClose();
              }
            : undefined
        }
        selectLabel={resolvedSelectLabel}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={tx('workoutUI.delExTitle')}
        description={tx('workoutUI.delExSnapshotBody', { name: deleteTarget?.name ?? '' })}
        confirmLabel={tx('workoutUI.deleteLabel')}
        destructive
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (deleteTarget) {
            await deleteCustomExerciseById(deleteTarget.id);
          }
          setDeleteTarget(null);
        }}
      />
    </>
  );
};
