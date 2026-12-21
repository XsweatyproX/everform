import React, { useEffect, useState } from 'react';
import { Cookie, ShieldCheck, X } from 'lucide-react';
import { hasConsentDecision, LEGAL_POLICY_VERSION, type CookieConsentState, type LegalDocId } from '../core';
import { readCookieConsent, subscribeCookieConsent, writeCookieConsent } from '../services/consent';

interface CookiePreferencesModalProps {
  open: boolean;
  onClose: () => void;
  onOpenLegalDoc?: (doc: LegalDocId) => void;
}

export const CookiePreferencesModal: React.FC<CookiePreferencesModalProps> = ({
  open,
  onClose,
  onOpenLegalDoc,
}) => {
  const [consent, setConsent] = useState<CookieConsentState>(() => readCookieConsent());
  const [preferences, setPreferences] = useState(consent.preferences);
  const [analytics, setAnalytics] = useState(consent.analytics);

  useEffect(() => {
    if (open) {
      const current = readCookieConsent();
      setConsent(current);
      setPreferences(current.preferences);
      setAnalytics(current.analytics);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleSave = () => {
    writeCookieConsent({ preferences, analytics });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cookie-prefs-title"
    >
      <div className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-t-[28px] sm:rounded-[28px] border border-[var(--ef-border)] bg-[var(--ef-canvas)] p-5 pb-safe space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="cookie-prefs-title" className="font-editorial text-[22px] font-semibold">
              Cookie & storage preferences
            </h2>
            <p className="text-[12px] text-[var(--ef-ink-secondary)] mt-0.5">
              Policy version {LEGAL_POLICY_VERSION}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close cookie preferences"
            className="tap-press w-9 h-9 rounded-full border border-[var(--ef-border)] flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-[12px] text-[var(--ef-ink-secondary)] leading-relaxed">
          Essential session tokens and offline sync caches remain active so your account and saved habits work safely. Optional analytics stays disabled unless you explicitly enable it.
        </p>

        <div className="space-y-2.5">
          {/* Essential */}
          <div className="rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)] p-3.5 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] font-semibold">Essential cookies & offline storage</span>
              <span className="text-[11px] font-medium text-[var(--ef-coral)]">Always active</span>
            </div>
            <p className="text-[12px] text-[var(--ef-ink-secondary)]">
              Authentication session tokens (Firebase, Google/Apple Sign-In), IndexedDB offline persistence, and local sync queues.
            </p>
          </div>

          {/* Preferences */}
          <div className="rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)] p-3.5 flex items-start justify-between gap-3">
            <div className="space-y-1">
              <span className="text-[13px] font-semibold block">Preference storage</span>
              <p className="text-[12px] text-[var(--ef-ink-secondary)]">
                Remembers theme, active navigation tabs, non-sensitive drafts, and filters on this device.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={preferences}
              aria-label="Toggle preference storage"
              onClick={() => setPreferences((v) => !v)}
              className={`w-11 h-6 rounded-full transition-colors p-0.5 shrink-0 ${
                preferences ? 'bg-[var(--ef-coral)]' : 'bg-[var(--ef-border)]'
              }`}
            >
              <span
                className={`block w-5 h-5 rounded-full bg-[var(--ef-surface)] transition-transform ${
                  preferences ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {/* Analytics */}
          <div className="rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)] p-3.5 flex items-start justify-between gap-3">
            <div className="space-y-1">
              <span className="text-[13px] font-semibold block">Privacy-safe product analytics</span>
              <p className="text-[12px] text-[var(--ef-ink-secondary)]">
                Optional pseudonymous usage counts and error telemetry to improve onboarding and feature discovery. Never collects journals or health data.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={analytics}
              aria-label="Toggle product analytics"
              onClick={() => setAnalytics((v) => !v)}
              className={`w-11 h-6 rounded-full transition-colors p-0.5 shrink-0 ${
                analytics ? 'bg-[var(--ef-coral)]' : 'bg-[var(--ef-border)]'
              }`}
            >
              <span
                className={`block w-5 h-5 rounded-full bg-[var(--ef-surface)] transition-transform ${
                  analytics ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => {
              writeCookieConsent({ preferences: true, analytics: false });
              onClose();
            }}
            className="tap-press flex-1 min-h-[42px] rounded-full border border-[var(--ef-border)] text-[12px] font-medium"
          >
            Reject optional
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="tap-press flex-1 min-h-[42px] rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-[12px] font-semibold"
          >
            Save choices
          </button>
        </div>

        {onOpenLegalDoc && (
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenLegalDoc('cookies');
            }}
            className="w-full text-center text-[11px] text-[var(--ef-ink-secondary)] underline min-h-[36px]"
          >
            Read full Cookie & Browser Storage Policy
          </button>
        )}
      </div>
    </div>
  );
};

interface CookieConsentBannerProps {
  onOpenLegalDoc: (doc: LegalDocId) => void;
  onOpenPreferences: () => void;
}

export const CookieConsentBanner: React.FC<CookieConsentBannerProps> = ({
  onOpenLegalDoc,
  onOpenPreferences,
}) => {
  const [consent, setConsent] = useState<CookieConsentState>(() => readCookieConsent());

  useEffect(() => {
    return subscribeCookieConsent(setConsent);
  }, []);

  if (hasConsentDecision(consent)) return null;

  return (
    <aside
      aria-label="Cookie and privacy consent"
      className="fixed bottom-3 left-3 right-3 z-40 pointer-events-none flex justify-center pb-safe"
    >
      <div className="pointer-events-auto w-full max-w-md rounded-[22px] border border-[var(--ef-border)] bg-[var(--ef-surface)]/98 backdrop-blur-md p-3.5 shadow-[0_12px_32px_rgba(0,0,0,0.28)] space-y-2.5">
        <div className="flex items-start gap-2.5">
          <Cookie className="w-4 h-4 text-[var(--ef-coral)] shrink-0 mt-0.5" aria-hidden="true" />
          <p className="text-[12px] text-[var(--ef-ink-secondary)] leading-relaxed">
            Everform uses essential auth and offline storage. Optional analytics runs only with your consent.{' '}
            <button
              type="button"
              onClick={() => onOpenLegalDoc('cookies')}
              className="underline text-[var(--ef-ink)] font-medium"
            >
              Cookie Policy
            </button>
            .
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => writeCookieConsent({ preferences: true, analytics: false })}
            className="tap-press flex-1 min-h-[36px] px-2.5 rounded-full border border-[var(--ef-border)] text-[11px] font-medium text-[var(--ef-ink)] whitespace-nowrap"
          >
            Reject optional
          </button>
          <button
            type="button"
            onClick={onOpenPreferences}
            className="tap-press min-h-[36px] px-3 rounded-full border border-[var(--ef-border)] text-[11px] font-medium text-[var(--ef-ink-secondary)] whitespace-nowrap"
          >
            Customise
          </button>
          <button
            type="button"
            onClick={() => writeCookieConsent({ preferences: true, analytics: true })}
            className="tap-press flex-1 min-h-[36px] px-2.5 rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-[11px] font-semibold inline-flex items-center justify-center gap-1 whitespace-nowrap"
          >
            <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
            Accept all
          </button>
        </div>
      </div>
    </aside>
  );
};
