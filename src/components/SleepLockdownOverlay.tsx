import React, { useEffect, useMemo, useState } from 'react';
import { Lock, Moon, Sunrise, X } from 'lucide-react';
import { computeSleepSessionStats, formatHHMMFromMs } from '../core/trackers';
import { useApp } from '../context/AppContext';
import { useI18n } from '../context/I18nContext';
import { useWellness } from '../context/WellnessContext';
import { SlideToConfirm } from './ui/TactileControls';

export const SLEEP_LOCK_STORAGE_KEY = 'habimora_active_sleep_session';

export interface ActiveSleepLockState {
  startedAtMs: number;
  windDownCompleted: boolean;
  userId: string;
}

export function readActiveSleepLock(userId?: string): ActiveSleepLockState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(SLEEP_LOCK_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ActiveSleepLockState>;
    if (!parsed || typeof parsed.startedAtMs !== 'number' || !Number.isFinite(parsed.startedAtMs)) {
      return null;
    }
    if (userId && parsed.userId && parsed.userId !== userId) {
      return null;
    }
    return {
      startedAtMs: parsed.startedAtMs,
      windDownCompleted: Boolean(parsed.windDownCompleted),
      userId: parsed.userId || '',
    };
  } catch {
    return null;
  }
}

export function startSleepLock(userId: string, windDownCompleted = false): ActiveSleepLockState {
  const session: ActiveSleepLockState = {
    startedAtMs: Date.now(),
    windDownCompleted,
    userId,
  };
  try {
    window.localStorage.setItem(SLEEP_LOCK_STORAGE_KEY, JSON.stringify(session));
    window.dispatchEvent(new Event('habimora-sleep-lock-change'));
  } catch {
    // ignore storage quota
  }
  return session;
}

export function clearSleepLock(): void {
  try {
    window.localStorage.removeItem(SLEEP_LOCK_STORAGE_KEY);
    window.dispatchEvent(new Event('habimora-sleep-lock-change'));
  } catch {
    // ignore
  }
}

/**
 * Full-screen OLED dark Sleep Lockdown overlay.
 * Persists across phone locks, tab closes, and reloads until the user slides "Woken Up".
 */
export const SleepLockdownOverlay: React.FC = () => {
  const { user, showToast, todayKey } = useApp();
  const { tx } = useI18n();
  const { saveSleepEntry } = useWellness();

  const [session, setSession] = useState<ActiveSleepLockState | null>(() =>
    readActiveSleepLock(user?.uid)
  );
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [confirmCancel, setConfirmCancel] = useState(false);

  useEffect(() => {
    const sync = () => setSession(readActiveSleepLock(user?.uid));
    sync();
    window.addEventListener('habimora-sleep-lock-change', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('habimora-sleep-lock-change', sync);
      window.removeEventListener('storage', sync);
    };
  }, [user?.uid]);

  useEffect(() => {
    if (!session) return;
    const interval = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, [session]);

  const stats = useMemo(() => {
    if (!session) return null;
    return computeSleepSessionStats(session.startedAtMs, nowMs);
  }, [session, nowMs]);

  if (!session || !stats) return null;

  const handleWakeUp = async () => {
    const endMs = Date.now();
    const finalStats = computeSleepSessionStats(session.startedAtMs, endMs);
    clearSleepLock();
    setSession(null);
    await saveSleepEntry({
      entryDate: todayKey,
      bedtime: finalStats.bedtime,
      wakeTime: finalStats.wakeTime,
      windDownCompleted: session.windDownCompleted,
      source: 'device',
      note: `Sleep timer: ${finalStats.formattedHoursMinutes} (${finalStats.durationHoursDecimal} hrs)`,
    });
    showToast(tx('sleepUI.savedToast', { dur: finalStats.formattedHoursMinutes }));
  };

  const handleCancel = () => {
    clearSleepLock();
    setSession(null);
    setConfirmCancel(false);
    showToast(tx('sleepUI.endedToast'));
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={tx('sleepUI.activeBadge')}
      className="fixed inset-0 z-[100] bg-[#060607] text-[#F1EFE6] flex flex-col items-center justify-between px-6 py-10 pt-safe pb-safe select-none"
    >
      {/* Top status bar */}
      <div className="w-full max-w-sm flex items-center justify-between text-xs text-white/55">
        <span className="inline-flex items-center gap-1.5">
          <Lock className="w-3.5 h-3.5 text-[#D9B675]" />
          {tx('sleepUI.activeBadge')}
        </span>
        <span className="tabular-nums">{tx('sleepUI.started')} {formatHHMMFromMs(session.startedAtMs)}</span>
      </div>

      {/* Center serene OLED clock & elapsed duration */}
      <div className="flex flex-col items-center text-center space-y-6 my-auto">
        <div className="relative flex items-center justify-center">
          <div className="absolute w-52 h-52 rounded-full bg-[#D9B675]/8 blur-3xl animate-pulse" />
          <div className="w-20 h-20 rounded-full border border-white/15 bg-white/5 flex items-center justify-center">
            <Moon className="w-9 h-9 text-[#D9B675]" />
          </div>
        </div>

        <div className="space-y-1">
          <div className="text-[11px] uppercase tracking-[0.22em] text-white/45">{tx('sleepUI.currentTime')}</div>
          <div className="font-editorial text-[56px] sm:text-[64px] leading-none font-semibold tracking-tight tabular-nums text-white/95">
            {formatHHMMFromMs(nowMs)}
          </div>
        </div>

        <div className="rounded-[22px] border border-white/10 bg-white/[0.04] px-6 py-3.5 space-y-1">
          <div className="text-[11px] text-white/45 uppercase tracking-wider">{tx('sleepUI.timeAsleep')}</div>
          <div className="font-mono text-2xl font-semibold text-[#7EC496] tabular-nums">
            {stats.formattedElapsed}
          </div>
        </div>

        <p className="max-w-[260px] text-xs text-white/45 leading-relaxed">
          {tx('sleepUI.helper')}
        </p>
      </div>

      {/* Bottom Wake Up control */}
      <div className="w-full max-w-sm space-y-4">
        <div className="flex items-center justify-center gap-1.5 text-[11px] text-white/55">
          <Sunrise className="w-3.5 h-3.5 text-[#D9B675]" />
          {tx('sleepUI.slideLabel')}
        </div>
        <SlideToConfirm
          label={tx('sleepUI.slideLabel')}
          onConfirm={() => void handleWakeUp()}
          darkSurface
        />

        {!confirmCancel ? (
          <button
            type="button"
            onClick={() => setConfirmCancel(true)}
            className="w-full py-2 text-[11px] text-white/35 hover:text-white/65 transition-colors"
          >
            {tx('sleepUI.cancelSession')}
          </button>
        ) : (
          <div className="flex items-center justify-center gap-3 text-xs">
            <button
              type="button"
              onClick={handleCancel}
              className="px-3.5 py-2 rounded-full bg-[#C93B32]/25 text-[#E07A6B] font-medium inline-flex items-center gap-1"
            >
              <X className="w-3.5 h-3.5" /> {tx('sleepUI.cancelSession')}
            </button>
            <button
              type="button"
              onClick={() => setConfirmCancel(false)}
              className="px-3.5 py-2 rounded-full border border-white/15 text-white/65"
            >
              {tx('sleepUI.keepSleeping')}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
