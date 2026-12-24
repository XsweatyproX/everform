import React, { useEffect, useState } from 'react';
import { Cookie, ShieldCheck, X } from 'lucide-react';
import { hasConsentDecision, LEGAL_POLICY_VERSION, type CookieConsentState, type LegalDocId } from '../core';
import { useI18n } from '../context/I18nContext';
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
  const { t, tx } = useI18n();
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
              {t('cookies.title')}
            </h2>
            <p className="text-[12px] text-[var(--ef-ink-secondary)] mt-0.5">
              {t('cookies.policyVersion')} {LEGAL_POLICY_VERSION}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('action.close')}
            className="tap-press w-9 h-9 rounded-full border border-[var(--ef-border)] flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-[12px] text-[var(--ef-ink-secondary)] leading-relaxed">
          {t('cookies.intro')}
        </p>

        <div className="space-y-2.5">
          {/* Essential */}
          <div className="rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)] p-3.5 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] font-semibold">{t('cookies.essentialTitle')}</span>
              <span className="text-[11px] font-medium text-[var(--ef-coral)]">{t('cookies.alwaysActive')}</span>
            </div>
            <p className="text-[12px] text-[var(--ef-ink-secondary)]">
              {t('cookies.essentialDesc')}
            </p>
          </div>

          {/* Preferences */}
          <div className="rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)] p-3.5 flex items-start justify-between gap-3">
            <div className="space-y-1">
              <span className="text-[13px] font-semibold block">{tx('cookiesx.prefTitle')}</span>
              <p className="text-[12px] text-[var(--ef-ink-secondary)]">
                {tx('cookiesx.prefDesc')}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={preferences}
              aria-label={tx('cookiesx.togglePrefAria')}
              onClick={() => setPreferences((v) => !v)}
              className={`w-11 h-6 rounded-full transition-colors p-0.5 shrink-0 ${
                preferences ? 'bg-[var(--ef-coral)]' : 'bg-[var(--ef-border)]'
              }`}
            >
              <span
                className={`block w-5 h-5 rounded-full bg-[var(--ef-surface)] transition-transform ${
                  preferences ? 'translate-x-5 rtl:-translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {/* Analytics */}
          <div className="rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)] p-3.5 flex items-start justify-between gap-3">
            <div className="space-y-1">
              <span className="text-[13px] font-semibold block">{t('cookies.analyticsTitle')}</span>
              <p className="text-[12px] text-[var(--ef-ink-secondary)]">
                {tx('cookiesx.analyticsDesc')}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={analytics}
              aria-label={tx('cookiesx.toggleAnalyticsAria')}
              onClick={() => setAnalytics((v) => !v)}
              className={`w-11 h-6 rounded-full transition-colors p-0.5 shrink-0 ${
                analytics ? 'bg-[var(--ef-coral)]' : 'bg-[var(--ef-border)]'
              }`}
            >
              <span
                className={`block w-5 h-5 rounded-full bg-[var(--ef-surface)] transition-transform ${
                  analytics ? 'translate-x-5 rtl:-translate-x-5' : 'translate-x-0'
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
            className="tap-press flex-1 min-h-[42px] px-3 rounded-full border border-[var(--ef-border)] text-[12px] font-medium"
          >
            {tx('cookiesx.rejectOptional')}
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="tap-press flex-1 min-h-[42px] px-3 rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-[12px] font-semibold"
          >
            {tx('cookiesx.saveChoices')}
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
            {tx('cookiesx.readFullPolicy')}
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
  const { t, tx } = useI18n();
  const [consent, setConsent] = useState<CookieConsentState>(() => readCookieConsent());

  useEffect(() => {
    return subscribeCookieConsent(setConsent);
  }, []);

  if (hasConsentDecision(consent)) return null;

  return (
    <aside
      aria-label={tx('cookiesx.bannerAria')}
      className="fixed bottom-3 left-3 right-3 z-40 pointer-events-none flex justify-center pb-safe"
    >
      <div className="pointer-events-auto w-full max-w-md rounded-[22px] border border-[var(--ef-border)] bg-[var(--ef-surface)]/98 backdrop-blur-md p-3.5 shadow-[0_12px_32px_rgba(0,0,0,0.28)] space-y-2.5">
        <div className="flex items-start gap-2.5">
          <Cookie className="w-4 h-4 text-[var(--ef-coral)] shrink-0 mt-0.5" aria-hidden="true" />
          <p className="text-[12px] text-[var(--ef-ink-secondary)] leading-relaxed">
            {tx('cookiesx.bannerBody')}{' '}
            <button
              type="button"
              onClick={() => onOpenLegalDoc('cookies')}
              className="underline text-[var(--ef-ink)] font-medium"
            >
              {t('legal.cookies')}
            </button>
            .
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => writeCookieConsent({ preferences: true, analytics: false })}
            className="tap-press flex-1 min-h-[36px] px-2.5 rounded-full border border-[var(--ef-border)] text-[11px] font-medium text-[var(--ef-ink)]"
          >
            {tx('cookiesx.rejectOptional')}
          </button>
          <button
            type="button"
            onClick={onOpenPreferences}
            className="tap-press min-h-[36px] px-3 rounded-full border border-[var(--ef-border)] text-[11px] font-medium text-[var(--ef-ink-secondary)]"
          >
            {tx('cookiesx.customise')}
          </button>
          <button
            type="button"
            onClick={() => writeCookieConsent({ preferences: true, analytics: true })}
            className="tap-press flex-1 min-h-[36px] px-2.5 rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-[11px] font-semibold inline-flex items-center justify-center gap-1"
          >
            <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
            {tx('cookiesx.acceptAll')}
          </button>
        </div>
      </div>
    </aside>
  );
};
