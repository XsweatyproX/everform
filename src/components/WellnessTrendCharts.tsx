import React, { useMemo, useState } from 'react';
import { Droplets, Footprints, Moon } from 'lucide-react';
import { addDays, getWeekdayLetter, type SleepLog, type StepLog, type WaterLog } from '../core';
import { useI18n } from '../context/I18nContext';
import { BentoCard } from './ui/BentoCard';

interface TrendBarPoint {
  date: string;
  label: string;
  value: number;
  goalMet: boolean;
}

const TrendBarChart: React.FC<{
  title: string;
  icon: React.ReactNode;
  points: TrendBarPoint[];
  goal: number;
  unit: string;
  isHours?: boolean;
  barColor: string;
  avgLabel: string;
  goalLabel: string;
  formatNumber: (n: number) => string;
  emptyText: string;
}> = ({ title, icon, points, goal, unit, isHours, barColor, avgLabel, goalLabel, formatNumber, emptyText }) => {
  const maxVal = Math.max(goal * 1.05, ...points.map((p) => p.value), 1);
  const logged = points.filter((p) => p.value > 0);
  const avg = logged.length > 0 ? logged.reduce((sum, p) => sum + p.value, 0) / logged.length : 0;

  return (
    <BentoCard className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {icon}
          <h3 className="font-editorial text-[18px] font-semibold">{title}</h3>
        </div>
        {logged.length > 0 && (
          <span className="text-[11px] font-medium text-[var(--ef-ink-secondary)] tabular-nums">
            {avgLabel}: {isHours ? `${avg.toFixed(1)} ${unit}` : `${formatNumber(Math.round(avg))} ${unit}`}
          </span>
        )}
      </div>

      {logged.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--ef-border)] py-7 px-4 text-center text-xs text-[var(--ef-ink-muted)]">
          {emptyText}
        </div>
      ) : (
        <div className="space-y-1.5">
          <div className="relative h-28 flex items-end gap-[3px]">
            {/* Goal reference line */}
            <div
              aria-hidden="true"
              className="absolute start-0 end-0 border-t border-dashed border-[var(--ef-border)] pointer-events-none"
              style={{ bottom: `${Math.min(100, (goal / maxVal) * 100)}%` }}
            />
            {points.map((p) => {
              const heightPct = p.value > 0 ? Math.max(6, Math.min(100, (p.value / maxVal) * 100)) : 2;
              return (
                <div
                  key={p.date}
                  className="flex-1 h-full flex flex-col justify-end group relative"
                  title={`${p.date}: ${isHours ? p.value.toFixed(1) : formatNumber(p.value)} ${unit}`}
                >
                  <div
                    className={`w-full rounded-t-md transition-all duration-300 ${
                      p.value === 0 ? 'bg-[var(--ef-border)]/45' : p.goalMet ? barColor : `${barColor} opacity-55`
                    }`}
                    style={{ height: `${heightPct}%` }}
                  />
                </div>
              );
            })}
          </div>
          {points.length <= 7 ? (
            <div className="flex gap-[3px]">
              {points.map((p) => (
                <span
                  key={p.date}
                  className="flex-1 text-center text-[10px] text-[var(--ef-ink-muted)] tabular-nums"
                >
                  {p.label}
                </span>
              ))}
            </div>
          ) : (
            <div className="flex justify-between text-[10px] text-[var(--ef-ink-muted)] tabular-nums">
              <span>{points[0]?.date.slice(5)}</span>
              <span>{goalLabel}</span>
              <span>{points[points.length - 1]?.date.slice(5)}</span>
            </div>
          )}
        </div>
      )}
    </BentoCard>
  );
};

