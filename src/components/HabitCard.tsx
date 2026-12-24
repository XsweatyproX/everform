import React from 'react';
import { ArrowDown, ArrowUp, Check, Pause, Play, Pencil, Shield } from 'lucide-react';
import {
  buildWeekStrip,
  calculateHabitStreak,
  formatHabitTargetLabel,
  getSuggestedIncrement,
  indexEntriesById,
  type Habit,
  type HabitEntry,
} from '../core';
import { triggerHaptic } from '../services/nativeBridge';
import { useI18n } from '../context/I18nContext';
import { HabitIcon } from './AppIcons';
import { HexDot } from './HexDot';

interface HabitCardProps {
  habit: Habit;
  entries: HabitEntry[];
  selectedDate: string;
  todayKey: string;
  weekStartsOn: 0 | 1;
  editMode: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  showWeekStrip?: boolean;
  onToggleComplete: (originEl?: HTMLElement | null) => void;
  onQuickIncrement: (nextValue: number, originEl?: HTMLElement | null) => void;
  onOpenDetail: () => void;
  onEdit: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onTogglePause: () => void;
}

const ACCENT_STYLES: Record<
  NonNullable<Habit['accent']>,
  { well: string; bar: string; cardDone: string; text: string }
> = {
  coral: {
    well: 'bg-[var(--ef-coral-soft)] border-[var(--ef-coral)]/40 text-[var(--ef-coral)]',
    bar: 'bg-[var(--ef-coral)]',
    cardDone: 'border-[var(--ef-coral)]/45',
    text: 'text-[var(--ef-coral)]',
  },
  sage: {
    well: 'bg-[var(--ef-sage-soft)] border-[var(--ef-sage)]/40 text-[var(--ef-sage)]',
    bar: 'bg-[var(--ef-sage)]',
    cardDone: 'border-[var(--ef-sage)]/45',
    text: 'text-[var(--ef-sage)]',
  },
  amber: {
    well: 'bg-[var(--ef-amber-soft)] border-[var(--ef-amber)]/40 text-[var(--ef-amber)]',
    bar: 'bg-[var(--ef-amber)]',
    cardDone: 'border-[var(--ef-amber)]/45',
    text: 'text-[var(--ef-amber)]',
  },
  slate: {
    well: 'bg-[var(--ef-slate-soft)] border-[var(--ef-slate)]/40 text-[var(--ef-slate)]',
    bar: 'bg-[var(--ef-slate)]',
    cardDone: 'border-[var(--ef-slate)]/45',
    text: 'text-[var(--ef-slate)]',
  },
  ivory: {
    well: 'bg-[var(--ef-elevated)] border-[var(--ef-border)]/80 text-[var(--ef-ink)]',
    bar: 'bg-[var(--ef-coral)]',
    cardDone: 'border-[var(--ef-coral)]/40',
    text: 'text-[var(--ef-coral)]',
  },
};

