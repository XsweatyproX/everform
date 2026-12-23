import React, { useMemo, useState } from 'react';
import { Check, Plus, Search, Sparkles, X } from 'lucide-react';
import {
  EVERYDAY_ESSENTIALS,
  HABIT_TEMPLATES,
  WELLNESS_HABIT_PRESETS,
  type HabitCategoryId,
  type HabitIconName,
  type HabitType,
} from '../core';
import { useApp } from '../context/AppContext';
import { useI18n } from '../context/I18nContext';
import { HabitIcon } from './AppIcons';

type LibraryTab = 'all' | 'habits' | 'wellness' | 'essentials';

interface UnifiedTemplateItem {
  id: string;
  source: 'habits' | 'wellness' | 'essentials';
  name: string;
  description: string;
  categoryId: HabitCategoryId;
  icon: HabitIconName;
  accent: 'coral' | 'sage' | 'amber' | 'slate' | 'ivory';
  habitType: HabitType;
  targetValue: number;
  targetUnit: string;
  reminderTime: string | null;
  timeOfDay: 'morning' | 'afternoon' | 'evening' | 'anytime';
  frequencyType: 'daily' | 'times_per_week' | 'specific_days';
  daysOfWeek?: number[];
  timesPerWeek?: number;
}

function buildUnifiedCatalog(): UnifiedTemplateItem[] {
  const items: UnifiedTemplateItem[] = [];
  const seenNames = new Set<string>();

  const push = (item: UnifiedTemplateItem) => {
    const key = item.name.trim().toLowerCase();
    if (seenNames.has(key)) return;
    seenNames.add(key);
    items.push(item);
  };

  for (const tpl of HABIT_TEMPLATES) {
    push({
      id: `lib_${tpl.id}`,
      source: 'habits',
      name: tpl.name,
      description: tpl.description,
      categoryId: tpl.categoryId,
      icon: tpl.icon,
      accent: tpl.accent === 'sage' ? 'sage' : tpl.accent === 'coral' ? 'coral' : 'ivory',
      habitType: tpl.habitType,
      targetValue: tpl.targetValue,
      targetUnit: tpl.targetUnit,
      reminderTime: tpl.scheduleConfig.reminderTime ?? null,
      timeOfDay: tpl.scheduleConfig.timeOfDay ?? 'anytime',
      frequencyType:
        tpl.frequencyType === 'times_per_week'
          ? 'times_per_week'
          : tpl.frequencyType === 'specific_days'
          ? 'specific_days'
          : 'daily',
      daysOfWeek: tpl.scheduleConfig.daysOfWeek,
      timesPerWeek: tpl.scheduleConfig.timesPerWeek,
    });
  }

  for (const preset of WELLNESS_HABIT_PRESETS) {
    push({
      id: `lib_${preset.id}`,
      source: 'wellness',
      name: preset.name,
      description: preset.description,
      categoryId: preset.categoryId,
      icon: preset.icon,
      accent: 'sage',
      habitType: preset.habitType,
      targetValue: preset.targetValue,
      targetUnit: preset.targetUnit,
      reminderTime: preset.reminderTime,
      timeOfDay: preset.categoryId === 'sleep' ? 'evening' : 'morning',
      frequencyType: 'daily',
    });
  }

  for (const ess of EVERYDAY_ESSENTIALS) {
    push({
      id: `lib_${ess.id}`,
      source: 'essentials',
      name: ess.name,
      description: ess.description,
      categoryId: ess.habitCategoryId,
      icon: ess.icon,
      accent: ess.period === 'evening' ? 'coral' : ess.period === 'morning' ? 'amber' : 'sage',
      habitType: ess.habitType,
      targetValue: ess.targetValue,
      targetUnit: ess.targetUnit,
      reminderTime: ess.suggestedReminderTime,
      timeOfDay: ess.period,
      frequencyType: 'daily',
    });
  }

  return items;
}

const UNIFIED_CATALOG = buildUnifiedCatalog();

