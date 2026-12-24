import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronRight, Copy, Loader2, Search, WifiOff, X } from 'lucide-react';
import { useI18n } from '../../context/I18nContext';

/** Smooth rolling numeric transition for counters, weights, timers, and steps. */
export const RollingNumber: React.FC<{
  value: string | number;
  className?: string;
}> = ({ value, className = '' }) => (
  <span key={String(value)} className={`hm-roll tabular-nums ${className}`}>
    {value}
  </span>
);

/** Bouncy spring toggle switch with minimum 44px touch area. */
export const BouncyToggle: React.FC<{
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  disabled?: boolean;
}> = ({ checked, onChange, label, disabled = false }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    disabled={disabled}
    onClick={() => {
      if (disabled) return;
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        try { navigator.vibrate(10); } catch { /* ignore */ }
      }
      onChange(!checked);
    }}
    className={`relative inline-flex h-[32px] w-[54px] shrink-0 items-center rounded-full p-1 transition-colors duration-200 disabled:opacity-45 ${
      checked ? 'bg-[var(--ef-sage)]' : 'bg-[var(--ef-elevated-2)] border border-[var(--ef-border-strong)]'
    }`}
  >
    <span
      className={`hm-toggle-knob inline-block h-[24px] w-[24px] rounded-full bg-white shadow-sm ${
        checked ? 'translate-x-[22px] rtl:-translate-x-[22px]' : 'translate-x-0'
      }`}
    />
  </button>
);

/** One-shot Copy button with morphing Copy -> Checkmark confirmation feedback. */
export const CopyFeedbackButton: React.FC<{
  text: string;
  label?: string;
  copiedLabel?: string;
  className?: string;
}> = ({ text, label, copiedLabel, className = '' }) => {
  const { tx } = useI18n();
  const [copied, setCopied] = useState(false);
  const resolvedLabel = label ?? tx('ui.copy');
  const resolvedCopiedLabel = copiedLabel ?? tx('ui.copied');

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); } catch { /* ignore */ }
      document.body.removeChild(ta);
    }
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      try { navigator.vibrate(12); } catch { /* ignore */ }
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  return (
    <button
      type="button"
      onClick={() => void handleCopy()}
      className={`tap-press inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-full border border-[var(--ef-border)] bg-[var(--ef-elevated)] text-xs font-semibold text-[var(--ef-ink)] transition-colors ${
        copied ? 'border-[var(--ef-sage)]/60 text-[var(--ef-sage)]' : ''
      } ${className}`}
    >
      {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
      <span>{copied ? resolvedCopiedLabel : resolvedLabel}</span>
    </button>
  );
};

/** Spinner-to-Checkmark button for async saves/actions. */
export const SpinnerCheckButton: React.FC<{
  state: 'idle' | 'loading' | 'done';
  onClick: () => void;
  idleLabel: string;
  loadingLabel?: string;
  doneLabel?: string;
  className?: string;
  disabled?: boolean;
}> = ({
  state,
  onClick,
  idleLabel,
  loadingLabel,
  doneLabel,
  className = '',
  disabled = false,
}) => {
  const { t, tx } = useI18n();
  const resolvedLoading = loadingLabel ?? tx('ui.saving');
  const resolvedDone = doneLabel ?? t('action.done');
  return (
    <button
      type="button"
      disabled={disabled || state === 'loading'}
      onClick={onClick}
      className={`tap-press inline-flex items-center justify-center gap-2 min-h-[46px] px-5 rounded-full text-sm font-semibold transition-all disabled:opacity-50 ${
        state === 'done'
          ? 'bg-[var(--ef-sage)] text-white'
          : 'bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)]'
      } ${className}`}
    >
      {state === 'loading' && <Loader2 className="w-4 h-4 animate-spin" />}
      {state === 'done' && <Check className="w-4 h-4" />}
      <span>{state === 'loading' ? resolvedLoading : state === 'done' ? resolvedDone : idleLabel}</span>
    </button>
  );
};



