import React, { useState } from 'react';
import { ChevronDown, ChevronUp, X } from 'lucide-react';
import {
  getLocalizedAccentName,
  getLocalizedHabitCategory,
  getLocalizedWeekdayLetter,
  HABIT_CATEGORIES,
  LIMITS,
  validateHabitInput,
  type FrequencyType,
  type Habit,
  type HabitAccentKey,
  type HabitCategoryId,
  type HabitIconName,
  type HabitType,
  type WeekdayNumber,
} from '../core';
import { useApp } from '../context/AppContext';
import { useI18n } from '../context/I18nContext';
import { useUserDraft } from '../hooks/useUserDraft';
import { HABIT_ICON_OPTIONS, HabitIcon } from './AppIcons';
import { ErrorCard } from './ErrorCard';

interface HabitEditorSheetProps {
  initialHabit?: Habit | null;
  todayKey: string;
  onSave: (
    data: Omit<Habit, 'id' | 'userId' | 'sortOrder' | 'createdAt' | 'updatedAt' | 'pausedFrom'>,
    editingId?: string
  ) => Promise<void>;
  onClose: () => void;
}

const WEEKDAY_VALUES: WeekdayNumber[] = [1, 2, 3, 4, 5, 6, 0];

interface NewHabitDraft {
  name: string;
  habitType: HabitType;
  targetValue: number;
  targetUnit: string;
  frequencyType: FrequencyType;
  daysOfWeek: WeekdayNumber[];
  timesPerWeek: number;
  intervalDays: number;
  icon: HabitIconName;
  accent: HabitAccentKey;
  categoryId: HabitCategoryId;
  description: string;
  reason: string;
  reminderEnabled: boolean;
  reminderTime: string;
  isFavorite: boolean;
}

const ACCENT_OPTIONS: Array<{ id: HabitAccentKey; label: string; swatch: string }> = [
  { id: 'coral', label: 'Muted Coral', swatch: 'var(--ef-coral)' },
  { id: 'sage', label: 'Sage', swatch: 'var(--ef-sage)' },
  { id: 'amber', label: 'Warm Amber', swatch: 'var(--ef-amber)' },
  { id: 'slate', label: 'Slate Blue', swatch: 'var(--ef-slate)' },
  { id: 'ivory', label: 'Warm Ivory', swatch: 'var(--ef-ink)' },
];