export const TemplateLibrarySheet: React.FC<{
  open: boolean;
  initialTab?: LibraryTab;
  onClose: () => void;
}> = ({ open, initialTab = 'all', onClose }) => {
  const { habits, todayKey, createHabit, showToast } = useApp();
  const { t } = useI18n();
  const [tab, setTab] = useState<LibraryTab>(initialTab);
  const [query, setQuery] = useState('');
  const [addingId, setAddingId] = useState<string | null>(null);

  const existingNames = useMemo(
    () => new Set(habits.filter((h) => h.status !== 'archived').map((h) => h.name.trim().toLowerCase())),
    [habits]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return UNIFIED_CATALOG.filter((item) => {
      if (tab !== 'all' && item.source !== tab) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.categoryId.toLowerCase().includes(q)
      );
    });
  }, [query, tab]);

  if (!open) return null;

  const handleAdd = async (item: UnifiedTemplateItem) => {
    if (existingNames.has(item.name.trim().toLowerCase())) return;
    setAddingId(item.id);
    try {
      await createHabit({
        name: item.name.toLowerCase(),
        description: item.description,
        reason: '',
        categoryId: item.categoryId,
        icon: item.icon,
        accent: item.accent === 'coral' ? 'coral' : item.accent === 'sage' ? 'sage' : 'ivory',
        habitType: item.habitType,
        targetValue: item.targetValue,
        targetUnit: item.targetUnit,
        frequencyType: item.frequencyType,
        scheduleConfig: {
          timeOfDay: item.timeOfDay,
          reminderTime: item.reminderTime ?? undefined,
          daysOfWeek: item.daysOfWeek as (0 | 1 | 2 | 3 | 4 | 5 | 6)[] | undefined,
          timesPerWeek: item.timesPerWeek,
        },
        startDate: todayKey,
        endDate: null,
        status: 'active',
        isFavorite: false,
        reminderEnabled: Boolean(item.reminderTime),
        reminderTime: item.reminderTime,
      });
      showToast(`Added "${item.name}".`);
    } finally {
      setAddingId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={t('templates.title')}
    >
      <div className="w-full max-w-lg max-h-[90vh] flex flex-col rounded-t-[28px] sm:rounded-[28px] border border-[var(--ef-border)] bg-[var(--ef-canvas)] overflow-hidden">
        <div className="p-5 pb-3 border-b border-[var(--ef-border)]/70 space-y-3 shrink-0">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--ef-coral)]">
                <Sparkles className="w-3.5 h-3.5" />
                <span>{UNIFIED_CATALOG.length} templates</span>
              </div>
              <h2 className="font-editorial text-[24px] font-semibold leading-tight mt-0.5">
                {t('templates.title')}
              </h2>
              <p className="text-xs text-[var(--ef-ink-secondary)] mt-0.5">
                {t('templates.subtitle')}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={t('action.close')}
              className="tap-press w-11 h-11 rounded-full border border-[var(--ef-border)] flex items-center justify-center shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-[var(--ef-ink-muted)] absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`${t('action.search')} templates…`}
              className="w-full min-h-[44px] rounded-full border border-[var(--ef-border)] bg-[var(--ef-surface)] ps-10 pe-4 text-sm text-[var(--ef-ink)] placeholder:text-[var(--ef-ink-muted)] focus:outline-none focus:border-[var(--ef-coral)]"
            />
          </div>

          <div className="flex gap-1 p-1 rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)]">
            {([
              ['all', t('templates.all')],
              ['habits', t('templates.habits')],
              ['wellness', t('templates.wellness')],
              ['essentials', t('templates.essentials')],
            ] as Array<[LibraryTab, string]>).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`tap-press flex-1 min-h-[38px] rounded-xl text-xs font-medium transition-colors ${
                  tab === id
                    ? 'bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] font-semibold'
                    : 'text-[var(--ef-ink-secondary)] hover:text-[var(--ef-ink)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 pb-safe space-y-2.5 hm-scroll">
          {filtered.length === 0 ? (
            <div className="rounded-[22px] hm-squircle border border-[var(--ef-border)] bg-[var(--ef-surface)] p-6 text-center text-sm text-[var(--ef-ink-secondary)]">
              No templates match &ldquo;{query}&rdquo;.
            </div>
          ) : (
            filtered.map((item) => {
              const added = existingNames.has(item.name.trim().toLowerCase());
              const accentClass =
                item.source === 'wellness'
                  ? 'text-[var(--ef-sage)] bg-[var(--ef-sage)]/12'
                  : item.source === 'essentials'
                  ? 'text-[var(--ef-amber)] bg-[var(--ef-amber)]/12'
                  : 'text-[var(--ef-coral)] bg-[var(--ef-coral)]/12';
              return (
                <div
                  key={item.id}
                  className="rounded-[20px] hm-squircle border border-[var(--ef-border)] bg-[var(--ef-surface)] p-3.5 flex items-center gap-3"
                >
                  <span className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${accentClass}`}>
                    <HabitIcon name={item.icon} className="w-[18px] h-[18px]" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <div className="font-editorial text-[16px] font-semibold capitalize truncate">
                        {item.name}
                      </div>
                      <span className="text-[10px] uppercase tracking-wider text-[var(--ef-ink-muted)] shrink-0">
                        {item.source}
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--ef-ink-secondary)] line-clamp-2 mt-0.5">
                      {item.description}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={added || addingId === item.id}
                    onClick={() => void handleAdd(item)}
                    className={`tap-press min-h-[40px] px-3.5 rounded-full text-xs font-semibold shrink-0 inline-flex items-center gap-1 disabled:opacity-60 ${
                      added
                        ? 'border border-[var(--ef-border)] text-[var(--ef-ink-muted)]'
                        : 'bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)]'
                    }`}
                  >
                    {added ? (
                      <>
                        <Check className="w-3.5 h-3.5" /> {t('templates.added')}
                      </>
                    ) : addingId === item.id ? (
                      '…'
                    ) : (
                      <>
                        <Plus className="w-3.5 h-3.5" /> {t('action.add')}
                      </>
                    )}
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
