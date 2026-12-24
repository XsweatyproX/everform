import React, { useMemo, useState } from 'react';
import { Archive, CalendarPlus, Copy, Edit3, Play, Plus, RotateCcw, Search, Trash2 } from 'lucide-react';
import {
  ROUTINE_COLLECTION_LABELS,
  getLocalizedRoutineCollectionLabel,
  type RoutineCollection,
  type WorkoutRoutine,
} from '../../core';
import { useApp } from '../../context/AppContext';
import { useI18n } from '../../context/I18nContext';
import { useWorkouts } from '../../context/WorkoutContext';
import { ConfirmDialog } from '../ConfirmDialog';
import { BentoCard } from '../ui/BentoCard';
import { OnyxIcon } from '../ui/Icon';
import { WorkoutRoutineEditorModal } from './WorkoutRoutineEditorModal';

export const WorkoutLibraryView: React.FC = () => {
  const { todayKey } = useApp();
  const { language, t, tx, formatNumber } = useI18n();
  const {
    routines,
    activeSession,
    startWorkout,
    planWorkoutForDate,
    duplicateRoutine,
    archiveRoutine,
    deleteRoutineById,
  } = useWorkouts();

  const [collectionFilter, setCollectionFilter] = useState<RoutineCollection | 'all' | 'archived'>('all');
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<'default' | 'name' | 'duration'>('default');
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingRoutine, setEditingRoutine] = useState<WorkoutRoutine | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<WorkoutRoutine | null>(null);
  const [conflictRoutine, setConflictRoutine] = useState<WorkoutRoutine | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = routines.filter((r) => {
      if (collectionFilter === 'archived') {
        if (!r.archived) return false;
      } else {
        if (r.archived) return false;
        if (collectionFilter !== 'all' && r.collection !== collectionFilter) return false;
      }
      if (q) {
        const hay = `${r.name} ${r.description} ${r.exercises.map((e) => e.exerciseNameSnapshot).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sortBy === 'name') {
      return list.slice().sort((a, b) => a.name.localeCompare(b.name));
    }
    if (sortBy === 'duration') {
      return list.slice().sort((a, b) => a.estimatedMinutes - b.estimatedMinutes);
    }
    return list;
  }, [collectionFilter, query, routines, sortBy]);

  const handleStart = (r: WorkoutRoutine, replaceExisting = false) => {
    const res = startWorkout({ routine: r, dateKey: todayKey, replaceExisting });
    if (res === 'conflict') {
      setConflictRoutine(r);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-[20px] font-semibold tracking-tight">{tx('workoutUI.routinesTemplatesTitle')}</h2>
          <p className="text-[12px] text-[var(--ef-ink-secondary)]">
            {tx('workoutUI.routinesTemplatesSub')}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditingRoutine(null);
            setEditorOpen(true);
          }}
          className="tap-press min-h-[40px] px-4 rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-[12px] font-semibold inline-flex items-center gap-1.5 shrink-0"
        >
          <OnyxIcon icon={Plus} size={15} />
          <span>{tx('workoutUI.newRoutineBtn')}</span>
        </button>
      </div>

      {/* Search + Sort */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[var(--ef-ink-muted)] absolute start-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={tx('workoutUI.searchRoutinesEx')}
            className="w-full min-h-[40px] rounded-full border border-[var(--ef-border)] bg-[var(--ef-surface)] ps-10 pe-4 text-[13px]"
          />
        </div>
        <select
          aria-label={tx('workoutUI.sortRoutinesAria')}
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as 'default' | 'name' | 'duration')}
          className="min-h-[40px] rounded-full border border-[var(--ef-border)] bg-[var(--ef-surface)] px-3 text-[12px]"
        >
          <option value="default">{tx('workoutUI.sortDefault')}</option>
          <option value="name">{tx('workoutUI.sortAZ')}</option>
          <option value="duration">{tx('workoutUI.sortDurationOnly')}</option>
        </select>
      </div>

      {/* Collection Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
        <button
          type="button"
          onClick={() => setCollectionFilter('all')}
          className={`tap-press min-h-[34px] px-3.5 rounded-full text-[12px] font-medium whitespace-nowrap ${
            collectionFilter === 'all'
              ? 'bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)]'
              : 'border border-[var(--ef-border)] bg-[var(--ef-surface)] text-[var(--ef-ink-secondary)]'
          }`}
        >
          {tx('workoutUI.filterAllActive')}
        </button>
        {(Object.entries(ROUTINE_COLLECTION_LABELS) as Array<[RoutineCollection, string]>).map(
          ([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setCollectionFilter(key)}
              className={`tap-press min-h-[34px] px-3.5 rounded-full text-[12px] font-medium whitespace-nowrap ${
                collectionFilter === key
                  ? 'bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)]'
                  : 'border border-[var(--ef-border)] bg-[var(--ef-surface)] text-[var(--ef-ink-secondary)]'
              }`}
            >
              {getLocalizedRoutineCollectionLabel(language, key, label)}
            </button>
          )
        )}
        <button
          type="button"
          onClick={() => setCollectionFilter('archived')}
          className={`tap-press min-h-[34px] px-3.5 rounded-full text-[12px] font-medium whitespace-nowrap ${
            collectionFilter === 'archived'
              ? 'bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)]'
              : 'border border-[var(--ef-border)] bg-[var(--ef-surface)] text-[var(--ef-ink-secondary)]'
          }`}
        >
          {tx('workoutUI.filterArchived')}
        </button>
      </div>

      {filtered.length === 0 ? (
        <BentoCard className="p-6 text-center space-y-2">
          <p className="text-[14px] font-medium">{tx('workoutUI.emptyRoutinesView')}</p>
          <p className="text-[12px] text-[var(--ef-ink-secondary)]">
            {tx('workoutUI.emptyRoutinesSub')}
          </p>
        </BentoCard>
      ) : (
        <div className="space-y-3">
          {filtered.map((r) => {
            const collectionLabel = getLocalizedRoutineCollectionLabel(
              language,
              r.collection,
              ROUTINE_COLLECTION_LABELS[r.collection]
            );
            return (
              <BentoCard key={r.id} className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-[15px] font-semibold tracking-tight">{r.name}</h3>
                      {r.isPremade && (
                        <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full border border-[var(--ef-border)] text-[var(--ef-ink-secondary)]">
                          {tx('workoutUI.starterBadge')}
                        </span>
                      )}
                    </div>
                    <p className="text-[12px] text-[var(--ef-ink-secondary)] leading-relaxed">
                      {r.description || tx('workoutUI.collectionWorkoutFallback', { collection: collectionLabel })}
                    </p>
                    <p className="text-[11px] text-[var(--ef-ink-muted)] tabular-nums">
                      {collectionLabel} · {tx('workoutUI.exCount', { count: formatNumber(r.exercises.length) })} ·{' '}
                      {tx('workoutUI.minEst', { min: formatNumber(r.estimatedMinutes) })}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleStart(r, false)}
                    className="tap-press min-h-[38px] px-4 rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-[12px] font-semibold inline-flex items-center gap-1.5 shrink-0"
                  >
                    <OnyxIcon icon={Play} size={13} />
                    <span>{tx('workoutUI.startBtn')}</span>
                  </button>
                </div>

                {r.exercises.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {r.exercises.slice(0, 4).map((ex) => (
                      <span
                        key={ex.id}
                        className="text-[11px] px-2.5 py-1 rounded-full bg-[var(--ef-canvas)] border border-[var(--ef-border)] text-[var(--ef-ink-secondary)]"
                      >
                        {ex.exerciseNameSnapshot}
                      </span>
                    ))}
                    {r.exercises.length > 4 && (
                      <span className="text-[11px] px-2.5 py-1 rounded-full bg-[var(--ef-canvas)] border border-[var(--ef-border)] text-[var(--ef-ink-muted)]">
                        {tx('workoutUI.moreCount', { count: formatNumber(r.exercises.length - 4) })}
                      </span>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-[var(--ef-border)]/60">
                  <button
                    type="button"
                    onClick={() => planWorkoutForDate(todayKey, r.id)}
                    className="tap-press text-[11px] font-medium px-2.5 py-1.5 rounded-full border border-[var(--ef-border)] bg-[var(--ef-canvas)] inline-flex items-center gap-1"
                  >
                    <OnyxIcon icon={CalendarPlus} size={12} />
                    <span>{tx('workoutUI.planToday')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingRoutine(r);
                      setEditorOpen(true);
                    }}
                    className="tap-press text-[11px] font-medium px-2.5 py-1.5 rounded-full border border-[var(--ef-border)] bg-[var(--ef-canvas)] inline-flex items-center gap-1"
                  >
                    <OnyxIcon icon={Edit3} size={12} />
                    <span>{r.isPremade ? tx('workoutUI.customizeCopy') : tx('workoutUI.editBtn')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => duplicateRoutine(r.id)}
                    className="tap-press text-[11px] font-medium px-2.5 py-1.5 rounded-full border border-[var(--ef-border)] bg-[var(--ef-canvas)] inline-flex items-center gap-1"
                  >
                    <OnyxIcon icon={Copy} size={12} />
                    <span>{tx('workoutUI.duplicate')}</span>
                  </button>
                  {!r.isPremade && (
                    <>
                      <button
                        type="button"
                        onClick={() => archiveRoutine(r.id, !r.archived)}
                        className="tap-press text-[11px] font-medium px-2.5 py-1.5 rounded-full border border-[var(--ef-border)] bg-[var(--ef-canvas)] inline-flex items-center gap-1"
                      >
                        <OnyxIcon icon={r.archived ? RotateCcw : Archive} size={12} />
                        <span>{r.archived ? tx('workoutUI.restore') : tx('workoutUI.archive')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(r)}
                        className="tap-press text-[11px] font-medium px-2.5 py-1.5 rounded-full border border-[var(--ef-border)] bg-[var(--ef-canvas)] text-[var(--hm-red)] inline-flex items-center gap-1"
                      >
                        <OnyxIcon icon={Trash2} size={12} />
                        <span>{tx('workoutUI.deleteLabel')}</span>
                      </button>
                    </>
                  )}
                </div>
              </BentoCard>
            );
          })}
        </div>
      )}

      <WorkoutRoutineEditorModal
        open={editorOpen}
        editingRoutine={editingRoutine}
        onClose={() => setEditorOpen(false)}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={tx('workoutUI.delRoutineModalTitle')}
        description={tx('workoutUI.delRoutineModalBody', { name: deleteTarget?.name ?? '' })}
        confirmLabel={tx('workoutUI.deleteLabel')}
        destructive
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (deleteTarget) {
            await deleteRoutineById(deleteTarget.id);
          }
          setDeleteTarget(null);
        }}
      />

      <ConfirmDialog
        open={Boolean(conflictRoutine)}
        title={tx('workoutUI.workoutAlreadyActive')}
        description={tx('workoutUI.activeReplaceNamedPrompt', {
          activeName: activeSession?.routineNameSnapshot ?? t('workout.activeSession'),
          nextName: conflictRoutine?.name ?? '',
        })}
        confirmLabel={tx('workoutUI.replaceAndStart')}
        destructive
        onCancel={() => setConflictRoutine(null)}
        onConfirm={() => {
          const target = conflictRoutine;
          setConflictRoutine(null);
          if (target) handleStart(target, true);
        }}
      />
    </div>
  );
};
