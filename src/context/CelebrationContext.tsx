import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  DEFAULT_CELEBRATION_PREFS,
  generateSafeId,
  getCelebrationCopy,
  getCurrentStoredLanguage,
  getDefaultCelebrationLevel,
  shouldTriggerCelebration,
  translate,
  type CelebrationEvent,
  type CelebrationLevel,
  type CelebrationOrigin,
  type CelebrationPreferences,
  type CelebrationTriggerType,
} from '../core';
import { ConfettiBurst } from '../components/ConfettiBurst';
import { triggerHaptic } from '../services/nativeBridge';
import { registerCelebrationListener, useApp } from './AppContext';

export interface TriggerCelebrationOptions {
  trigger: CelebrationTriggerType;
  level?: CelebrationLevel;
  title?: string;
  subtitle?: string;
  origin?: CelebrationOrigin;
  element?: HTMLElement | null;
  streakDays?: number;
  dedupeKey?: string;
}

interface CelebrationContextValue {
  prefs: CelebrationPreferences;
  triggerCelebration: (opts: TriggerCelebrationOptions) => void;
  previewCelebration: (level?: CelebrationLevel) => void;
}

const CelebrationContext = createContext<CelebrationContextValue | null>(null);

function playSubtleChime(level: CelebrationLevel) {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes =
      level === 'major'
        ? [523.25, 659.25, 783.99, 1046.5]
        : level === 'standard'
          ? [523.25, 659.25, 783.99]
          : [587.33, 880];
    const now = ctx.currentTime;
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.055);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.055);
      gain.gain.exponentialRampToValueAtTime(level === 'micro' ? 0.035 : 0.05, now + idx * 0.055 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.055 + 0.24);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.055);
      osc.stop(now + idx * 0.055 + 0.26);
    });
    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 800);
  } catch {
    // Audio playback may be blocked prior to gesture or unsupported
  }
}

export function getElementCenterOrigin(el: HTMLElement | null | undefined): CelebrationOrigin | undefined {
  if (!el || typeof el.getBoundingClientRect !== 'function') return undefined;
  const rect = el.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) return undefined;
  return {
    x: rect.left + rect.width / 2,
    y: rect.top + rect.height / 2,
  };
}

export const CelebrationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { profile, loadingData } = useApp();
  const [activeEvent, setActiveEvent] = useState<CelebrationEvent | null>(null);
  const recentMapRef = useRef<Map<string, number>>(new Map());

  const prefs: CelebrationPreferences = profile?.celebrationPrefs ?? DEFAULT_CELEBRATION_PREFS;

  const dispatchEvent = useCallback(
    (event: CelebrationEvent, bypassEnabled = false) => {
      if (!bypassEnabled && !prefs.enabled) return;
      setActiveEvent(event);
      triggerHaptic(event.level === 'micro' ? 'light' : 'success');
      if (prefs.soundEnabled) {
        playSubtleChime(event.level);
      }
    },
    [prefs.enabled, prefs.soundEnabled]
  );

  const triggerCelebration = useCallback(
    (opts: TriggerCelebrationOptions) => {
      if (loadingData || !prefs.enabled) return;
      const now = Date.now();
      const sig = opts.dedupeKey ?? `${opts.trigger}_${opts.subtitle ?? ''}`;
      if (!shouldTriggerCelebration(sig, now, recentMapRef.current, 1400)) {
        return;
      }
      const lang = getCurrentStoredLanguage();
      const level = opts.level ?? getDefaultCelebrationLevel(opts.trigger);
      const copy = getCelebrationCopy(opts.trigger, {
        label: opts.subtitle,
        streakDays: opts.streakDays,
        lang,
      });
      const origin = opts.origin ?? getElementCenterOrigin(opts.element);

      dispatchEvent({
        id: generateSafeId('cel'),
        level,
        trigger: opts.trigger,
        title: opts.title ?? copy.title,
        subtitle: opts.subtitle ?? copy.subtitle,
        origin,
        createdAt: now,
      });
    },
    [dispatchEvent, loadingData, prefs.enabled]
  );

  useEffect(() => {
    registerCelebrationListener((payload) => {
      triggerCelebration(payload);
    });
    return () => registerCelebrationListener(null);
  }, [triggerCelebration]);

  const previewCelebration = useCallback(
    (level: CelebrationLevel = 'standard') => {
      const lang = getCurrentStoredLanguage();
      dispatchEvent(
        {
          id: generateSafeId('cel_prev'),
          level,
          trigger: level === 'major' ? 'streak_milestone' : level === 'standard' ? 'all_daily_habits' : 'habit_completed',
          title:
            level === 'major'
              ? translate(lang, 'celebratex.previewMajor')
              : level === 'standard'
                ? translate(lang, 'celebratex.previewStandard')
                : translate(lang, 'celebratex.previewMicro'),
          subtitle: translate(lang, 'celebratex.previewSub'),
          createdAt: Date.now(),
        },
        true
      );
    },
    [dispatchEvent]
  );

  const handleDone = useCallback((id: string) => {
    setActiveEvent((curr) => (curr?.id === id ? null : curr));
  }, []);

  return (
    <CelebrationContext.Provider value={{ prefs, triggerCelebration, previewCelebration }}>
      {children}
      <ConfettiBurst
        event={activeEvent}
        intensity={prefs.intensity}
        onDone={handleDone}
      />
    </CelebrationContext.Provider>
  );
};

export function useCelebration() {
  const ctx = useContext(CelebrationContext);
  if (!ctx) {
    return {
      prefs: DEFAULT_CELEBRATION_PREFS,
      triggerCelebration: () => {},
      previewCelebration: () => {},
    } as CelebrationContextValue;
  }
  return ctx;
}
