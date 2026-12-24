import React, { useEffect, useMemo, useState } from 'react';
import { Award, BookOpen, Droplets, Dumbbell, Footprints, Moon, ShieldCheck, Sparkles, Target, Timer, User as UserIcon } from 'lucide-react';
import {
  ALL_MUSCLE_GROUPS,
  HABIT_CATEGORIES,
  MUSCLE_GROUP_LABELS,
  addDays,
  calculateGoalProgress,
  calculateOverallStats,
  calculateSleepDurationMinutes,
  calculateTotalFocusMinutes,
  computeMuscleActivityMap,
  computeWorkoutStats,
  formatDurationCompact,
  formatVolume,
  formatWeight,
  getShortDateLabel,
  type MuscleActivityRange,
  type MuscleGroup,
} from '../core';
import { useApp } from '../context/AppContext';
import { useFeatures } from '../context/FeaturesContext';
import { useHealth } from '../context/HealthContext';
import { useWellness } from '../context/WellnessContext';
import { useWorkouts } from '../context/WorkoutContext';
import { useUserDraft } from '../hooks/useUserDraft';
import { trackEvent } from '../services/analytics';
import { useI18n } from '../context/I18nContext';
import { AchievementsGallery } from '../components/AchievementsGallery';
import { JournalView } from '../components/JournalView';
import { RecapView } from '../components/RecapView';
import { WeeklyFitnessWrapSheet } from '../components/WeeklyFitnessWrapSheet';
import { WellnessTrendCharts } from '../components/WellnessTrendCharts';
import { BentoCard } from '../components/ui/BentoCard';
import { OnyxIcon } from '../components/ui/Icon';
import { FullBodyMuscleSvg } from '../components/workout/AnatomicalMuscleSvg';

export type InsightsSubTab = 'stats' | 'fitness' | 'wellness' | 'achievements' | 'recap' | 'journal';