export const HabitEditorSheet: React.FC<HabitEditorSheetProps> = ({
  initialHabit,
  todayKey,
  onSave,
  onClose,
}) => {
  const { user, profile } = useApp();
  const { language, t, tx } = useI18n();
  const defaultReminder = profile?.preferredStartTime ?? '08:00';

  const [newDraft, setNewDraft, clearNewDraft] = useUserDraft<NewHabitDraft>(
    !initialHabit ? user?.uid : null,
    'new_habit',
    {
      name: '',
      habitType: 'check',
      targetValue: 1,
      targetUnit: 'session',
      frequencyType: 'daily',
      daysOfWeek: [1, 2, 3, 4, 5],
      timesPerWeek: 3,
      intervalDays: 2,
      icon: 'book-open',
      accent: 'coral',
      categoryId: 'growth',
      description: '',
      reason: '',
      reminderEnabled: false,
      reminderTime: defaultReminder,
      isFavorite: false,
    },
    'draft'
  );

  const [name, setName] = useState(initialHabit?.name ?? newDraft.name);
  const [habitType, setHabitType] = useState<HabitType>(initialHabit?.habitType ?? newDraft.habitType);
  const [targetValue, setTargetValue] = useState<number>(initialHabit?.targetValue ?? newDraft.targetValue);
  const [targetUnit, setTargetUnit] = useState<string>(
    initialHabit?.targetUnit ?? (initialHabit ? (initialHabit.habitType === 'quantity' ? 'pages' : 'session') : newDraft.targetUnit)
  );
  const [frequencyType, setFrequencyType] = useState<FrequencyType>(initialHabit?.frequencyType ?? newDraft.frequencyType);
  const [daysOfWeek, setDaysOfWeek] = useState<WeekdayNumber[]>(
    initialHabit?.scheduleConfig.daysOfWeek ?? newDraft.daysOfWeek
  );
  const [timesPerWeek, setTimesPerWeek] = useState<number>(initialHabit?.scheduleConfig.timesPerWeek ?? newDraft.timesPerWeek);
  const [intervalDays, setIntervalDays] = useState<number>(initialHabit?.scheduleConfig.intervalDays ?? newDraft.intervalDays);
  const [icon, setIcon] = useState<HabitIconName>(initialHabit?.icon ?? newDraft.icon);
  const [categoryId, setCategoryId] = useState<HabitCategoryId>(initialHabit?.categoryId ?? newDraft.categoryId);
  const [accent, setAccent] = useState<HabitAccentKey>(initialHabit?.accent ?? newDraft.accent ?? 'coral');

  // Progressive disclosure for advanced fields
  const [showAdvanced, setShowAdvanced] = useState(Boolean(initialHabit?.description || initialHabit?.reason || initialHabit?.reminderEnabled));
  const [description, setDescription] = useState(initialHabit?.description ?? newDraft.description);
  const [reason, setReason] = useState(initialHabit?.reason ?? newDraft.reason);
  const [startDate, setStartDate] = useState(initialHabit?.startDate ?? todayKey);
  const [reminderEnabled, setReminderEnabled] = useState(initialHabit?.reminderEnabled ?? newDraft.reminderEnabled);
  const [reminderTime, setReminderTime] = useState(initialHabit?.reminderTime ?? newDraft.reminderTime ?? defaultReminder);
  const [isFavorite, setIsFavorite] = useState(initialHabit?.isFavorite ?? newDraft.isFavorite);

  // Sync unfinished new-habit draft when editing a fresh habit
  const syncDraft = (patch: Partial<NewHabitDraft>) => {
    if (!initialHabit) {
      setNewDraft((prev) => ({ ...prev, ...patch }));
    }
  };

  const [error, setError] = useState<unknown>(null);
  const [saving, setSaving] = useState(false);

  const handleTypeChange = (next: HabitType) => {
    setHabitType(next);
    if (next === 'check') {
      setTargetValue(1);
      setTargetUnit('session');
    } else if (next === 'quantity') {
      setTargetValue(targetValue <= 1 ? 20 : targetValue);
      setTargetUnit(targetUnit === 'session' ? 'pages' : targetUnit);
    } else if (next === 'duration') {
      setTargetValue(targetValue <= 1 ? 20 : targetValue);
      setTargetUnit('min');
    } else {
      setTargetValue(targetValue <= 1 ? 10 : targetValue);
      setTargetUnit('reps');
    }
  };

  const toggleDay = (day: WeekdayNumber) => {
    setDaysOfWeek((prev) => {
      if (prev.includes(day)) {
        return prev.length > 1 ? prev.filter((d) => d !== day) : prev;
      }
      return [...prev, day];
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validationErr = validateHabitInput(
      {
        name,
        targetValue,
        targetUnit,
        description,
        reason,
        reminderTime: reminderEnabled ? reminderTime : null,
      },
      language
    );
    if (validationErr) {
      setError(validationErr);
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await onSave(
        {
          name: name.trim().toLowerCase(),
          description: description.trim(),
          reason: reason.trim(),
          categoryId,
          icon,
          accent,
          habitType,
          targetValue: Math.max(1, Math.round(targetValue)),
          targetUnit: targetUnit.trim() || 'session',
          frequencyType,
          scheduleConfig: {
            ...(frequencyType === 'specific_days' ? { daysOfWeek } : {}),
            ...(frequencyType === 'times_per_week' ? { timesPerWeek } : {}),
            ...(frequencyType === 'interval' ? { intervalDays: Math.max(1, intervalDays) } : {}),
            reminderTime: reminderEnabled ? reminderTime : null,
          },
          startDate,
          endDate: initialHabit?.endDate ?? null,
          status: initialHabit?.status ?? 'active',
          isFavorite,
          reminderEnabled,
          reminderTime: reminderEnabled ? reminderTime : null,
        },
        initialHabit?.id
      );
      if (!initialHabit) clearNewDraft();
      onClose();
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={initialHabit ? t('habitsx.editHabitTitle') : t('habitsx.newHabitTitle')}
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-lg max-h-[90vh] flex flex-col rounded-t-[28px] sm:rounded-[28px] border border-[var(--ef-border)] bg-[var(--ef-surface)] text-[var(--ef-ink)] overflow-hidden"
      >
        {/* Drag handle & Header */}
        <div className="pt-2.5 px-5 pb-3 border-b border-[var(--ef-border)]/70 shrink-0">
          <div className="w-9 h-1 rounded-full bg-[var(--ef-border)] mx-auto mb-3 sm:hidden" />
          <div className="flex items-center justify-between">
            <h2 className="font-editorial text-2xl font-semibold">
              {initialHabit ? t('habitsx.editHabitTitle') : t('habitsx.newHabitTitle')}
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label={t('action.close')}
              className="tap-press w-10 h-10 rounded-full flex items-center justify-center text-[var(--ef-ink-secondary)] hover:text-[var(--ef-ink)]"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {Boolean(error) && (
            <ErrorCard error={error} context="save" compact onDismiss={() => setError(null)} />
          )}

          {/* Name */}
          <label className="block space-y-1.5">
            <span className="text-[12px] font-medium text-[var(--ef-ink-secondary)]">{t('habitsx.nameLabel')}</span>
            <input
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                syncDraft({ name: e.target.value });
              }}
              maxLength={LIMITS.HABIT_NAME_MAX}
              placeholder={t('habitsx.namePlaceholder')}
              autoFocus
              className="w-full rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-bg)] px-4 py-3 text-[15px] text-[var(--ef-ink)] placeholder:text-[var(--ef-ink-muted)] focus:outline-none focus:border-[var(--ef-coral)]"
            />
          </label>

          {/* Habit type segmented selector */}
          <div className="space-y-2">
            <span className="text-[12px] font-medium text-[var(--ef-ink-secondary)]">{t('habitsx.typeLabel')}</span>
            <div className="grid grid-cols-4 gap-1 p-1 rounded-2xl bg-[var(--ef-bg)] border border-[var(--ef-border)]">
              {(
                [
                  { id: 'check', label: tx('habitEditor.checkShort') },
                  { id: 'quantity', label: tx('habitEditor.amountShort') },
                  { id: 'duration', label: tx('habitEditor.timeShort') },
                  { id: 'repetition', label: tx('habitEditor.repsShort') },
                ] as Array<{ id: HabitType; label: string }>
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleTypeChange(opt.id)}
                  className={`tap-press min-h-[38px] rounded-xl text-[13px] font-medium ${
                    habitType === opt.id
                      ? 'bg-[var(--ef-elevated)] text-[var(--ef-ink)]'
                      : 'text-[var(--ef-ink-secondary)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Target inputs (hidden for simple check-off) */}
          {habitType !== 'check' && (
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1.5">
                <span className="text-[12px] font-medium text-[var(--ef-ink-secondary)]">{t('habitsx.targetLabel')}</span>
                <input
                  type="number"
                  min={1}
                  max={LIMITS.TARGET_VALUE_MAX}
                  value={targetValue}
                  onChange={(e) => setTargetValue(Number(e.target.value))}
                  className="w-full rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-bg)] px-4 py-2.5 text-[15px] tabular-nums text-[var(--ef-ink)] focus:outline-none focus:border-[var(--ef-coral)]"
                />
              </label>
              <label className="space-y-1.5">
                <span className="text-[12px] font-medium text-[var(--ef-ink-secondary)]">{t('habitsx.unitLabel')}</span>
                <input
                  type="text"
                  maxLength={LIMITS.TARGET_UNIT_MAX}
                  value={targetUnit}
                  onChange={(e) => setTargetUnit(e.target.value)}
                  placeholder={t('habitsx.unitPlaceholder')}
                  className="w-full rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-bg)] px-4 py-2.5 text-[15px] text-[var(--ef-ink)] focus:outline-none focus:border-[var(--ef-coral)]"
                />
              </label>
            </div>
          )}

          {/* Frequency */}
          <div className="space-y-2.5">
            <span className="text-[12px] font-medium text-[var(--ef-ink-secondary)]">{t('habitsx.frequencyLabel')}</span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(
                [
                  { id: 'daily', label: t('habitsx.freqDaily') },
                  { id: 'specific_days', label: tx('habitEditor.specificDaysShort') },
                  { id: 'times_per_week', label: tx('habitEditor.perWeekShort') },
                  { id: 'interval', label: tx('habitEditor.intervalShort') },
                ] as Array<{ id: FrequencyType; label: string }>
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFrequencyType(f.id)}
                  className={`tap-press min-h-[40px] rounded-xl border text-[13px] font-medium px-3 ${
                    frequencyType === f.id
                      ? 'bg-[var(--ef-elevated)] border-[var(--ef-coral)] text-[var(--ef-ink)]'
                      : 'border-[var(--ef-border)] text-[var(--ef-ink-secondary)]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {frequencyType === 'specific_days' && (
              <div className="flex items-center justify-between gap-1.5 pt-1">
                {WEEKDAY_VALUES.map((dayVal) => {
                  const active = daysOfWeek.includes(dayVal);
                  return (
                    <button
                      key={dayVal}
                      type="button"
                      onClick={() => toggleDay(dayVal)}
                      className={`tap-press flex-1 min-h-[42px] rounded-xl border text-[13px] font-medium ${
                        active
                          ? 'bg-[var(--ef-check-bg)] border-[var(--ef-check-bg)] text-[var(--ef-check-fg)]'
                          : 'border-[var(--ef-border)] text-[var(--ef-ink-secondary)]'
                      }`}
                    >
                      {getLocalizedWeekdayLetter(language, dayVal).toUpperCase()}
                    </button>
                  );
                })}
              </div>
            )}

            {frequencyType === 'times_per_week' && (
              <div className="flex items-center gap-3 pt-1">
                <input
                  type="range"
                  min={1}
                  max={7}
                  value={timesPerWeek}
                  onChange={(e) => setTimesPerWeek(Number(e.target.value))}
                  className="flex-1 accent-[var(--ef-coral)]"
                />
                <span className="text-sm font-medium tabular-nums min-w-[72px] text-end">
                  {t('habitsx.timesAWeekShort', { count: timesPerWeek })}
                </span>
              </div>
            )}

            {frequencyType === 'interval' && (
              <div className="flex items-center gap-3 pt-1">
                <span className="text-sm text-[var(--ef-ink-secondary)]">{tx('habitEditor.repeatEvery')}</span>
                <input
                  type="number"
                  min={2}
                  max={30}
                  value={intervalDays}
                  onChange={(e) => setIntervalDays(Number(e.target.value))}
                  className="w-20 rounded-xl border border-[var(--ef-border)] bg-[var(--ef-bg)] px-3 py-2 text-sm tabular-nums text-center"
                />
                <span className="text-sm text-[var(--ef-ink-secondary)]">{tx('habitEditor.daysWord')}</span>
              </div>
            )}
          </div>

          {/* Icon picker */}
          <div className="space-y-2">
            <span className="text-[12px] font-medium text-[var(--ef-ink-secondary)]">{tx('habitEditor.icon')}</span>
            <div className="grid grid-cols-5 sm:grid-cols-10 gap-2">
              {HABIT_ICON_OPTIONS.slice(0, 10).map((opt) => {
                const active = icon === opt.name;
                return (
                  <button
                    key={opt.name}
                    type="button"
                    onClick={() => {
                      setIcon(opt.name);
                      syncDraft({ icon: opt.name });
                    }}
                    title={opt.label}
                    aria-label={opt.label}
                    className={`tap-press aspect-square rounded-xl border flex items-center justify-center ${
                      active
                        ? 'bg-[var(--ef-elevated)] border-[var(--ef-coral)] text-[var(--ef-coral)]'
                        : 'border-[var(--ef-border)] text-[var(--ef-ink-secondary)] hover:text-[var(--ef-ink)]'
                    }`}
                  >
                    <HabitIcon name={opt.name} className="w-[18px] h-[18px]" strokeWidth={1.7} />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Colour accent picker */}
          <div className="space-y-2">
            <span className="text-[12px] font-medium text-[var(--ef-ink-secondary)]">{tx('habitEditor.colourAccent')}</span>
            <div className="flex items-center gap-2.5">
              {ACCENT_OPTIONS.map((opt) => {
                const active = accent === opt.id;
                const accentLabel = getLocalizedAccentName(language, opt.id);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setAccent(opt.id);
                      syncDraft({ accent: opt.id });
                    }}
                    title={accentLabel}
                    aria-label={accentLabel}
                    aria-pressed={active}
                    className={`tap-press w-10 h-10 rounded-full border flex items-center justify-center transition-all ${
                      active
                        ? 'border-[var(--ef-coral)] bg-[var(--ef-elevated)] ring-2 ring-[var(--ef-coral)]/40'
                        : 'border-[var(--ef-border)] bg-[var(--ef-bg)] hover:border-[var(--ef-border-strong)]'
                    }`}
                  >
                    <span
                      className="w-5 h-5 rounded-full border border-black/15"
                      style={{ backgroundColor: opt.swatch }}
                    />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Progressive disclosure: more options */}
          <div className="pt-1 border-t border-[var(--ef-border)]/70">
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className="w-full flex items-center justify-between py-2.5 text-sm text-[var(--ef-ink-secondary)] hover:text-[var(--ef-ink)] min-h-[44px]"
            >
              <span>{tx('habitEditor.moreOptions')}</span>
              {showAdvanced ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>

            {showAdvanced && (
              <div className="space-y-4 pt-2 pb-2">
                <div className="grid grid-cols-2 gap-3">
                  <label className="space-y-1.5">
                    <span className="text-[12px] font-medium text-[var(--ef-ink-secondary)]">{t('habitsx.categoryLabel')}</span>
                    <select
                      value={categoryId}
                      onChange={(e) => setCategoryId(e.target.value as HabitCategoryId)}
                      className="w-full rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-bg)] px-3 py-2.5 text-sm text-[var(--ef-ink)] focus:outline-none focus:border-[var(--ef-coral)]"
                    >
                      {HABIT_CATEGORIES.map((c) => (
                        <option key={c.id} value={c.id}>
                          {getLocalizedHabitCategory(language, c.id)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1.5">
                    <span className="text-[12px] font-medium text-[var(--ef-ink-secondary)]">{t('habitsx.startDate')}</span>
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="w-full rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-bg)] px-3 py-2.5 text-sm tabular-nums text-[var(--ef-ink)] focus:outline-none focus:border-[var(--ef-coral)]"
                    />
                  </label>
                </div>

                <div className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-bg)] px-4 py-3">
                  <div>
                    <div className="text-sm font-medium text-[var(--ef-ink)]">{t('habitsx.reminderTime')}</div>
                    <div className="text-xs text-[var(--ef-ink-secondary)]">{tx('habitEditor.shownOnCard')}</div>
                  </div>
                  <div className="flex items-center gap-2.5">
                    {reminderEnabled && (
                      <input
                        type="time"
                        value={reminderTime}
                        onChange={(e) => setReminderTime(e.target.value)}
                        className="rounded-xl border border-[var(--ef-border)] bg-[var(--ef-surface)] px-2.5 py-1.5 text-sm tabular-nums text-[var(--ef-ink)]"
                      />
                    )}
                    <button
                      type="button"
                      role="switch"
                      aria-checked={reminderEnabled}
                      onClick={() => setReminderEnabled((v) => !v)}
                      className={`w-11 h-6 rounded-full transition-colors p-0.5 ${
                        reminderEnabled ? 'bg-[var(--ef-coral)]' : 'bg-[var(--ef-border)]'
                      }`}
                    >
                      <span
                        className={`block w-5 h-5 rounded-full bg-[var(--ef-surface)] transition-transform ${
                          reminderEnabled ? 'translate-x-5 rtl:-translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                </div>

                <label className="block space-y-1.5">
                  <span className="text-[12px] font-medium text-[var(--ef-ink-secondary)]">{t('habitsx.reasonLabel')}</span>
                  <input
                    type="text"
                    maxLength={LIMITS.HABIT_REASON_MAX}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder={t('habitsx.reasonPlaceholder')}
                    className="w-full rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-bg)] px-4 py-2.5 text-sm text-[var(--ef-ink)] placeholder:text-[var(--ef-ink-muted)]"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-[12px] font-medium text-[var(--ef-ink-secondary)]">{tx('habitEditor.description')}</span>
                  <textarea
                    rows={2}
                    maxLength={LIMITS.HABIT_DESC_MAX}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder={tx('habitEditor.descPlaceholder')}
                    className="w-full rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-bg)] px-4 py-2.5 text-sm text-[var(--ef-ink)] placeholder:text-[var(--ef-ink-muted)] resize-none"
                  />
                </label>

                <label className="flex items-center justify-between text-sm text-[var(--ef-ink)] cursor-pointer">
                  <span>{tx('habitEditor.pinFavorite')}</span>
                  <input
                    type="checkbox"
                    checked={isFavorite}
                    onChange={(e) => setIsFavorite(e.target.checked)}
                    className="w-4 h-4 accent-[var(--ef-coral)]"
                  />
                </label>
              </div>
            )}
          </div>
        </div>

        {/* Sticky Footer Save */}
        <div className="p-4 pb-safe border-t border-[var(--ef-border)]/70 bg-[var(--ef-surface)] shrink-0">
          <button
            type="submit"
            disabled={saving}
            className="tap-press w-full min-h-[48px] rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-[15px] font-semibold disabled:opacity-50"
          >
            {saving ? tx('ui.saving') : initialHabit ? tx('habitEditor.saveChanges') : t('habitsx.createHabit')}
          </button>
        </div>
      </form>
    </div>
  );
};
