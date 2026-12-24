import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Droplets,
  Footprints,
  Info,
  LayoutGrid,
  Moon,
  Play,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import {
  calculateSleepDurationMinutes,
  EXERCISE_CATEGORY_LABELS,
  EXERCISE_LIBRARY,
  formatDistanceKm,
  formatSleepDuration,
  formatWaterVolume,
  getGuidedActivityTotalMinutes,
  getLocalizedExerciseCategory,
  getLocalizedGuidedActivity,
  getLocalizedWaterServing,
  getLocalizedWorkoutMeta,
  getShortDateLabel,
  GUIDED_ACTIVITIES,
  TIME_PATTERN,
  WATER_SERVING_PRESETS,
  type ExerciseCategory,
  type GuidedActivity,
} from '../core';
import { useApp } from '../context/AppContext';
import { useI18n } from '../context/I18nContext';
import { useWellness } from '../context/WellnessContext';
import { formatStepSourceLabel, startDeviceMotionPedometer } from '../services/activityBridge';
import { ExerciseIllustration } from './ExerciseIllustration';
import { GuidedActivityPlayer } from './GuidedActivityPlayer';
import { startSleepLock } from './SleepLockdownOverlay';
import { RollingNumber } from './ui/TactileControls';
import { WellnessProfileSheet } from './WellnessProfileSheet';
import { WidgetShowcaseSheet } from './WidgetShowcaseSheet';

type WellnessSection = 'overview' | 'water' | 'steps' | 'move' | 'sleep';