export const InsightsScreen: React.FC<{
  onOpenSettings: () => void;
  onSelectDate: (d: string) => void;
  onOpenJournal?: () => void;
  onOpenGoals?: () => void;
  onOpenFocus?: () => void;
  requestedSubTab?: InsightsSubTab | null;
  requestedToken?: number;
}> = ({
  onOpenSettings,
  onSelectDate,
  onOpenGoals,
  onOpenFocus,
  requestedSubTab,
  requestedToken,
}) => {
  const { user, profile, habits, entries, todayKey } = useApp();
  const { t, tx, formatNumber } = useI18n();
  const { journalEntries, goals, focusSessions } = useFeatures();
  const { adherence7d } = useHealth();
  const {
    wellnessProfile,
    todayWater,
    todaySteps,
    todaySleep,
    weeklyWater,
    weeklySteps,
    weeklySleep,
    waterLogs,
    stepLogs,
    sleepLogs,
  } = useWellness();
  const { weightUnit, sessions, exercisesById, personalRecords } = useWorkouts();

  const [subTab, setSubTab] = useUserDraft<InsightsSubTab>(user?.uid, 'insights_subtab', 'stats', 'ui');
  const [rangeDays, setRangeDays] = useUserDraft<7 | 30 | 90>(user?.uid, 'insights_range', 7, 'ui');

  useEffect(() => {
    if (requestedSubTab) {
      setSubTab(requestedSubTab);
    }
  }, [requestedSubTab, requestedToken, setSubTab]);

  // Fitness analytics states
  const [muscleRange, setMuscleRange] = useState<MuscleActivityRange>('this_week');
  const [muscleViewMode, setMuscleViewMode] = useState<'tiers' | 'trained_areas'>('tiers');
  const [selectedMuscle, setSelectedMuscle] = useState<MuscleGroup | null>(null);
  const [fitnessRange, setFitnessRange] = useState<'7d' | '30d' | '90d' | 'custom'>('30d');
  const [customStart, setCustomStart] = useState(() => addDays(todayKey, -30));
  const [customEnd, setCustomEnd] = useState(todayKey);
  const [wrapOpen, setWrapOpen] = useState(false);

  const weekStartsOn = profile?.weekStartsOn ?? 1;

  const stats = useMemo(
    () => calculateOverallStats(habits, entries, todayKey, rangeDays, weekStartsOn),
    [habits, entries, todayKey, rangeDays, weekStartsOn]
  );

  const catLabel = (id: string) => HABIT_CATEGORIES.find((c) => c.id === id)?.label ?? id;

  const deltaText = useMemo(() => {
    if (stats.rate7d === null || stats.prevRate7d === null) return null;
    const diff = stats.rate7d - stats.prevRate7d;
    if (diff === 0) return `Matching last week’s ${stats.prevRate7d}% pace.`;
    return diff > 0
      ? `Up ${diff}% compared with ${stats.prevRate7d}% last week.`
      : `Down ${Math.abs(diff)}% compared with ${stats.prevRate7d}% last week.`;
  }, [stats.prevRate7d, stats.rate7d]);

  // Real muscle activity map
  const muscleMap = useMemo(
    () => computeMuscleActivityMap(sessions, exercisesById, muscleRange, todayKey),
    [exercisesById, muscleRange, sessions, todayKey]
  );

  const fitnessWindow = useMemo(() => {
    if (fitnessRange === '7d') return { start: addDays(todayKey, -6), end: todayKey };
    if (fitnessRange === '90d') return { start: addDays(todayKey, -89), end: todayKey };
    if (fitnessRange === 'custom') {
      return customStart <= customEnd
        ? { start: customStart, end: customEnd }
        : { start: customEnd, end: customStart };
    }
    return { start: addDays(todayKey, -29), end: todayKey };
  }, [customEnd, customStart, fitnessRange, todayKey]);

  const workoutStats = useMemo(
    () => computeWorkoutStats(sessions, fitnessWindow.start, fitnessWindow.end),
    [fitnessWindow.end, fitnessWindow.start, sessions]
  );

  const trainedMusclesList = useMemo(
    () =>
      ALL_MUSCLE_GROUPS.map((m) => muscleMap[m])
        .filter((entry) => entry && entry.sessionCount > 0)
        .sort((a, b) => b.setCount - a.setCount),
    [muscleMap]
  );

  const selectedMuscleEntry = selectedMuscle ? muscleMap[selectedMuscle] : null;
  const prList = useMemo(() => Object.values(personalRecords), [personalRecords]);

  return (
    <div className="min-h-screen bg-[var(--ef-canvas)] text-[var(--ef-ink)] pb-nav">
      <header className="sticky top-0 z-30 bg-[var(--ef-canvas)]/92 backdrop-blur-md pt-safe border-b border-[var(--ef-border)]/40">
        <div className="max-w-md lg:max-w-4xl mx-auto px-5 h-[56px] flex items-center justify-between">
          <h1 className="font-editorial text-[26px] font-semibold tracking-tight">{t('stats.title')}</h1>
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label={tx('views.settings')}
            className="tap-press w-[38px] h-[38px] rounded-full border border-[var(--ef-border)] bg-[var(--ef-surface)] flex items-center justify-center overflow-hidden text-[var(--ef-ink-secondary)]"
          >
            {profile?.avatarUrl && /^https:\/\//.test(profile.avatarUrl) ? (
              <img src={profile.avatarUrl} alt={profile.displayName} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
            ) : (
              <UserIcon className="w-4 h-4" />
            )}
          </button>
        </div>
      </header>

      <main className="max-w-md lg:max-w-4xl mx-auto px-5 pt-3 space-y-5">
        <div className="flex gap-1 p-1 rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)] overflow-x-auto no-scrollbar">
          {([
            ['stats', t('stats.overview')],
            ['wellness', t('stats.wellness')],
            ['fitness', t('stats.fitness')],
            ['achievements', t('stats.achievements')],
            ['recap', 'Recap'],
            ['journal', 'Journal'],
          ] as Array<[InsightsSubTab, string]>).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id)}
              className={`tap-press flex-1 min-w-[68px] min-h-[38px] px-2.5 rounded-xl text-[13px] font-medium whitespace-nowrap transition-colors ${
                subTab === id
                  ? 'bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] font-semibold'
                  : 'text-[var(--ef-ink-secondary)] hover:text-[var(--ef-ink)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setWrapOpen(true)}
          className="tap-press w-full rounded-[20px] hm-squircle border border-[#D9B675]/40 bg-[#171815] text-[#F1EFE6] px-4 py-3.5 flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Sparkles className="w-4 h-4 text-[#D9B675] shrink-0" />
            <div className="text-start min-w-0">
              <div className="text-sm font-semibold truncate">{tx('screens.weeklyWrap')}</div>
              <div className="text-[11px] text-white/60 truncate">{tx('c.insScorecardSub')}</div>
            </div>
          </div>
          <span className="text-[11px] font-semibold text-[#D9B675] shrink-0">{tx('c.view')}</span>
        </button>

        {subTab === 'recap' && <RecapView />}
        {subTab === 'journal' && <JournalView />}

        {subTab === 'achievements' && (
          <AchievementsGallery
            inputs={{
              activeHabitsCount: habits.filter((h) => h.status !== 'archived').length,
              totalCompletions: entries.filter((e) => e.completionStatus === 'completed').length,
              longestStreak: stats.longestDailyStreak,
              completedWorkouts: sessions.filter((s) => s.status === 'completed').length,
              totalFocusMinutes: calculateTotalFocusMinutes(focusSessions),
              goalsCount: goals.length,
              waterGoalDays: waterLogs.filter((l) => l.totalMl >= wellnessProfile.dailyWaterGoalMl).length,
              stepGoalDays: stepLogs.filter((l) => l.steps >= wellnessProfile.dailyStepGoal).length,
              sleepLoggedNights: sleepLogs.length,
            }}
          />
        )}

        {subTab === 'wellness' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <BentoCard className="space-y-1.5">
                <div className="flex items-center gap-1.5 text-[12px] text-[var(--ef-slate)]">
                  <OnyxIcon icon={Droplets} size={14} />
                  <span>{tx('screens.hydrationToday')}</span>
                </div>
                <p className="text-[22px] font-semibold tabular-nums">
                  {todayWater?.totalMl ?? 0} <span className="text-[12px] text-[var(--ef-ink-muted)]">/ {wellnessProfile.dailyWaterGoalMl} ml</span>
                </p>
                <p className="text-[11px] text-[var(--ef-ink-secondary)] tabular-nums">
                  7d logged: {weeklyWater.loggedDays}/7 days
                  {weeklyWater.averageLoggedMl !== null ? ` · ${weeklyWater.averageLoggedMl} ml avg` : ''}
                </p>
              </BentoCard>
              <BentoCard className="space-y-1.5">
                <div className="flex items-center gap-1.5 text-[12px] text-[var(--ef-sage)]">
                  <OnyxIcon icon={Footprints} size={14} />
                  <span>{tx('wellnessUI.tabSteps')}</span>
                </div>
                <p className="text-[22px] font-semibold tabular-nums">
                  {formatNumber(todaySteps?.steps ?? 0)}
                </p>
                <p className="text-[11px] text-[var(--ef-ink-secondary)] tabular-nums">
                  {weeklySteps.averageSteps !== null
                    ? `${tx('wChart.avg')}: ${formatNumber(weeklySteps.averageSteps)}`
                    : '—'}
                </p>
              </BentoCard>
              <BentoCard className="space-y-1.5">
                <div className="flex items-center gap-1.5 text-[12px] text-[var(--ef-amber)]">
                  <OnyxIcon icon={Moon} size={14} />
                  <span>{tx('screens.sleepTarget')}</span>
                </div>
                <p className="text-[22px] font-semibold tabular-nums">
                  {todaySleep
                    ? `${Math.round((todaySleep.durationMinutes / 60) * 10) / 10} hrs`
                    : `${Math.round((calculateSleepDurationMinutes(wellnessProfile.preferredBedtime, wellnessProfile.preferredWakeTime) / 60) * 10) / 10} hrs`}
                </p>
                <p className="text-[11px] text-[var(--ef-ink-secondary)] tabular-nums">
                  7d logged: {weeklySleep.loggedNights}/7 nights
                  {weeklySleep.averageMinutes !== null ? ` · ${Math.round((weeklySleep.averageMinutes / 60) * 10) / 10}h avg` : ''}
                </p>
              </BentoCard>
              <BentoCard className="space-y-1.5">
                <div className="flex items-center gap-1.5 text-[12px] text-[var(--ef-coral)]">
                  <OnyxIcon icon={ShieldCheck} size={14} />
                  <span>7d Med adherence</span>
                </div>
                <p className="text-[22px] font-semibold tabular-nums">
                  {adherence7d.adherenceRate !== null ? `${adherence7d.adherenceRate}%` : '—'}
                </p>
                <p className="text-[11px] text-[var(--ef-ink-secondary)]">
                  Private local vault
                </p>
              </BentoCard>
            </div>

            <WellnessTrendCharts
              todayKey={todayKey}
              waterLogs={waterLogs}
              stepLogs={stepLogs}
              sleepLogs={sleepLogs}
              waterGoalMl={wellnessProfile.dailyWaterGoalMl}
              stepGoal={wellnessProfile.dailyStepGoal}
              sleepGoalHours={Math.max(
                4,
                Math.round(
                  (calculateSleepDurationMinutes(wellnessProfile.preferredBedtime, wellnessProfile.preferredWakeTime) / 60) * 10
                ) / 10
              )}
            />
          </div>
        )}

        {subTab === 'fitness' && (
          <div className="space-y-4">
            {/* Anatomical Muscle Map Card (matching Reference 2) */}
            <BentoCard className="space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-[18px] font-semibold tracking-tight">{tx('f.insMuscleInvolvement')}</h2>
                  <p className="text-[12px] text-[var(--ef-ink-secondary)]">
                    {tx('c.insDerivedWorkouts')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setMuscleViewMode((m) => (m === 'tiers' ? 'trained_areas' : 'tiers'))
                  }
                  className="tap-press min-h-[32px] px-3 rounded-full border border-[var(--ef-border)] bg-[var(--ef-elevated)] text-[11px] font-medium shrink-0"
                >
                  {muscleViewMode === 'tiers' ? 'Trained areas' : 'Tier view'}
                </button>
              </div>

              <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-canvas)]">
                {(
                  [
                    { id: 'this_week', label: 'This Week' },
                    { id: 'last_week', label: 'Last Week' },
                    { id: 'this_month', label: 'This Month' },
                  ] as const
                ).map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setMuscleRange(r.id)}
                    className={`tap-press min-h-[34px] rounded-xl text-[12px] font-medium ${
                      muscleRange === r.id
                        ? 'bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] font-semibold'
                        : 'text-[var(--ef-ink-secondary)]'
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>

              <FullBodyMuscleSvg
                muscleStats={muscleMap}
                selectedMuscle={selectedMuscle}
                onSelectMuscle={(m) =>
                  setSelectedMuscle((curr) => (curr === m ? null : m))
                }
                mode={muscleViewMode}
              />

              {selectedMuscleEntry && (
                <div className="rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-canvas)] p-3.5 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[14px] font-semibold">{selectedMuscleEntry.label}</span>
                    <span className="text-[11px] uppercase tracking-wider text-[var(--ef-ink-secondary)] tabular-nums">
                      {selectedMuscleEntry.sessionCount} sessions · {selectedMuscleEntry.setCount} sets
                    </span>
                  </div>
                  {selectedMuscleEntry.exerciseNames.length > 0 ? (
                    <p className="text-[12px] text-[var(--ef-ink-secondary)]">
                      {tx('c.insExercisesList', { list: selectedMuscleEntry.exerciseNames.join(', ') })}
                    </p>
                  ) : (
                    <p className="text-[12px] text-[var(--ef-ink-muted)]">
                      {tx('c.insNoSetsMuscle', { muscle: selectedMuscleEntry.label.toLowerCase() })}
                    </p>
                  )}
                </div>
              )}

              {trainedMusclesList.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-[var(--ef-border)]/60">
                  <p className="text-[11px] uppercase tracking-[0.12em] text-[var(--ef-ink-muted)] font-semibold">
                    Most Active Areas
                  </p>
                  <div className="space-y-1.5">
                    {trainedMusclesList.slice(0, 6).map((m) => (
                      <div key={m.muscle} className="flex items-center justify-between text-[12px] tabular-nums">
                        <span className="font-medium">{m.label}</span>
                        <span className="text-[var(--ef-ink-secondary)]">
                          {m.setCount} sets ({m.sessionCount} {m.sessionCount === 1 ? 'session' : 'sessions'})
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </BentoCard>

            {/* Volume Lifted & Training Summary */}
            <BentoCard className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-[16px] font-semibold">{tx('f.insVolumeConsistency')}</h2>
                  <p className="text-[11px] text-[var(--ef-ink-secondary)]">
                    {getShortDateLabel(fitnessWindow.start)} – {getShortDateLabel(fitnessWindow.end)}
                  </p>
                </div>
                <p className="text-[20px] font-semibold tabular-nums">
                  {formatVolume(workoutStats.totalVolumeKg, weightUnit)}
                </p>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(['7d', '30d', '90d', 'custom'] as const).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setFitnessRange(preset)}
                    className={`tap-press min-h-[30px] px-3 rounded-full text-[11px] font-medium ${
                      fitnessRange === preset
                        ? 'bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)]'
                        : 'border border-[var(--ef-border)] bg-[var(--ef-elevated)] text-[var(--ef-ink-secondary)]'
                    }`}
                  >
                    {preset === 'custom' ? 'Custom' : preset.toUpperCase()}
                  </button>
                ))}
              </div>

              {fitnessRange === 'custom' && (
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="date"
                    value={customStart}
                    onChange={(e) => setCustomStart(e.target.value)}
                    aria-label={tx('f.insStartDateAria')}
                    className="min-h-[36px] rounded-xl border border-[var(--ef-border)] bg-[var(--ef-canvas)] px-2.5 text-[12px]"
                  />
                  <input
                    type="date"
                    value={customEnd}
                    onChange={(e) => setCustomEnd(e.target.value)}
                    aria-label={tx('f.insEndDateAria')}
                    className="min-h-[36px] rounded-xl border border-[var(--ef-border)] bg-[var(--ef-canvas)] px-2.5 text-[12px]"
                  />
                </div>
              )}

              <div className="grid grid-cols-3 gap-2 text-center pt-1">
                <div className="rounded-xl border border-[var(--ef-border)] bg-[var(--ef-canvas)] py-2">
                  <p className="text-[16px] font-semibold tabular-nums">{workoutStats.workoutCount}</p>
                  <p className="text-[10px] uppercase tracking-wider text-[var(--ef-ink-muted)]">{tx('c.insWorkouts')}</p>
                </div>
                <div className="rounded-xl border border-[var(--ef-border)] bg-[var(--ef-canvas)] py-2">
                  <p className="text-[16px] font-semibold tabular-nums">{workoutStats.totalSets}</p>
                  <p className="text-[10px] uppercase tracking-wider text-[var(--ef-ink-muted)]">{tx('c.insSets')}</p>
                </div>
                <div className="rounded-xl border border-[var(--ef-border)] bg-[var(--ef-canvas)] py-2">
                  <p className="text-[16px] font-semibold tabular-nums">{workoutStats.totalMinutes}m</p>
                  <p className="text-[10px] uppercase tracking-wider text-[var(--ef-ink-muted)]">{tx('c.insTime')}</p>
                </div>
              </div>

              {workoutStats.dailyVolumeSeries.length > 0 ? (
                <div className="flex items-end gap-1.5 h-[110px] pt-3">
                  {workoutStats.dailyVolumeSeries.slice(-14).map((pt) => {
                    const maxVol = Math.max(
                      1,
                      ...workoutStats.dailyVolumeSeries.slice(-14).map((x) => x.volumeKg)
                    );
                    const pct = Math.max(10, Math.round((pt.volumeKg / maxVol) * 100));
                    return (
                      <div key={pt.dateKey} className="flex-1 flex flex-col items-center justify-end gap-1 h-full">
                        <span
                          title={`${pt.dateKey}: ${formatVolume(pt.volumeKg, weightUnit)}`}
                          className="w-full rounded-t-md bg-[var(--ef-coral)]"
                          style={{ height: `${pct}%` }}
                        />
                        <span className="text-[9px] text-[var(--ef-ink-muted)] tabular-nums">
                          {pt.dateKey.slice(8, 10)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-canvas)] p-4 text-center space-y-1">
                  <OnyxIcon icon={Dumbbell} size={18} className="mx-auto text-[var(--ef-ink-muted)]" />
                  <p className="text-[12px] text-[var(--ef-ink-secondary)]">
                    {tx('c.insWorkoutsEmpty')}
                  </p>
                </div>
              )}
            </BentoCard>

            {/* Personal Records */}
            {prList.length > 0 && (
              <BentoCard className="space-y-2.5">
                <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[var(--hm-gold)]">
                  <OnyxIcon icon={Award} size={15} />
                  <span>Personal Records ({prList.length})</span>
                </div>
                <div className="divide-y divide-[var(--ef-border)]/60">
                  {prList.slice(0, 8).map((pr) => (
                    <div key={pr.exerciseId} className="py-2 flex items-center justify-between text-[13px] tabular-nums">
                      <span className="font-medium truncate pe-2">{pr.exerciseName}</span>
                      <span className="text-[var(--ef-ink-secondary)] shrink-0">
                        {pr.maxWeightKg !== null
                          ? formatWeight(pr.maxWeightKg, weightUnit)
                          : pr.maxReps !== null
                            ? `${pr.maxReps} reps`
                            : pr.longestDurationSec !== null
                              ? formatDurationCompact(pr.longestDurationSec)
                              : pr.longestDistanceKm !== null
                                ? `${pr.longestDistanceKm} km`
                                : '—'}
                      </span>
                    </div>
                  ))}
                </div>
              </BentoCard>
            )}
          </div>
        )}

        {subTab === 'stats' && (
          <>
            <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)]">
              {([7, 30, 90] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRangeDays(r)}
                  className={`tap-press min-h-[38px] rounded-xl text-[13px] font-medium ${
                    rangeDays === r
                      ? 'bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] font-semibold'
                      : 'text-[var(--ef-ink-secondary)]'
                  }`}
                >
                  {r} days
                </button>
              ))}
            </div>

            <section className="rounded-[24px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-5 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <div className="text-xs text-[var(--ef-ink-secondary)]">7-day completion</div>
                  <div className="font-editorial text-3xl font-semibold tabular-nums mt-0.5">
                    {stats.rate7d !== null ? `${stats.rate7d}%` : '—'}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[var(--ef-ink-secondary)]">30-day completion</div>
                  <div className="font-editorial text-3xl font-semibold tabular-nums mt-0.5">
                    {stats.rate30d !== null ? `${stats.rate30d}%` : '—'}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[var(--ef-ink-secondary)]">{tx('f.insCurrentStreak')}</div>
                  <div className="font-editorial text-2xl font-semibold tabular-nums mt-0.5">
                    {stats.currentDailyStreak}
                    <span className="text-xs font-sans font-normal text-[var(--ef-ink-secondary)] ms-1">{tx('c.days')}</span>
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[var(--ef-ink-secondary)]">{tx('f.insLongestStreak')}</div>
                  <div className="font-editorial text-2xl font-semibold tabular-nums mt-0.5">
                    {stats.longestDailyStreak}
                    <span className="text-xs font-sans font-normal text-[var(--ef-ink-secondary)] ms-1">{tx('c.days')}</span>
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-[var(--ef-border)]/60 flex items-center justify-between text-xs text-[var(--ef-ink-secondary)] tabular-nums">
                <span>{stats.totalCompletions} total completions</span>
                <span>{stats.totalActiveDays} active days</span>
              </div>

              {deltaText && <p className="text-xs text-[var(--ef-coral)]">{deltaText}</p>}
            </section>

            <section className="rounded-[24px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-5 space-y-4">
              <h2 className="font-editorial text-xl font-semibold">{tx('f.insCompletionRhythm')}</h2>
              {habits.filter((h) => h.status !== 'archived').length === 0 ? (
                <p className="text-sm text-[var(--ef-ink-secondary)]">
                  {tx('c.insHabitsEmpty')}
                </p>
              ) : (
                <div className="flex items-end gap-1.5 h-[132px] pt-2">
                  {stats.dailySeries.slice(-14).map((pt) => {
                    const h = pt.rate === null ? 6 : Math.max(8, Math.round((pt.rate / 100) * 100));
                    const isToday = pt.date === todayKey;
                    return (
                      <button
                        key={pt.date}
                        type="button"
                        onClick={() => onSelectDate(pt.date)}
                        title={`${pt.label}: ${pt.completed}/${pt.scheduled}`}
                        className="flex-1 flex flex-col items-center justify-end gap-1.5 h-full group"
                      >
                        <span
                          className={`w-full rounded-t-md transition-all ${
                            pt.rate === null
                              ? 'bg-[var(--ef-border)]/40'
                              : pt.rate >= 100
                                ? 'bg-[var(--ef-sage)]'
                                : pt.rate > 0
                                  ? 'bg-[var(--ef-coral)]'
                                  : 'bg-[var(--ef-elevated)]'
                          }`}
                          style={{ height: `${h}%` }}
                        />
                        <span
                          className={`text-[9px] tabular-nums leading-none ${
                            isToday ? 'text-[var(--ef-coral)] font-semibold' : 'text-[var(--ef-ink-muted)]'
                          }`}
                        >
                          {pt.date.slice(8, 10)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="rounded-[24px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-5 space-y-3">
              <div className="flex items-baseline justify-between">
                <h2 className="font-editorial text-xl font-semibold">{tx('f.insHeatmap')}</h2>
                <span className="text-[11px] text-[var(--ef-ink-secondary)]">{tx('f.insLast16Weeks')}</span>
              </div>
              <div className="grid grid-cols-16 gap-1">
                {stats.heatmap.map((cell) => (
                  <button
                    key={cell.date}
                    type="button"
                    onClick={() => onSelectDate(cell.date)}
                    title={`${cell.date}: ${cell.completed}/${cell.scheduled}`}
                    aria-label={`${cell.date}: ${cell.completed} of ${cell.scheduled}`}
                    className={`aspect-square rounded-[4px] transition-opacity hover:opacity-80 ${
                      cell.level === 4
                        ? 'bg-[var(--ef-sage)]'
                        : cell.level === 3
                          ? 'bg-[var(--ef-coral)]'
                          : cell.level === 2
                            ? 'bg-[var(--ef-coral)]/55'
                            : cell.level === 1
                              ? 'bg-[var(--ef-coral)]/28'
                              : 'bg-[var(--ef-elevated)]'
                    }`}
                  />
                ))}
              </div>
            </section>

            {/* Goals & Focus Progress */}
            <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <BentoCard className="space-y-2" onClick={onOpenGoals}>
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[var(--ef-sage)]">
                    <Target className="w-4 h-4" />
                    <span>{tx('f.insGoalsProgress')}</span>
                  </span>
                  <span className="text-[11px] text-[var(--ef-ink-secondary)] tabular-nums">
                    {goals.length} total
                  </span>
                </div>
                {goals.length > 0 ? (
                  <>
                    <p className="font-editorial text-2xl font-semibold tabular-nums">
                      {goals.filter((g) => g.status === 'completed' || calculateGoalProgress(g) >= 100).length}/{goals.length}
                      <span className="text-xs font-sans font-normal text-[var(--ef-ink-secondary)] ms-1.5">{tx('c.completed')}</span>
                    </p>
                    <p className="text-[11px] text-[var(--ef-ink-secondary)]">
                      Avg progress:{' '}
                      {Math.round(
                        goals.reduce((sum, g) => sum + calculateGoalProgress(g), 0) / goals.length
                      )}
                      %
                    </p>
                  </>
                ) : (
                  <p className="text-[12px] text-[var(--ef-ink-secondary)]">
                    {tx('c.insGoalsEmpty')}
                  </p>
                )}
              </BentoCard>

              <BentoCard className="space-y-2" onClick={onOpenFocus}>
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[var(--ef-slate)]">
                    <Timer className="w-4 h-4" />
                    <span>{tx('f.insFocusTimer')}</span>
                  </span>
                  <span className="text-[11px] text-[var(--ef-ink-secondary)] tabular-nums">
                    {focusSessions.filter((s) => s.status === 'completed' && (s.mode === 'focus' || s.mode === 'custom')).length} sessions
                  </span>
                </div>
                <p className="font-editorial text-2xl font-semibold tabular-nums">
                  {calculateTotalFocusMinutes(focusSessions)}
                  <span className="text-xs font-sans font-normal text-[var(--ef-ink-secondary)] ms-1">{tx('c.min')}</span>
                </p>
                <p className="text-[11px] text-[var(--ef-ink-secondary)]">
                  {tx('c.insDeepFocusSub')}
                </p>
              </BentoCard>
            </section>

            {(stats.mostConsistentHabit || stats.needsAttentionHabit) && (
              <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {stats.mostConsistentHabit && (
                  <div className="rounded-[22px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-4 space-y-1">
                    <div className="text-xs text-[var(--ef-ink-secondary)]">{tx('f.insMostConsistent')}</div>
                    <div className="font-editorial text-xl font-semibold truncate">{stats.mostConsistentHabit.name}</div>
                    <div className="text-xs text-[var(--ef-coral)] tabular-nums">{stats.mostConsistentHabit.rate}% · past 14d</div>
                  </div>
                )}
                {stats.needsAttentionHabit && (
                  <div className="rounded-[22px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-4 space-y-1">
                    <div className="text-xs text-[var(--ef-ink-secondary)]">{tx('f.insNeedsAttention')}</div>
                    <div className="font-editorial text-xl font-semibold truncate">{stats.needsAttentionHabit.name}</div>
                    <div className="text-xs text-[var(--ef-ink-secondary)] tabular-nums">{stats.needsAttentionHabit.rate}% · past 14d</div>
                  </div>
                )}
              </section>
            )}

            {stats.categoryBreakdown.length > 0 && (
              <section className="rounded-[24px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-5 space-y-3">
                <h2 className="font-editorial text-xl font-semibold">{tx('f.insByCategory')}</h2>
                <div className="space-y-3">
                  {stats.categoryBreakdown.map((c) => (
                    <div key={c.categoryId} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-[var(--ef-ink)] font-medium">{catLabel(c.categoryId)}</span>
                        <span className="text-[var(--ef-ink-secondary)] tabular-nums">
                          {c.completed}/{c.scheduled} · {c.rate}%
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-[var(--ef-bar-track)] overflow-hidden">
                        <div className="h-full rounded-full bg-[var(--ef-coral)]" style={{ width: `${c.rate}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {journalEntries.length === 0 && (
              <button
                type="button"
                onClick={() => {
                  void trackEvent('feature_discovered', { target: 'journal_from_insights' });
                  setSubTab('journal');
                }}
                className="tap-press w-full rounded-[20px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-4 flex items-center gap-3 text-start"
              >
                <BookOpen className="w-4 h-4 text-[var(--ef-coral)] shrink-0" aria-hidden="true" />
                <div className="text-xs text-[var(--ef-ink-secondary)]">
                  <span className="font-medium text-[var(--ef-ink)] block">{tx('f.insPairReflection')}</span>
                  Capture a quick mood & energy check inside Journal anytime.
                </div>
              </button>
            )}
          </>
        )}
      </main>
      <WeeklyFitnessWrapSheet open={wrapOpen} onClose={() => setWrapOpen(false)} />
    </div>
  );
};
