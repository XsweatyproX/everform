import React, { useMemo, useState } from 'react';
import { ChevronRight, Plus, Search, Star, Trash2 } from 'lucide-react';
import {
  ALL_MUSCLE_GROUPS,
  EQUIPMENT_LABELS,
  MUSCLE_GROUP_LABELS,
  TRACKING_TYPE_LABELS,
  type EquipmentType,
  type WorkoutExerciseCategory,
  type ExerciseDefinition,
  type ExerciseDifficulty,
  type MuscleGroup,
  type TrackingType,
} from '../../core';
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
  selectActionLabel = 'Select',
}) => {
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
        const hay = `${ex.name} ${EQUIPMENT_LABELS[ex.equipment]} ${ex.primaryMuscles.map((m) => MUSCLE_GROUP_LABELS[m]).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    allExercises,
    categoryFilter,
    equipmentFilter,
    favoriteExerciseIds,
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
        title={onSelectExercise ? 'Choose Exercise' : 'Exercise Library'}
        subtitle={`${allExercises.length} exercises · Search, filter, or create your own`}
        maxWidthClass="max-w-xl"
      >
        {creating ? (
          <form onSubmit={handleCreateCustom} className="space-y-4 pb-4">
            <div className="flex items-center justify-between">
              <h3 className="text-[15px] font-semibold">New Custom Exercise</h3>
              <button
                type="button"
                onClick={() => setCreating(false)}
                className="text-[12px] text-[var(--ef-ink-secondary)] underline"
              >
                Back to list
              </button>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="cex-name" className="text-[12px] text-[var(--ef-ink-secondary)]">
                Exercise Name
              </label>
              <input
                id="cex-name"
                type="text"
                required
                maxLength={80}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g., Bulgarian Split Squat"
                className="w-full min-h-[44px] rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)] px-3.5 text-[14px]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="cex-muscle" className="text-[12px] text-[var(--ef-ink-secondary)]">
                  Primary Muscle
                </label>
                <select
                  id="cex-muscle"
                  value={newPrimary}
                  onChange={(e) => setNewPrimary(e.target.value as MuscleGroup)}
                  className="w-full min-h-[44px] rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)] px-3 text-[13px]"
                >
                  {ALL_MUSCLE_GROUPS.map((m) => (
                    <option key={m} value={m}>
                      {MUSCLE_GROUP_LABELS[m]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <label htmlFor="cex-eq" className="text-[12px] text-[var(--ef-ink-secondary)]">
                  Equipment
                </label>
                <select
                  id="cex-eq"
                  value={newEquipment}
                  onChange={(e) => setNewEquipment(e.target.value as EquipmentType)}
                  className="w-full min-h-[44px] rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)] px-3 text-[13px]"
                >
                  {Object.entries(EQUIPMENT_LABELS).map(([k, lbl]) => (
                    <option key={k} value={k}>
                      {lbl}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div className="space-y-1.5">
                <label htmlFor="cex-trk" className="text-[12px] text-[var(--ef-ink-secondary)]">
                  Tracking
                </label>
                <select
                  id="cex-trk"
                  value={newTracking}
                  onChange={(e) => setNewTracking(e.target.value as TrackingType)}
                  className="w-full min-h-[44px] rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)] px-2.5 text-[12px]"
                >
                  {Object.entries(TRACKING_TYPE_LABELS).map(([k, lbl]) => (
                    <option key={k} value={k}>
                      {lbl}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <label htmlFor="cex-cat" className="text-[12px] text-[var(--ef-ink-secondary)]">
                  Category
                </label>
                <select
                  id="cex-cat"
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value as WorkoutExerciseCategory)}
                  className="w-full min-h-[44px] rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)] px-2.5 text-[12px]"
                >
                  <option value="strength">Strength</option>
                  <option value="bodyweight">Bodyweight</option>
                  <option value="cardio">Cardio</option>
                  <option value="mobility">Mobility</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <label htmlFor="cex-diff" className="text-[12px] text-[var(--ef-ink-secondary)]">
                  Difficulty
                </label>
                <select
                  id="cex-diff"
                  value={newDifficulty}
                  onChange={(e) => setNewDifficulty(e.target.value as ExerciseDifficulty)}
                  className="w-full min-h-[44px] rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)] px-2.5 text-[12px]"
                >
                  <option value="beginner">Beginner</option>
                  <option value="intermediate">Intermediate</option>
                  <option value="advanced">Advanced</option>
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="cex-notes" className="text-[12px] text-[var(--ef-ink-secondary)]">
                Optional Setup Note / Cue
              </label>
              <textarea
                id="cex-notes"
                rows={2}
                maxLength={250}
                value={newNotes}
                onChange={(e) => setNewNotes(e.target.value)}
                placeholder="Keep torso tall and front foot flat..."
                className="w-full rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)] p-3 text-[13px]"
              />
            </div>

            <button
              type="submit"
              disabled={savingCustom || newName.trim().length < 2}
              className="tap-press w-full min-h-[48px] rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-[14px] font-semibold disabled:opacity-50"
            >
              {savingCustom ? 'Saving…' : 'Create Private Exercise'}
            </button>
          </form>
        ) : (
          <div className="space-y-3 pb-4">
            {/* Search + Create */}
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[var(--ef-ink-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search exercise, muscle, equipment…"
                  className="w-full min-h-[42px] rounded-full border border-[var(--ef-border)] bg-[var(--ef-surface)] pl-10 pr-4 text-[13px]"
                />
              </div>
              <button
                type="button"
                onClick={() => setCreating(true)}
                className="tap-press min-h-[42px] px-3.5 rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-[12px] font-semibold inline-flex items-center gap-1.5 shrink-0"
              >
                <OnyxIcon icon={Plus} size={15} />
                <span>Custom</span>
              </button>
            </div>

            {/* Scope tabs */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'favorites', label: `Favorites (${favoriteExerciseIds.length})` },
                  { id: 'recent', label: 'Recent' },
                  { id: 'custom', label: 'Custom' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setScopeTab(t.id)}
                  className={`tap-press min-h-[34px] px-3 rounded-full text-[12px] font-medium whitespace-nowrap ${
                    scopeTab === t.id
                      ? 'bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)]'
                      : 'border border-[var(--ef-border)] bg-[var(--ef-surface)] text-[var(--ef-ink-secondary)]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* Filters */}
            <div className="grid grid-cols-3 gap-2">
              <select
                aria-label="Filter by muscle group"
                value={muscleFilter}
                onChange={(e) => setMuscleFilter(e.target.value as MuscleGroup | 'all')}
                className="min-h-[36px] rounded-xl border border-[var(--ef-border)] bg-[var(--ef-surface)] px-2.5 text-[12px]"
              >
                <option value="all">All Muscles</option>
                {ALL_MUSCLE_GROUPS.map((m) => (
                  <option key={m} value={m}>
                    {MUSCLE_GROUP_LABELS[m]}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter by equipment"
                value={equipmentFilter}
                onChange={(e) => setEquipmentFilter(e.target.value as EquipmentType | 'all')}
                className="min-h-[36px] rounded-xl border border-[var(--ef-border)] bg-[var(--ef-surface)] px-2.5 text-[12px]"
              >
                <option value="all">All Equipment</option>
                {Object.entries(EQUIPMENT_LABELS).map(([k, lbl]) => (
                  <option key={k} value={k}>
                    {lbl}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter by category"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value as WorkoutExerciseCategory | 'all')}
                className="min-h-[36px] rounded-xl border border-[var(--ef-border)] bg-[var(--ef-surface)] px-2.5 text-[12px]"
              >
                <option value="all">All Types</option>
                <option value="strength">Strength</option>
                <option value="bodyweight">Bodyweight</option>
                <option value="cardio">Cardio</option>
                <option value="mobility">Mobility</option>
              </select>
            </div>

            {/* List */}
            {filtered.length === 0 ? (
              <div className="rounded-[20px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-6 text-center space-y-2">
                <p className="text-[14px] font-medium">No exercises match those filters</p>
                <p className="text-[12px] text-[var(--ef-ink-secondary)]">
                  Try clearing filters or create a private custom exercise.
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
                        className="flex-1 min-w-0 text-left space-y-0.5 py-1"
                      >
                        <div className="flex items-center gap-1.5">
                          <span className="text-[14px] font-medium truncate">{ex.name}</span>
                          {ex.isCustom && (
                            <span className="text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-[var(--ef-elevated)] border border-[var(--ef-border)] text-[var(--ef-ink-secondary)]">
                              Custom
                            </span>
                          )}
                        </div>
                        <p className="text-[12px] text-[var(--ef-ink-secondary)] truncate">
                          {ex.primaryMuscles.map((m) => MUSCLE_GROUP_LABELS[m]).join(', ')} ·{' '}
                          {EQUIPMENT_LABELS[ex.equipment]}
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => toggleFavoriteExercise(ex.id)}
                        aria-label={isFav ? `Unfavorite ${ex.name}` : `Favorite ${ex.name}`}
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
                          aria-label={`Delete custom exercise ${ex.name}`}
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
                          {selectActionLabel}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setInspecting(ex)}
                          aria-label={`View ${ex.name}`}
                          className="tap-press min-w-[32px] min-h-[32px] rounded-full flex items-center justify-center text-[var(--ef-ink-muted)]"
                        >
                          <OnyxIcon icon={ChevronRight} size={16} />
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
        selectLabel={selectActionLabel}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete custom exercise?"
        description={`"${deleteTarget?.name ?? ''}" will be removed from your library. Past logged workouts preserve snapshots safely.`}
        confirmLabel="Delete"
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
