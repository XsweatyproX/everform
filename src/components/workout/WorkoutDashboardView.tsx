import React, { useMemo, useState } from 'react';
import { Award, CalendarDays, Dumbbell, History, Play, Plus, SlidersHorizontal, TrendingUp } from 'lucide-react';
import {
  addDays,
  buildWorkoutMonthHeatmap,
  calculateSessionVolumeKg,
  computeWorkoutStats,
  formatDurationCompact,
  formatVolume,
  getShortDateLabel,
  getWeekDates,
  getWeekdayLetter,
  type WorkoutSession,
} from '../../core';
import { useApp } from '../../context/AppContext';
import { useWorkouts } from '../../context/WorkoutContext';
import { ConfirmDialog } from '../ConfirmDialog';
import { BentoCard } from '../ui/BentoCard';
import { BottomSheet } from '../ui/BottomSheet';
import { OnyxIcon } from '../ui/Icon';
import { ExerciseLibrarySheet } from './ExerciseLibrarySheet';

interface WorkoutDashboardViewProps {
  onNavigateTab: (tab: 'planner' | 'library' | 'history') => void;
}

type VolumeRangePreset = '7d' | '30d' | '90d' | 'custom';

export const WorkoutDashboardView: React.FC<WorkoutDashboardViewProps> = ({ onNavigateTab }) => {
  const { todayKey } = useApp();
  const {
    weightUnit,
    setWeightUnit,
    sessions,
    personalRecords,
    activeSession,
    expandWorkoutOverlay,
    getPlannedForDate,
    startWorkout,
  } = useWorkouts();

  const [volumeRange, setVolumeRange] = useState<VolumeRangePreset>('7d');
  const [customStart, setCustomStart] = useState(() => addDays(todayKey, -14));
  const [customEnd, setCustomEnd] = useState(todayKey);
  const [heatmapYearMonth, setHeatmapYearMonth] = useState(() => todayKey.slice(0, 7));
  const [selectedDayCells, setSelectedDayCells] = useState<string | null>(null);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [conflictOpen, setConflictOpen] = useState(false);

  const plannedToday = useMemo(() => getPlannedForDate(todayKey), [getPlannedForDate, todayKey]);
  const completedSessions = useMemo(
    () =>
      sessions
        .filter((s) => s.status === 'completed')
        .slice()
        .sort((a, b) => (b.endedAt ?? b.startedAt).localeCompare(a.endedAt ?? a.startedAt)),
    [sessions]
  );

  // Weekly consistency 7 days
  const weekDates = useMemo(() => getWeekDates(todayKey, 1), [todayKey]);
  const weekCompletedMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of completedSessions) {
      map.set(s.scheduleDateKey, (map.get(s.scheduleDateKey) ?? 0) + 1);
    }
    return map;
  }, [completedSessions]);
  const workoutsThisWeek = useMemo(
    () => weekDates.reduce((acc, d) => acc + ((weekCompletedMap.get(d) ?? 0) > 0 ? 1 : 0), 0),
    [weekCompletedMap, weekDates]
  );

  // Volume Stats by selected range
  const { rangeStart, rangeEnd, rangeLabel } = useMemo(() => {
    if (volumeRange === '30d') {
      return { rangeStart: addDays(todayKey, -29), rangeEnd: todayKey, rangeLabel: 'Last 30 days' };
    }
    if (volumeRange === '90d') {
      return { rangeStart: addDays(todayKey, -89), rangeEnd: todayKey, rangeLabel: 'Last 90 days' };
    }
    if (volumeRange === 'custom') {
      const s = customStart <= customEnd ? customStart : customEnd;
      const e = customStart <= customEnd ? customEnd : customStart;
      return { rangeStart: s, rangeEnd: e, rangeLabel: `${getShortDateLabel(s)} – ${getShortDateLabel(e)}` };
    }
    return { rangeStart: addDays(todayKey, -6), rangeEnd: todayKey, rangeLabel: 'Last 7 days' };
  }, [customEnd, customStart, todayKey, volumeRange]);

  const stats = useMemo(
    () => computeWorkoutStats(completedSessions, rangeStart, rangeEnd),
    [completedSessions, rangeEnd, rangeStart]
  );

  // Build 3-month display for Heatmap matching Reference 3 + current month focus
  const monthKeys = useMemo(() => {
    const [y, m] = heatmapYearMonth.split('-').map(Number);
    const makeKey = (year: number, monthIdxZero: number) => {
      const d = new Date(Date.UTC(year, monthIdxZero, 15));
      return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    };
    return [makeKey(y, m - 3), makeKey(y, m - 2), makeKey(y, m - 1)];
  }, [heatmapYearMonth]);

  const shiftMonth = (delta: number) => {
    const [y, m] = heatmapYearMonth.split('-').map(Number);
    const d = new Date(Date.UTC(y, m - 1 + delta, 15));
    setHeatmapYearMonth(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`);
  };

  const monthLabel = (ym: string) => {
    const [y, m] = ym.split('-').map(Number);
    return new Intl.DateTimeFormat('en-US', { month: 'short' }).format(new Date(Date.UTC(y, m - 1, 15)));
  };

  const daySessionsForSheet: WorkoutSession[] = useMemo(() => {
    if (!selectedDayCells) return [];
    return completedSessions.filter((s) => s.scheduleDateKey === selectedDayCells);
  }, [completedSessions, selectedDayCells]);

  const recentSession = completedSessions[0] ?? null;
  const prCount = Object.keys(personalRecords).length;

  const handleStartToday = (replaceExisting = false) => {
    const res = startWorkout({
      routine: plannedToday.routine ?? null,
      dateKey: todayKey,
      customName: plannedToday.routine ? plannedToday.routine.name : 'Open Workout',
      replaceExisting,
    });
    if (res === 'conflict') setConflictOpen(true);
  };

  return (
    <div className="space-y-4">
      {/* Header row matching Reference 3 */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-[26px] font-semibold tracking-tight leading-tight">Workouts</h2>
          <p className="text-[12px] text-[var(--ef-ink-secondary)]">
            Structured strength, bodyweight, cardio & mobility log
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void setWeightUnit(weightUnit === 'kg' ? 'lbs' : 'kg')}
            aria-label={`Switch weight unit (currently ${weightUnit})`}
            className="tap-press min-h-[38px] px-3 rounded-full border border-[var(--ef-border)] bg-[var(--ef-surface)] text-[12px] font-semibold uppercase tracking-wider inline-flex items-center gap-1.5"
          >
            <OnyxIcon icon={SlidersHorizontal} size={13} />
            <span>{weightUnit}</span>
          </button>
          <button
            type="button"
            onClick={() => handleStartToday(false)}
            aria-label="Quick start workout"
            className="tap-press min-w-[38px] min-h-[38px] rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] flex items-center justify-center"
          >
            <OnyxIcon icon={Plus} size={18} />
          </button>
        </div>
      </div>

      {/* Active Workout Banner if running */}
      {activeSession && (
        <BentoCard elevated onClick={expandWorkoutOverlay} className="border-[var(--hm-green)]/50">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] uppercase tracking-[0.12em] text-[var(--hm-green)] font-semibold">
                Session Active
              </p>
              <p className="text-[15px] font-semibold mt-0.5">{activeSession.routineNameSnapshot}</p>
            </div>
            <span className="px-4 py-2 rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-[12px] font-semibold">
              Open
            </span>
          </div>
        </BentoCard>
      )}

      {/* Bento 2-Column Top Grid */}
      <div className="grid grid-cols-2 gap-3">
        {/* Card A — Today's Workout */}
        <BentoCard onClick={() => onNavigateTab('planner')} className="flex flex-col justify-between min-h-[136px]">
          <div className="flex items-center justify-between">
            <div className="w-9 h-9 rounded-full border-2 border-[var(--ef-border-strong)] flex items-center justify-center text-[13px] font-semibold tabular-nums">
              {plannedToday.routine ? plannedToday.routine.exercises.length : 0}
            </div>
            <OnyxIcon icon={Play} size={15} className="text-[var(--ef-ink-muted)]" />
          </div>
          <div className="space-y-0.5 pt-2">
            <p className="text-[14px] font-semibold leading-snug truncate">
              {plannedToday.routine ? plannedToday.routine.name : "Today's Plan"}
            </p>
            <p className="text-[12px] text-[var(--ef-ink-secondary)] truncate">
              {plannedToday.scheduleEntry?.status === 'completed'
                ? 'Completed today'
                : plannedToday.routine
                  ? `${plannedToday.routine.estimatedMinutes} min · Tap to view`
                  : 'Rest or choose routine'}
            </p>
          </div>
        </BentoCard>

        {/* Card B — Weekly Consistency */}
        <BentoCard className="flex flex-col justify-between min-h-[136px]">
          <div className="flex items-baseline justify-between">
            <span className="text-[28px] font-semibold tracking-tight tabular-nums leading-none">
              {workoutsThisWeek}
              <span className="text-[13px] font-normal text-[var(--ef-ink-secondary)] ml-1">/7d</span>
            </span>
            <OnyxIcon icon={CalendarDays} size={15} className="text-[var(--ef-ink-muted)]" />
          </div>
          <div className="space-y-1.5 pt-2">
            <div className="grid grid-cols-7 gap-1">
              {weekDates.map((d) => {
                const count = weekCompletedMap.get(d) ?? 0;
                return (
                  <div key={d} className="flex flex-col items-center gap-1">
                    <span
                      className={`w-2.5 h-2.5 rounded-full ${
                        count > 0 ? 'bg-[var(--ef-ink)]' : 'bg-[var(--ef-elevated)] border border-[var(--ef-border)]'
                      }`}
                    />
                    <span className="text-[9px] uppercase text-[var(--ef-ink-muted)]">
                      {getWeekdayLetter(d)}
                    </span>
                  </div>
                );
              })}
            </div>
            <p className="text-[11px] text-[var(--ef-ink-secondary)]">Weekly workouts</p>
          </div>
        </BentoCard>
      </div>

      {/* Card C — Interactive 3-Month Dot Matrix Heatmap (Reference 3) */}
      <BentoCard className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-[13px] font-semibold">Activity Heatmap</span>
            <span className="text-[11px] text-[var(--ef-ink-muted)] tabular-nums">
              {completedSessions.length} logged
            </span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              className="tap-press min-w-[28px] min-h-[28px] rounded-full border border-[var(--ef-border)] text-[12px] text-[var(--ef-ink-secondary)]"
              aria-label="Previous month"
            >
              ‹
            </button>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              className="tap-press min-w-[28px] min-h-[28px] rounded-full border border-[var(--ef-border)] text-[12px] text-[var(--ef-ink-secondary)]"
              aria-label="Next month"
            >
              ›
            </button>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3">
          {monthKeys.map((ym) => {
            const cells = buildWorkoutMonthHeatmap(completedSessions, ym);
            return (
              <div key={ym} className="space-y-1.5">
                <p className="text-[11px] font-medium text-[var(--ef-ink-secondary)] text-center">
                  {monthLabel(ym)}
                </p>
                <div className="grid grid-cols-7 gap-1 justify-items-center">
                  {cells.map((c) => (
                    <button
                      key={c.dateKey}
                      type="button"
                      onClick={() => setSelectedDayCells(c.dateKey)}
                      aria-label={`${c.dateKey}: ${c.sessionsCount} workouts`}
                      className={`w-2 h-2 rounded-full transition-transform hover:scale-125 ${
                        c.intensity === 3
                          ? 'bg-[var(--ef-ink)] shadow-[0_0_6px_rgba(255,255,255,0.65)]'
                          : c.intensity > 0
                            ? 'bg-[var(--ef-ink)]/85'
                            : 'bg-[var(--ef-elevated)]'
                      }`}
                    />
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex items-center justify-between pt-1 border-t border-[var(--ef-border)]/60">
          <div className="min-w-0">
            <p className="text-[13px] font-medium truncate">
              {plannedToday.routine ? plannedToday.routine.name : 'Tap any date dot to inspect'}
            </p>
            <p className="text-[11px] text-[var(--ef-ink-secondary)]">
              {selectedDayCells ? `Selected: ${getShortDateLabel(selectedDayCells)}` : 'Real completed workout days glow white'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('history')}
            className="tap-press text-[12px] font-medium text-[var(--ef-ink-secondary)] hover:text-[var(--ef-ink)] shrink-0"
          >
            History →
          </button>
        </div>
      </BentoCard>

      {/* Card D — Volume Lifted + Date Filter */}
      <BentoCard className="space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-[13px] font-semibold">Volume lifted</p>
            <p className="text-[11px] text-[var(--ef-ink-secondary)]">{rangeLabel}</p>
          </div>
          <p className="text-[22px] font-semibold tracking-tight tabular-nums">
            {formatVolume(stats.totalVolumeKg, weightUnit)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(['7d', '30d', '90d', 'custom'] as const).map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => setVolumeRange(preset)}
              className={`tap-press min-h-[30px] px-3 rounded-full text-[11px] font-medium ${
                volumeRange === preset
                  ? 'bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)]'
                  : 'border border-[var(--ef-border)] bg-[var(--ef-elevated)] text-[var(--ef-ink-secondary)]'
              }`}
            >
              {preset === 'custom' ? 'Custom' : preset.toUpperCase()}
            </button>
          ))}
        </div>

        {volumeRange === 'custom' && (
          <div className="grid grid-cols-2 gap-2 pt-1">
            <label className="text-[11px] text-[var(--ef-ink-secondary)] space-y-1">
              <span>From</span>
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="w-full min-h-[36px] rounded-xl border border-[var(--ef-border)] bg-[var(--ef-canvas)] px-2.5 text-[12px]"
              />
            </label>
            <label className="text-[11px] text-[var(--ef-ink-secondary)] space-y-1">
              <span>To</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="w-full min-h-[36px] rounded-xl border border-[var(--ef-border)] bg-[var(--ef-canvas)] px-2.5 text-[12px]"
              />
            </label>
          </div>
        )}

        <div className="grid grid-cols-3 gap-2 pt-1 text-center">
          <div className="rounded-xl border border-[var(--ef-border)] bg-[var(--ef-canvas)] py-2">
            <p className="text-[15px] font-semibold tabular-nums">{stats.workoutCount}</p>
            <p className="text-[10px] text-[var(--ef-ink-muted)] uppercase tracking-wider">Sessions</p>
          </div>
          <div className="rounded-xl border border-[var(--ef-border)] bg-[var(--ef-canvas)] py-2">
            <p className="text-[15px] font-semibold tabular-nums">{stats.totalSets}</p>
            <p className="text-[10px] text-[var(--ef-ink-muted)] uppercase tracking-wider">Sets</p>
          </div>
          <div className="rounded-xl border border-[var(--ef-border)] bg-[var(--ef-canvas)] py-2">
            <p className="text-[15px] font-semibold tabular-nums">{stats.totalMinutes}m</p>
            <p className="text-[10px] text-[var(--ef-ink-muted)] uppercase tracking-wider">Active Time</p>
          </div>
        </div>
      </BentoCard>

      {/* Card E & F — Recent Workout + Quick Actions */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <BentoCard onClick={() => onNavigateTab('history')} className="space-y-1.5">
          <div className="flex items-center justify-between text-[12px] text-[var(--ef-ink-muted)]">
            <span>Recent Workout</span>
            <OnyxIcon icon={History} size={14} />
          </div>
          {recentSession ? (
            <>
              <p className="text-[15px] font-semibold truncate">{recentSession.routineNameSnapshot}</p>
              <p className="text-[12px] text-[var(--ef-ink-secondary)] tabular-nums">
                {getShortDateLabel(recentSession.scheduleDateKey)} ·{' '}
                {formatDurationCompact(recentSession.elapsedActiveSec)} ·{' '}
                {formatVolume(calculateSessionVolumeKg(recentSession), weightUnit)}
              </p>
            </>
          ) : (
            <p className="text-[13px] text-[var(--ef-ink-secondary)]">
              No sessions completed yet. Log your first workout to populate metrics.
            </p>
          )}
        </BentoCard>

        <BentoCard className="space-y-2.5">
          <div className="flex items-center justify-between text-[12px] text-[var(--ef-ink-muted)]">
            <span>Quick Actions</span>
            <span className="inline-flex items-center gap-1 text-[var(--hm-gold)] tabular-nums">
              <OnyxIcon icon={Award} size={13} />
              {prCount} PRs
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => handleStartToday(false)}
              className="tap-press min-h-[38px] rounded-xl bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-[12px] font-semibold inline-flex items-center justify-center gap-1.5"
            >
              <OnyxIcon icon={Play} size={13} />
              <span>Quick Start</span>
            </button>
            <button
              type="button"
              onClick={() => setLibraryOpen(true)}
              className="tap-press min-h-[38px] rounded-xl border border-[var(--ef-border)] bg-[var(--ef-elevated)] text-[12px] font-medium inline-flex items-center justify-center gap-1.5"
            >
              <OnyxIcon icon={Dumbbell} size={13} />
              <span>Exercises</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('library')}
              className="tap-press min-h-[38px] rounded-xl border border-[var(--ef-border)] bg-[var(--ef-elevated)] text-[12px] font-medium inline-flex items-center justify-center gap-1.5 col-span-2"
            >
              <OnyxIcon icon={TrendingUp} size={13} />
              <span>Routines & Starter Templates</span>
            </button>
          </div>
        </BentoCard>
      </div>

      {/* Day Inspect Bottom Sheet */}
      <BottomSheet
        open={Boolean(selectedDayCells)}
        onClose={() => setSelectedDayCells(null)}
        title={selectedDayCells ? `Workouts · ${getShortDateLabel(selectedDayCells)}` : 'Workouts'}
      >
        <div className="space-y-3 pb-4">
          {daySessionsForSheet.length === 0 ? (
            <p className="text-[13px] text-[var(--ef-ink-secondary)]">
              No completed workouts recorded on {selectedDayCells}.
            </p>
          ) : (
            daySessionsForSheet.map((s) => (
              <div
                key={s.id}
                className="rounded-[18px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-3.5 space-y-1"
              >
                <p className="text-[14px] font-semibold">{s.routineNameSnapshot}</p>
                <p className="text-[12px] text-[var(--ef-ink-secondary)] tabular-nums">
                  {formatDurationCompact(s.elapsedActiveSec)} ·{' '}
                  {formatVolume(calculateSessionVolumeKg(s), weightUnit)} · {s.exercises.length} exercises
                </p>
              </div>
            ))
          )}
        </div>
      </BottomSheet>

      <ExerciseLibrarySheet open={libraryOpen} onClose={() => setLibraryOpen(false)} />

      <ConfirmDialog
        open={conflictOpen}
        title="Workout already active"
        description={`"${activeSession?.routineNameSnapshot ?? 'Active workout'}" is running. Discard it and start a new one?`}
        confirmLabel="Replace & Start"
        destructive
        onCancel={() => setConflictOpen(false)}
        onConfirm={() => {
          setConflictOpen(false);
          handleStartToday(true);
        }}
      />
    </div>
  );
};
