import React, { useMemo, useState } from 'react';
import { ArrowRight, Award, Check, Dumbbell, Footprints, Moon, Share2, Sparkles, X } from 'lucide-react';
import { addDays, calculateOverallStats, computeWorkoutStats, formatVolume, getShortDateLabel } from '../core';
import { computeWeeklyWrapSummary } from '../core/trackers';
import { useApp } from '../context/AppContext';
import { useI18n } from '../context/I18nContext';
import { useWellness } from '../context/WellnessContext';
import { useWorkouts } from '../context/WorkoutContext';
import { CopyFeedbackButton } from './ui/TactileControls';

interface WeeklyFitnessWrapSheetProps {
  open: boolean;
  onClose: () => void;
}

export const WeeklyFitnessWrapSheet: React.FC<WeeklyFitnessWrapSheetProps> = ({ open, onClose }) => {
  const { profile, habits, entries, todayKey, showToast } = useApp();
  const { language, tx, formatNumber } = useI18n();
  const { weeklySteps, weeklySleep, weeklyWater } = useWellness();
  const { sessions, weightUnit, personalRecords } = useWorkouts();
  const [shared, setShared] = useState(false);

  const weekStart = addDays(todayKey, -6);
  const weekStartsOn = profile?.weekStartsOn ?? 1;

  const summary = useMemo(() => {
    const workoutStats = computeWorkoutStats(sessions, weekStart, todayKey);
    const habitStats = calculateOverallStats(habits, entries, todayKey, 7, weekStartsOn);

    const prsInWeek = Object.values(personalRecords).filter((pr) => {
      const dateStr = (pr.achievedAt || '').slice(0, 10);
      return dateStr >= weekStart && dateStr <= todayKey;
    }).length;

    const habitsCompletedInWeek = habitStats.dailySeries.reduce(
      (sum, day) => sum + day.completed,
      0
    );

    return computeWeeklyWrapSummary(
      {
        workoutsCompleted: workoutStats.workoutCount,
        totalVolumeKg: workoutStats.totalVolumeKg,
        totalSets: workoutStats.totalSets,
        workoutMinutes: workoutStats.totalMinutes,
        prsUnlocked: prsInWeek,
        totalSteps: weeklySteps.totalSteps,
        avgStepsPerDay: weeklySteps.averageSteps ?? 0,
        avgSleepMinutes: weeklySleep.averageMinutes ?? null,
        avgWaterMl: weeklyWater.averageLoggedMl ?? null,
        habitsCompleted: habitsCompletedInWeek,
        habitsRatePct: habitStats.rate7d ?? 0,
        currentStreak: habitStats.currentDailyStreak,
      },
      language
    );
  }, [
    entries,
    habits,
    language,
    personalRecords,
    sessions,
    todayKey,
    weekStart,
    weekStartsOn,
    weeklySleep.averageMinutes,
    weeklySteps.averageSteps,
    weeklySteps.totalSteps,
    weeklyWater.averageLoggedMl,
  ]);

  if (!open) return null;

  const handleShare = async () => {
    try {
      if (navigator.share) {
        await navigator.share({
          title: tx('wrapUI.shareTitle'),
          text: summary.shareText,
        });
        setShared(true);
        window.setTimeout(() => setShared(false), 2000);
        return;
      }
      await navigator.clipboard.writeText(summary.shareText);
      showToast(tx('wrapUI.copiedShareToast'));
      setShared(true);
      window.setTimeout(() => setShared(false), 2000);
    } catch {
      // User dismissed share dialog
    }
  };

  const gradeColor =
    summary.grade === 'S'
      ? 'text-[#D9B675]'
      : summary.grade === 'A'
      ? 'text-[#7EC496]'
      : summary.grade === 'B'
      ? 'text-[#89A7C2]'
      : 'text-[#D18E78]';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-xs p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-sm max-h-[92dvh] overflow-y-auto hm-scroll rounded-t-[32px] sm:rounded-[32px] hm-squircle border border-white/15 bg-gradient-to-b from-[#171815] via-[#11120F] to-[#0B0C0A] text-[#F1EFE6] p-6 space-y-5 shadow-2xl hm-sheet-in pb-safe"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.18em] text-[#D9B675] font-semibold">
            <Sparkles className="w-3.5 h-3.5" />
            {tx('wrapUI.title')}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={tx('wrapUI.closeAria')}
            className="tap-press w-9 h-9 rounded-full border border-white/15 bg-white/5 flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Hero Grade */}
        <div className="text-center py-2 space-y-1.5">
          <div className="text-xs text-white/50 tabular-nums inline-flex items-center gap-1.5">
            <span>{getShortDateLabel(weekStart, language)}</span>
            <ArrowRight className="inline w-3 h-3 hm-rtl-flip" />
            <span>{getShortDateLabel(todayKey, language)}</span>
          </div>
          <div className={`font-editorial text-[76px] font-semibold leading-none ${gradeColor}`}>
            {summary.grade}
          </div>
          <div className="font-editorial text-xl font-semibold text-white/95">
            {summary.headline}
          </div>
          <p className="text-xs text-white/55">
            {profile?.displayName
              ? tx('wrapUI.memberLast7Days', { name: profile.displayName })
              : tx('wrapUI.yourLast7Days')}
          </p>
        </div>

        {/* Story Stat Tiles */}
        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-3.5 space-y-1">
            <div className="flex items-center gap-1.5 text-[11px] text-[#D18E78]">
              <Dumbbell className="w-3.5 h-3.5" /> {tx('wrapUI.workouts')}
            </div>
            <div className="text-2xl font-semibold tabular-nums">{formatNumber(summary.workoutsCompleted)}</div>
            <div className="text-[11px] text-white/55 tabular-nums">
              {formatVolume(summary.totalVolumeKg, weightUnit, language)} ·{' '}
              {tx('wrapUI.setsCount', { count: formatNumber(summary.totalSets) })}
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-3.5 space-y-1">
            <div className="flex items-center gap-1.5 text-[11px] text-[#D9B675]">
              <Award className="w-3.5 h-3.5" /> {tx('wrapUI.habitsPrs')}
            </div>
            <div className="text-2xl font-semibold tabular-nums">{formatNumber(summary.habitsRatePct)}%</div>
            <div className="text-[11px] text-white/55 tabular-nums">
              {tx('wrapUI.streakPrs', {
                streak: formatNumber(summary.currentStreak),
                prs: formatNumber(summary.prsUnlocked),
              })}
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-3.5 space-y-1">
            <div className="flex items-center gap-1.5 text-[11px] text-[#7EC496]">
              <Footprints className="w-3.5 h-3.5" /> {tx('wrapUI.steps')}
            </div>
            <div className="text-xl font-semibold tabular-nums">{formatNumber(summary.totalSteps)}</div>
            <div className="text-[11px] text-white/55 tabular-nums">
              {tx('wrapUI.perDayAvg', { avg: formatNumber(summary.avgStepsPerDay) })}
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-3.5 space-y-1">
            <div className="flex items-center gap-1.5 text-[11px] text-[#89A7C2]">
              <Moon className="w-3.5 h-3.5" /> {tx('wrapUI.sleepAvg')}
            </div>
            <div className="text-xl font-semibold tabular-nums">
              {summary.avgSleepMinutes !== null
                ? `${formatNumber(Math.floor(summary.avgSleepMinutes / 60))}h ${formatNumber(summary.avgSleepMinutes % 60)}m`
                : '—'}
            </div>
            <div className="text-[11px] text-white/55 tabular-nums">
              {tx('wrapUI.waterSummary', {
                val: summary.avgWaterMl !== null ? `${formatNumber(summary.avgWaterMl)} ml` : '—',
              })}
            </div>
          </div>
        </div>

        {/* Share Controls */}
        <div className="flex items-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => void handleShare()}
            className="tap-press flex-1 min-h-[48px] rounded-full bg-[#D9B675] text-[#11120F] text-sm font-semibold flex items-center justify-center gap-2"
          >
            {shared ? <Check className="w-4 h-4" /> : <Share2 className="w-4 h-4" />}
            {shared ? tx('wrapUI.sharedCta') : tx('wrapUI.shareCta')}
          </button>
          <CopyFeedbackButton
            text={summary.shareText}
            label={tx('ui.copy')}
            copiedLabel={tx('ui.copied')}
            className="border-white/20 bg-white/10 text-white"
          />
        </div>
      </div>
    </div>
  );
};
