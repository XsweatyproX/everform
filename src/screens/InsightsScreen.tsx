import React, { useMemo } from 'react';
import { BookOpen, User as UserIcon } from 'lucide-react';
import { calculateOverallStats, HABIT_CATEGORIES } from '../core';
import { useApp } from '../context/AppContext';
import { useFeatures } from '../context/FeaturesContext';
import { useUserDraft } from '../hooks/useUserDraft';
import { trackEvent } from '../services/analytics';
import { JournalView } from '../components/JournalView';
import { RecapView } from '../components/RecapView';

type InsightsSubTab = 'stats' | 'recap' | 'journal';

export const InsightsScreen: React.FC<{
  onOpenSettings: () => void;
  onSelectDate: (d: string) => void;
  onOpenJournal?: () => void;
}> = ({
  onOpenSettings,
  onSelectDate,
}) => {
  const { user, profile, habits, entries, todayKey } = useApp();
  const { journalEntries } = useFeatures();
  const [subTab, setSubTab] = useUserDraft<InsightsSubTab>(user?.uid, 'insights_subtab', 'stats', 'ui');
  const [rangeDays, setRangeDays] = useUserDraft<7 | 30 | 90>(user?.uid, 'insights_range', 7, 'ui');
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

  return (
    <div className="min-h-screen bg-[var(--ef-canvas)] text-[var(--ef-ink)] pb-28">
      <header className="sticky top-0 z-30 bg-[var(--ef-canvas)]/92 backdrop-blur-md pt-safe">
        <div className="max-w-md lg:max-w-4xl mx-auto px-5 h-[56px] flex items-center justify-between">
          <h1 className="font-editorial text-[26px] font-semibold tracking-tight">Insights</h1>
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Settings"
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

      <main className="max-w-md lg:max-w-4xl mx-auto px-5 pt-2 space-y-5">
        <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)]">
          {([
            ['stats', 'Stats'],
            ['recap', 'Recap'],
            ['journal', 'Journal'],
          ] as Array<[InsightsSubTab, string]>).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id)}
              className={`tap-press min-h-[38px] rounded-xl text-[13px] font-medium ${
                subTab === id
                  ? 'bg-[var(--ef-elevated)] text-[var(--ef-ink)]'
                  : 'text-[var(--ef-ink-secondary)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {subTab === 'recap' && <RecapView />}
        {subTab === 'journal' && <JournalView />}

        {subTab === 'stats' && (
          <>
        {/* Range segmented control */}
        <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)]">
          {([7, 30, 90] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRangeDays(r)}
              className={`tap-press min-h-[38px] rounded-xl text-[13px] font-medium ${
                rangeDays === r
                  ? 'bg-[var(--ef-elevated)] text-[var(--ef-ink)]'
                  : 'text-[var(--ef-ink-secondary)]'
              }`}
            >
              {r} days
            </button>
          ))}
        </div>

        {/* Summary KPIs */}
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
              <div className="text-xs text-[var(--ef-ink-secondary)]">Current streak</div>
              <div className="font-editorial text-2xl font-semibold tabular-nums mt-0.5">
                {stats.currentDailyStreak}
                <span className="text-xs font-sans font-normal text-[var(--ef-ink-secondary)] ml-1">days</span>
              </div>
            </div>
            <div>
              <div className="text-xs text-[var(--ef-ink-secondary)]">Longest streak</div>
              <div className="font-editorial text-2xl font-semibold tabular-nums mt-0.5">
                {stats.longestDailyStreak}
                <span className="text-xs font-sans font-normal text-[var(--ef-ink-secondary)] ml-1">days</span>
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-[var(--ef-border)]/60 flex items-center justify-between text-xs text-[var(--ef-ink-secondary)] tabular-nums">
            <span>{stats.totalCompletions} total completions</span>
            <span>{stats.totalActiveDays} active days</span>
          </div>

          {deltaText && (
            <p className="text-xs text-[var(--ef-coral)]">{deltaText}</p>
          )}
        </section>

        {/* Daily Completion Bar Chart */}
        <section className="rounded-[24px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-5 space-y-4">
          <h2 className="font-editorial text-xl font-semibold">Completion rhythm</h2>
          {habits.filter((h) => h.status !== 'archived').length === 0 ? (
            <p className="text-sm text-[var(--ef-ink-secondary)]">
              Add a habit and log your first day to see your real trend chart.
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
                          ? 'bg-[var(--ef-ink)]'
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

        {/* 16-week Activity Heatmap */}
        <section className="rounded-[24px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-5 space-y-3">
          <div className="flex items-baseline justify-between">
            <h2 className="font-editorial text-xl font-semibold">Activity heatmap</h2>
            <span className="text-[11px] text-[var(--ef-ink-secondary)]">Last 16 weeks</span>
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
                    ? 'bg-[var(--ef-ink)]'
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

        {/* Most consistent / Needs attention */}
        {(stats.mostConsistentHabit || stats.needsAttentionHabit) && (
          <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {stats.mostConsistentHabit && (
              <div className="rounded-[22px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-4 space-y-1">
                <div className="text-xs text-[var(--ef-ink-secondary)]">Most consistent</div>
                <div className="font-editorial text-xl font-semibold truncate">{stats.mostConsistentHabit.name}</div>
                <div className="text-xs text-[var(--ef-coral)] tabular-nums">{stats.mostConsistentHabit.rate}% · past 14d</div>
              </div>
            )}
            {stats.needsAttentionHabit && (
              <div className="rounded-[22px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-4 space-y-1">
                <div className="text-xs text-[var(--ef-ink-secondary)]">Needs attention</div>
                <div className="font-editorial text-xl font-semibold truncate">{stats.needsAttentionHabit.name}</div>
                <div className="text-xs text-[var(--ef-ink-secondary)] tabular-nums">{stats.needsAttentionHabit.rate}% · past 14d</div>
              </div>
            )}
          </section>
        )}

        {/* Category Breakdown */}
        {stats.categoryBreakdown.length > 0 && (
          <section className="rounded-[24px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-5 space-y-3">
            <h2 className="font-editorial text-xl font-semibold">By category</h2>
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
                    <div
                      className="h-full rounded-full bg-[var(--ef-coral)]"
                      style={{ width: `${c.rate}%` }}
                    />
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
            className="tap-press w-full rounded-[20px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-4 flex items-center gap-3 text-left"
          >
            <BookOpen className="w-4 h-4 text-[var(--ef-coral)] shrink-0" aria-hidden="true" />
            <div className="text-xs text-[var(--ef-ink-secondary)]">
              <span className="font-medium text-[var(--ef-ink)] block">Pair stats with private reflection</span>
              Capture a quick mood & energy check inside Journal anytime.
            </div>
          </button>
        )}
          </>
        )}
      </main>
    </div>
  );
};