export const WellnessTrendCharts: React.FC<{
  todayKey: string;
  waterLogs: WaterLog[];
  stepLogs: StepLog[];
  sleepLogs: SleepLog[];
  waterGoalMl: number;
  stepGoal: number;
  sleepGoalHours: number;
}> = ({ todayKey, waterLogs, stepLogs, sleepLogs, waterGoalMl, stepGoal, sleepGoalHours }) => {
  const { t, tx, language, formatNumber } = useI18n();
  const [days, setDays] = useState<7 | 30>(7);

  const dateKeys = useMemo(() => {
    const arr: string[] = [];
    for (let i = days - 1; i >= 0; i -= 1) {
      arr.push(addDays(todayKey, -i));
    }
    return arr;
  }, [days, todayKey]);

  const waterPoints = useMemo<TrendBarPoint[]>(() => {
    const map = new Map(waterLogs.map((l) => [l.entryDate, l.totalMl]));
    return dateKeys.map((d) => {
      const val = map.get(d) ?? 0;
      return { date: d, label: getWeekdayLetter(d, language), value: val, goalMet: val >= waterGoalMl };
    });
  }, [dateKeys, language, waterGoalMl, waterLogs]);

  const stepPoints = useMemo<TrendBarPoint[]>(() => {
    const map = new Map(stepLogs.map((l) => [l.entryDate, l.steps]));
    return dateKeys.map((d) => {
      const val = map.get(d) ?? 0;
      return { date: d, label: getWeekdayLetter(d, language), value: val, goalMet: val >= stepGoal };
    });
  }, [dateKeys, language, stepGoal, stepLogs]);

  const sleepPoints = useMemo<TrendBarPoint[]>(() => {
    const map = new Map(sleepLogs.map((l) => [l.entryDate, l.durationMinutes / 60]));
    return dateKeys.map((d) => {
      const val = map.get(d) ?? 0;
      return { date: d, label: getWeekdayLetter(d, language), value: val, goalMet: val >= sleepGoalHours };
    });
  }, [dateKeys, language, sleepGoalHours, sleepLogs]);

  const stepsUnit = tx('wellnessUI.tabSteps').toLowerCase();
  const hoursUnit = tx('ui.hoursShort');

  return (
    <div className="space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-[var(--ef-ink-muted)]">
          {tx('wChart.subtitle')}
        </span>
        <div className="flex gap-1 p-0.5 rounded-full border border-[var(--ef-border)] bg-[var(--ef-surface)]">
          {([7, 30] as const).map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setDays(d)}
              className={`tap-press min-h-[32px] px-3 rounded-full text-xs font-medium ${
                days === d
                  ? 'bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] font-semibold'
                  : 'text-[var(--ef-ink-secondary)]'
              }`}
            >
              {formatNumber(d)}{tx('habitDetail.dayUnitShort')}
            </button>
          ))}
        </div>
      </div>

      <TrendBarChart
        title={t('stats.waterTrend')}
        icon={<Droplets className="w-4 h-4 text-[var(--ef-slate)]" />}
        points={waterPoints}
        goal={waterGoalMl}
        unit="ml"
        barColor="bg-[var(--ef-slate)]"
        avgLabel={tx('wChart.avg')}
        goalLabel={tx('wChart.goal', { val: `${formatNumber(waterGoalMl)} ml` })}
        formatNumber={formatNumber}
        emptyText={t('stats.noDataYet')}
      />

      <TrendBarChart
        title={t('stats.stepsTrend')}
        icon={<Footprints className="w-4 h-4 text-[var(--ef-sage)]" />}
        points={stepPoints}
        goal={stepGoal}
        unit={stepsUnit}
        barColor="bg-[var(--ef-sage)]"
        avgLabel={tx('wChart.avg')}
        goalLabel={tx('wChart.goal', { val: `${formatNumber(stepGoal)} ${stepsUnit}` })}
        formatNumber={formatNumber}
        emptyText={t('stats.noDataYet')}
      />

      <TrendBarChart
        title={t('stats.sleepTrend')}
        icon={<Moon className="w-4 h-4 text-[var(--ef-amber)]" />}
        points={sleepPoints}
        goal={sleepGoalHours}
        unit={hoursUnit}
        isHours
        barColor="bg-[var(--ef-amber)]"
        avgLabel={tx('wChart.avg')}
        goalLabel={tx('wChart.goal', { val: `${formatNumber(sleepGoalHours)} ${hoursUnit}` })}
        formatNumber={formatNumber}
        emptyText={t('stats.noDataYet')}
      />
    </div>
  );
};
