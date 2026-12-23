import React, { useMemo, useState } from 'react';
import {
  Archive,
  Flame,
  HeartHandshake,
  Pause,
  Play,
  Plus,
  Search,
  Sparkles,
  User as UserIcon,
} from 'lucide-react';
import {
  calculateHabitStreak,
  detectHabitRecoveryCandidates,
  formatFrequencySummary,
  HABIT_CATEGORIES,
  type Habit,
  type HabitCategoryId,
} from '../core';
import { useApp } from '../context/AppContext';
import { useI18n } from '../context/I18nContext';
import { HabitIcon } from '../components/AppIcons';
import { HabitDetailSheet } from '../components/HabitDetailSheet';
import { HabitEditorSheet } from '../components/HabitEditorSheet';
import { TemplateLibrarySheet } from '../components/TemplateLibrarySheet';

type StatusTab = 'active' | 'paused' | 'archived';

export const HabitsScreen: React.FC<{
  onOpenSettings: () => void;
  onOpenCoach?: () => void;
}> = ({ onOpenSettings, onOpenCoach }) => {
  const {
    profile,
    habits,
    entries,
    todayKey,
    createHabit,
    updateHabit,
    deleteHabit,
    archiveHabit,
    duplicateHabit,
    toggleHabitCompletion,
    logHabitProgress,
    protectHabitDay,
    showToast,
  } = useApp();
  const { t } = useI18n();
  const weekStartsOn = profile?.weekStartsOn ?? 1;

  const [statusTab, setStatusTab] = useState<StatusTab>('active');
  const [categoryFilter, setCategoryFilter] = useState<HabitCategoryId | 'all'>('all');
  const [search, setSearch] = useState('');
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingHabit, setEditingHabit] = useState<Habit | null>(null);
  const [detailHabit, setDetailHabit] = useState<Habit | null>(null);
  const [templatesOpen, setTemplatesOpen] = useState(false);

  const counts = useMemo(
    () => ({
      active: habits.filter((h) => h.status === 'active').length,
      paused: habits.filter((h) => h.status === 'paused').length,
      archived: habits.filter((h) => h.status === 'archived').length,
    }),
    [habits]
  );

  const recoveryCandidates = useMemo(
    () => detectHabitRecoveryCandidates(habits, entries, todayKey, 3),
    [entries, habits, todayKey]
  );

  const usedCategories = useMemo(() => {
    const ids = new Set(habits.map((h) => h.categoryId));
    return HABIT_CATEGORIES.filter((c) => ids.has(c.id));
  }, [habits]);

  const filteredHabits = useMemo(() => {
    const q = search.trim().toLowerCase();
    return habits
      .filter((h) => h.status === statusTab)
      .filter((h) => categoryFilter === 'all' || h.categoryId === categoryFilter)
      .filter((h) => {
        if (!q) return true;
        return h.name.toLowerCase().includes(q) || (h.description || '').toLowerCase().includes(q);
      })
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
  }, [categoryFilter, habits, search, statusTab]);

  const handleScaleDown = async (habit: Habit) => {
    if (habit.habitType === 'quantity' || habit.habitType === 'duration' || habit.habitType === 'repetition') {
      const nextTarget = Math.max(1, Math.round(habit.targetValue / 2));
      await updateHabit(habit.id, { targetValue: nextTarget });
      showToast(`Adjusted "${habit.name}" to ${nextTarget} ${habit.targetUnit}.`);
    } else {
      await updateHabit(habit.id, { description: 'Starter version: 2 minutes today to rebuild rhythm.' });
      showToast(`Switched "${habit.name}" to a gentle restart.`);
    }
  };

  const handleTogglePause = async (habit: Habit) => {
    const nextStatus = habit.status === 'paused' ? 'active' : 'paused';
    await updateHabit(habit.id, { status: nextStatus });
    showToast(nextStatus === 'paused' ? `Paused "${habit.name}".` : `Resumed "${habit.name}".`);
  };

  return (
    <div className="min-h-screen bg-[var(--ef-canvas)] text-[var(--ef-ink)] pb-nav">
      <header className="sticky top-0 z-30 bg-[var(--ef-canvas)]/92 backdrop-blur-md pt-safe">
        <div className="max-w-md lg:max-w-4xl mx-auto px-5 h-[56px] flex items-center justify-between gap-2">
          <h1 className="font-editorial text-[26px] font-semibold tracking-tight">{t('habits.title')}</h1>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTemplatesOpen(true)}
              className="tap-press min-h-[40px] px-3.5 rounded-full border border-[var(--ef-border)] bg-[var(--ef-surface)] text-xs font-medium inline-flex items-center gap-1.5"
            >
              <Sparkles className="w-3.5 h-3.5 text-[var(--ef-coral)]" />
              <span>{t('hub.templates')}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingHabit(null);
                setEditorOpen(true);
              }}
              aria-label="Create habit"
              className="tap-press w-[40px] h-[40px] rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] flex items-center justify-center"
            >
              <Plus className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              aria-label={t('profile.title')}
              className="tap-press w-[40px] h-[40px] rounded-full border border-[var(--ef-border)] bg-[var(--ef-surface)] flex items-center justify-center overflow-hidden text-[var(--ef-ink-secondary)]"
            >
              {profile?.avatarUrl && /^https:\/\//.test(profile.avatarUrl) ? (
                <img src={profile.avatarUrl} alt={profile.displayName} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
              ) : (
                <UserIcon className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-md lg:max-w-4xl mx-auto px-5 pt-2 space-y-5">
        {/* Status switcher */}
        <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)]">
          {([
            ['active', t('habits.active'), counts.active],
            ['paused', t('habits.paused'), counts.paused],
            ['archived', t('habits.archived'), counts.archived],
          ] as Array<[StatusTab, string, number]>).map(([id, label, count]) => (
            <button
              key={id}
              type="button"
              onClick={() => setStatusTab(id)}
              className={`tap-press min-h-[40px] rounded-xl text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors ${
                statusTab === id
                  ? 'bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] font-semibold'
                  : 'text-[var(--ef-ink-secondary)] hover:text-[var(--ef-ink)]'
              }`}
            >
              <span>{label}</span>
              <span className="tabular-nums opacity-80">{count}</span>
            </button>
          ))}
        </div>

        {/* Gentle Habit Recovery Check-in */}
        {statusTab === 'active' && recoveryCandidates.length > 0 && (
          <section className="rounded-[24px] hm-squircle border border-[var(--ef-amber)]/40 bg-gradient-to-br from-[var(--ef-surface)] to-[var(--ef-amber)]/8 p-4 space-y-3">
            <div className="flex items-start gap-2.5">
              <span className="w-9 h-9 rounded-xl bg-[var(--ef-amber)]/15 text-[var(--ef-amber)] flex items-center justify-center shrink-0">
                <HeartHandshake className="w-4 h-4" />
              </span>
              <div>
                <h2 className="font-editorial text-[18px] font-semibold leading-tight">
                  {t('habits.recoveryTitle')}
                </h2>
                <p className="text-xs text-[var(--ef-ink-secondary)] mt-0.5">
                  {t('habits.recoverySubtitle')}
                </p>
              </div>
            </div>
            <div className="space-y-2">
              {recoveryCandidates.map(({ habit, missedCount, suggestion }) => (
                <div
                  key={habit.id}
                  className="rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-bg)] p-3 flex flex-col sm:flex-row sm:items-center gap-2.5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold capitalize truncate">
                      {habit.name}{' '}
                      <span className="text-[11px] font-normal text-[var(--ef-ink-muted)]">
                        · {missedCount} missed recently
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--ef-ink-secondary)] mt-0.5">{suggestion}</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleScaleDown(habit)}
                      className="tap-press min-h-[36px] px-3 rounded-full bg-[var(--ef-sage)]/15 text-[var(--ef-sage)] text-xs font-semibold"
                    >
                      {t('action.smallerStep')}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleTogglePause(habit)}
                      className="tap-press min-h-[36px] px-3 rounded-full border border-[var(--ef-border)] text-xs text-[var(--ef-ink-secondary)]"
                    >
                      {t('action.pauseGently')}
                    </button>
                  </div>
                </div>
              ))}
            </div>
            {onOpenCoach && (
              <button
                type="button"
                onClick={onOpenCoach}
                className="text-xs font-medium text-[var(--ef-coral)] hover:underline"
              >
                Ask AI Coach to rebalance your week →
              </button>
            )}
          </section>
        )}

        {/* Search + Category Filter */}
        <div className="space-y-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-[var(--ef-ink-muted)] absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`${t('action.search')} habits…`}
              className="w-full min-h-[44px] rounded-full border border-[var(--ef-border)] bg-[var(--ef-surface)] ps-10 pe-4 text-sm text-[var(--ef-ink)] placeholder:text-[var(--ef-ink-muted)] focus:outline-none focus:border-[var(--ef-coral)]"
            />
          </div>
          {usedCategories.length > 1 && (
            <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1">
              <button
                type="button"
                onClick={() => setCategoryFilter('all')}
                className={`tap-press min-h-[34px] px-3 rounded-full text-xs font-medium whitespace-nowrap border ${
                  categoryFilter === 'all'
                    ? 'border-[var(--ef-coral)] bg-[var(--ef-coral)]/12 text-[var(--ef-coral)]'
                    : 'border-[var(--ef-border)] bg-[var(--ef-surface)] text-[var(--ef-ink-secondary)]'
                }`}
              >
                {t('templates.all')}
              </button>
              {usedCategories.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCategoryFilter(c.id)}
                  className={`tap-press min-h-[34px] px-3 rounded-full text-xs font-medium whitespace-nowrap border ${
                    categoryFilter === c.id
                      ? 'border-[var(--ef-coral)] bg-[var(--ef-coral)]/12 text-[var(--ef-coral)]'
                      : 'border-[var(--ef-border)] bg-[var(--ef-surface)] text-[var(--ef-ink-secondary)]'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Habit List */}
        {filteredHabits.length === 0 ? (
          <div className="rounded-[24px] hm-squircle border border-[var(--ef-border)] bg-[var(--ef-surface)] p-7 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-[var(--ef-coral)]/12 text-[var(--ef-coral)] flex items-center justify-center mx-auto">
              {statusTab === 'archived' ? <Archive className="w-5 h-5" /> : <Sparkles className="w-5 h-5" />}
            </div>
            <h3 className="font-editorial text-xl font-semibold">{t('habits.emptyTitle')}</h3>
            <p className="text-xs text-[var(--ef-ink-secondary)] max-w-xs mx-auto">
              {t('habits.emptyDesc')}
            </p>
            <div className="flex items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setTemplatesOpen(true)}
                className="tap-press min-h-[42px] px-4 rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-xs font-semibold"
              >
                {t('templates.title')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingHabit(null);
                  setEditorOpen(true);
                }}
                className="tap-press min-h-[42px] px-4 rounded-full border border-[var(--ef-border)] text-xs font-medium"
              >
                Create habit
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredHabits.map((h) => {
              const streak = calculateHabitStreak(h, entries, todayKey, weekStartsOn);
              const accentBg =
                h.accent === 'sage'
                  ? 'bg-[var(--ef-sage)]/15 text-[var(--ef-sage)]'
                  : h.accent === 'coral'
                  ? 'bg-[var(--ef-coral)]/15 text-[var(--ef-coral)]'
                  : 'bg-[var(--ef-elevated)] text-[var(--ef-ink)]';
              return (
                <div
                  key={h.id}
                  className="rounded-[22px] hm-squircle border border-[var(--ef-border)] bg-[var(--ef-surface)] p-4 flex items-center gap-3.5"
                >
                  <button
                    type="button"
                    onClick={() => setDetailHabit(h)}
                    className="flex items-center gap-3.5 min-w-0 flex-1 text-start"
                  >
                    <span className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${accentBg}`}>
                      <HabitIcon name={h.icon} className="w-[18px] h-[18px]" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="font-editorial text-[18px] font-semibold capitalize truncate">
                        {h.name}
                      </div>
                      <div className="text-[11px] text-[var(--ef-ink-secondary)] truncate">
                        {formatFrequencySummary(h)}
                        {h.habitType !== 'check' ? ` · ${h.targetValue} ${h.targetUnit}` : ''}
                      </div>
                    </div>
                  </button>
                  <div className="flex items-center gap-2 shrink-0">
                    {streak.currentStreak > 0 && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--ef-coral)] tabular-nums">
                        <Flame className="w-3.5 h-3.5" />
                        {streak.currentStreak}
                      </span>
                    )}
                    {h.status !== 'archived' && (
                      <button
                        type="button"
                        onClick={() => void handleTogglePause(h)}
                        aria-label={h.status === 'paused' ? 'Resume habit' : 'Pause habit'}
                        className="tap-press w-10 h-10 rounded-full border border-[var(--ef-border)] flex items-center justify-center text-[var(--ef-ink-secondary)] hover:text-[var(--ef-ink)]"
                      >
                        {h.status === 'paused' ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {editorOpen && (
        <HabitEditorSheet
          initialHabit={editingHabit}
          todayKey={todayKey}
          onSave={async (data, editingId) => {
            if (editingId) {
              await updateHabit(editingId, data);
            } else {
              await createHabit(data);
            }
          }}
          onClose={() => {
            setEditorOpen(false);
            setEditingHabit(null);
          }}
        />
      )}

      {detailHabit && (
        <HabitDetailSheet
          habit={detailHabit}
          entries={entries}
          selectedDate={todayKey}
          todayKey={todayKey}
          weekStartsOn={weekStartsOn}
          protectionsRemaining={Math.max(0, 2 - entries.filter((e) => e.completionStatus === 'protected').length)}
          onClose={() => setDetailHabit(null)}
          onEdit={() => {
            const target = detailHabit;
            setDetailHabit(null);
            setEditingHabit(target);
            setEditorOpen(true);
          }}
          onToggleDate={(d) => void toggleHabitCompletion(detailHabit.id, d)}
          onLogValue={(d, val) => void logHabitProgress(detailHabit.id, d, val)}
          onProtectDate={(d) => void protectHabitDay(detailHabit.id, d)}
          onPauseToggle={() => {
            void handleTogglePause(detailHabit);
            setDetailHabit(null);
          }}
          onArchive={() => {
            void archiveHabit(detailHabit.id);
            setDetailHabit(null);
          }}
          onDuplicate={() => {
            void duplicateHabit(detailHabit.id);
            setDetailHabit(null);
          }}
          onDelete={() => {
            void deleteHabit(detailHabit.id);
            setDetailHabit(null);
          }}
        />
      )}

      <TemplateLibrarySheet open={templatesOpen} onClose={() => setTemplatesOpen(false)} />
    </div>
  );
};
