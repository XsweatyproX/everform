import React, { useMemo, useState } from 'react';
import { Award, Check, Clock, Dumbbell, Edit3, RotateCcw, Trash2 } from 'lucide-react';
import {
  calculateSessionCompletedSets,
  calculateSessionVolumeKg,
  convertWeightFromKg,
  convertWeightToKg,
  formatDurationCompact,
  formatVolume,
  formatWeight,
  getShortDateLabel,
  type WorkoutSession,
} from '../../core';
import { useI18n } from '../../context/I18nContext';
import { useWorkouts } from '../../context/WorkoutContext';
import { ConfirmDialog } from '../ConfirmDialog';
import { BentoCard } from '../ui/BentoCard';
import { BottomSheet } from '../ui/BottomSheet';
import { OnyxIcon } from '../ui/Icon';

export const WorkoutHistoryView: React.FC = () => {
  const { language, t, tx, formatNumber } = useI18n();
  const {
    weightUnit,
    sessions,
    personalRecords,
    activeSession,
    updateCompletedSession,
    deleteCompletedSessionById,
    repeatWorkoutSession,
  } = useWorkouts();

  const [selectedSession, setSelectedSession] = useState<WorkoutSession | null>(null);
  const [editingCopy, setEditingCopy] = useState<WorkoutSession | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<WorkoutSession | null>(null);
  const [conflictRepeat, setConflictRepeat] = useState<WorkoutSession | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  const completed = useMemo(
    () =>
      sessions
        .filter((s) => s.status === 'completed')
        .slice()
        .sort((a, b) => (b.endedAt ?? b.startedAt).localeCompare(a.endedAt ?? a.startedAt)),
    [sessions]
  );

  const prEntries = useMemo(() => Object.values(personalRecords), [personalRecords]);

  const handleRepeat = (s: WorkoutSession, replaceExisting = false) => {
    const res = repeatWorkoutSession(s, replaceExisting);
    if (res === 'conflict') {
      setConflictRepeat(s);
    } else {
      setSelectedSession(null);
    }
  };

  const handleSaveEdited = async () => {
    if (!editingCopy) return;
    setSavingEdit(true);
    try {
      await updateCompletedSession(editingCopy);
      setSelectedSession(editingCopy);
      setEditingCopy(null);
    } finally {
      setSavingEdit(false);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-[20px] font-semibold tracking-tight">{tx('workoutUI.historyPrTitle')}</h2>
        <p className="text-[12px] text-[var(--ef-ink-secondary)]">
          {tx('workoutUI.historyPrSub')}
        </p>
      </div>

      {/* Real Personal Records strip */}
      {prEntries.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-[12px] uppercase tracking-[0.12em] text-[var(--hm-gold)] font-semibold">
            <OnyxIcon icon={Award} size={14} />
            <span>{tx('workoutUI.loggedPrsCount', { count: formatNumber(prEntries.length) })}</span>
          </div>
          <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-1">
            {prEntries.slice(0, 12).map((pr) => (
              <div
                key={pr.exerciseId}
                className="min-w-[165px] shrink-0 rounded-[18px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-3 space-y-1"
              >
                <p className="text-[13px] font-semibold truncate">{pr.exerciseName}</p>
                <p className="text-[12px] text-[var(--ef-ink)] tabular-nums">
                  {pr.maxWeightKg !== null
                    ? formatWeight(pr.maxWeightKg, weightUnit, language)
                    : pr.maxReps !== null
                      ? tx('workoutUI.repsVal', { count: formatNumber(pr.maxReps) })
                      : pr.longestDurationSec !== null
                        ? formatDurationCompact(pr.longestDurationSec)
                        : pr.longestDistanceKm !== null
                          ? `${formatNumber(pr.longestDistanceKm)} ${tx('workoutUI.kmUnit')}`
                          : '—'}
                </p>
                <p className="text-[10px] text-[var(--ef-ink-muted)]">
                  {getShortDateLabel(pr.achievedAt.slice(0, 10), language)}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Sessions list */}
      {completed.length === 0 ? (
        <BentoCard className="p-7 text-center space-y-2">
          <div className="w-11 h-11 rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-elevated)] mx-auto flex items-center justify-center text-[var(--ef-ink-muted)]">
            <OnyxIcon icon={Dumbbell} size={20} />
          </div>
          <p className="text-[15px] font-semibold">{tx('workoutUI.noWorkoutsLoggedTitle')}</p>
          <p className="text-[12px] text-[var(--ef-ink-secondary)] max-w-xs mx-auto">
            {tx('workoutUI.noWorkoutsLoggedSub')}
          </p>
        </BentoCard>
      ) : (
        <div className="space-y-2.5">
          {completed.map((s) => {
            const vol = calculateSessionVolumeKg(s);
            const doneSets = calculateSessionCompletedSets(s);
            return (
              <BentoCard
                key={s.id}
                onClick={() => {
                  setSelectedSession(s);
                  setEditingCopy(null);
                }}
                className="space-y-2"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-[15px] font-semibold truncate">{s.routineNameSnapshot}</h3>
                    <p className="text-[12px] text-[var(--ef-ink-secondary)] tabular-nums">
                      {tx('workoutUI.summaryExSets', {
                        date: getShortDateLabel(s.scheduleDateKey, language),
                        exCount: formatNumber(s.exercises.length),
                        setsCount: formatNumber(doneSets),
                      })}
                    </p>
                  </div>
                  <div className="text-end shrink-0 tabular-nums">
                    <p className="text-[14px] font-semibold">
                      {vol > 0
                        ? formatVolume(vol, weightUnit, language)
                        : tx('workoutUI.setsCountLabel', { count: formatNumber(doneSets) })}
                    </p>
                    <p className="text-[11px] text-[var(--ef-ink-muted)] inline-flex items-center gap-1 justify-end">
                      <OnyxIcon icon={Clock} size={11} />
                      {formatDurationCompact(s.elapsedActiveSec)}
                    </p>
                  </div>
                </div>
              </BentoCard>
            );
          })}
        </div>
      )}

      {/* Session Detail & Edit Sheet */}
      <BottomSheet
        open={Boolean(selectedSession)}
        onClose={() => {
          setSelectedSession(null);
          setEditingCopy(null);
        }}
        title={selectedSession?.routineNameSnapshot ?? tx('workoutUI.workoutDetails')}
        subtitle={
          selectedSession
            ? `${getShortDateLabel(selectedSession.scheduleDateKey, language)} · ${formatDurationCompact(selectedSession.elapsedActiveSec)}`
            : undefined
        }
        maxWidthClass="max-w-xl"
      >
        {selectedSession && (
          <div className="space-y-4 pb-5">
            {/* Summary bar + Actions */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[18px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-3.5">
              <div className="text-[13px] tabular-nums space-y-0.5">
                <p>
                  {tx('workoutUI.totalVolumeLabel')}{' '}
                  <strong>{formatVolume(calculateSessionVolumeKg(editingCopy ?? selectedSession), weightUnit, language)}</strong>
                </p>
                <p className="text-[11px] text-[var(--ef-ink-secondary)]">
                  {tx('workoutUI.completedSetsCount', {
                    count: formatNumber(calculateSessionCompletedSets(editingCopy ?? selectedSession)),
                  })}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {!editingCopy ? (
                  <>
                    <button
                      type="button"
                      onClick={() => handleRepeat(selectedSession, false)}
                      className="tap-press min-h-[36px] px-3.5 rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-[12px] font-semibold inline-flex items-center gap-1.5"
                    >
                      <OnyxIcon icon={RotateCcw} size={13} />
                      <span>{tx('workoutUI.repeatBtn')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setEditingCopy(JSON.parse(JSON.stringify(selectedSession)) as WorkoutSession)
                      }
                      className="tap-press min-h-[36px] px-3 rounded-full border border-[var(--ef-border)] bg-[var(--ef-elevated)] text-[12px] font-medium inline-flex items-center gap-1"
                    >
                      <OnyxIcon icon={Edit3} size={13} />
                      <span>{tx('workoutUI.editBtn')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(selectedSession)}
                      aria-label={tx('workoutUI.delSessionAria')}
                      className="tap-press min-w-[36px] min-h-[36px] rounded-full border border-[var(--ef-border)] bg-[var(--ef-elevated)] text-[var(--hm-red)] flex items-center justify-center"
                    >
                      <OnyxIcon icon={Trash2} size={14} />
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => setEditingCopy(null)}
                      className="tap-press min-h-[36px] px-3 rounded-full border border-[var(--ef-border)] text-[12px]"
                    >
                      {tx('workoutUI.cancelBtn')}
                    </button>
                    <button
                      type="button"
                      disabled={savingEdit}
                      onClick={handleSaveEdited}
                      className="tap-press min-h-[36px] px-4 rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-[12px] font-semibold inline-flex items-center gap-1"
                    >
                      <OnyxIcon icon={Check} size={13} />
                      <span>{savingEdit ? tx('workoutUI.savingBtn') : tx('workoutUI.saveChangesBtn')}</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Exercises & Sets */}
            {(editingCopy ?? selectedSession).exercises.map((ex, exIdx) => (
              <div
                key={ex.id}
                className="rounded-[18px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-3.5 space-y-2"
              >
                <p className="text-[14px] font-semibold">{ex.exerciseNameSnapshot}</p>
                <div className="space-y-1.5">
                  {ex.sets.map((st, setIdx) => (
                    <div
                      key={st.id}
                      className="flex items-center justify-between gap-2 text-[12px] rounded-xl bg-[var(--ef-canvas)] px-3 py-2 tabular-nums"
                    >
                      <span className="text-[var(--ef-ink-muted)] w-12">
                        {st.isWarmup
                          ? tx('workoutUI.warmupTag', { n: formatNumber(st.setNumber) })
                          : tx('workoutUI.setNum', { n: formatNumber(st.setNumber) })}
                      </span>

                      {editingCopy ? (
                        <div className="flex items-center gap-2 flex-1 justify-end">
                          {ex.trackingTypeSnapshot === 'weight_reps' && (
                            <input
                              type="number"
                              step="0.5"
                              min={0}
                              aria-label={tx('workoutUI.setWeightAria', { n: formatNumber(st.setNumber) })}
                              value={st.weightKg !== null ? convertWeightFromKg(st.weightKg, weightUnit) : ''}
                              onChange={(e) => {
                                const raw = e.target.value;
                                const kg = raw === '' ? null : convertWeightToKg(Number(raw), weightUnit);
                                setEditingCopy((prev) => {
                                  if (!prev) return prev;
                                  const nextEx = prev.exercises.map((item, i) =>
                                    i === exIdx
                                      ? {
                                          ...item,
                                          sets: item.sets.map((s, j) =>
                                            j === setIdx ? { ...s, weightKg: kg } : s
                                          ),
                                        }
                                      : item
                                  );
                                  return { ...prev, exercises: nextEx };
                                });
                              }}
                              className="w-16 rounded-lg border border-[var(--ef-border)] bg-[var(--ef-surface)] px-2 py-1 text-end"
                              placeholder={weightUnit}
                            />
                          )}
                          {(ex.trackingTypeSnapshot === 'weight_reps' ||
                            ex.trackingTypeSnapshot === 'bodyweight_reps' ||
                            ex.trackingTypeSnapshot === 'reps') && (
                            <input
                              type="number"
                              min={0}
                              aria-label={tx('workoutUI.setRepsAria', { n: formatNumber(st.setNumber) })}
                              value={st.reps ?? ''}
                              onChange={(e) => {
                                const reps = e.target.value === '' ? null : Math.max(0, Number(e.target.value));
                                setEditingCopy((prev) => {
                                  if (!prev) return prev;
                                  const nextEx = prev.exercises.map((item, i) =>
                                    i === exIdx
                                      ? {
                                          ...item,
                                          sets: item.sets.map((s, j) =>
                                            j === setIdx ? { ...s, reps } : s
                                          ),
                                        }
                                      : item
                                  );
                                  return { ...prev, exercises: nextEx };
                                });
                              }}
                              className="w-14 rounded-lg border border-[var(--ef-border)] bg-[var(--ef-surface)] px-2 py-1 text-end"
                              placeholder={tx('workoutUI.repsPlaceholder')}
                            />
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setEditingCopy((prev) => {
                                if (!prev) return prev;
                                const nextEx = prev.exercises.map((item, i) =>
                                  i === exIdx
                                    ? {
                                        ...item,
                                        sets: item.sets.map((s, j) =>
                                          j === setIdx ? { ...s, completed: !s.completed } : s
                                        ),
                                      }
                                    : item
                                );
                                return { ...prev, exercises: nextEx };
                              });
                            }}
                            className={`px-2.5 py-1 rounded-lg font-medium ${
                              st.completed
                                ? 'bg-[var(--hm-green)]/20 text-[var(--hm-green)]'
                                : 'bg-[var(--ef-elevated)] text-[var(--ef-ink-muted)]'
                            }`}
                          >
                            {st.completed ? tx('workoutUI.statusDone') : tx('workoutUI.statusMissed')}
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-3">
                          <span className="font-medium">
                            {ex.trackingTypeSnapshot === 'weight_reps'
                              ? `${formatWeight(st.weightKg, weightUnit, language)} × ${formatNumber(st.reps ?? 0)}`
                              : ex.trackingTypeSnapshot === 'duration'
                                ? formatDurationCompact(st.durationSec ?? 0)
                                : ex.trackingTypeSnapshot === 'distance'
                                  ? `${formatNumber(st.distanceKm ?? 0)} ${tx('workoutUI.kmUnit')}`
                                  : tx('workoutUI.repsVal', { count: formatNumber(st.reps ?? 0) })}
                          </span>
                          <span
                            className={`text-[11px] font-medium ${
                              st.completed ? 'text-[var(--hm-green)]' : 'text-[var(--ef-ink-muted)]'
                            }`}
                          >
                            {st.completed ? '✓' : '—'}
                          </span>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </BottomSheet>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={tx('workoutUI.delSessionTitle')}
        description={tx('workoutUI.delSessionModalBody')}
        confirmLabel={tx('workoutUI.deleteLabel')}
        destructive
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (deleteTarget) {
            await deleteCompletedSessionById(deleteTarget.id);
            if (selectedSession?.id === deleteTarget.id) {
              setSelectedSession(null);
            }
          }
          setDeleteTarget(null);
        }}
      />

      <ConfirmDialog
        open={Boolean(conflictRepeat)}
        title={tx('workoutUI.workoutAlreadyActive')}
        description={tx('workoutUI.repeatReplacePrompt', {
          activeName: activeSession?.routineNameSnapshot ?? t('workout.activeSession'),
          nextName: conflictRepeat?.routineNameSnapshot ?? '',
        })}
        confirmLabel={tx('workoutUI.replaceAndStart')}
        destructive
        onCancel={() => setConflictRepeat(null)}
        onConfirm={() => {
          const target = conflictRepeat;
          setConflictRepeat(null);
          if (target) handleRepeat(target, true);
        }}
      />
    </div>
  );
};