/** Slide-to-Confirm thumb slider for deliberate actions (e.g., Woken Up from Sleep Lockdown). */
export const SlideToConfirm: React.FC<{
  label: string;
  onConfirm: () => void;
  disabled?: boolean;
  darkSurface?: boolean;
}> = ({ label, onConfirm, disabled = false, darkSurface = false }) => {
  const { isRtl, tx } = useI18n();
  const trackRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);
  const startXRef = useRef(0);
  const maxTravelRef = useRef(200);
  const [offset, setOffset] = useState(0);
  const [confirmed, setConfirmed] = useState(false);

  const THUMB_SIZE = 54;

  const updateMaxTravel = () => {
    const w = trackRef.current?.clientWidth ?? 280;
    maxTravelRef.current = Math.max(80, w - THUMB_SIZE - 8);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || confirmed) return;
    updateMaxTravel();
    draggingRef.current = true;
    startXRef.current = isRtl ? e.clientX + offset : e.clientX - offset;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current || disabled || confirmed) return;
    const raw = isRtl ? startXRef.current - e.clientX : e.clientX - startXRef.current;
    const clamped = Math.max(0, Math.min(maxTravelRef.current, raw));
    setOffset(clamped);
  };

  const handlePointerUp = () => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    if (offset >= maxTravelRef.current * 0.82) {
      setOffset(maxTravelRef.current);
      setConfirmed(true);
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        try { navigator.vibrate([18, 40, 18]); } catch { /* ignore */ }
      }
      window.setTimeout(() => {
        onConfirm();
      }, 140);
    } else {
      setOffset(0);
    }
  };

  const progress = Math.min(1, offset / Math.max(1, maxTravelRef.current));

  return (
    <div
      ref={trackRef}
      className={`relative h-[62px] w-full rounded-full p-1 select-none touch-none overflow-hidden border ${
        darkSurface
          ? 'bg-white/10 border-white/15'
          : 'bg-[var(--ef-elevated)] border-[var(--ef-border-strong)]'
      }`}
    >
      <div
        className="absolute inset-y-0 start-0 rounded-full transition-opacity"
        style={{
          width: `${Math.min(100, progress * 100)}%`,
          background: darkSurface
            ? 'linear-gradient(90deg, rgba(126,196,150,0.22), rgba(126,196,150,0.5))'
            : 'var(--ef-sage-soft)',
        }}
      />
      <div
        className={`pointer-events-none absolute inset-0 flex items-center justify-center text-sm font-semibold tracking-wide transition-opacity ${
          darkSurface ? 'text-white/85' : 'text-[var(--ef-ink)]'
        }`}
        style={{ opacity: Math.max(0.15, 1 - progress * 1.35) }}
      >
        {confirmed ? tx('ui.confirmed') : label}
      </div>
      <div
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(progress * 100)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onConfirm();
          }
        }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        style={{ transform: `translateX(${isRtl ? -offset : offset}px)` }}
        className={`relative z-10 h-[54px] w-[54px] rounded-full flex items-center justify-center cursor-grab active:cursor-grabbing shadow-lg transition-transform ${
          draggingRef.current ? 'duration-0' : 'duration-250 ease-out'
        } ${confirmed ? 'bg-[#7EC496] text-[#11120F]' : darkSurface ? 'bg-white text-[#11120F]' : 'bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)]'}`}
      >
        {confirmed ? <Check className="w-5 h-5" /> : <ChevronRight className="w-5 h-5 hm-rtl-flip" />}
      </div>
    </div>
  );
};

/** Hold-to-Confirm destructive action button with radial/linear fill ring. */
export const HoldToConfirmButton: React.FC<{
  label: string;
  onConfirm: () => void;
  durationMs?: number;
  className?: string;
}> = ({ label, onConfirm, durationMs = 1100, className = '' }) => {
  const { tx } = useI18n();
  const [holding, setHolding] = useState(false);
  const timerRef = useRef<number | null>(null);

  const startHold = () => {
    if (holding) return;
    setHolding(true);
    timerRef.current = window.setTimeout(() => {
      setHolding(false);
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        try { navigator.vibrate([20, 30, 20]); } catch { /* ignore */ }
      }
      onConfirm();
    }, durationMs);
  };

  const cancelHold = () => {
    setHolding(false);
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  return (
    <button
      type="button"
      onPointerDown={startHold}
      onPointerUp={cancelHold}
      onPointerLeave={cancelHold}
      onPointerCancel={cancelHold}
      className={`relative overflow-hidden min-h-[46px] px-5 rounded-full border border-[#A64236]/50 bg-[#A64236]/12 text-[#E07A6B] text-xs font-semibold select-none touch-none ${className}`}
    >
      <span
        aria-hidden="true"
        className="absolute inset-y-0 start-0 bg-[#C93B32]/30"
        style={{
          width: holding ? '100%' : '0%',
          transition: holding ? `width ${durationMs}ms linear` : 'width 180ms ease-out',
        }}
      />
      <span className="relative z-10">{holding ? tx('ui.keepHolding') : label}</span>
    </button>
  );
};

/** Global Offline Banner shown gracefully whenever connectivity drops. */
export const OfflineBanner: React.FC<{ isOnline: boolean }> = ({ isOnline }) => {
  const { tx } = useI18n();
  if (isOnline) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-0 inset-x-0 z-50 flex items-center justify-center gap-2 bg-[#1A1B17]/95 text-[#F1EFE6] border-b border-white/10 px-4 py-1.5 text-[11px] font-medium backdrop-blur-md pt-safe"
    >
      <WifiOff className="w-3.5 h-3.5 text-[#D9B675] shrink-0" />
      <span>{tx('ui.offlineBanner')}</span>
    </div>
  );
};

