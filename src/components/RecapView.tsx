import React, { useMemo, useState } from 'react';
import { Award, Download } from 'lucide-react';
import { calculateHabitStreak, calculateYearlyRecap } from '../core';
import { useApp } from '../context/AppContext';
import { useFeatures } from '../context/FeaturesContext';
import { useI18n } from '../context/I18nContext';

export const RecapView: React.FC = () => {
  const { habits, entries, todayKey, showToast } = useApp();
  const { goals, focusSessions } = useFeatures();
  const { language, isRtl, tx, formatNumber } = useI18n();
  const currentYear = todayKey.slice(0, 4);
  const [selectedYear, setSelectedYear] = useState(currentYear);
  const [exporting, setExporting] = useState(false);

  const longestStreak = useMemo(() => {
    let best = 0;
    for (const h of habits) {
      const s = calculateHabitStreak(h, entries, todayKey);
      if (s.longestStreak > best) best = s.longestStreak;
    }
    return best;
  }, [entries, habits, todayKey]);

  const recap = useMemo(
    () => calculateYearlyRecap(selectedYear, habits, entries, goals, focusSessions, longestStreak, language),
    [entries, focusSessions, goals, habits, language, longestStreak, selectedYear]
  );

  const handleExportCard = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 1080;
      canvas.height = 1350;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Obsidian Habimora card — never includes private journal or spaces
      ctx.fillStyle = '#11120F';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.strokeStyle = '#3A3A35';
      ctx.lineWidth = 3;
      ctx.strokeRect(64, 64, canvas.width - 128, canvas.height - 128);

      ctx.textAlign = isRtl ? 'right' : 'left';
      const anchorX = isRtl ? canvas.width - 112 : 112;
      const labelX = isRtl ? canvas.width - 148 : 148;
      const valueX = isRtl ? 148 : canvas.width - 148;

      ctx.fillStyle = '#D18E78';
      ctx.font = '600 28px DM Sans, sans-serif';
      ctx.fillText(tx('recap.canvasBanner'), anchorX, 160);

      ctx.fillStyle = '#F1EFE6';
      ctx.font = '700 120px Fraunces, Georgia, serif';
      ctx.fillText(recap.year, anchorX, 300);

      const rows: Array<[string, string]> = [
        [tx('recap.completions'), formatNumber(recap.totalCompletions)],
        [tx('recap.activeDays'), formatNumber(recap.activeDays)],
        [tx('recap.longestStreak'), tx('recap.canvasDaysUnit', { n: formatNumber(recap.longestStreak) })],
        [tx('recap.focusTime'), tx('recap.canvasMinUnit', { n: formatNumber(recap.totalFocusMinutes) })],
        [tx('recap.goalsAchieved'), formatNumber(recap.goalsAchieved)],
        [tx('recap.bestMonth'), recap.mostConsistentMonth ?? '—'],
      ];

      let y = 440;
      for (const [label, val] of rows) {
        ctx.fillStyle = '#252622';
        ctx.fillRect(112, y - 56, canvas.width - 224, 96);
        ctx.fillStyle = '#A8A69E';
        ctx.font = '400 30px DM Sans, sans-serif';
        ctx.textAlign = isRtl ? 'right' : 'left';
        ctx.fillText(label, labelX, y + 2);
        ctx.fillStyle = '#F1EFE6';
        ctx.font = '600 42px Fraunces, Georgia, serif';
        ctx.textAlign = isRtl ? 'left' : 'right';
        ctx.fillText(val, valueX, y + 4);
        y += 120;
      }

      ctx.textAlign = isRtl ? 'right' : 'left';
      if (recap.mostCompletedHabit) {
        ctx.fillStyle = '#D18E78';
        ctx.font = '500 28px DM Sans, sans-serif';
        ctx.fillText(
          tx('recap.canvasMostConsistent', {
            name: recap.mostCompletedHabit.name,
            count: formatNumber(recap.mostCompletedHabit.count),
          }),
          anchorX,
          1210
        );
      }

      ctx.fillStyle = '#8F8D85';
      ctx.font = '400 24px DM Sans, sans-serif';
      ctx.fillText(tx('recap.canvasFooter'), anchorX, 1255);

      const url = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = url;
      a.download = `habimora-recap-${recap.year}.png`;
      a.click();
      showToast(tx('recap.exportedToast'));
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-editorial text-[24px] font-semibold leading-tight">{tx('recap.yearlyRecapTitle')}</h2>
          <p className="text-[12px] text-[var(--ef-ink-secondary)] mt-0.5">
            {tx('recap.yearlyRecapSub')}
          </p>
        </div>
        <select
          value={selectedYear}
          onChange={(e) => setSelectedYear(e.target.value)}
          className="min-h-[38px] rounded-full border border-[var(--ef-border)] bg-[var(--ef-surface)] px-3 text-[13px] tabular-nums"
        >
          {[currentYear, String(Number(currentYear) - 1)].map((y) => (
            <option key={y} value={y}>{y}</option>
          ))}
        </select>
      </div>

      {/* Hero recap card */}
      <div className="rounded-[26px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-5 space-y-5">
        <div className="flex items-baseline justify-between">
          <div>
            <p className="text-[11px] uppercase tracking-wider text-[var(--ef-coral)]">Habimora {recap.year}</p>
            <p className="font-editorial text-[42px] font-semibold leading-none tabular-nums mt-1">
              {formatNumber(recap.totalCompletions)}
            </p>
            <p className="text-[12px] text-[var(--ef-ink-secondary)] mt-1">{tx('recap.completionsLogged')}</p>
          </div>
          <button
            type="button"
            disabled={exporting}
            onClick={() => void handleExportCard()}
            className="tap-press min-h-[40px] px-3.5 rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-[12px] font-semibold flex items-center gap-1.5 disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            {exporting ? tx('recap.savingBtn') : tx('recap.exportPng')}
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-[var(--ef-border)]/60">
          <div className="rounded-2xl bg-[var(--ef-elevated)] p-3">
            <p className="text-[11px] text-[var(--ef-ink-muted)]">{tx('recap.activeDays')}</p>
            <p className="font-editorial text-[24px] tabular-nums">{formatNumber(recap.activeDays)}</p>
          </div>
          <div className="rounded-2xl bg-[var(--ef-elevated)] p-3">
            <p className="text-[11px] text-[var(--ef-ink-muted)]">{tx('recap.longestStreak')}</p>
            <p className="font-editorial text-[24px] tabular-nums">
              {tx('recap.dayUnitShort', { n: formatNumber(recap.longestStreak) })}
            </p>
          </div>
          <div className="rounded-2xl bg-[var(--ef-elevated)] p-3">
            <p className="text-[11px] text-[var(--ef-ink-muted)]">{tx('recap.focusTime')}</p>
            <p className="font-editorial text-[24px] tabular-nums">
              {tx('recap.minUnitShort', { n: formatNumber(recap.totalFocusMinutes) })}
            </p>
          </div>
          <div className="rounded-2xl bg-[var(--ef-elevated)] p-3">
            <p className="text-[11px] text-[var(--ef-ink-muted)]">{tx('recap.goalsAchieved')}</p>
            <p className="font-editorial text-[24px] tabular-nums">{formatNumber(recap.goalsAchieved)}</p>
          </div>
        </div>

        {(recap.mostConsistentMonth || recap.mostCompletedHabit) && (
          <div className="space-y-1 text-[13px] pt-1">
            {recap.mostConsistentMonth && (
              <p className="text-[var(--ef-ink-secondary)]">
                {tx('recap.bestMonth')}: <span className="text-[var(--ef-ink)] font-medium">{recap.mostConsistentMonth}</span>
              </p>
            )}
            {recap.mostCompletedHabit && (
              <p className="text-[var(--ef-ink-secondary)]">
                {tx('recap.mostCompletedHabit')}{' '}
                <span className="text-[var(--ef-ink)] font-medium">{recap.mostCompletedHabit.name}</span>{' '}
                <span className="tabular-nums text-[var(--ef-coral)]">({formatNumber(recap.mostCompletedHabit.count)})</span>
              </p>
            )}
          </div>
        )}
      </div>

      {/* Earned Milestones */}
      <div className="space-y-2">
        <p className="text-[11px] uppercase tracking-wider text-[var(--ef-ink-muted)]">{tx('recap.achievementsHeading')}</p>
        {recap.unlockedAchievements.length === 0 ? (
          <div className="rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)] p-4 text-[13px] text-[var(--ef-ink-secondary)]">
            {tx('recap.achievementsEmpty')}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2.5">
            {recap.unlockedAchievements.map((a) => (
              <div
                key={a.id}
                className="rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)] p-3.5 space-y-1"
              >
                <Award className="w-4 h-4 text-[var(--ef-coral)]" />
                <p className="font-editorial text-[16px] font-semibold leading-tight">{a.title}</p>
                <p className="text-[11px] text-[var(--ef-ink-secondary)]">{a.subtitle}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
