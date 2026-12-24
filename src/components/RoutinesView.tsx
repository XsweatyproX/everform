import React, { useEffect, useState } from 'react';
import { Check, Pause, Play, Plus, SkipForward, Trash2, X } from 'lucide-react';
import { generateSafeId, getRoutineTotalMinutes, type Routine, type RoutineStep, type WeekdayNumber } from '../core';
import { useApp } from '../context/AppContext';
import { useCelebration } from '../context/CelebrationContext';
import { useFeatures } from '../context/FeaturesContext';
import { useI18n } from '../context/I18nContext';
import { trackEvent } from '../services/analytics';
import { ConfirmDialog } from './ConfirmDialog';

const ALL_DAYS: WeekdayNumber[] = [1, 2, 3, 4, 5, 6, 0];

export const RoutinesView: React.FC = () => {
  const { habits, toggleHabitCompletion, todayKey } = useApp();
  const { t, tx, formatNumber } = useI18n();
  const { triggerCelebration } = useCelebration();
  const { routines, upsertRoutine, completeRoutineRun, removeRoutine, isPending } = useFeatures();

  const [showBuilder, setShowBuilder] = useState(false);
  const [name, setName] = useState('');
  const [timeOfDay, setTimeOfDay] = useState<Routine['timeOfDay']>('morning');
  const [steps, setSteps] = useState<RoutineStep[]>([
    { id: generateSafeId('stp'), title: 'Drink water', durationSec: 60, linkedHabitId: null },
  ]);
  const [newStepTitle, setNewStepTitle] = useState('');
  const [newStepMins, setNewStepMins] = useState(5);
  const [deleteTarget, setDeleteTarget] = useState<Routine | null>(null);

  // Guided Routine Runner state (timestamp-based for background accuracy)
  const [activeRoutine, setActiveRoutine] = useState<Routine | null>(null);
  const [stepIndex, setStepIndex] = useState(0);
  const [remainingSec, setRemainingSec] = useState(0);
  const [paused, setPaused] = useState(false);
  const [deadlineMs, setDeadlineMs] = useState<number | null>(null);

  useEffect(() => {
    if (!activeRoutine || paused || deadlineMs === null) return;
    const id = window.setInterval(() => {
      const left = Math.max(0, Math.ceil((deadlineMs - Date.now()) / 1000));
      setRemainingSec(left);
    }, 250);
    return () => window.clearInterval(id);
  }, [activeRoutine, paused, deadlineMs]);

  const startRoutine = (routine: Routine) => {
    if (routine.steps.length === 0) return;
    const firstDur = Math.max(15, routine.steps[0].durationSec);
    void trackEvent('routine_started', { steps: routine.steps.length });
    setActiveRoutine(routine);
    setStepIndex(0);
    setPaused(false);
    setRemainingSec(firstDur);
    setDeadlineMs(Date.now() + firstDur * 1000);
  };

  const advanceStep = async (markHabit: boolean) => {
    if (!activeRoutine) return;
    const currentStep = activeRoutine.steps[stepIndex];
    if (markHabit && currentStep?.linkedHabitId) {
      await toggleHabitCompletion(currentStep.linkedHabitId, todayKey);
    }
    const nextIdx = stepIndex + 1;
    if (nextIdx >= activeRoutine.steps.length) {
      await completeRoutineRun(activeRoutine.id);
      triggerCelebration({
        trigger: 'routine_completed',
        level: 'standard',
        subtitle: activeRoutine.name,
        dedupeKey: `routine_${activeRoutine.id}_${todayKey}`,
      });
      setActiveRoutine(null);
      setDeadlineMs(null);
      return;
    }
    triggerCelebration({
      trigger: 'routine_step_completed',
      level: 'micro',
      subtitle: currentStep?.title,
      dedupeKey: `rstep_${activeRoutine.id}_${stepIndex}`,
    });
    const dur = Math.max(15, activeRoutine.steps[nextIdx].durationSec);
    setStepIndex(nextIdx);
    setPaused(false);
    setRemainingSec(dur);
    setDeadlineMs(Date.now() + dur * 1000);
  };

  const togglePause = () => {
    if (paused) {
      setPaused(false);
      setDeadlineMs(Date.now() + remainingSec * 1000);
    } else {
      setPaused(true);
      setDeadlineMs(null);
    }
  };

  const addStep = () => {
    if (!newStepTitle.trim() || steps.length >= 20) return;
    setSteps((prev) => [
      ...prev,
      {
        id: generateSafeId('stp'),
        title: newStepTitle.trim(),
        durationSec: Math.max(15, Math.min(3600, newStepMins * 60)),
        linkedHabitId: null,
      },
    ]);
    setNewStepTitle('');
    setNewStepMins(5);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || steps.length === 0) return;
    const ok = await upsertRoutine({
      name: name.trim(),
      timeOfDay,
      daysOfWeek: ALL_DAYS,
      steps,
    });
    if (ok) {
      setShowBuilder(false);
      setName('');
      setSteps([{ id: generateSafeId('stp'), title: 'Stretch gently', durationSec: 120, linkedHabitId: null }]);
    }
  };

  const formatClock = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-editorial text-[24px] font-semibold leading-tight">{tx('c.rtnTitle')}</h2>
          <p className="text-[12px] text-[var(--ef-ink-secondary)] mt-0.5">
            {tx('c.rtnSub')}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowBuilder(true)}
          className="tap-press min-h-[40px] px-3.5 rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-[13px] font-semibold flex items-center gap-1.5 shrink-0"
        >
          <Plus className="w-4 h-4" />
          {tx('views.newBtn')}
        </button>
      </div>

      {routines.length === 0 ? (
        <div className="rounded-[24px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-6 text-center space-y-2">
          <p className="text-[14px] font-medium">{tx('routinesUI.emptyTitle')}</p>
          <p className="text-[12px] text-[var(--ef-ink-secondary)]">
            {tx('routinesUI.emptyDesc')}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {routines.map((r) => (
            <div
              key={r.id}
              className="rounded-[22px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-4 space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-editorial text-[20px] font-semibold leading-tight">{r.name}</h3>
                  <p className="text-[12px] text-[var(--ef-ink-secondary)] mt-0.5">
                    {tx('routinesUI.meta', {
                      tod: tx(
                        r.timeOfDay === 'morning'
                          ? 'views.morning'
                          : r.timeOfDay === 'afternoon'
                            ? 'views.afternoon'
                            : r.timeOfDay === 'evening'
                              ? 'views.evening'
                              : 'views.anytime'
                      ),
                      steps: formatNumber(r.steps.length),
                      min: formatNumber(getRoutineTotalMinutes(r)),
                      runs: formatNumber(r.totalCompletions),
                    })}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(r)}
                  aria-label={`${t('action.delete')} ${r.name}`}
                  className="tap-press w-9 h-9 rounded-full border border-[var(--ef-border)] flex items-center justify-center text-[var(--ef-ink-secondary)]"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="space-y-1">
                {r.steps.slice(0, 4).map((s, idx) => (
                  <div key={s.id} className="flex items-center justify-between text-[12px] text-[var(--ef-ink-secondary)]">
                    <span className="truncate">{idx + 1}. {s.title}</span>
                    <span className="tabular-nums text-[var(--ef-ink-muted)] shrink-0 ms-2">
                      {formatNumber(Math.round(s.durationSec / 60))}m
                    </span>
                  </div>
                ))}
                {r.steps.length > 4 && (
                  <p className="text-[11px] text-[var(--ef-ink-muted)]">
                    {tx('routinesUI.moreSteps', { count: formatNumber(r.steps.length - 4) })}
                  </p>
                )}
              </div>
              <button
                type="button"
                disabled={r.steps.length === 0}
                onClick={() => startRoutine(r)}
                className="tap-press w-full min-h-[44px] rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-[13px] font-semibold flex items-center justify-center gap-1.5"
              >
                <Play className="w-4 h-4" />
                {t('routines.startRoutine')}
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Routine Builder Modal */}
      {showBuilder && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={(e) => void handleSave(e)}
            className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-t-[28px] sm:rounded-[28px] border border-[var(--ef-border)] bg-[var(--ef-canvas)] p-5 pb-safe space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-editorial text-[22px] font-semibold">{t('routines.newRoutine')}</h3>
              <button
                type="button"
                onClick={() => setShowBuilder(false)}
                className="tap-press w-9 h-9 rounded-full border border-[var(--ef-border)] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={tx('routinesUI.namePlaceholder')}
              className="w-full min-h-[44px] rounded-xl border border-[var(--ef-border)] bg-[var(--ef-surface)] px-3.5 text-[14px]"
            />

            <div className="grid grid-cols-4 gap-1.5">
              {(['morning', 'afternoon', 'evening', 'anytime'] as const).map((tod) => (
                <button
                  key={tod}
                  type="button"
                  onClick={() => setTimeOfDay(tod)}
                  className={`tap-press min-h-[36px] rounded-full text-[12px] border ${
                    timeOfDay === tod
                      ? 'bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] border-transparent font-medium'
                      : 'border-[var(--ef-border)] text-[var(--ef-ink-secondary)]'
                  }`}
                >
                  {tx(
                    tod === 'morning'
                      ? 'views.morning'
                      : tod === 'afternoon'
                        ? 'views.afternoon'
                        : tod === 'evening'
                          ? 'views.evening'
                          : 'views.anytime'
                  )}
                </button>
              ))}
            </div>

            <div className="space-y-2">
              <p className="text-[11px] uppercase tracking-wider text-[var(--ef-ink-muted)]">
                {tx('routinesUI.stepsCount', { count: formatNumber(steps.length) })}
              </p>
              {steps.map((s, idx) => (
                <div key={s.id} className="rounded-xl border border-[var(--ef-border)] bg-[var(--ef-surface)] p-2.5 space-y-2">
                  <div className="flex items-center gap-2">
                    <span className="text-[12px] text-[var(--ef-ink-muted)] w-4">{idx + 1}.</span>
                    <input
                      type="text"
                      value={s.title}
                      onChange={(e) =>
                        setSteps((prev) => prev.map((x) => (x.id === s.id ? { ...x, title: e.target.value } : x)))
                      }
                      className="flex-1 bg-transparent text-[13px] outline-none"
                    />
                    <span className="text-[11px] text-[var(--ef-coral)] tabular-nums">
                      {formatNumber(Math.round(s.durationSec / 60))}m
                    </span>
                    <button
                      type="button"
                      onClick={() => setSteps((prev) => prev.filter((x) => x.id !== s.id))}
                      aria-label={t('action.delete')}
                      className="text-[var(--ef-ink-muted)] p-1"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  {habits.length > 0 && (
                    <select
                      value={s.linkedHabitId ?? ''}
                      onChange={(e) =>
                        setSteps((prev) =>
                          prev.map((x) => (x.id === s.id ? { ...x, linkedHabitId: e.target.value || null } : x))
                        )
                      }
                      className="w-full rounded-lg border border-[var(--ef-border)] bg-[var(--ef-canvas)] px-2 py-1 text-[11px] text-[var(--ef-ink-secondary)]"
                    >
                      <option value="">{tx('focusUI.noLinkedHabit')}</option>
                      {habits.filter((h) => h.status !== 'archived').map((h) => (
                        <option key={h.id} value={h.id}>{tx('routinesUI.linkHabit', { name: h.name })}</option>
                      ))}
                    </select>
                  )}
                </div>
              ))}

              <div className="flex gap-2">
                <input
                  type="text"
                  value={newStepTitle}
                  onChange={(e) => setNewStepTitle(e.target.value)}
                  placeholder={tx('routinesUI.addStepPlaceholder')}
                  className="flex-1 min-h-[40px] rounded-xl border border-[var(--ef-border)] bg-[var(--ef-surface)] px-3 text-[13px]"
                />
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={newStepMins}
                  onChange={(e) => setNewStepMins(Number(e.target.value))}
                  className="w-16 min-h-[40px] rounded-xl border border-[var(--ef-border)] bg-[var(--ef-surface)] px-2 text-center text-[13px] tabular-nums"
                />
                <button
                  type="button"
                  onClick={addStep}
                  className="tap-press min-h-[40px] px-3 rounded-xl border border-[var(--ef-border)] text-[13px]"
                >
                  Add
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isPending('routine_save_new') || steps.length === 0}
              className="tap-press w-full min-h-[48px] rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-[14px] font-semibold disabled:opacity-50"
            >
              {isPending('routine_save_new') ? 'Saving…' : 'Save routine'}
            </button>
          </form>
        </div>
      )}

      {/* Guided Routine Fullscreen Runner */}
      {activeRoutine && (
        <div className="fixed inset-0 z-50 bg-[var(--ef-canvas)] flex flex-col justify-between p-6 pt-safe pb-safe">
          <div className="flex items-center justify-between max-w-md mx-auto w-full">
            <div>
              <p className="text-[11px] uppercase tracking-wider text-[var(--ef-coral)]">{activeRoutine.name}</p>
              <p className="text-[12px] text-[var(--ef-ink-secondary)]">
                {tx('c.rtnStepOf', { current: stepIndex + 1, total: activeRoutine.steps.length })}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setActiveRoutine(null);
                setDeadlineMs(null);
              }}
              aria-label={tx('f.routineExitAria')}
              className="tap-press w-10 h-10 rounded-full border border-[var(--ef-border)] flex items-center justify-center"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="max-w-md mx-auto w-full text-center space-y-6 my-auto">
            <h2 className="font-editorial text-[34px] leading-tight font-semibold">
              {activeRoutine.steps[stepIndex]?.title}
            </h2>
            <p className="font-editorial text-[64px] tabular-nums tracking-tight text-[var(--ef-ink)]">
              {formatClock(remainingSec)}
            </p>
            <div className="w-full h-1.5 rounded-full bg-[var(--ef-elevated)] overflow-hidden">
              <div
                className="h-full bg-[var(--ef-coral)] transition-all"
                style={{ width: `${((stepIndex + 1) / activeRoutine.steps.length) * 100}%` }}
              />
            </div>
          </div>

          <div className="max-w-md mx-auto w-full flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={togglePause}
              className="tap-press w-14 h-14 rounded-full border border-[var(--ef-border)] bg-[var(--ef-surface)] flex items-center justify-center"
              aria-label={paused ? 'Resume' : 'Pause'}
            >
              {paused ? <Play className="w-5 h-5" /> : <Pause className="w-5 h-5" />}
            </button>
            <button
              type="button"
              disabled={isPending(`routine_complete_${activeRoutine.id}`)}
              onClick={() => void advanceStep(true)}
              className="tap-press flex-1 min-h-[54px] rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-[15px] font-semibold flex items-center justify-center gap-2"
            >
              <Check className="w-5 h-5" />
              {stepIndex + 1 >= activeRoutine.steps.length ? 'Finish routine' : 'Complete step'}
            </button>
            <button
              type="button"
              onClick={() => void advanceStep(false)}
              className="tap-press w-14 h-14 rounded-full border border-[var(--ef-border)] bg-[var(--ef-surface)] flex items-center justify-center"
              aria-label={tx('f.routineSkipStepAria')}
            >
              <SkipForward className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={tx('f.routineDeleteTitle')}
        description={deleteTarget ? `Remove "${deleteTarget.name}" permanently?` : ''}
        confirmLabel={tx('c.delete')}
        destructive
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) void removeRoutine(deleteTarget.id);
          setDeleteTarget(null);
        }}
      />
    </div>
  );
};