export interface CommandItem {
  id: string;
  title: string;
  subtitle?: string;
  group: string;
  onSelect: () => void;
}

const RECENT_CMD_KEY = 'hbm_recent_commands';

/** Keyboard-accessible Command Menu (Cmd+K / Ctrl+K) with recent searches. */
export const CommandMenu: React.FC<{
  open: boolean;
  onClose: () => void;
  items: CommandItem[];
}> = ({ open, onClose, items }) => {
  const { tx } = useI18n();
  const [query, setQuery] = useState('');
  const [recentIds, setRecentIds] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem(RECENT_CMD_KEY);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    window.setTimeout(() => inputRef.current?.focus(), 40);
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      const recentItems = recentIds
        .map((id) => items.find((i) => i.id === id))
        .filter((x): x is CommandItem => Boolean(x))
        .slice(0, 4);
      const rest = items.filter((i) => !recentItems.some((r) => r.id === i.id));
      return { recentItems, rest };
    }
    const matches = items.filter(
      (i) =>
        i.title.toLowerCase().includes(q) ||
        i.group.toLowerCase().includes(q) ||
        (i.subtitle?.toLowerCase().includes(q) ?? false)
    );
    return { recentItems: [], rest: matches };
  }, [items, query, recentIds]);

  const selectItem = (item: CommandItem) => {
    const next = [item.id, ...recentIds.filter((x) => x !== item.id)].slice(0, 6);
    setRecentIds(next);
    try {
      window.localStorage.setItem(RECENT_CMD_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
    onClose();
    item.onSelect();
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/55 backdrop-blur-xs pt-[12dvh] px-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-[26px] hm-squircle border border-[var(--ef-border)] bg-[var(--ef-surface)] shadow-2xl overflow-hidden hm-sheet-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-[var(--ef-border)]">
          <Search className="w-4 h-4 text-[var(--ef-ink-muted)] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={tx('ui.cmdPlaceholder')}
            className="flex-1 bg-transparent text-sm text-[var(--ef-ink)] placeholder:text-[var(--ef-ink-muted)] focus:outline-hidden"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label={tx('ui.cmdCloseAria')}
            className="tap-press w-8 h-8 rounded-full hover:bg-[var(--ef-elevated)] flex items-center justify-center"
          >
            <X className="w-4 h-4 text-[var(--ef-ink-secondary)]" />
          </button>
        </div>
        <div className="max-h-[55dvh] overflow-y-auto p-2 space-y-2 hm-scroll">
          {filtered.recentItems.length > 0 && (
            <div>
              <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--ef-ink-muted)]">
                {tx('ui.cmdRecent')}
              </div>
              {filtered.recentItems.map((item) => (
                <button
                  key={`rec_${item.id}`}
                  type="button"
                  onClick={() => selectItem(item)}
                  className="w-full text-start px-3 py-2.5 min-h-[44px] rounded-xl hover:bg-[var(--ef-elevated)] flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[var(--ef-ink)] truncate">{item.title}</div>
                    {item.subtitle && (
                      <div className="text-[11px] text-[var(--ef-ink-secondary)] truncate">{item.subtitle}</div>
                    )}
                  </div>
                  <span className="text-[10px] text-[var(--ef-ink-muted)] shrink-0">{item.group}</span>
                </button>
              ))}
            </div>
          )}
          <div>
            {filtered.rest.length === 0 ? (
              <div className="px-3 py-8 text-center text-xs text-[var(--ef-ink-muted)]">
                {tx('ui.cmdNoMatches', { query })}
              </div>
            ) : (
              filtered.rest.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => selectItem(item)}
                  className="w-full text-start px-3 py-2.5 min-h-[44px] rounded-xl hover:bg-[var(--ef-elevated)] flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[var(--ef-ink)] truncate">{item.title}</div>
                    {item.subtitle && (
                      <div className="text-[11px] text-[var(--ef-ink-secondary)] truncate">{item.subtitle}</div>
                    )}
                  </div>
                  <span className="text-[10px] text-[var(--ef-ink-muted)] shrink-0">{item.group}</span>
                </button>
              ))
            )}
          </div>
        </div>
        <div className="px-4 py-2 border-t border-[var(--ef-border)] text-[10px] text-[var(--ef-ink-muted)] flex items-center justify-between">
          <span>{tx('ui.cmdQuickNav')}</span>
          <span className="font-mono" dir="ltr">{tx('ui.cmdEscHint')}</span>
        </div>
      </div>
    </div>
  );
};
