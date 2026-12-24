import React, { useEffect, useState } from 'react';
import { Check, ShieldCheck, Sparkles, X } from 'lucide-react';
import { SUBSCRIPTION_PLANS } from '../core';
import { useI18n } from '../context/I18nContext';
import { serverGetJson } from '../services/serverDataClient';

interface SubscriptionSheetProps {
  open: boolean;
  onClose: () => void;
}

interface EntitlementSnapshot {
  accessTier?: string;
  allFeaturesFree?: boolean;
  mode?: string;
  verifiedByServer?: boolean;
}

export const SubscriptionSheet: React.FC<SubscriptionSheetProps> = ({ open, onClose }) => {
  const { t } = useI18n();
  const [verifiedLabel, setVerifiedLabel] = useState<string>(() => t('membership.verifiedLabel'));

  useEffect(() => {
    setVerifiedLabel(t('membership.verifiedLabel'));
  }, [t]);

  useEffect(() => {
    if (!open || !navigator.onLine) return;
    let cancelled = false;
    void (async () => {
      try {
        const data = await serverGetJson<EntitlementSnapshot>(
          '/api/subscriptions/entitlement',
          'Unable to verify membership status.'
        );
        if (!cancelled && (data.allFeaturesFree || data.accessTier === 'full_access')) {
          setVerifiedLabel(t('membership.verifiedLabel'));
        }
      } catch {
        // Keep clear free-access copy if offline or session check is skipped
      }
    })();
    return () => {
      cancelled = true;
    };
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

  const freePlan = SUBSCRIPTION_PLANS[0];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Habimora Membership"
    >
      <div className="w-full max-w-md max-h-[92vh] overflow-y-auto rounded-t-[28px] sm:rounded-[28px] border border-[var(--ef-border)] bg-[var(--ef-canvas)] p-5 pb-safe space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <p className="text-[11px] uppercase tracking-wider text-[var(--ef-sage)] font-semibold">
              {t('membership.label')}
            </p>
            <h2 className="font-editorial text-[24px] leading-tight font-semibold">
              {t('membership.freeTitle')}
            </h2>
            <p className="text-[12px] text-[var(--ef-ink-secondary)]">
              {t('membership.freeDesc')}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('action.close')}
            className="tap-press w-10 h-10 rounded-full border border-[var(--ef-border)] flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Free Access Status Card */}
        <div className="rounded-[22px] hm-squircle border border-[var(--ef-sage)]/55 bg-[var(--ef-surface)] p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-[var(--ef-sage)] font-semibold">
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              {t('membership.activeBadge')}
            </span>
            <span className="font-editorial text-[20px] font-semibold tabular-nums text-[var(--ef-ink)]">
              $0.00
            </span>
          </div>
          <h3 className="font-editorial text-[22px] font-semibold text-[var(--ef-ink)]">
            {freePlan.name}
          </h3>
          <p className="text-[12px] text-[var(--ef-ink-secondary)]">{verifiedLabel}</p>
        </div>

        {/* Clear No-Charge Promises */}
        <div className="rounded-[22px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-4 space-y-2.5">
          <div className="flex items-center gap-2 text-[12px] font-semibold text-[var(--ef-ink)]">
            <ShieldCheck className="w-4 h-4 text-[var(--ef-coral)] shrink-0" aria-hidden="true" />
            Simple, transparent access
          </div>
          <ul className="space-y-1.5 text-[12.5px] text-[var(--ef-ink-secondary)]">
            <li className="flex items-start gap-2">
              <Check className="w-3.5 h-3.5 text-[var(--ef-sage)] shrink-0 mt-0.5" aria-hidden="true" />
              <span>All currently implemented features are free to use.</span>
            </li>
            <li className="flex items-start gap-2">
              <Check className="w-3.5 h-3.5 text-[var(--ef-sage)] shrink-0 mt-0.5" aria-hidden="true" />
              <span>No subscription payment is required.</span>
            </li>
            <li className="flex items-start gap-2">
              <Check className="w-3.5 h-3.5 text-[var(--ef-sage)] shrink-0 mt-0.5" aria-hidden="true" />
              <span>No automatic charges or renewal surprises.</span>
            </li>
            <li className="flex items-start gap-2">
              <Check className="w-3.5 h-3.5 text-[var(--ef-sage)] shrink-0 mt-0.5" aria-hidden="true" />
              <span>No payment method is required.</span>
            </li>
          </ul>
        </div>

        {/* Included Features */}
        <div className="rounded-[22px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-4 space-y-2.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ef-ink-muted)]">
            Included with your account
          </p>
          <ul className="space-y-2">
            {freePlan.features.map((feature) => (
              <li key={feature} className="text-[12.5px] text-[var(--ef-ink-secondary)] flex items-start gap-2">
                <Check className="w-3.5 h-3.5 text-[var(--ef-coral)] shrink-0 mt-0.5" aria-hidden="true" />
                <span>{feature}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className="text-[11.5px] text-[var(--ef-ink-muted)] leading-relaxed text-center px-2">
          Paid membership plans are currently disabled. If optional paid tiers are introduced in a future update, you will always be notified clearly in advance.
        </p>

        <button
          type="button"
          onClick={onClose}
          className="tap-press w-full min-h-[46px] rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-[14px] font-semibold"
        >
          Done
        </button>
      </div>
    </div>
  );
};