export const HabitCard: React.FC<HabitCardProps> = ({
  habit,
  entries,
  selectedDate,
  todayKey,
  weekStartsOn,
  editMode,
  canMoveUp,
  canMoveDown,
  showWeekStrip = true,
  onToggleComplete,
  onQuickIncrement,
  onOpenDetail,
  onEdit,
  onMoveUp,
  onMoveDown,
  onTogglePause,
}) => {
  const { language, t, tx } = useI18n();
  const entriesById = indexEntriesById(entries);
  const entry = entriesById.get(`${habit.id}_${selectedDate}`);
  const isCompleted = entry?.completionStatus === 'completed';
  const isProtected = entry?.completionStatus === 'protected';
  const isPartial = entry?.completionStatus === 'partial' && (entry.recordedValue ?? 0) > 0;
  const isFuture = selectedDate > todayKey;

  const weekStrip = buildWeekStrip(habit, entriesById, selectedDate, todayKey, weekStartsOn, language);
  const streak = calculateHabitStreak(habit, entries, selectedDate, weekStartsOn);
  const targetLabel = formatHabitTargetLabel(habit, language);
  const isMeasurable = habit.habitType !== 'check' && habit.targetValue > 1;
  const recorded = entry?.recordedValue ?? 0;
  const pct = isMeasurable ? Math.min(100, Math.round((recorded / habit.targetValue) * 100)) : isCompleted ? 100 : 0;
  const accentStyle = ACCENT_STYLES[habit.accent ?? 'coral'] ?? ACCENT_STYLES.coral;

  const streakLabel =
    streak.currentStreak > 0
      ? streak.unit === 'weeks'
        ? `${streak.currentStreak}${tx('habitDetail.wkUnit')}`
        : `${streak.currentStreak}${tx('habitDetail.dayUnitShort')}`
      : null;

  return (
    <article
      className={`rounded-[16px] border bg-[var(--ef-surface)] px-3.5 py-2.5 transition-[border-color,background-color,opacity,transform] duration-200 hover:border-[var(--ef-border-strong)] ${
        isCompleted ? accentStyle.cardDone : 'border-[var(--ef-border)]'
      } ${habit.status === 'paused' ? 'opacity-65' : ''}`}
    >
      {/* Primary Row: Icon + Title/Meta + Check */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onOpenDetail}
          className="tap-press flex items-center gap-3 flex-1 min-w-0 text-start min-h-[40px]"
          aria-label={tx('habitCard.openDetailsAria', { name: habit.name })}
        >
          <span className={`w-9 h-9 rounded-[10px] border flex items-center justify-center shrink-0 ${accentStyle.well}`}>
            <HabitIcon name={habit.icon} className="w-[17px] h-[17px]" strokeWidth={1.6} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-editorial text-[16px] leading-tight font-semibold tracking-tight text-[var(--ef-ink)] truncate">
              {habit.name}
            </span>
            <span className="flex items-center gap-1.5 text-[12px] text-[var(--ef-ink-secondary)] leading-snug mt-0.5 truncate">
              <span className="truncate">{targetLabel}</span>
              {habit.status === 'paused' && (
                <span className="text-[11px] text-[var(--ef-coral)] shrink-0">· {t('planx.pausedTag')}</span>
              )}
              {isPartial && !isCompleted && (
                <span className={`text-[11px] tabular-nums shrink-0 ${accentStyle.text}`}>
                  · {recorded}/{habit.targetValue}
                </span>
              )}
              {!isPartial && habit.status === 'active' && streakLabel && (
                <span className="text-[11px] text-[var(--ef-ink-muted)] tabular-nums shrink-0">
                  · {streakLabel}
                </span>
              )}
              {habit.frequencyType === 'times_per_week' && habit.status === 'active' && (
                <span className="text-[11px] text-[var(--ef-ink-muted)] tabular-nums shrink-0">
                  · {streak.weeklyCompletedCount}/{streak.weeklyTargetCount} {tx('habitDetail.wkUnit')}
                </span>
              )}
            </span>
          </span>
        </button>

        {editMode ? (
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={onMoveUp}
              disabled={!canMoveUp}
              aria-label={tx('habitCard.moveUpAria', { name: habit.name })}
              className="tap-press w-8 h-8 rounded-full border border-[var(--ef-border)] flex items-center justify-center text-[var(--ef-ink-secondary)] disabled:opacity-30"
            >
              <ArrowUp className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onMoveDown}
              disabled={!canMoveDown}
              aria-label={tx('habitCard.moveDownAria', { name: habit.name })}
              className="tap-press w-8 h-8 rounded-full border border-[var(--ef-border)] flex items-center justify-center text-[var(--ef-ink-secondary)] disabled:opacity-30"
            >
              <ArrowDown className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onTogglePause}
              aria-label={habit.status === 'paused' ? `${t('habitsx.resume')} ${habit.name}` : `${t('habitsx.pause')} ${habit.name}`}
              className="tap-press w-8 h-8 rounded-full border border-[var(--ef-border)] flex items-center justify-center text-[var(--ef-ink-secondary)]"
            >
              {habit.status === 'paused' ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
            </button>
            <button
              type="button"
              onClick={onEdit}
              aria-label={`${t('habitsx.edit')} ${habit.name}`}
              className="tap-press w-8 h-8 rounded-full bg-[var(--ef-elevated)] border border-[var(--ef-border)] flex items-center justify-center text-[var(--ef-ink)]"
            >
              <Pencil className="w-3 h-3" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={(e) => {
              triggerHaptic('light');
              onToggleComplete(e.currentTarget);
            }}
            disabled={isFuture || habit.status === 'paused'}
            aria-label={isCompleted ? `${t('habitsx.markIncomplete')}: ${habit.name}` : `${t('habitsx.markComplete')}: ${habit.name}`}
            aria-pressed={isCompleted}
            className={`tap-press relative w-11 h-11 rounded-full flex items-center justify-center shrink-0 border transition-[background-color,border-color,color,transform] duration-200 disabled:opacity-35 ${
              isCompleted
                ? 'hm-check-pop bg-[var(--ef-check-bg)] border-[var(--ef-check-bg)] text-[var(--ef-check-fg)] shadow-xs'
                : isProtected
                ? 'bg-[var(--ef-coral-soft)] border-[var(--ef-coral)] text-[var(--ef-coral)]'
                : 'bg-transparent border-[var(--ef-border)] text-transparent hover:border-[var(--ef-coral)]'
            }`}
          >
            {isProtected ? (
              <Shield className="w-4 h-4 transition-transform duration-200 scale-100" strokeWidth={2} />
            ) : (
              <Check
                className={`w-4 h-4 transition-[transform,opacity] duration-200 ${
                  isCompleted ? 'scale-100 opacity-100' : 'scale-50 opacity-0'
                }`}
                strokeWidth={2.5}
              />
            )}
          </button>
        )}
      </div>

      {/* Subtle inline bar for measurable habits not yet completed (compositor-only scaleX) */}
      {!editMode && isMeasurable && !isCompleted && !isFuture && habit.status === 'active' && (
        <div className="mt-2 flex items-center gap-2 ps-12">
          <div className="h-[3px] flex-1 rounded-full bg-[var(--ef-bar-track)] overflow-hidden">
            <div
              className={`h-full w-full origin-left rtl:origin-right rounded-full ${accentStyle.bar} transition-transform duration-250 ease-out`}
              style={{ transform: `scaleX(${Math.max(0, Math.min(1, pct / 100))})` }}
            />
          </div>
          <button
            type="button"
            onClick={(e) => {
              triggerHaptic('light');
              onQuickIncrement(Math.min(habit.targetValue, recorded + getSuggestedIncrement(habit)), e.currentTarget);
            }}
            className={`tap-press text-[11px] font-medium whitespace-nowrap shrink-0 leading-none py-1.5 px-1.5 ${accentStyle.text}`}
          >
            +{getSuggestedIncrement(habit)} {habit.targetUnit}
          </button>
        </div>
      )}

      {/* Compact 7-day history micro-strip */}
      {showWeekStrip && (
        <button
          type="button"
          onClick={onOpenDetail}
          className="w-full mt-2 pt-2 border-t border-[var(--ef-border)]/45 flex items-center justify-between px-0.5"
          aria-label={tx('habitCard.weeklyHistoryAria', { name: habit.name })}
        >
          {weekStrip.map((cell) => (
            <HexDot key={cell.date} cell={cell} compact />
          ))}
        </button>
      )}
    </article>
  );
};
