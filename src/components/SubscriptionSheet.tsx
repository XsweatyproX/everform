import React, { useEffect, useState } from 'react';
import { Check, Info, RefreshCw, X } from 'lucide-react';
import { SUBSCRIPTION_PLANS, type SubscriptionPlanId } from '../core';
import { useFeatures } from '../context/FeaturesContext';
import { auth } from '../services/firebase';
import { ConfirmDialog } from './ConfirmDialog';

interface SubscriptionSheetProps {
  open: boolean;
  onClose: () => void;
}

export const SubscriptionSheet: React.FC<SubscriptionSheetProps> = ({ open, onClose }) => {
  const { subscription, changeSubscriptionPlan, cancelSubscription, restoreSubscription, isPending } = useFeatures();
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [billingModeLabel, setBillingModeLabel] = useState<string>('web sandbox preview');

  useEffect(() => {
    if (!open || !auth.currentUser || !navigator.onLine) return;
    let cancelled = false;
    void (async () => {
      try {
        const token = await auth.currentUser?.getIdToken();
        if (!token) return;
        const res = await fetch('/api/subscriptions/entitlement', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as { mode?: string };
        if (!cancelled && data.mode) {
          setBillingModeLabel(data.mode === 'sandbox_preview' ? 'web sandbox preview' : data.mode);
        }
      } catch {
        // Keep honest sandbox indicator if offline
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open]);

  if (!open || !subscription) return null;

  const activePlan = SUBSCRIPTION_PLANS.find((p) => p.id === subscription.planId) ?? SUBSCRIPTION_PLANS[0];
  const isBusy = isPending('sub_change') || isPending('sub_cancel') || isPending('sub_restore');
  const renewFormatted = subscription.renewsAt
    ? new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).format(
        new Date(subscription.renewsAt)
      )
    : 'No renewal date';

  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full max-w-md max-h-[92vh] overflow-y-auto rounded-t-[28px] sm:rounded-[28px] border border-[var(--ef-border)] bg-[var(--ef-canvas)] p-5 pb-safe space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-editorial text-[24px] font-semibold">Subscription</h2>
            <p className="text-[12px] text-[var(--ef-ink-secondary)]">Manage your Everform plan</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close subscription"
            className="tap-press w-9 h-9 rounded-full border border-[var(--ef-border)] flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Honest Sandbox / Billing Provider Notice */}
        <div className="rounded-2xl border border-[var(--ef-coral)]/40 bg-[var(--ef-surface)] p-3.5 flex gap-2.5 text-[12px] text-[var(--ef-ink-secondary)]">
          <Info className="w-4 h-4 text-[var(--ef-coral)] shrink-0 mt-0.5" />
          <p>
            Active mode: <span className="text-[var(--ef-ink)] font-medium">{billingModeLabel}</span> — no real card is
            charged here. Production billing connects to Stripe (web) and Apple App Store / Google Play (native) with
            server-side receipt verification.
          </p>
        </div>

        {/* Current Plan Summary */}
        <div className="rounded-[22px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] uppercase tracking-wider text-[var(--ef-ink-muted)]">Current plan</span>
            <span className="text-[11px] uppercase tracking-wider text-[var(--ef-coral)] font-semibold">
              {subscription.cancelAtPeriodEnd ? 'Canceling' : subscription.status}
            </span>
          </div>
          <h3 className="font-editorial text-[22px] font-semibold">{activePlan.name}</h3>
          <div className="flex items-baseline justify-between text-[13px] text-[var(--ef-ink-secondary)]">
            <span className="tabular-nums">
              {activePlan.priceAmount === 0
                ? '$0.00'
                : `$${activePlan.priceAmount.toFixed(2)} ${activePlan.intervalLabel}`}
            </span>
            <span className="tabular-nums">
              {subscription.cancelAtPeriodEnd ? `Ends ${renewFormatted}` : renewFormatted}
            </span>
          </div>
        </div>

        {/* Plan Options */}
        <div className="space-y-3">
          {SUBSCRIPTION_PLANS.map((plan) => {
            const isCurrent = plan.id === subscription.planId && !subscription.cancelAtPeriodEnd;
            return (
              <div
                key={plan.id}
                className={`rounded-[22px] border p-4 space-y-3 ${
                  isCurrent
                    ? 'border-[var(--ef-coral)] bg-[var(--ef-surface)]'
                    : 'border-[var(--ef-border)] bg-[var(--ef-surface)]/70'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h4 className="font-editorial text-[19px] font-semibold">{plan.name}</h4>
                    <p className="text-[12px] text-[var(--ef-ink-secondary)]">{plan.description}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-editorial text-[20px] tabular-nums">
                      {plan.priceAmount === 0 ? 'Free' : `$${plan.priceAmount.toFixed(2)}`}
                    </p>
                    <p className="text-[10px] text-[var(--ef-ink-muted)]">{plan.intervalLabel}</p>
                  </div>
                </div>
                <ul className="space-y-1.5">
                  {plan.features.map((f) => (
                    <li key={f} className="text-[12px] text-[var(--ef-ink-secondary)] flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-[var(--ef-coral)] shrink-0 mt-0.5" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  disabled={isBusy || isCurrent}
                  onClick={() => void changeSubscriptionPlan(plan.id as SubscriptionPlanId)}
                  className={`tap-press w-full min-h-[44px] rounded-full text-[13px] font-semibold disabled:opacity-50 ${
                    isCurrent
                      ? 'border border-[var(--ef-border)] text-[var(--ef-ink-muted)]'
                      : 'bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)]'
                  }`}
                >
                  {isPending('sub_change')
                    ? 'Updating…'
                    : isCurrent
                    ? 'Current plan'
                    : plan.priceAmount > activePlan.priceAmount
                    ? `Upgrade to ${plan.name}`
                    : `Switch to ${plan.name}`}
                </button>
              </div>
            );
          })}
        </div>

        {/* Straightforward Cancellation & Restore Purchases */}
        <div className="flex flex-col gap-2 pt-2 border-t border-[var(--ef-border)]/60">
          <button
            type="button"
            disabled={isBusy}
            onClick={() => void restoreSubscription()}
            className="tap-press w-full min-h-[44px] rounded-full border border-[var(--ef-border)] text-[13px] flex items-center justify-center gap-2 disabled:opacity-50"
          >
            <RefreshCw className="w-4 h-4" />
            {isPending('sub_restore') ? 'Checking…' : 'Restore purchases'}
          </button>

          {subscription.planId !== 'free' && !subscription.cancelAtPeriodEnd && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => setConfirmCancel(true)}
              className="tap-press w-full min-h-[44px] rounded-full text-[13px] text-[#B53D30] dark:text-[#EB8C80] hover:bg-[#A64236]/10 disabled:opacity-50"
            >
              Cancel subscription
            </button>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={confirmCancel}
        title="Cancel Everform Pro?"
        description="Your subscription will stop renewing automatically. You will keep access until the end of the current period."
        confirmLabel="Cancel subscription"
        destructive
        onCancel={() => setConfirmCancel(false)}
        onConfirm={() => {
          setConfirmCancel(false);
          void cancelSubscription();
        }}
      />
    </div>
  );
};
