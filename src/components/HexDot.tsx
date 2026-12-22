import React from 'react';
import type { DayCellSummary } from '../core';

export const HexDot: React.FC<{ cell: DayCellSummary; compact?: boolean }> = ({ cell, compact = false }) => {
  const isDone = cell.status === 'completed';
  const isPartial = cell.status === 'partial';
  const isProtected = cell.status === 'protected';
  const isSelected = cell.isSelectedDay;

  return (
    <span className={`inline-flex flex-col items-center ${compact ? 'gap-0.5 min-w-[20px]' : 'gap-1.5 min-w-[24px]'}`}>
      <span className={`relative inline-flex items-center justify-center ${compact ? 'w-4 h-4' : 'w-5 h-5'}`}>
        {isSelected && (
          <svg
            width={compact ? 16 : 20}
            height={compact ? 16 : 20}
            viewBox="0 0 24 24"
            fill="none"
            className="absolute inset-0 text-[var(--ef-coral)]"
            aria-hidden="true"
          >
            <path
              d="M12 2L20.5 7V17L12 22L3.5 17V7L12 2Z"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
          </svg>
        )}
        {isDone ? (
          <svg
            width={compact ? 9 : 11}
            height={compact ? 9 : 11}
            viewBox="0 0 24 24"
            className={cell.isToday || isSelected ? 'text-[var(--ef-coral)]' : 'text-[var(--ef-sage)]'}
            aria-label="completed"
          >
            <path d="M12 1.8L21 7V17L12 22.2L3 17V7L12 1.8Z" fill="currentColor" />
          </svg>
        ) : isProtected ? (
          <svg width={compact ? 9 : 11} height={compact ? 9 : 11} viewBox="0 0 24 24" className="text-[var(--ef-amber)]" aria-label="protected">
            <path d="M12 2.4L20.2 7.2V16.8L12 21.6L3.8 16.8V7.2L12 2.4Z" fill="none" stroke="currentColor" strokeWidth="2.8" />
          </svg>
        ) : isPartial ? (
          <svg width={compact ? 9 : 11} height={compact ? 9 : 11} viewBox="0 0 24 24" className="text-[var(--ef-coral)]" aria-label="partial">
            <path d="M12 2L20.5 7V17L12 22L3.5 17V7L12 2Z" fill="currentColor" fillOpacity="0.45" />
          </svg>
        ) : cell.status === 'pending' && cell.scheduled ? (
          <svg width={compact ? 8 : 9} height={compact ? 8 : 9} viewBox="0 0 24 24" className="text-[var(--ef-ink-secondary)]" aria-label="pending">
            <path d="M12 2.5L20 7.2V16.8L12 21.5L4 16.8V7.2L12 2.5Z" fill="none" stroke="currentColor" strokeWidth="2.6" />
          </svg>
        ) : (
          <span
            className={`${compact ? 'w-1 h-1' : 'w-1.5 h-1.5'} rounded-full ${
              cell.status === 'unscheduled'
                ? 'bg-[var(--ef-border)] opacity-50'
                : 'bg-[var(--ef-ink-muted)] opacity-55'
            }`}
            aria-label={cell.status}
          />
        )}
      </span>
      <span
        className={`${compact ? 'text-[9px]' : 'text-[10px]'} leading-none tracking-wide ${
          isSelected ? 'text-[var(--ef-ink)] font-semibold' : 'text-[var(--ef-ink-muted)] font-normal'
        }`}
      >
        {cell.weekdayShort}
      </span>
    </span>
  );
};
