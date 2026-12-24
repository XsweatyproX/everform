import React, { useMemo, useState } from 'react';
import { Archive, Check, Copy, Pause, Pencil, Play, Shield, Trash2, X } from 'lucide-react';
import {
  addDays,
  calculateHabitStreak,
  formatFrequencySummary,
  getSuggestedIncrement,
  indexEntriesById,
  isHabitScheduledOnDate,
  type Habit,
  type HabitEntry,
} from '../core';
import { useI18n } from '../context/I18nContext';
import { HabitIcon } from './AppIcons';
import { ConfirmDialog } from './ConfirmDialog';

interface HabitDetailSheetProps {
  habit: Habit;
  entries: HabitEntry[];
  selectedDate: string;
  todayKey: string;
  weekStartsOn: 0 | 1;
  protectionsRemaining: number;
  onClose: () => void;
  onEdit: () => void;
  onToggleDate: (dateKey: string) => void;
  onLogValue: (dateKey: string, val: number) => void;
  onProtectDate: (dateKey: string) => void;
  onPauseToggle: () => void;
  onArchive: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}

export const HabitDetailSheet: React.FC<HabitDetailSheetProps> = ({
  habit,
  entries,
  selectedDate,
  todayKey,
  weekStartsOn,
  protectionsRemaining,
  onClose,
  onEdit,
  onToggleDate,
  onLogValue,
  onProtectDate,
  onPauseToggle,
  onArchive,
  onDuplicate,
  onDelete,
}) => {
  const { language, t, tx, formatDate } = useI18n();
  const [confirmDelete, setConfirmDelete] = useState(false);

  const entriesById = useMemo(() => indexEntriesById(entries), [entries]);
  const selectedEntry = entriesById.get(`${habit.id}_${selectedDate}`);
  const streak = useMemo(
    () => calculateHabitStreak(habit, entries, todayKey, weekStartsOn),
    [habit, entries, todayKey, weekStartsOn]
  );

  // Last 35 days activity grid (5 weeks)
  const historyGrid = useMemo(() => {
    return Array.from({ length: 35 }, (_, i) => {
      const date = addDays(todayKey, -(34 - i));
      const e = entriesById.get(`${habit.id}_${date}`);
      const scheduled = isHabitScheduledOnDate(habit, date);
      return {
        date,
        dayNum: Number(date.slice(8, 10)),
        status: e?.completionStatus ?? (scheduled ? 'missed' : 'unscheduled'),
        isSelected: date === selectedDate,
        isToday: date === todayKey,
        scheduled,
      };
    });
  }, [entriesById, habit, selectedDate, todayKey]);

  const recorded = selectedEntry?.recordedValue ?? 0;
  const inc = getSuggestedIncrement(habit);
  const canLogSelected = selectedDate <= todayKey;

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm"
        role="dialog"
        aria-modal="true"
        onClick={onClose}
      >
        <div
          className="w-full sm:max-w-lg max-h-[90vh] flex flex-col rounded-t-[28px] sm:rounded-[28px] border border-[var(--ef-border)] bg-[var(--ef-surface)] text-[var(--ef-ink)] overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="pt-2.5 px-5 pb-4 border-b border-[var(--ef-border)]/70 shrink-0">
            <div className="w-9 h-1 rounded-full bg-[var(--ef-border)] mx-auto mb-3 sm:hidden" />
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-12 h-12 rounded-2xl bg-[var(--ef-elevated)] border border-[var(--ef-border)] flex items-center justify-center shrink-0">
                  <HabitIcon name={habit.icon} className="w-6 h-6" strokeWidth={1.65} />
                </div>
                <div className="min-w-0">
                  <h2 className="font-editorial text-2xl font-semibold leading-tight truncate">{habit.name}</h2>
                  <p className="text-[13px] text-[var(--ef-ink-secondary)] mt-0.5 truncate">
                    {formatFrequencySummary(habit, language)}
                    {habit.reminderEnabled && habit.reminderTime ? ` · ${habit.reminderTime}` : ''}
                  </p>
                </div>
              </div>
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

          <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6">
            {/* Key stats row (unboxed editorial layout) */}
            <div className="grid grid-cols-3 gap-4 border-b border-[var(--ef-border)]/60 pb-5">
              <div>
                <div className="text-[11px] text-[var(--ef-ink-secondary)]">{tx('habitDetail.current')}</div>
                <div className="font-editorial text-2xl font-semibold tabular-nums mt-0.5">
                  {streak.currentStreak}
                  <span className="text-xs font-sans font-normal text-[var(--ef-ink-secondary)] ms-1">
                    {streak.unit === 'weeks' ? tx('habitDetail.wkUnit') : tx('habitDetail.dayUnitShort')}
                  </span>
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[var(--ef-ink-secondary)]">{tx('habitDetail.longest')}</div>
                <div className="font-editorial text-2xl font-semibold tabular-nums mt-0.5">
                  {streak.longestStreak}
                  <span className="text-xs font-sans font-normal text-[var(--ef-ink-secondary)] ms-1">
                    {streak.unit === 'weeks' ? tx('habitDetail.wkUnit') : tx('habitDetail.dayUnitShort')}
                  </span>
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[var(--ef-ink-secondary)]">{tx('habitDetail.rate30d')}</div>
                <div className="font-editorial text-2xl font-semibold tabular-nums mt-0.5">
                  {streak.completionRate30d !== null ? `${streak.completionRate30d}%` : '—'}
                </div>
              </div>
            </div>

            {/* Measurable progress logger for selected date */}
            {habit.habitType !== 'check' && canLogSelected && (
              <div className="rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-bg)] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium">
                    {tx('habitDetail.progressFor', { date: formatDate(`${selectedDate}T12:00:00`) })}
                  </span>
                  <span className="text-sm font-semibold tabular-nums text-[var(--ef-coral)]">
                    {recorded} / {habit.targetValue} {habit.targetUnit}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onLogValue(selectedDate, Math.max(0, recorded - inc))}
                    className="tap-press min-h-[40px] px-3.5 rounded-xl border border-[var(--ef-border)] text-sm font-medium"
                  >
                    −{inc}
                  </button>
                  <button
                    type="button"
                    onClick={() => onLogValue(selectedDate, Math.min(habit.targetValue * 2, recorded + inc))}
                    className="tap-press flex-1 min-h-[40px] rounded-xl bg-[var(--ef-elevated)] border border-[var(--ef-border)] text-sm font-medium"
                  >
                    +{inc} {habit.targetUnit}
                  </button>
                  <button
                    type="button"
                    onClick={() => onLogValue(selectedDate, habit.targetValue)}
                    className="tap-press min-h-[40px] px-3.5 rounded-xl bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-sm font-semibold inline-flex items-center gap-1"
                  >
                    <Check className="w-4 h-4" />
                    {t('action.done')}
                  </button>
                </div>
              </div>
            )}

            {/* Personal reason / description */}
            {(habit.reason || habit.description) && (
              <div className="space-y-1.5">
                {habit.reason && (
                  <p className="font-editorial italic text-[15px] text-[var(--ef-ink)] leading-relaxed">
                    “{habit.reason}”
                  </p>
                )}
                {habit.description && (
                  <p className="text-sm text-[var(--ef-ink-secondary)] leading-relaxed">{habit.description}</p>
                )}
              </div>
            )}

            {/* 35-day activity grid (tap any day to correct history!) */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">{tx('habitDetail.past35')}</span>
                <span className="text-[11px] text-[var(--ef-ink-secondary)]">{tx('habitDetail.tapToEdit')}</span>
              </div>
              <div className="grid grid-cols-7 gap-1.5">
                {historyGrid.map((cell) => {
                  const isDone = cell.status === 'completed';
                  const isProt = cell.status === 'protected';
                  const isPart = cell.status === 'partial';
                  return (
                    <button
                      key={cell.date}
                      type="button"
                      onClick={() => onToggleDate(cell.date)}
                      title={formatDate(`${cell.date}T12:00:00`)}
                      className={`tap-press aspect-square rounded-xl border flex items-center justify-center text-[11px] tabular-nums ${
                        isDone
                          ? 'bg-[var(--ef-check-bg)] border-[var(--ef-check-bg)] text-[var(--ef-check-fg)] font-semibold'
                          : isProt
                          ? 'bg-[var(--ef-coral-soft)] border-[var(--ef-coral)] text-[var(--ef-coral)] font-semibold'
                          : isPart
                          ? 'bg-[var(--ef-coral-soft)] border-[var(--ef-coral)]/50 text-[var(--ef-ink)]'
                          : cell.isToday
                          ? 'border-[var(--ef-coral)] text-[var(--ef-ink)]'
                          : 'border-[var(--ef-border)]/70 text-[var(--ef-ink-muted)]'
                      }`}
                    >
                      {cell.dayNum}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Streak protection */}
            {canLogSelected && selectedEntry?.completionStatus !== 'completed' && selectedEntry?.completionStatus !== 'protected' && (
              <button
                type="button"
                onClick={() => onProtectDate(selectedDate)}
                disabled={protectionsRemaining <= 0}
                className="tap-press w-full flex items-center justify-between rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-bg)] px-4 py-3 text-sm disabled:opacity-40"
              >
                <span className="inline-flex items-center gap-2 text-[var(--ef-ink)] font-medium">
                  <Shield className="w-4 h-4 text-[var(--ef-coral)]" />
                  {tx('habitDetail.protectDay')}
                </span>
                <span className="text-xs text-[var(--ef-ink-secondary)] tabular-nums">
                  {tx('habitDetail.left', { count: protectionsRemaining })}
                </span>
              </button>
            )}

            {/* Management actions */}
            <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-[var(--ef-border)]/60">
              <button
                type="button"
                onClick={onEdit}
                className="tap-press min-h-[44px] rounded-2xl border border-[var(--ef-border)] text-sm font-medium inline-flex items-center justify-center gap-2"
              >
                <Pencil className="w-4 h-4" /> {t('habitsx.edit')}
              </button>
              <button
                type="button"
                onClick={onPauseToggle}
                className="tap-press min-h-[44px] rounded-2xl border border-[var(--ef-border)] text-sm font-medium inline-flex items-center justify-center gap-2"
              >
                {habit.status === 'paused' ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
                {habit.status === 'paused' ? t('habitsx.resume') : t('habitsx.pause')}
              </button>
              <button
                type="button"
                onClick={onDuplicate}
                className="tap-press min-h-[44px] rounded-2xl border border-[var(--ef-border)] text-sm font-medium inline-flex items-center justify-center gap-2"
              >
                <Copy className="w-4 h-4" /> {tx('habitDetail.duplicate')}
              </button>
              <button
                type="button"
                onClick={onArchive}
                className="tap-press min-h-[44px] rounded-2xl border border-[var(--ef-border)] text-sm font-medium inline-flex items-center justify-center gap-2"
              >
                <Archive className="w-4 h-4" /> {t('habitsx.archive')}
              </button>
            </div>

            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="tap-press w-full min-h-[44px] rounded-2xl border border-[#A64236]/40 text-[#D9776A] text-sm font-medium inline-flex items-center justify-center gap-2"
            >
              <Trash2 className="w-4 h-4" /> {tx('habitDetail.deleteHabit')}
            </button>
          </div>
        </div>
      </div>

      {confirmDelete && (
        <ConfirmDialog
          title={t('habitsx.deleteConfirmTitle', { name: habit.name })}
          description={tx('habitDetail.deleteArchiveDesc')}
          confirmLabel={t('action.delete')}
          destructive
          onCancel={() => setConfirmDelete(false)}
          onConfirm={() => {
            setConfirmDelete(false);
            onDelete();
            onClose();
          }}
        />
      )}
    </>
  );
};
