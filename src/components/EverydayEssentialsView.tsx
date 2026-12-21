import React, { useMemo, useState } from 'react';
import { Check, Play, Plus } from 'lucide-react';
import {
  EVERYDAY_ESSENTIALS,
  GUIDED_ACTIVITIES,
  type EssentialCategory,
  type GuidedActivity,
} from '../core';
import { useApp } from '../context/AppContext';
import { useWellness } from '../context/WellnessContext';
import { HabitIcon } from './AppIcons';
import { GuidedActivityPlayer } from './GuidedActivityPlayer';

const CATEGORIES: Array<{ id: 'all' | EssentialCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'water', label: 'Water' },
  { id: 'exercise', label: 'Exercise' },
  { id: 'sleep', label: 'Sleep' },
  { id: 'hygiene', label: 'Hygiene' },
];

export const EverydayEssentialsView: React.FC = () => {
  const { habits } = useApp();
  const { activateEssentialHabit, markGuidedActivityComplete } = useWellness();
  const [cat, setCat] = useState<'all' | EssentialCategory>('all');
  const [addingId, setAddingId] = useState<string | null>(null);
  const [activeActivity, setActiveActivity] = useState<GuidedActivity | null>(null);

  const activeNames = useMemo(
    () => new Set(habits.filter((h) => h.status !== 'archived').map((h) => h.name.trim().toLowerCase())),
    [habits]
  );

  const list = useMemo(
    () => EVERYDAY_ESSENTIALS.filter((e) => cat === 'all' || e.category === cat),
    [cat]
  );

  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-editorial text-[24px] font-semibold leading-tight">Everyday essentials</h2>
        <p className="text-[12px] text-[var(--ef-ink-secondary)] mt-0.5">
          Optional foundations you can activate anytime — nothing is forced onto your schedule.
        </p>
      </div>

      <div className="flex gap-1 p-1 rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)] overflow-x-auto no-scrollbar">
        {CATEGORIES.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setCat(c.id)}
            className={`tap-press flex-1 min-w-[56px] min-h-[34px] px-2.5 rounded-xl text-[12px] font-medium whitespace-nowrap ${
              cat === c.id ? 'bg-[var(--ef-elevated)] text-[var(--ef-ink)]' : 'text-[var(--ef-ink-secondary)]'
            }`}
          >
            {c.label}
          </button>
        ))}
      </div>

      <div className="space-y-2.5">
        {list.map((ess) => {
          const added = activeNames.has(ess.name.trim().toLowerCase());
          const linkedAct = ess.linkedActivityId
            ? GUIDED_ACTIVITIES.find((a) => a.id === ess.linkedActivityId) ?? null
            : null;
          return (
            <div
              key={ess.id}
              className="rounded-[20px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-3.5 flex items-center gap-3"
            >
              <span className="w-10 h-10 rounded-xl bg-[var(--ef-elevated)] flex items-center justify-center shrink-0">
                <HabitIcon name={ess.icon} className="w-[18px] h-[18px]" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="font-editorial text-[16px] font-semibold leading-tight truncate">{ess.name}</div>
                <div className="text-[11px] text-[var(--ef-ink-secondary)] truncate mt-0.5">
                  {ess.period} · {ess.targetValue} {ess.targetUnit}
                  {ess.suggestedReminderTime ? ` · ${ess.suggestedReminderTime}` : ''}
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {linkedAct && (
                  <button
                    type="button"
                    onClick={() => setActiveActivity(linkedAct)}
                    aria-label={`Preview ${linkedAct.title}`}
                    className="tap-press w-9 h-9 rounded-full border border-[var(--ef-border)] flex items-center justify-center text-[var(--ef-ink-secondary)]"
                  >
                    <Play className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  disabled={added || addingId === ess.id}
                  onClick={async () => {
                    setAddingId(ess.id);
                    try {
                      await activateEssentialHabit(ess);
                    } finally {
                      setAddingId(null);
                    }
                  }}
                  aria-label={added ? `${ess.name} added` : `Add ${ess.name}`}
                  className={`tap-press w-9 h-9 rounded-full border flex items-center justify-center ${
                    added
                      ? 'bg-[var(--ef-elevated)] border-[var(--ef-border)] text-[var(--ef-coral)]'
                      : 'border-[var(--ef-border)] text-[var(--ef-ink)] hover:border-[var(--ef-coral)]'
                  }`}
                >
                  {added ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <GuidedActivityPlayer
        activity={activeActivity}
        onClose={() => setActiveActivity(null)}
        onComplete={markGuidedActivityComplete}
      />
    </div>
  );
};
