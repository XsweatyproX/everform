import React, { useEffect, useState } from 'react';
import { Check, Info, X } from 'lucide-react';
import {
  ACTIVITY_PREFERENCE_OPTIONS,
  AGE_RANGE_OPTIONS,
  getPersonalizedWellnessGuidance,
  type ActivityLevel,
  type AgeRange,
} from '../core';
import { useWellness } from '../context/WellnessContext';

export const WellnessProfileSheet: React.FC<{ open: boolean; onClose: () => void }> = ({
  open,
  onClose,
}) => {
  const { wellnessProfile, weeklySteps, updateWellnessProfile, isPending } = useWellness();

  const [ageRange, setAgeRange] = useState<AgeRange>(wellnessProfile.ageRange);
  const [activityLevel, setActivityLevel] = useState<ActivityLevel>(wellnessProfile.activityLevel);
  const [preferredActivities, setPreferredActivities] = useState<string[]>(wellnessProfile.preferredActivities);
  const [dailyWaterGoalMl, setDailyWaterGoalMl] = useState(wellnessProfile.dailyWaterGoalMl);
  const [dailyStepGoal, setDailyStepGoal] = useState(wellnessProfile.dailyStepGoal);
  const [stepGoalEnabled, setStepGoalEnabled] = useState(wellnessProfile.stepGoalEnabled);
  const [waterGoalEnabled, setWaterGoalEnabled] = useState(wellnessProfile.waterGoalEnabled);
  const [preferredBedtime, setPreferredBedtime] = useState(wellnessProfile.preferredBedtime);
  const [preferredWakeTime, setPreferredWakeTime] = useState(wellnessProfile.preferredWakeTime);
  const [accessibilityNote, setAccessibilityNote] = useState(wellnessProfile.accessibilityNote);

  useEffect(() => {
    if (!open) return;
    setAgeRange(wellnessProfile.ageRange);
    setActivityLevel(wellnessProfile.activityLevel);
    setPreferredActivities(wellnessProfile.preferredActivities);
    setDailyWaterGoalMl(wellnessProfile.dailyWaterGoalMl);
    setDailyStepGoal(wellnessProfile.dailyStepGoal);
    setStepGoalEnabled(wellnessProfile.stepGoalEnabled);
    setWaterGoalEnabled(wellnessProfile.waterGoalEnabled);
    setPreferredBedtime(wellnessProfile.preferredBedtime);
    setPreferredWakeTime(wellnessProfile.preferredWakeTime);
    setAccessibilityNote(wellnessProfile.accessibilityNote);
  }, [open, wellnessProfile]);

  if (!open) return null;

  const previewGuidance = getPersonalizedWellnessGuidance(
    { ageRange, activityLevel },
    weeklySteps.averageSteps
  );

  const toggleActivity = (item: string) => {
    setPreferredActivities((prev) =>
      prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item].slice(0, 12)
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateWellnessProfile({
      ageRange,
      activityLevel,
      preferredActivities,
      dailyWaterGoalMl,
      dailyStepGoal,
      stepGoalEnabled,
      waterGoalEnabled,
      preferredBedtime,
      preferredWakeTime,
      accessibilityNote,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <form
        onSubmit={(e) => void handleSave(e)}
        className="w-full max-w-md max-h-[92vh] overflow-y-auto rounded-t-[28px] sm:rounded-[28px] border border-[var(--ef-border)] bg-[var(--ef-canvas)] p-5 pb-safe space-y-5"
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-editorial text-[24px] font-semibold">Wellness profile</h2>
            <p className="text-[12px] text-[var(--ef-ink-secondary)]">Age range only — no exact birth date stored</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close wellness profile"
            className="tap-press w-9 h-9 rounded-full border border-[var(--ef-border)] flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-2">
          <label className="text-[12px] font-medium text-[var(--ef-ink-secondary)]">Age range</label>
          <select
            value={ageRange}
            onChange={(e) => setAgeRange(e.target.value as AgeRange)}
            className="w-full min-h-[44px] rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)] px-3.5 text-[14px]"
          >
            {AGE_RANGE_OPTIONS.map((o) => (
              <option key={o.id} value={o.id}>{o.label}</option>
            ))}
          </select>
        </div>

        <div className="space-y-2">
          <span className="text-[12px] font-medium text-[var(--ef-ink-secondary)] block">Current pace</span>
          <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)]">
            {(['gentle', 'moderate', 'active'] as ActivityLevel[]).map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setActivityLevel(lvl)}
                className={`tap-press min-h-[38px] rounded-xl text-[13px] capitalize ${
                  activityLevel === lvl
                    ? 'bg-[var(--ef-elevated)] font-semibold text-[var(--ef-ink)]'
                    : 'text-[var(--ef-ink-secondary)]'
                }`}
              >
                {lvl}
              </button>
            ))}
          </div>
        </div>

        {/* Non-prescriptive rationale box */}
        <div className="rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)] p-3.5 space-y-2 text-[12px]">
          <div className="flex items-start gap-2 text-[var(--ef-ink-secondary)]">
            <Info className="w-4 h-4 text-[var(--ef-coral)] shrink-0 mt-0.5" />
            <p>{previewGuidance.stepRationale}</p>
          </div>
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={() => setDailyStepGoal(previewGuidance.suggestedStepGoal)}
              className="tap-press px-3 min-h-[32px] rounded-full border border-[var(--ef-border)] text-[11px] font-medium"
            >
              Use {previewGuidance.suggestedStepGoal.toLocaleString()} steps
            </button>
            <button
              type="button"
              onClick={() => setDailyWaterGoalMl(previewGuidance.suggestedWaterMl)}
              className="tap-press px-3 min-h-[32px] rounded-full border border-[var(--ef-border)] text-[11px] font-medium"
            >
              Use {previewGuidance.suggestedWaterMl} ml water
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <label className="space-y-1.5">
            <span className="text-[12px] text-[var(--ef-ink-secondary)] block">Daily step goal</span>
            <input
              type="number"
              min={500}
              max={50000}
              step={250}
              value={dailyStepGoal}
              onChange={(e) => setDailyStepGoal(Number(e.target.value) || 0)}
              className="w-full min-h-[42px] rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)] px-3 text-[14px] tabular-nums"
            />
          </label>
          <label className="space-y-1.5">
            <span className="text-[12px] text-[var(--ef-ink-secondary)] block">Water goal (ml)</span>
            <input
              type="number"
              min={250}
              max={8000}
              step={100}
              value={dailyWaterGoalMl}
              onChange={(e) => setDailyWaterGoalMl(Number(e.target.value) || 0)}
              className="w-full min-h-[42px] rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)] px-3 text-[14px] tabular-nums"
            />
          </label>
        </div>

        <div className="flex flex-col gap-2 text-[13px]">
          <label className="flex items-center justify-between gap-3">
            <span>Show daily step goal</span>
            <input
              type="checkbox"
              checked={stepGoalEnabled}
              onChange={(e) => setStepGoalEnabled(e.target.checked)}
              className="w-5 h-5 accent-[var(--ef-coral)]"
            />
          </label>
          <label className="flex items-center justify-between gap-3">
            <span>Show daily hydration goal</span>
            <input
              type="checkbox"
              checked={waterGoalEnabled}
              onChange={(e) => setWaterGoalEnabled(e.target.checked)}
              className="w-5 h-5 accent-[var(--ef-coral)]"
            />
          </label>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <label className="space-y-1.5">
            <span className="text-[12px] text-[var(--ef-ink-secondary)] block">Preferred bedtime</span>
            <input
              type="time"
              value={preferredBedtime}
              onChange={(e) => setPreferredBedtime(e.target.value)}
              className="w-full min-h-[42px] rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)] px-3 text-[14px] tabular-nums"
            />
          </label>
          <label className="space-y-1.5">
            <span className="text-[12px] text-[var(--ef-ink-secondary)] block">Wake-up time</span>
            <input
              type="time"
              value={preferredWakeTime}
              onChange={(e) => setPreferredWakeTime(e.target.value)}
              className="w-full min-h-[42px] rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)] px-3 text-[14px] tabular-nums"
            />
          </label>
        </div>

        <div className="space-y-2">
          <span className="text-[12px] font-medium text-[var(--ef-ink-secondary)] block">Activities you enjoy</span>
          <div className="flex flex-wrap gap-1.5">
            {ACTIVITY_PREFERENCE_OPTIONS.map((opt) => {
              const active = preferredActivities.includes(opt);
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => toggleActivity(opt)}
                  className={`tap-press min-h-[34px] px-3 rounded-full border text-[12px] flex items-center gap-1 ${
                    active
                      ? 'border-[var(--ef-coral)] bg-[var(--ef-elevated)] text-[var(--ef-ink)] font-medium'
                      : 'border-[var(--ef-border)] text-[var(--ef-ink-secondary)]'
                  }`}
                >
                  {active && <Check className="w-3 h-3 text-[var(--ef-coral)]" />}
                  {opt}
                </button>
              );
            })}
          </div>
        </div>

        <label className="block space-y-1.5">
          <span className="text-[12px] text-[var(--ef-ink-secondary)] block">Optional accessibility or comfort note</span>
          <input
            type="text"
            maxLength={240}
            value={accessibilityNote}
            onChange={(e) => setAccessibilityNote(e.target.value)}
            placeholder="e.g., seated stretches preferred"
            className="w-full min-h-[42px] rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)] px-3.5 text-[13px]"
          />
        </label>

        <button
          type="submit"
          disabled={isPending('wellness_profile_save')}
          className="tap-press w-full min-h-[48px] rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-[14px] font-semibold disabled:opacity-60"
        >
          {isPending('wellness_profile_save') ? 'Saving…' : 'Save preferences'}
        </button>
      </form>
    </div>
  );
};
