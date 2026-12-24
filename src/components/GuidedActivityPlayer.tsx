import React, { useEffect, useMemo, useState } from 'react';
import { Check, Pause, Play, ShieldAlert, SkipForward, X } from 'lucide-react';
import {
  getLocalizedGuidedActivity,
  getLocalizedWorkoutMeta,
  resolveGuidedActivitySteps,
  type GuidedActivity,
} from '../core';
import { useI18n } from '../context/I18nContext';
import { ExerciseIllustration } from './ExerciseIllustration';

interface GuidedActivityPlayerProps {
  activity: GuidedActivity | null;
  onClose: () => void;
  onComplete: (activity: GuidedActivity) => Promise<void>;
}

export const GuidedActivityPlayer: React.FC<GuidedActivityPlayerProps> = ({
  activity,
  onClose,
  onComplete,
}) => {
  const { language, tx, formatNumber } = useI18n();
  const steps = useMemo(() => (activity ? resolveGuidedActivitySteps(activity) : []), [activity]);
  const [stepIdx, setStepIdx] = useState(0);
  const [remainingSec, setRemainingSec] = useState(60);
  const [paused, setPaused] = useState(false);
  const [deadlineMs, setDeadlineMs] = useState<number | null>(null);
  const [finishing, setFinishing] = useState(false);

  useEffect(() => {
    if (!activity || steps.length === 0) return;
    setStepIdx(0);
    const dur = steps[0].durationSec;
    setRemainingSec(dur);
    setPaused(false);
    setDeadlineMs(Date.now() + dur * 1000);
  }, [activity, steps]);

  useEffect(() => {
    if (!activity || paused || deadlineMs === null) return;
    const id = window.setInterval(() => {
      setRemainingSec(Math.max(0, Math.ceil((deadlineMs - Date.now()) / 1000)));
    }, 250);
    return () => window.clearInterval(id);
  }, [activity, paused, deadlineMs]);

  if (!activity || steps.length === 0) return null;
  const current = steps[stepIdx] ?? steps[0];
  const isLast = stepIdx >= steps.length - 1;
  const progressPct = Math.round(((stepIdx + 1) / steps.length) * 100);
  const locAct = getLocalizedGuidedActivity(language, activity.id, {
    title: activity.title,
    subtitle: activity.subtitle,
  });

  const formatClock = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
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

  const handleNext = async () => {
    if (!isLast) {
      const next = stepIdx + 1;
      setStepIdx(next);
      setPaused(false);
      setRemainingSec(steps[next].durationSec);
      setDeadlineMs(Date.now() + steps[next].durationSec * 1000);
      return;
    }
    setFinishing(true);
    try {
      await onComplete(activity);
      onClose();
    } finally {
      setFinishing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full max-w-md max-h-[92vh] overflow-y-auto rounded-t-[28px] sm:rounded-[28px] border border-[var(--ef-border)] bg-[var(--ef-canvas)] p-5 pb-safe space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] uppercase tracking-wider text-[var(--ef-coral)]">
              {tx('guidedUI.stepOfDiff', {
                current: formatNumber(stepIdx + 1),
                total: formatNumber(steps.length),
                difficulty: getLocalizedWorkoutMeta(language, current.difficulty),
              })}
            </p>
            <h2 className="font-editorial text-[24px] font-semibold leading-tight truncate">{locAct.title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={tx('guidedUI.closeAria')}
            className="tap-press w-9 h-9 rounded-full border border-[var(--ef-border)] flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Step progress track */}
        <div className="w-full h-1.5 rounded-full bg-[var(--ef-bar-track)] overflow-hidden">
          <div
            className="h-full rounded-full bg-[var(--ef-coral)] transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <ExerciseIllustration pose={current.illustration} className="w-full h-40" />

        <div className="flex items-baseline justify-between gap-2">
          <div>
            <h3 className="font-editorial text-[20px] font-semibold">{current.name}</h3>
            <p className="text-[12px] text-[var(--ef-ink-secondary)]">{current.repsLabel}</p>
          </div>
          <span className="font-editorial text-[28px] font-semibold tabular-nums text-[var(--ef-ink)]">
            {formatClock(remainingSec)}
          </span>
        </div>

        <ol className="space-y-1.5 rounded-[18px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-3.5 text-[13px] text-[var(--ef-ink-secondary)] list-decimal list-inside">
          {current.instructions.map((line, i) => (
            <li key={i} className="leading-relaxed">
              <span className="text-[var(--ef-ink)]">{line}</span>
            </li>
          ))}
        </ol>

        <div className="flex items-start gap-2 text-[12px] text-[var(--ef-ink-secondary)] rounded-xl bg-[var(--ef-bg)] border border-[var(--ef-border)]/70 p-3">
          <ShieldAlert className="w-4 h-4 text-[var(--ef-coral)] shrink-0 mt-0.5" />
          <span>{current.safetyGuidance}</span>
        </div>

        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <button
            type="button"
            onClick={togglePause}
            className="tap-press min-h-[48px] rounded-full border border-[var(--ef-border)] bg-[var(--ef-surface)] text-[14px] font-medium flex items-center justify-center gap-2"
          >
            {paused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
            {paused ? tx('guidedUI.resume') : tx('guidedUI.pause')}
          </button>
          <button
            type="button"
            disabled={finishing}
            onClick={() => void handleNext()}
            className="tap-press min-h-[48px] rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-[14px] font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {isLast ? <Check className="w-4 h-4" /> : <SkipForward className="w-4 h-4 hm-rtl-flip" />}
            {isLast ? (finishing ? tx('guidedUI.savingBtn') : tx('guidedUI.completeShort')) : tx('guidedUI.nextStep')}
          </button>
        </div>
      </div>
    </div>
  );
};