export const WellnessDashboardView: React.FC = () => {
  const {
    wellnessProfile,
    guidance,
    todayWater,
    weeklyWater,
    todaySteps,
    weeklySteps,
    monthlySteps,
    todaySleep,
    weeklySleep,
    activityCapabilities,
    completedActivityIdsToday,
    logWater,
    undoLastWater,
    logManualSteps,
    addSteps,
    syncNativeSteps,
    saveSleepEntry,
    markGuidedActivityComplete,
    isPending,
  } = useWellness();
  const { todayKey, user, showToast } = useApp();
  const { language, tx, formatNumber } = useI18n();

  const [section, setSection] = useState<WellnessSection>('overview');
  const [stepRange, setStepRange] = useState<'7d' | '30d'>('7d');
  const [manualStepInput, setManualStepInput] = useState('');
  const [exFilter, setExFilter] = useState<'all' | ExerciseCategory>('all');
  const [activeActivity, setActiveActivity] = useState<GuidedActivity | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [widgetsOpen, setWidgetsOpen] = useState(false);
  const [liveStepsActive, setLiveStepsActive] = useState(false);
  const [liveStepsSessionCount, setLiveStepsSessionCount] = useState(0);
  const [liveStepsError, setLiveStepsError] = useState<string | null>(null);
  const stopMotionRef = React.useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      stopMotionRef.current?.();
      stopMotionRef.current = null;
    };
  }, []);

  const toggleLiveStepCounter = async () => {
    if (liveStepsActive) {
      stopMotionRef.current?.();
      stopMotionRef.current = null;
      setLiveStepsActive(false);
      showToast(tx('wellnessUI.stoppedLiveToast', { count: formatNumber(liveStepsSessionCount) }));
      return;
    }
    setLiveStepsError(null);
    const res = await startDeviceMotionPedometer(() => {
      setLiveStepsSessionCount((c) => c + 1);
      addSteps(1, 'device_motion', { silent: true });
    });
    if (!res.ok) {
      setLiveStepsError(res.message);
      showToast(res.message);
      return;
    }
    stopMotionRef.current = res.stop;
    setLiveStepsSessionCount(0);
    setLiveStepsActive(true);
    showToast(tx('wellnessUI.startedLiveToast'));
  };

  const handleStartSleepNow = () => {
    if (!user) return;
    startSleepLock(user.uid, windDownDone);
  };

  // Sleep editor state
  const [bedtime, setBedtime] = useState(todaySleep?.bedtime ?? wellnessProfile.preferredBedtime);
  const [wakeTime, setWakeTime] = useState(todaySleep?.wakeTime ?? wellnessProfile.preferredWakeTime);
  const [windDownDone, setWindDownDone] = useState(todaySleep?.windDownCompleted ?? false);
  const [sleepNote, setSleepNote] = useState(todaySleep?.note ?? '');
  const [sleepError, setSleepError] = useState<string | null>(null);

  useEffect(() => {
    setBedtime(todaySleep?.bedtime ?? wellnessProfile.preferredBedtime);
    setWakeTime(todaySleep?.wakeTime ?? wellnessProfile.preferredWakeTime);
    setWindDownDone(todaySleep?.windDownCompleted ?? false);
    setSleepNote(todaySleep?.note ?? '');
  }, [todaySleep, wellnessProfile.preferredBedtime, wellnessProfile.preferredWakeTime]);

  const waterMl = todayWater?.totalMl ?? 0;
  const waterPct = Math.min(100, Math.round((waterMl / Math.max(250, wellnessProfile.dailyWaterGoalMl)) * 100));
  const stepsCount = todaySteps?.steps ?? 0;
  const stepsPct = Math.min(100, Math.round((stepsCount / Math.max(500, wellnessProfile.dailyStepGoal)) * 100));

  const recommendedActivities = useMemo(
    () =>
      GUIDED_ACTIVITIES.filter((a) => guidance.recommendedActivityIds.includes(a.id)),
    [guidance.recommendedActivityIds]
  );

  const filteredExercises = useMemo(
    () =>
      EXERCISE_LIBRARY.filter((ex) => {
        if (exFilter !== 'all' && ex.category !== exFilter) return false;
        if (guidance.isYouth && !ex.youthFriendly) return false;
        if (wellnessProfile.ageRange === 'senior_65_plus' && !ex.seniorFriendly) return false;
        return true;
      }),
    [exFilter, guidance.isYouth, wellnessProfile.ageRange]
  );

  const activeStepTrend = stepRange === '7d' ? weeklySteps : monthlySteps;
  const sleepPreviewMin = calculateSleepDurationMinutes(bedtime, wakeTime);

  const handleManualStepsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(manualStepInput.replace(/[^0-9]/g, ''));
    if (!Number.isFinite(num) || num < 0) return;
    await logManualSteps(num);
    setManualStepInput('');
  };

  const handleSleepSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!TIME_PATTERN.test(bedtime) || !TIME_PATTERN.test(wakeTime)) {
      setSleepError(tx('wellnessUI.invalidSleepError'));
      return;
    }
    setSleepError(null);
    await saveSleepEntry({
      bedtime,
      wakeTime,
      windDownCompleted: windDownDone,
      source: 'manual',
      note: sleepNote,
    });
  };

  const formatPeriod = (p: string) =>
    p === 'morning' ? tx('flowUI.morning') : p === 'afternoon' ? tx('flowUI.afternoon') : tx('flowUI.evening');

  return (
    <div className="space-y-4">
      {/* Compact section switcher + utility triggers */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex gap-1 p-1 rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)] overflow-x-auto no-scrollbar flex-1">
          {([
            ['overview', tx('wellnessUI.tabAll')],
            ['water', tx('wellnessUI.tabWater')],
            ['steps', tx('wellnessUI.tabSteps')],
            ['move', tx('wellnessUI.tabMove')],
            ['sleep', tx('wellnessUI.tabSleep')],
          ] as Array<[WellnessSection, string]>).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSection(id)}
              className={`tap-press flex-1 min-w-[48px] min-h-[34px] px-2 rounded-xl text-[12px] font-medium whitespace-nowrap ${
                section === id
                  ? 'bg-[var(--ef-elevated)] text-[var(--ef-ink)]'
                  : 'text-[var(--ef-ink-secondary)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setProfileOpen(true)}
          aria-label={tx('wellnessUI.profileAria')}
          className="tap-press w-10 h-10 rounded-full border border-[var(--ef-border)] bg-[var(--ef-surface)] flex items-center justify-center shrink-0"
        >
          <SlidersHorizontal className="w-4 h-4 text-[var(--ef-ink-secondary)]" />
        </button>
        <button
          type="button"
          onClick={() => setWidgetsOpen(true)}
          aria-label={tx('wellnessUI.widgetsAria')}
          className="tap-press w-10 h-10 rounded-full border border-[var(--ef-border)] bg-[var(--ef-surface)] flex items-center justify-center shrink-0"
        >
          <LayoutGrid className="w-4 h-4 text-[var(--ef-ink-secondary)]" />
        </button>
      </div>

      {/* UNIFIED OVERVIEW */}
      {section === 'overview' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setSection('steps')}
              className="tap-press rounded-[22px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-4 text-start space-y-2"
            >
              <span className="inline-flex items-center gap-1.5 text-[11px] text-[var(--ef-ink-secondary)]">
                <Footprints className="w-3.5 h-3.5 text-[var(--ef-coral)]" />
                {tx('wellnessUI.movementLabel')}
              </span>
              <div className="font-editorial text-[26px] font-semibold tabular-nums leading-none">
                {formatNumber(stepsCount)}
              </div>
              <p className="text-[11px] text-[var(--ef-ink-secondary)] tabular-nums">
                {wellnessProfile.stepGoalEnabled
                  ? tx('wellnessUI.pctOfGoal', {
                      pct: formatNumber(stepsPct),
                      goal: formatNumber(wellnessProfile.dailyStepGoal),
                    })
                  : tx('wellnessUI.goalHidden')}
              </p>
            </button>

            <button
              type="button"
              onClick={() => setSection('water')}
              className="tap-press rounded-[22px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-4 text-start space-y-2"
            >
              <span className="inline-flex items-center gap-1.5 text-[11px] text-[var(--ef-ink-secondary)]">
                <Droplets className="w-3.5 h-3.5 text-[var(--ef-coral)]" />
                {tx('wellnessUI.hydrationLabel')}
              </span>
              <div className="font-editorial text-[26px] font-semibold tabular-nums leading-none">
                {formatWaterVolume(waterMl)}
              </div>
              <p className="text-[11px] text-[var(--ef-ink-secondary)] tabular-nums">
                {wellnessProfile.waterGoalEnabled
                  ? tx('wellnessUI.pctOfGoal', {
                      pct: formatNumber(waterPct),
                      goal: formatWaterVolume(wellnessProfile.dailyWaterGoalMl),
                    })
                  : tx('wellnessUI.goalHidden')}
              </p>
            </button>

            <button
              type="button"
              onClick={() => setSection('move')}
              className="tap-press rounded-[22px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-4 text-start space-y-2"
            >
              <span className="inline-flex items-center gap-1.5 text-[11px] text-[var(--ef-ink-secondary)]">
                <Sparkles className="w-3.5 h-3.5 text-[var(--ef-coral)]" />
                {tx('wellnessUI.exerciseLabel')}
              </span>
              <div className="font-editorial text-[26px] font-semibold tabular-nums leading-none">
                {formatNumber(completedActivityIdsToday.length)}
              </div>
              <p className="text-[11px] text-[var(--ef-ink-secondary)]">
                {completedActivityIdsToday.length === 1
                  ? tx('wellnessUI.routineSingular')
                  : tx('wellnessUI.routinePlural')}
              </p>
            </button>

            <button
              type="button"
              onClick={() => setSection('sleep')}
              className="tap-press rounded-[22px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-4 text-start space-y-2"
            >
              <span className="inline-flex items-center gap-1.5 text-[11px] text-[var(--ef-ink-secondary)]">
                <Moon className="w-3.5 h-3.5 text-[var(--ef-coral)]" />
                {tx('wellnessUI.recoveryLabel')}
              </span>
              <div className="font-editorial text-[24px] font-semibold tabular-nums leading-none">
                {todaySleep ? formatSleepDuration(todaySleep.durationMinutes) : wellnessProfile.preferredBedtime}
              </div>
              <p className="text-[11px] text-[var(--ef-ink-secondary)]">
                {todaySleep ? tx('wellnessUI.sourceLog', { source: todaySleep.source }) : tx('wellnessUI.targetBedtime')}
              </p>
            </button>
          </div>

          {/* Quick Actions: Hydration & Sleep Lockdown */}
          <div className="rounded-[22px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-4 flex items-center justify-between gap-2">
            <span className="text-[13px] font-medium inline-flex items-center gap-1.5">
              <Droplets className="w-4 h-4 text-[var(--ef-coral)]" />
              {tx('wellnessUI.quickWater')}
            </span>
            <div className="flex gap-1.5">
              {[250, 500].map((ml) => (
                <button
                  key={ml}
                  type="button"
                  onClick={() => void logWater(ml)}
                  className="tap-press min-h-[38px] px-3.5 rounded-full border border-[var(--ef-border)] text-[12px] font-medium tabular-nums"
                >
                  +{formatNumber(ml)} ml
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={handleStartSleepNow}
            className="tap-press w-full min-h-[52px] rounded-[22px] border border-[#D9B675]/40 bg-[#171815] text-[#F1EFE6] px-4 flex items-center justify-between gap-3"
          >
            <span className="inline-flex items-center gap-2.5 text-[13px] font-semibold">
              <Moon className="w-4 h-4 text-[#D9B675]" />
              {tx('wellnessUI.sleepingLockBtn')}
            </span>
            <span className="text-[11px] text-[#D9B675] font-medium">{tx('wellnessUI.startTimer')}</span>
          </button>

          {/* Suggested Guided Activity */}
          {recommendedActivities.length > 0 && (
            <section className="space-y-2.5">
              <div className="flex items-baseline justify-between">
                <h3 className="font-editorial text-[20px] font-semibold">{tx('wellnessUI.suggestedForYou')}</h3>
                <button type="button" onClick={() => setSection('move')} className="text-[12px] text-[var(--ef-coral)]">
                  {tx('wellnessUI.seeAll')}
                </button>
              </div>
              <p className="text-[12px] text-[var(--ef-ink-secondary)]">{guidance.movementTone}</p>
              <div className="space-y-2">
                {recommendedActivities.slice(0, 2).map((act) => {
                  const done = completedActivityIdsToday.includes(act.id);
                  const locAct = getLocalizedGuidedActivity(language, act.id, {
                    title: act.title,
                    subtitle: act.subtitle,
                  });
                  return (
                    <div
                      key={act.id}
                      className="rounded-[20px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-4 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="font-editorial text-[17px] font-semibold truncate">{locAct.title}</div>
                        <div className="text-[12px] text-[var(--ef-ink-secondary)] truncate">
                          {getLocalizedWorkoutMeta(language, act.difficulty)} ·{' '}
                          {tx('wellnessUI.minsPeriod', { min: formatNumber(getGuidedActivityTotalMinutes(act)) })} ·{' '}
                          {formatPeriod(act.period)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveActivity(act)}
                        className="tap-press min-h-[38px] px-3.5 rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-[12px] font-semibold inline-flex items-center gap-1.5 shrink-0"
                      >
                        {done ? <Check className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                        {done ? tx('wellnessUI.replay') : tx('wellnessUI.startBtn')}
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      )}

      {/* WATER & HYDRATION */}
      {section === 'water' && (
        <div className="space-y-4">
          <div className="rounded-[24px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-5 space-y-4">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-[12px] text-[var(--ef-ink-secondary)]">{tx('wellnessUI.todaysHydration')}</p>
                <div className="font-editorial text-[36px] font-semibold tabular-nums leading-tight">
                  {formatWaterVolume(waterMl)}
                </div>
                <p className="text-[12px] text-[var(--ef-ink-secondary)] tabular-nums">
                  {tx('wellnessUI.personalGoalLine', {
                    goal: formatWaterVolume(wellnessProfile.dailyWaterGoalMl),
                    pct: formatNumber(waterPct),
                  })}
                </p>
              </div>
              {todayWater && todayWater.entries.length > 0 && (
                <button
                  type="button"
                  onClick={() => void undoLastWater()}
                  className="tap-press min-h-[36px] px-3 rounded-full border border-[var(--ef-border)] text-[12px] inline-flex items-center gap-1"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  {tx('wellnessUI.undoBtn')}
                </button>
              )}
            </div>

            <div className="w-full h-2 rounded-full bg-[var(--ef-bar-track)] overflow-hidden">
              <div className="h-full rounded-full bg-[var(--ef-coral)] transition-all duration-300" style={{ width: `${waterPct}%` }} />
            </div>

            <div className="grid grid-cols-2 gap-2">
              {WATER_SERVING_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  disabled={isPending(`water_${todayKey}`)}
                  onClick={() => void logWater(p.ml)}
                  className="tap-press min-h-[46px] rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-bg)] text-[13px] font-medium flex items-center justify-between px-3.5"
                >
                  <span>{getLocalizedWaterServing(language, p.id, p.label)}</span>
                  <span className="text-[var(--ef-coral)] tabular-nums">+{formatNumber(p.ml)} ml</span>
                </button>
              ))}
            </div>
          </div>

          {/* 7-day Hydration Chart */}
          <div className="rounded-[22px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-4 space-y-3">
            <div className="flex items-baseline justify-between">
              <h3 className="font-editorial text-[18px] font-semibold">{tx('wellnessUI.last7Days')}</h3>
              <span className="text-[12px] text-[var(--ef-ink-secondary)] tabular-nums">
                {tx('wellnessUI.avgPrefix', {
                  val: weeklyWater.averageLoggedMl ? formatWaterVolume(weeklyWater.averageLoggedMl) : '—',
                })}
              </span>
            </div>
            <div className="grid grid-cols-7 gap-2 items-end h-24 pt-2">
              {weeklyWater.days.map((d) => (
                <div key={d.date} className="flex flex-col items-center gap-1 h-full justify-end">
                  <div className="w-full max-w-[20px] h-16 rounded-full bg-[var(--ef-bar-track)] overflow-hidden flex items-end">
                    <div
                      className="w-full rounded-full bg-[var(--ef-coral)] transition-all"
                      style={{ height: `${Math.max(d.totalMl > 0 ? 8 : 0, d.pct)}%` }}
                    />
                  </div>
                  <span className="text-[10px] text-[var(--ef-ink-muted)] tabular-nums">{d.date.slice(8, 10)}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-bg)] p-3.5 flex gap-2.5 text-[12px] text-[var(--ef-ink-secondary)]">
            <Info className="w-4 h-4 text-[var(--ef-coral)] shrink-0 mt-0.5" />
            <p>
              {guidance.waterRationale} {tx('wellnessUI.waterAdjustHint')}
            </p>
          </div>
        </div>
      )}

      {/* ACTIVITY & STEPS */}
      {section === 'steps' && (
        <div className="space-y-4">
          <div className="rounded-[24px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-5 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[12px] text-[var(--ef-ink-secondary)]">
                  {tx('wellnessUI.stepsTodaySource', {
                    source: formatStepSourceLabel(todaySteps?.source ?? activityCapabilities.activeSource, language),
                  })}
                </p>
                <div className="font-editorial text-[36px] font-semibold tabular-nums leading-tight">
                  <RollingNumber value={formatNumber(stepsCount)} />
                </div>
                <p className="text-[12px] text-[var(--ef-ink-secondary)] tabular-nums">
                  {todaySteps
                    ? tx('wellnessUI.distEst', { dist: formatDistanceKm(todaySteps.distanceMeters) })
                    : tx('wellnessUI.noReadingYet')}
                  {wellnessProfile.stepGoalEnabled
                    ? tx('wellnessUI.goalSuffix', { goal: formatNumber(wellnessProfile.dailyStepGoal) })
                    : ''}
                </p>
              </div>
              <button
                type="button"
                disabled={isPending('steps_native_sync')}
                onClick={() => void syncNativeSteps()}
                aria-label={tx('wellnessUI.syncAria')}
                className="tap-press min-h-[40px] px-3.5 rounded-full border border-[var(--ef-border)] text-[12px] inline-flex items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                {tx('wellnessUI.syncBtn')}
              </button>
            </div>

            {wellnessProfile.stepGoalEnabled && (
              <div className="w-full h-2.5 rounded-full bg-[var(--ef-bar-track)] overflow-hidden">
                <div className="h-full rounded-full bg-[var(--ef-coral)] transition-all duration-300" style={{ width: `${stepsPct}%` }} />
              </div>
            )}

            {/* Live DeviceMotion Pedometer Control */}
            <div className="rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-bg)] p-3 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-semibold flex items-center gap-1.5">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      liveStepsActive ? 'bg-[var(--ef-sage)] animate-pulse' : 'bg-[var(--ef-ink-muted)]'
                    }`}
                  />
                  {liveStepsActive
                    ? tx('wellnessUI.countingLive', { count: formatNumber(liveStepsSessionCount) })
                    : tx('wellnessUI.liveMotionCounter')}
                </div>
                <div className="text-[11px] text-[var(--ef-ink-secondary)] truncate">
                  {liveStepsError || (liveStepsActive ? tx('wellnessUI.keepWalking') : tx('wellnessUI.usesAccel'))}
                </div>
              </div>
              <button
                type="button"
                onClick={() => void toggleLiveStepCounter()}
                className={`tap-press min-h-[40px] px-3.5 rounded-full text-xs font-semibold shrink-0 ${
                  liveStepsActive
                    ? 'bg-[#C93B32]/15 text-[#E07A6B] border border-[#C93B32]/35'
                    : 'bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)]'
                }`}
              >
                {liveStepsActive ? tx('wellnessUI.stopBtn') : tx('wellnessUI.startShort')}
              </button>
            </div>

            {/* Quick-Add Step Increments */}
            <div className="grid grid-cols-3 gap-2">
              {[250, 500, 1000].map((inc) => (
                <button
                  key={inc}
                  type="button"
                  onClick={() => addSteps(inc, 'manual')}
                  className="tap-press min-h-[44px] rounded-xl border border-[var(--ef-border)] bg-[var(--ef-elevated)] text-xs font-semibold tabular-nums hover:border-[var(--ef-coral)]"
                >
                  {tx('wellnessUI.addStepsBtn', { count: formatNumber(inc) })}
                </button>
              ))}
            </div>

            <form onSubmit={(e) => void handleManualStepsSubmit(e)} className="flex gap-2">
              <input
                type="number"
                inputMode="numeric"
                min={0}
                max={150000}
                value={manualStepInput}
                onChange={(e) => setManualStepInput(e.target.value)}
                placeholder={tx('wellnessUI.customStepsPlaceholder')}
                className="flex-1 min-h-[44px] rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-bg)] px-3.5 text-[14px] tabular-nums"
              />
              <button
                type="submit"
                className="tap-press min-h-[44px] px-4 rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-[13px] font-semibold"
              >
                {tx('wellnessUI.saveBtn')}
              </button>
            </form>
          </div>

          <div className="rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-bg)] p-3.5 flex gap-2.5 text-[12px] text-[var(--ef-ink-secondary)]">
            <Info className="w-4 h-4 text-[var(--ef-coral)] shrink-0 mt-0.5" />
            <p>{activityCapabilities.explanation}</p>
          </div>

          {/* Weekly / Monthly Step Trend */}
          <div className="rounded-[22px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-editorial text-[18px] font-semibold">{tx('wellnessUI.activityHistory')}</h3>
              <div className="flex gap-1 p-0.5 rounded-xl border border-[var(--ef-border)] bg-[var(--ef-bg)]">
                {(['7d', '30d'] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setStepRange(r)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-medium ${
                      stepRange === r ? 'bg-[var(--ef-surface)] text-[var(--ef-ink)]' : 'text-[var(--ef-ink-secondary)]'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>
            <p className="text-[12px] text-[var(--ef-ink-secondary)] tabular-nums">
              {tx('wellnessUI.avgPrefix', {
                val: activeStepTrend.averageSteps
                  ? tx('wellnessUI.avgStepsPerDay', { avg: formatNumber(activeStepTrend.averageSteps) })
                  : '—',
              })}{' '}
              · {tx('wellnessUI.totalSuffix', { total: formatNumber(activeStepTrend.totalSteps) })}
            </p>
            <div className="flex items-end gap-1 h-20">
              {activeStepTrend.series.map((d) => {
                const maxVal = Math.max(wellnessProfile.dailyStepGoal, ...activeStepTrend.series.map((s) => s.steps), 1000);
                const hPct = d.steps > 0 ? Math.max(8, Math.round((d.steps / maxVal) * 100)) : 0;
                return (
                  <div key={d.date} className="flex-1 h-full flex items-end">
                    <div
                      title={`${getShortDateLabel(d.date, language)}: ${tx('wellnessUI.stepsUnit', { count: formatNumber(d.steps) })}`}
                      className="w-full rounded-t bg-[var(--ef-coral)]/85 transition-all"
                      style={{ height: `${hPct}%` }}
                    />
                  </div>
                );
              })}
            </div>
          </div>

          <p className="text-[12px] text-[var(--ef-ink-secondary)] px-1">
            {guidance.stepRationale}
          </p>
        </div>
      )}

      {/* EXERCISE & GUIDED ACTIVITIES */}
      {section === 'move' && (
        <div className="space-y-4">
          <div className="space-y-2.5">
            <h3 className="font-editorial text-[20px] font-semibold">{tx('wellnessUI.guidedRoutines')}</h3>
            <div className="space-y-2.5">
              {GUIDED_ACTIVITIES.map((act) => {
                const done = completedActivityIdsToday.includes(act.id);
                const locAct = getLocalizedGuidedActivity(language, act.id, {
                  title: act.title,
                  subtitle: act.subtitle,
                });
                return (
                  <div
                    key={act.id}
                    className="rounded-[22px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-4 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <h4 className="font-editorial text-[18px] font-semibold leading-tight">{locAct.title}</h4>
                      <p className="text-[12px] text-[var(--ef-ink-secondary)] mt-0.5">{locAct.subtitle}</p>
                      <p className="text-[11px] text-[var(--ef-ink-muted)] mt-1">
                        {getLocalizedWorkoutMeta(language, act.difficulty)} ·{' '}
                        {tx('wellnessUI.minsPeriod', { min: formatNumber(getGuidedActivityTotalMinutes(act)) })} ·{' '}
                        {tx('wellnessUI.stepsCountMeta', { count: formatNumber(act.exerciseIds.length) })}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveActivity(act)}
                      className="tap-press min-h-[40px] px-4 rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-[12px] font-semibold inline-flex items-center gap-1.5 shrink-0"
                    >
                      {done ? <Check className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                      {done ? tx('wellnessUI.doneBtn') : tx('wellnessUI.startBtn')}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="space-y-3 pt-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-editorial text-[20px] font-semibold">{tx('wellnessUI.exerciseLibrary')}</h3>
              <select
                value={exFilter}
                onChange={(e) => setExFilter(e.target.value as 'all' | ExerciseCategory)}
                aria-label={tx('wellnessUI.filterCatAria')}
                className="rounded-xl border border-[var(--ef-border)] bg-[var(--ef-surface)] px-2.5 py-1.5 text-[12px]"
              >
                <option value="all">{tx('wellnessUI.allCategories')}</option>
                {(Object.keys(EXERCISE_CATEGORY_LABELS) as ExerciseCategory[]).map((cat) => (
                  <option key={cat} value={cat}>
                    {getLocalizedExerciseCategory(language, cat, EXERCISE_CATEGORY_LABELS[cat])}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-3">
              {filteredExercises.map((ex) => (
                <div
                  key={ex.id}
                  className="rounded-[22px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-4 space-y-3"
                >
                  <ExerciseIllustration pose={ex.illustration} className="w-full h-28" />
                  <div>
                    <div className="flex items-baseline justify-between gap-2">
                      <h4 className="font-editorial text-[18px] font-semibold">{ex.name}</h4>
                      <span className="text-[11px] text-[var(--ef-ink-muted)] whitespace-nowrap">
                        {getLocalizedWorkoutMeta(language, ex.difficulty)} · {ex.repsLabel}
                      </span>
                    </div>
                    <p className="text-[12px] text-[var(--ef-ink-secondary)] mt-0.5">{ex.shortDescription}</p>
                  </div>
                  <ol className="text-[12px] text-[var(--ef-ink-secondary)] list-decimal list-inside space-y-1">
                    {ex.instructions.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ol>
                  <p className="text-[11px] text-[var(--ef-coral)]">{ex.safetyGuidance}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SLEEP & BEDTIME */}
      {section === 'sleep' && (
        <div className="space-y-4">
          {/* Primary Sleep Lockdown Launcher */}
          <div className="rounded-[24px] hm-squircle border border-[#D9B675]/40 bg-[#121311] text-[#F1EFE6] p-5 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-editorial text-[21px] font-semibold">{tx('wellnessUI.sleepTimerTitle')}</h3>
                <p className="text-xs text-white/65 mt-0.5 leading-relaxed">
                  {tx('wellnessUI.sleepTimerDesc')}
                </p>
              </div>
              <Moon className="w-6 h-6 text-[#D9B675] shrink-0" />
            </div>
            <button
              type="button"
              onClick={handleStartSleepNow}
              className="tap-press w-full min-h-[48px] rounded-full bg-[#D9B675] text-[#11120F] text-sm font-semibold flex items-center justify-center gap-2"
            >
              <Moon className="w-4 h-4" />
              {tx('wellnessUI.sleepingNowBtn')}
            </button>
          </div>

          <form onSubmit={(e) => void handleSleepSubmit(e)} className="rounded-[24px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-5 space-y-4">
            <div className="flex items-baseline justify-between">
              <div>
                <h3 className="font-editorial text-[20px] font-semibold">{tx('wellnessUI.manualSleepLog')}</h3>
                <p className="text-[12px] text-[var(--ef-ink-secondary)]">{guidance.suggestedSleepWindow}</p>
              </div>
              <span className="font-editorial text-[22px] font-semibold tabular-nums">
                {formatSleepDuration(sleepPreviewMin)}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-[11px] text-[var(--ef-ink-muted)] block">{tx('wellnessUI.sleepBedtime')}</span>
                <input
                  type="time"
                  value={bedtime}
                  onChange={(e) => setBedtime(e.target.value)}
                  className="w-full min-h-[42px] rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-bg)] px-3 text-[14px] tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-[var(--ef-ink-muted)] block">{tx('wellnessUI.sleepWake')}</span>
                <input
                  type="time"
                  value={wakeTime}
                  onChange={(e) => setWakeTime(e.target.value)}
                  className="w-full min-h-[42px] rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-bg)] px-3 text-[14px] tabular-nums"
                />
              </label>
            </div>

            <label className="flex items-center justify-between gap-3 text-[13px]">
              <span>{tx('wellnessUI.windDownCheck')}</span>
              <input
                type="checkbox"
                checked={windDownDone}
                onChange={(e) => setWindDownDone(e.target.checked)}
                className="w-5 h-5 accent-[var(--ef-coral)]"
              />
            </label>

            <input
              type="text"
              maxLength={300}
              value={sleepNote}
              onChange={(e) => setSleepNote(e.target.value)}
              placeholder={tx('wellnessUI.sleepNotePlaceholder')}
              className="w-full min-h-[42px] rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-bg)] px-3.5 text-[13px]"
            />

            {sleepError && (
              <div className="rounded-xl border border-[#A64236]/40 bg-[#A64236]/15 px-3 py-2 text-xs text-[var(--ef-ink)]">
                {sleepError}
              </div>
            )}

            <button
              type="submit"
              className="tap-press w-full min-h-[46px] rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-[14px] font-semibold"
            >
              {tx('wellnessUI.saveSleep')}
            </button>
          </form>

          <div className="rounded-[22px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-4 space-y-2.5">
            <div className="flex items-baseline justify-between">
              <h4 className="font-editorial text-[18px] font-semibold">{tx('wellnessUI.recent7Nights')}</h4>
              <span className="text-[12px] text-[var(--ef-ink-secondary)] tabular-nums">
                {tx('wellnessUI.avgPrefix', {
                  val: weeklySleep.averageMinutes ? formatSleepDuration(weeklySleep.averageMinutes) : '—',
                })}
              </span>
            </div>
            <div className="divide-y divide-[var(--ef-border)]/50">
              {weeklySleep.series.slice().reverse().map((row) => (
                <div key={row.date} className="py-2 flex items-center justify-between text-[13px]">
                  <span className="text-[var(--ef-ink-secondary)] tabular-nums">
                    {getShortDateLabel(row.date, language)}
                  </span>
                  {row.log ? (
                    <span className="tabular-nums">
                      {formatSleepDuration(row.log.durationMinutes)} · {row.log.bedtime}–{row.log.wakeTime} · {row.log.source}
                    </span>
                  ) : (
                    <span className="text-[var(--ef-ink-muted)] text-[12px]">{tx('wellnessUI.notLogged')}</span>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <GuidedActivityPlayer
        activity={activeActivity}
        onClose={() => setActiveActivity(null)}
        onComplete={markGuidedActivityComplete}
      />
      <WellnessProfileSheet open={profileOpen} onClose={() => setProfileOpen(false)} />
      <WidgetShowcaseSheet open={widgetsOpen} onClose={() => setWidgetsOpen(false)} />
    </div>
  );
};
