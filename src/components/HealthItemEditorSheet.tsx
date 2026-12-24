import React, { useState } from 'react';
import { CalendarPlus, Link2, Plus, Trash2, X } from 'lucide-react';
import {
  getLocalizedWeekdayLetter,
  HEALTH_LIMITS,
  validateHealthItemInput,
  type HealthItem,
  type HealthItemKind,
  type HealthItemStatus,
  type HealthScheduleType,
  type WeekdayNumber,
} from '../core';
import { useApp } from '../context/AppContext';
import { useHealth } from '../context/HealthContext';
import { useI18n } from '../context/I18nContext';

const WEEKDAY_ORDER: WeekdayNumber[] = [1, 2, 3, 4, 5, 6, 0];

interface Props {
  initialItem?: HealthItem | null;
  defaultKind: HealthItemKind;
  onClose: () => void;
}

export const HealthItemEditorSheet: React.FC<Props> = ({ initialItem, defaultKind, onClose }) => {
  const { habits, todayKey } = useApp();
  const { language, tx } = useI18n();
  const { upsertHealthItem, exportItemCalendarIcs, vaultMeta, vaultUnlocked } = useHealth();

  const [kind, setKind] = useState<HealthItemKind>(initialItem?.kind ?? defaultKind);
  const [name, setName] = useState(initialItem?.name ?? '');
  const [dosage, setDosage] = useState(initialItem?.dosage ?? '');
  const [instructions, setInstructions] = useState(initialItem?.instructions ?? '');
  const [notes, setNotes] = useState(initialItem?.notes ?? '');
  const [scheduleType, setScheduleType] = useState<HealthScheduleType>(initialItem?.scheduleType ?? 'daily');
  const [daysOfWeek, setDaysOfWeek] = useState<WeekdayNumber[]>(initialItem?.daysOfWeek ?? [1, 2, 3, 4, 5]);
  const [intervalDays, setIntervalDays] = useState<number>(initialItem?.intervalDays ?? 2);
  const [reminderTimes, setReminderTimes] = useState<string[]>(initialItem?.reminderTimes ?? ['08:00']);
  const [remindersEnabled, setRemindersEnabled] = useState<boolean>(initialItem?.remindersEnabled ?? true);
  const [startDate, setStartDate] = useState(initialItem?.startDate ?? todayKey);
  const [endDate, setEndDate] = useState(initialItem?.endDate ?? '');
  const [status, setStatus] = useState<HealthItemStatus>(initialItem?.status ?? 'active');
  const [linkedHabitId, setLinkedHabitId] = useState<string>(initialItem?.linkedHabitId ?? '');
  const [newTime, setNewTime] = useState('20:00');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const activeHabits = habits.filter((h) => h.status !== 'archived');

  const toggleDay = (d: WeekdayNumber) => {
    setDaysOfWeek((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]));
  };

  const addTime = () => {
    if (!newTime || reminderTimes.includes(newTime)) return;
    if (reminderTimes.length >= HEALTH_LIMITS.MAX_REMINDER_TIMES) return;
    setReminderTimes((prev) => [...prev, newTime].sort());
  };

  const removeTime = (t: string) => {
    setReminderTimes((prev) => prev.filter((x) => x !== t));
  };

  const lockedEncrypted = Boolean(initialItem?.isEncrypted && !vaultUnlocked);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || lockedEncrypted) {
      if (lockedEncrypted) setError(tx('healthEd.unlockError'));
      return;
    }
    const payload = {
      kind,
      name,
      dosage,
      instructions,
      notes,
      scheduleType,
      daysOfWeek,
      intervalDays: scheduleType === 'interval' ? intervalDays : null,
      reminderTimes: scheduleType === 'as_needed' ? [] : reminderTimes,
      remindersEnabled: scheduleType === 'as_needed' ? false : remindersEnabled,
      startDate,
      endDate: endDate || null,
      status,
      linkedHabitId: linkedHabitId || null,
    };

    const validationError = validateHealthItemInput(payload);
    if (validationError) {
      setError(validationError);
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const res = await upsertHealthItem(payload, initialItem?.id);
      if (!res.ok) {
        setError(res.error || tx('healthEd.saveError'));
        return;
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const encryptedNote = vaultMeta?.enabled && vaultUnlocked;

  const heading = initialItem
    ? kind === 'medication'
      ? tx('healthEd.editMed')
      : tx('healthEd.editSupp')
    : kind === 'medication'
      ? tx('healthEd.addMed')
      : tx('healthEd.addSupp');

  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full max-w-md max-h-[92vh] overflow-y-auto rounded-t-[28px] sm:rounded-[28px] border border-[var(--ef-border)] bg-[var(--ef-canvas)] p-5 pb-safe space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-editorial text-[22px] font-semibold">
              {heading}
            </h2>
            <p className="text-[11px] text-[var(--ef-ink-secondary)]">
              {encryptedNote
                ? tx('healthEd.encryptedSub')
                : tx('healthEd.privateSub')}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={tx('healthEd.closeAria')}
            className="tap-press w-9 h-9 rounded-full border border-[var(--ef-border)] flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          {/* Kind switcher */}
          <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)]">
            {(['medication', 'supplement'] as HealthItemKind[]).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setKind(k)}
                className={`tap-press min-h-[38px] rounded-xl text-[13px] font-medium ${
                  kind === k ? 'bg-[var(--ef-elevated)] text-[var(--ef-ink)]' : 'text-[var(--ef-ink-secondary)]'
                }`}
              >
                {k === 'medication' ? tx('healthEd.kindMed') : tx('healthEd.kindSupp')}
              </button>
            ))}
          </div>

          <div className="space-y-3">
            <label className="block space-y-1">
              <span className="text-[12px] text-[var(--ef-ink-secondary)]">
                {kind === 'medication' ? tx('healthEd.medNameLabel') : tx('healthEd.suppNameLabel')}
              </span>
              <input
                type="text"
                required
                maxLength={HEALTH_LIMITS.NAME_MAX}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={kind === 'medication' ? tx('healthEd.medPlaceholder') : tx('healthEd.suppPlaceholder')}
                className="w-full min-h-[44px] rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)] px-3.5 text-sm text-[var(--ef-ink)] focus:outline-none focus:border-[var(--ef-coral)]"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-[12px] text-[var(--ef-ink-secondary)]">{tx('healthEd.dosagePrescribedLabel')}</span>
              <input
                type="text"
                maxLength={HEALTH_LIMITS.DOSAGE_PLAIN_MAX}
                value={dosage}
                onChange={(e) => setDosage(e.target.value)}
                placeholder={tx('healthEd.dosagePrescribedPh')}
                className="w-full min-h-[42px] rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)] px-3.5 text-sm text-[var(--ef-ink)] focus:outline-none focus:border-[var(--ef-coral)]"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-[12px] text-[var(--ef-ink-secondary)]">{tx('healthEd.instructions')}</span>
              <textarea
                rows={2}
                maxLength={HEALTH_LIMITS.INSTRUCTIONS_PLAIN_MAX}
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder={tx('healthEd.instructionsLabelPh')}
                className="w-full rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)] px-3.5 py-2.5 text-sm text-[var(--ef-ink)] focus:outline-none focus:border-[var(--ef-coral)] resize-none"
              />
            </label>
          </div>

          {/* Schedule */}
          <div className="rounded-[20px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-4 space-y-3">
            <span className="text-[12px] font-medium text-[var(--ef-ink)] block">{tx('healthEd.scheduleType')}</span>
            <div className="grid grid-cols-2 gap-1.5">
              {([
                ['daily', tx('healthEd.schedDaily')],
                ['specific_days', tx('healthEd.schedDays')],
                ['interval', tx('healthEd.schedInterval')],
                ['as_needed', tx('healthEd.schedAsNeeded')],
              ] as Array<[HealthScheduleType, string]>).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setScheduleType(val)}
                  className={`tap-press min-h-[36px] rounded-xl border text-[12px] font-medium ${
                    scheduleType === val
                      ? 'bg-[var(--ef-elevated)] border-[var(--ef-coral)] text-[var(--ef-ink)]'
                      : 'border-[var(--ef-border)]/70 bg-transparent text-[var(--ef-ink-secondary)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {scheduleType === 'specific_days' && (
              <div className="grid grid-cols-7 gap-1 pt-1">
                {WEEKDAY_ORDER.map((day) => {
                  const selected = daysOfWeek.includes(day);
                  const label = getLocalizedWeekdayLetter(language, day);
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => toggleDay(day)}
                      className={`tap-press min-h-[36px] rounded-xl border text-xs font-medium ${
                        selected
                          ? 'bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] border-transparent'
                          : 'border-[var(--ef-border)] text-[var(--ef-ink-secondary)]'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            )}

            {scheduleType === 'interval' && (
              <label className="flex items-center justify-between gap-3 pt-1">
                <span className="text-xs text-[var(--ef-ink-secondary)]">{tx('healthEd.everyDaysPrefix')}</span>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={1}
                    max={365}
                    value={intervalDays}
                    onChange={(e) => setIntervalDays(Math.max(1, Math.min(365, Number(e.target.value) || 1)))}
                    className="w-16 rounded-xl border border-[var(--ef-border)] bg-[var(--ef-canvas)] px-2.5 py-1.5 text-sm text-center tabular-nums"
                  />
                  <span className="text-xs text-[var(--ef-ink-secondary)]">{tx('healthEd.daysUnit')}</span>
                </div>
              </label>
            )}

            {scheduleType !== 'as_needed' && (
              <div className="space-y-2.5 pt-2 border-t border-[var(--ef-border)]/60">
                <label className="flex items-center justify-between gap-3 cursor-pointer">
                  <span className="text-xs text-[var(--ef-ink)]">{tx('healthEd.remindersToggle')}</span>
                  <input
                    type="checkbox"
                    checked={remindersEnabled}
                    onChange={(e) => setRemindersEnabled(e.target.checked)}
                    className="w-4 h-4 accent-[var(--ef-coral)]"
                  />
                </label>

                <div className="flex flex-wrap gap-1.5">
                  {reminderTimes.map((t) => (
                    <span
                      key={t}
                      className="inline-flex items-center gap-1 rounded-full border border-[var(--ef-border)] bg-[var(--ef-canvas)] ps-3 pe-1.5 py-1 text-xs tabular-nums"
                    >
                      {t}
                      <button
                        type="button"
                        onClick={() => removeTime(t)}
                        aria-label={`${tx('healthEd.removeTimeAria')} ${t}`}
                        className="w-5 h-5 rounded-full hover:bg-[var(--ef-elevated)] flex items-center justify-center"
                      >
                        <Trash2 className="w-3 h-3 text-[var(--ef-ink-muted)]" />
                      </button>
                    </span>
                  ))}
                </div>

                {reminderTimes.length < HEALTH_LIMITS.MAX_REMINDER_TIMES && (
                  <div className="flex items-center gap-2">
                    <input
                      type="time"
                      value={newTime}
                      onChange={(e) => setNewTime(e.target.value)}
                      className="flex-1 rounded-xl border border-[var(--ef-border)] bg-[var(--ef-canvas)] px-3 py-1.5 text-sm tabular-nums"
                    />
                    <button
                      type="button"
                      onClick={addTime}
                      className="tap-press min-h-[36px] px-3 rounded-full border border-[var(--ef-border)] text-xs font-medium inline-flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" /> {tx('healthEd.addTime')}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Dates & Status */}
          <div className="grid grid-cols-2 gap-2.5">
            <label className="block space-y-1">
              <span className="text-[12px] text-[var(--ef-ink-secondary)]">{tx('healthEd.startDate')}</span>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full min-h-[42px] rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)] px-3 text-xs tabular-nums"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[12px] text-[var(--ef-ink-secondary)]">{tx('healthEd.endDate')}</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full min-h-[42px] rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)] px-3 text-xs tabular-nums"
              />
            </label>
          </div>

          {initialItem && (
            <label className="block space-y-1">
              <span className="text-[12px] text-[var(--ef-ink-secondary)]">{tx('healthEd.status')}</span>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as HealthItemStatus)}
                className="w-full min-h-[42px] rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)] px-3.5 text-sm text-[var(--ef-ink)]"
              >
                <option value="active">{tx('healthEd.statusActive')}</option>
                <option value="completed">{tx('healthEd.statusCompleted')}</option>
                <option value="discontinued">{tx('healthEd.statusDiscontinued')}</option>
              </select>
            </label>
          )}

          {/* Habit Link (no duplication) */}
          {activeHabits.length > 0 && (
            <label className="block space-y-1">
              <span className="text-[12px] text-[var(--ef-ink-secondary)] inline-flex items-center gap-1.5">
                <Link2 className="w-3.5 h-3.5 text-[var(--ef-coral)]" />
                {tx('healthEd.linkExistingLabel')}
              </span>
              <select
                value={linkedHabitId}
                onChange={(e) => setLinkedHabitId(e.target.value)}
                className="w-full min-h-[42px] rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)] px-3.5 text-sm text-[var(--ef-ink)]"
              >
                <option value="">{tx('healthEd.noLink')}</option>
                {activeHabits.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name}
                  </option>
                ))}
              </select>
            </label>
          )}

          <label className="block space-y-1">
            <span className="text-[12px] text-[var(--ef-ink-secondary)]">{tx('healthEd.privateNotesOpt')}</span>
            <textarea
              rows={2}
              maxLength={HEALTH_LIMITS.NOTES_PLAIN_MAX}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={tx('healthEd.privateNotesPh')}
              className="w-full rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)] px-3.5 py-2.5 text-sm text-[var(--ef-ink)] focus:outline-none focus:border-[var(--ef-coral)] resize-none"
            />
          </label>

          <p className="text-[11px] text-[var(--ef-ink-muted)] leading-relaxed">
            {tx('healthEd.safetyNotice')}
          </p>

          {lockedEncrypted && (
            <div className="rounded-xl border border-[#A64236]/40 bg-[#A64236]/15 px-3 py-2 text-xs text-[var(--ef-ink)]">
              {tx('healthEd.vaultLockedNotice')}
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-[#A64236]/40 bg-[#A64236]/15 px-3 py-2 text-xs text-[var(--ef-ink)]">
              {error}
            </div>
          )}

          <div className="flex items-center gap-2 pt-1">
            {initialItem && initialItem.scheduleType !== 'as_needed' && (
              <button
                type="button"
                onClick={() => exportItemCalendarIcs(initialItem)}
                className="tap-press min-h-[44px] px-3.5 rounded-full border border-[var(--ef-border)] text-xs font-medium inline-flex items-center gap-1.5 shrink-0"
              >
                <CalendarPlus className="w-3.5 h-3.5 text-[var(--ef-coral)]" />
                .ics
              </button>
            )}
            <button
              type="submit"
              disabled={saving || lockedEncrypted}
              className="tap-press flex-1 min-h-[46px] rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-sm font-semibold disabled:opacity-50"
            >
              {saving
                ? tx('guidedUI.savingBtn')
                : initialItem
                  ? tx('healthEd.saveChanges')
                  : kind === 'medication'
                    ? tx('healthEd.saveMed')
                    : tx('healthEd.saveSupp')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
