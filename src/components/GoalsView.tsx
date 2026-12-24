import React, { useState } from 'react';
import { Check, Plus, Target, Trash2, X } from 'lucide-react';
import { calculateGoalProgress, generateSafeId, type Goal, type GoalMilestone, type HabitCategoryId } from '../core';
import { useApp } from '../context/AppContext';
import { useCelebration } from '../context/CelebrationContext';
import { useFeatures } from '../context/FeaturesContext';
import { useI18n } from '../context/I18nContext';
import { ConfirmDialog } from './ConfirmDialog';

const GOAL_CATEGORIES: HabitCategoryId[] = [
  'learning',
  'productivity',
  'growth',
  'mindfulness',
  'activity',
  'reading',
  'creativity',
  'custom',
];

export const GoalsView: React.FC = () => {
  const { habits } = useApp();
  const { t, tx, formatDate, formatNumber } = useI18n();
  const { triggerCelebration } = useCelebration();
  const { goals, upsertGoal, removeGoal, isPending } = useFeatures();

  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState<HabitCategoryId>('growth');
  const [goalType, setGoalType] = useState<'measurable' | 'milestone'>('measurable');
  const [targetValue, setTargetValue] = useState(12);
  const [unit, setUnit] = useState('books');
  const [deadline, setDeadline] = useState('');
  const [milestones, setMilestones] = useState<GoalMilestone[]>([]);
  const [milestoneDraft, setMilestoneDraft] = useState('');
  const [linkedHabitIds, setLinkedHabitIds] = useState<string[]>([]);
  const [goalError, setGoalError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Goal | null>(null);

  const resetForm = () => {
    setName('');
    setDescription('');
    setCategoryId('growth');
    setGoalType('measurable');
    setTargetValue(12);
    setUnit('books');
    setDeadline('');
    setMilestones([]);
    setMilestoneDraft('');
    setLinkedHabitIds([]);
    setGoalError(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    if (goalType === 'milestone' && milestones.length === 0) {
      setGoalError(t('goals.milestoneRequired'));
      return;
    }
    setGoalError(null);
    const ok = await upsertGoal({
      name: name.trim(),
      description: description.trim(),
      categoryId,
      goalType,
      targetValue: goalType === 'measurable' ? Math.max(1, targetValue) : milestones.length,
      currentValue: 0,
      unit: goalType === 'measurable' ? unit.trim() : 'milestones',
      deadline: deadline || null,
      milestones: goalType === 'milestone' ? milestones : [],
      linkedHabitIds,
      status: 'active',
    });
    if (ok) {
      resetForm();
      setShowForm(false);
    }
  };

  const incrementMeasurable = (goal: Goal, delta: number) => {
    const nextVal = Math.max(0, Math.min(goal.targetValue, goal.currentValue + delta));
    const status: Goal['status'] = nextVal >= goal.targetValue ? 'completed' : 'active';
    if (status === 'completed' && goal.status !== 'completed') {
      triggerCelebration({
        trigger: 'goal_completed',
        level: 'major',
        subtitle: goal.name,
        dedupeKey: `goal_${goal.id}`,
      });
    }
    void upsertGoal(
      {
        name: goal.name,
        description: goal.description,
        categoryId: goal.categoryId,
        goalType: goal.goalType,
        targetValue: goal.targetValue,
        currentValue: nextVal,
        unit: goal.unit,
        deadline: goal.deadline,
        milestones: goal.milestones,
        linkedHabitIds: goal.linkedHabitIds,
        status,
      },
      goal.id
    );
  };

  const toggleMilestone = (goal: Goal, msId: string) => {
    const nextMs = goal.milestones.map((m) => (m.id === msId ? { ...m, completed: !m.completed } : m));
    const doneCount = nextMs.filter((m) => m.completed).length;
    const status: Goal['status'] = nextMs.length > 0 && doneCount === nextMs.length ? 'completed' : 'active';
    if (status === 'completed' && goal.status !== 'completed') {
      triggerCelebration({
        trigger: 'goal_completed',
        level: 'major',
        subtitle: goal.name,
        dedupeKey: `goal_${goal.id}`,
      });
    }
    void upsertGoal(
      {
        name: goal.name,
        description: goal.description,
        categoryId: goal.categoryId,
        goalType: goal.goalType,
        targetValue: nextMs.length,
        currentValue: doneCount,
        unit: goal.unit,
        deadline: goal.deadline,
        milestones: nextMs,
        linkedHabitIds: goal.linkedHabitIds,
        status,
      },
      goal.id
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-editorial text-[24px] font-semibold leading-tight">{tx('c.glsTitle')}</h2>
          <p className="text-[12px] text-[var(--ef-ink-secondary)] mt-0.5">
            {tx('c.glsSub')}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm(true)}
          className="tap-press min-h-[40px] px-3.5 rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-[13px] font-semibold flex items-center gap-1.5 shrink-0"
        >
          <Plus className="w-4 h-4" />
          {tx('goalsUI.addGoal')}
        </button>
      </div>

      {goals.length === 0 ? (
        <div className="rounded-[24px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-6 text-center space-y-2">
          <Target className="w-6 h-6 text-[var(--ef-ink-muted)] mx-auto" />
          <p className="text-[14px] font-medium">{tx('goalsUI.emptyTitle')}</p>
          <p className="text-[12px] text-[var(--ef-ink-secondary)]">
            {tx('goalsUI.emptyDesc')}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {goals.map((goal) => {
            const pct = calculateGoalProgress(goal);
            return (
              <div
                key={goal.id}
                className="rounded-[22px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="font-editorial text-[19px] font-semibold leading-snug">{goal.name}</h3>
                    <p className="text-[12px] text-[var(--ef-ink-secondary)] capitalize">
                      {goal.categoryId}
                      {goal.deadline ? ` · ${tx('goalsUI.targetLabel', { date: formatDate(goal.deadline) })}` : ''}
                      {goal.status === 'completed' ? ` · ${tx('views.completed')}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[13px] font-semibold tabular-nums text-[var(--ef-coral)]">{formatNumber(pct)}%</span>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(goal)}
                      aria-label={`${t('action.delete')} ${goal.name}`}
                      className="tap-press w-8 h-8 rounded-full border border-[var(--ef-border)] flex items-center justify-center text-[var(--ef-ink-secondary)]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="w-full h-1.5 rounded-full bg-[var(--ef-elevated)] overflow-hidden">
                  <div className="h-full bg-[var(--ef-coral)] transition-all" style={{ width: `${pct}%` }} />
                </div>

                {goal.goalType === 'measurable' ? (
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[13px] tabular-nums text-[var(--ef-ink-secondary)]">
                      {goal.currentValue} / {goal.targetValue} {goal.unit}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isPending(`goal_save_${goal.id}`) || goal.currentValue <= 0}
                        onClick={() => incrementMeasurable(goal, -1)}
                        className="tap-press w-9 h-9 rounded-full border border-[var(--ef-border)] text-base disabled:opacity-40"
                      >
                        −
                      </button>
                      <button
                        type="button"
                        disabled={isPending(`goal_save_${goal.id}`) || goal.currentValue >= goal.targetValue}
                        onClick={() => incrementMeasurable(goal, 1)}
                        className="tap-press w-9 h-9 rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-base font-semibold disabled:opacity-40"
                      >
                        +
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-1.5 pt-1">
                    {goal.milestones.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        disabled={isPending(`goal_save_${goal.id}`)}
                        onClick={() => toggleMilestone(goal, m.id)}
                        className="tap-press w-full flex items-center gap-2.5 text-start py-1"
                      >
                        <span
                          className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                            m.completed
                              ? 'bg-[var(--ef-check-bg)] border-transparent text-[var(--ef-check-fg)]'
                              : 'border-[var(--ef-border)]'
                          }`}
                        >
                          {m.completed && <Check className="w-3.5 h-3.5" />}
                        </span>
                        <span className={`text-[13px] ${m.completed ? 'line-through text-[var(--ef-ink-muted)]' : ''}`}>
                          {m.title}
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                {goal.linkedHabitIds.length > 0 && (
                  <p className="text-[11px] text-[var(--ef-ink-muted)] pt-1 border-t border-[var(--ef-border)]/50">
                    {tx('goalsUI.linked')}{' '}
                    {goal.linkedHabitIds
                      .map((id) => habits.find((h) => h.id === id)?.name)
                      .filter(Boolean)
                      .join(', ')}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Goal Builder Sheet */}
      {showForm && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={(e) => void handleSave(e)}
            className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-t-[28px] sm:rounded-[28px] border border-[var(--ef-border)] bg-[var(--ef-canvas)] p-5 pb-safe space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-editorial text-[22px] font-semibold">{tx('goalsUI.createGoal')}</h3>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                aria-label={t('action.close')}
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
              placeholder={tx('f.goalTitlePlaceholder')}
              className="w-full min-h-[44px] rounded-xl border border-[var(--ef-border)] bg-[var(--ef-surface)] px-3.5 text-[14px]"
            />

            <div className="grid grid-cols-2 gap-2">
              {(['measurable', 'milestone'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => {
                    setGoalType(t);
                    setGoalError(null);
                  }}
                  className={`tap-press min-h-[40px] rounded-full border text-[13px] capitalize ${
                    goalType === t
                      ? 'bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] border-transparent font-semibold'
                      : 'border-[var(--ef-border)] text-[var(--ef-ink-secondary)]'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>

            {goalType === 'measurable' ? (
              <div className="grid grid-cols-2 gap-2.5">
                <label className="block">
                  <span className="text-[11px] text-[var(--ef-ink-muted)] block mb-1">{tx('c.glsTarget')}</span>
                  <input
                    type="number"
                    min={1}
                    max={100000}
                    value={targetValue}
                    onChange={(e) => setTargetValue(Number(e.target.value))}
                    className="w-full min-h-[42px] rounded-xl border border-[var(--ef-border)] bg-[var(--ef-surface)] px-3 text-[14px] tabular-nums"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] text-[var(--ef-ink-muted)] block mb-1">{tx('c.glsUnit')}</span>
                  <input
                    type="text"
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    placeholder={tx('f.goalUnitPlaceholder')}
                    className="w-full min-h-[42px] rounded-xl border border-[var(--ef-border)] bg-[var(--ef-surface)] px-3 text-[14px]"
                  />
                </label>
              </div>
            ) : (
              <div className="space-y-2">
                {milestones.map((m) => (
                  <div key={m.id} className="flex items-center justify-between rounded-xl border border-[var(--ef-border)] bg-[var(--ef-surface)] px-3 py-2 text-[13px]">
                    <span>{m.title}</span>
                    <button
                      type="button"
                      onClick={() => setMilestones((prev) => prev.filter((x) => x.id !== m.id))}
                    >
                      <X className="w-3.5 h-3.5 text-[var(--ef-ink-muted)]" />
                    </button>
                  </div>
                ))}
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={milestoneDraft}
                    onChange={(e) => setMilestoneDraft(e.target.value)}
                    placeholder={tx('f.goalMilestonePlaceholder')}
                    className="flex-1 min-h-[40px] rounded-xl border border-[var(--ef-border)] bg-[var(--ef-surface)] px-3 text-[13px]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!milestoneDraft.trim() || milestones.length >= 20) return;
                      setMilestones((prev) => [...prev, { id: generateSafeId('ms'), title: milestoneDraft.trim(), completed: false }]);
                      setMilestoneDraft('');
                      setGoalError(null);
                    }}
                    className="tap-press min-h-[40px] px-3 rounded-xl border border-[var(--ef-border)] text-[13px]"
                  >
                    {tx('c.add')}
                  </button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <label className="block">
                <span className="text-[11px] text-[var(--ef-ink-muted)] block mb-1">{tx('c.category')}</span>
                <select
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value as HabitCategoryId)}
                  className="w-full min-h-[42px] rounded-xl border border-[var(--ef-border)] bg-[var(--ef-surface)] px-2.5 text-[13px] capitalize"
                >
                  {GOAL_CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-[11px] text-[var(--ef-ink-muted)] block mb-1">{tx('f.goalDeadlineOpt')}</span>
                <input
                  type="date"
                  value={deadline}
                  onChange={(e) => setDeadline(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-[var(--ef-border)] bg-[var(--ef-surface)] px-2.5 text-[13px]"
                />
              </label>
            </div>

            {habits.filter((h) => h.status !== 'archived').length > 0 && (
              <div className="space-y-1.5">
                <span className="text-[11px] text-[var(--ef-ink-muted)] block">{tx('f.goalLinkHabitsOpt')}</span>
                <div className="flex flex-wrap gap-1.5">
                  {habits.filter((h) => h.status !== 'archived').map((h) => {
                    const active = linkedHabitIds.includes(h.id);
                    return (
                      <button
                        key={h.id}
                        type="button"
                        onClick={() =>
                          setLinkedHabitIds((prev) =>
                            prev.includes(h.id) ? prev.filter((x) => x !== h.id) : [...prev, h.id].slice(0, 10)
                          )
                        }
                        className={`tap-press min-h-[30px] px-2.5 rounded-full text-[11px] border ${
                          active
                            ? 'bg-[var(--ef-coral)]/20 border-[var(--ef-coral)] text-[var(--ef-ink)]'
                            : 'border-[var(--ef-border)] text-[var(--ef-ink-secondary)]'
                        }`}
                      >
                        {h.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {goalError && (
              <div className="rounded-xl border border-[#A64236]/40 bg-[#A64236]/15 px-3 py-2 text-xs text-[var(--ef-ink)]">
                {goalError}
              </div>
            )}

            <button
              type="submit"
              disabled={isPending('goal_save_new')}
              className="tap-press w-full min-h-[48px] rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-[14px] font-semibold disabled:opacity-50"
            >
              {isPending('goal_save_new') ? 'Saving…' : 'Save goal'}
            </button>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={tx('f.goalDeleteTitle')}
        description={deleteTarget ? `Remove "${deleteTarget.name}" permanently?` : ''}
        confirmLabel={tx('c.delete')}
        destructive
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) void removeGoal(deleteTarget.id);
          setDeleteTarget(null);
        }}
      />
    </div>
  );
};
