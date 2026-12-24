import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  KeyRound,
  Lock,
  ShieldCheck,
  Smartphone,
  Wrench,
  X,
} from 'lucide-react';
import { useI18n } from '../context/I18nContext';

export type VerificationState =
  | 'verified'
  | 'awaiting_manual'
  | 'partial'
  | 'blocked';

interface LaunchReadinessModalProps {
  open: boolean;
  onClose: () => void;
}

export const LaunchReadinessModal: React.FC<LaunchReadinessModalProps> = ({ open, onClose }) => {
  const { tx, formatNumber } = useI18n();
  const [filter, setFilter] = useState<'all' | VerificationState>('all');

  const stateMeta = useMemo<
    Record<VerificationState, { label: string; colorClass: string; bgClass: string; icon: React.ReactNode }>
  >(
    () => ({
      verified: {
        label: tx('ready.verified'),
        colorClass: 'text-[#8EC79F]',
        bgClass: 'border-[#8EC79F]/35 bg-[#8EC79F]/10',
        icon: <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />,
      },
      awaiting_manual: {
        label: tx('ready.manualQa'),
        colorClass: 'text-[var(--ef-coral)]',
        bgClass: 'border-[var(--ef-coral)]/40 bg-[var(--ef-coral)]/10',
        icon: <Clock className="w-3.5 h-3.5 shrink-0" />,
      },
      partial: {
        label: tx('ready.partial'),
        colorClass: 'text-[#D9B675]',
        bgClass: 'border-[#D9B675]/35 bg-[#D9B675]/10',
        icon: <Wrench className="w-3.5 h-3.5 shrink-0" />,
      },
      blocked: {
        label: tx('ready.blocker'),
        colorClass: 'text-[#E07A6B]',
        bgClass: 'border-[#E07A6B]/40 bg-[#E07A6B]/10',
        icon: <AlertTriangle className="w-3.5 h-3.5 shrink-0" />,
      },
    }),
    [tx]
  );

  const readinessItems = useMemo(
    () =>
      [
        { id: 'habits', state: 'verified' as const },
        { id: 'ai_coach', state: 'verified' as const },
        { id: 'spaces_journal', state: 'verified' as const },
        { id: 'connections', state: 'partial' as const },
        { id: 'routines_goals_focus', state: 'verified' as const },
        { id: 'workouts_and_celebrations', state: 'verified' as const },
        { id: 'reminders', state: 'partial' as const },
        { id: 'subscriptions', state: 'verified' as const },
        { id: 'multi_instance_ops', state: 'blocked' as const },
      ].map((entry) => ({
        ...entry,
        name: tx(`ready.item.${entry.id}.name` as Parameters<typeof tx>[0]),
        summary: tx(`ready.item.${entry.id}.summary` as Parameters<typeof tx>[0]),
        details: tx(`ready.item.${entry.id}.details` as Parameters<typeof tx>[0]),
      })),
    [tx]
  );

  const launchBlockers = useMemo(
    () => [
      {
        icon: <KeyRound className="w-4 h-4 text-[#E07A6B] shrink-0 mt-0.5" />,
        title: tx('ready.blocker1.title'),
        detail: tx('ready.blocker1.detail'),
      },
      {
        icon: <Smartphone className="w-4 h-4 text-[#D9B675] shrink-0 mt-0.5" />,
        title: tx('ready.blocker2.title'),
        detail: tx('ready.blocker2.detail'),
      },
      {
        icon: <Lock className="w-4 h-4 text-[var(--ef-coral)] shrink-0 mt-0.5" />,
        title: tx('ready.blocker3.title'),
        detail: tx('ready.blocker3.detail'),
      },
      {
        icon: <ShieldCheck className="w-4 h-4 text-[#8EC79F] shrink-0 mt-0.5" />,
        title: tx('ready.blocker4.title'),
        detail: tx('ready.blocker4.detail'),
      },
    ],
    [tx]
  );

  const counts = useMemo(() => {
    const out: Record<VerificationState, number> = {
      verified: 0,
      awaiting_manual: 0,
      partial: 0,
      blocked: 0,
    };
    for (const item of readinessItems) out[item.state] += 1;
    return out;
  }, [readinessItems]);

  const visible = useMemo(
    () => (filter === 'all' ? readinessItems : readinessItems.filter((i) => i.state === filter)),
    [filter, readinessItems]
  );

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="launch-readiness-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-t-[28px] sm:rounded-[28px] border border-[var(--ef-border)] bg-[var(--ef-canvas)] text-[var(--ef-ink)] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Sticky modal header */}
        <div className="sticky top-0 z-10 bg-[var(--ef-canvas)]/95 backdrop-blur-md px-5 pt-5 pb-3 border-b border-[var(--ef-border)]/70 flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] uppercase tracking-wider text-[var(--ef-coral)] font-semibold">
              {tx('ready.reportEyebrow')}
            </p>
            <h2 id="launch-readiness-title" className="font-editorial text-[24px] font-semibold leading-tight mt-0.5">
              {tx('ready.titleHeading')}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={tx('ready.closeAria')}
            className="tap-press w-10 h-10 rounded-full border border-[var(--ef-border)] bg-[var(--ef-surface)] flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 pb-safe space-y-5">
          {/* Closed Beta Recommendation Banner */}
          <div className="rounded-[22px] border border-[var(--ef-coral)]/45 bg-[var(--ef-surface)] p-4 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] uppercase tracking-wider text-[var(--ef-ink-muted)]">
                {tx('ready.betaRecLabel')}
              </span>
              <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full border border-[#D9B675]/40 bg-[#D9B675]/10 text-[#D9B675]">
                {tx('ready.condGo')}
              </span>
            </div>
            <p className="text-[13px] text-[var(--ef-ink-secondary)] leading-relaxed">
              {tx('ready.betaRecBody')}
            </p>
          </div>

          {/* Filter strip */}
          <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={`tap-press min-h-[36px] px-3 rounded-full text-[12px] border whitespace-nowrap ${
                filter === 'all'
                  ? 'bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] border-transparent font-medium'
                  : 'border-[var(--ef-border)] text-[var(--ef-ink-secondary)]'
              }`}
            >
              {tx('ready.filterAll', { count: formatNumber(readinessItems.length) })}
            </button>
            {(['verified', 'partial', 'blocked'] as VerificationState[]).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setFilter(st)}
                className={`tap-press min-h-[36px] px-3 rounded-full text-[12px] border whitespace-nowrap ${
                  filter === st
                    ? 'bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] border-transparent font-medium'
                    : 'border-[var(--ef-border)] text-[var(--ef-ink-secondary)]'
                }`}
              >
                {stateMeta[st].label} ({formatNumber(counts[st])})
              </button>
            ))}
          </div>

          {/* Feature verification cards */}
          <section className="space-y-2.5">
            {visible.map((item) => {
              const meta = stateMeta[item.state];
              return (
                <div
                  key={item.id}
                  className="rounded-[20px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-4 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-editorial text-[18px] font-semibold leading-tight">{item.name}</h3>
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[11px] font-medium shrink-0 ${meta.bgClass} ${meta.colorClass}`}
                    >
                      {meta.icon}
                      {meta.label}
                    </span>
                  </div>
                  <p className="text-[13px] text-[var(--ef-ink)] leading-snug">{item.summary}</p>
                  <p className="text-[12px] text-[var(--ef-ink-secondary)] leading-relaxed">{item.details}</p>
                </div>
              );
            })}
          </section>

          {/* Remaining Launch Blockers */}
          <section className="space-y-2.5 pt-2 border-t border-[var(--ef-border)]/70">
            <h3 className="font-editorial text-[19px] font-semibold">{tx('ready.blockersTitle')}</h3>
            <div className="space-y-2.5">
              {launchBlockers.map((b) => (
                <div
                  key={b.title}
                  className="rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-bg)] p-3.5 flex gap-3 items-start"
                >
                  {b.icon}
                  <div className="space-y-0.5 min-w-0">
                    <p className="text-[13px] font-semibold">{b.title}</p>
                    <p className="text-[12px] text-[var(--ef-ink-secondary)] leading-relaxed">{b.detail}</p>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)] p-4 space-y-1.5 text-[12px] text-[var(--ef-ink-secondary)]">
            <p className="text-[11px] uppercase tracking-wider text-[var(--ef-coral)] font-semibold">
              {tx('ready.hardeningTitle')}
            </p>
            <ul className="list-disc ps-4 space-y-1">
              <li>{tx('ready.hardening1')}</li>
              <li>{tx('ready.hardening2')}</li>
              <li>{tx('ready.hardening3')}</li>
              <li>{tx('ready.hardening4')}</li>
            </ul>
          </section>

          <button
            type="button"
            onClick={onClose}
            className="tap-press w-full min-h-[48px] rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-[14px] font-semibold"
          >
            {tx('ready.closeBtn')}
          </button>
        </div>
      </div>
    </div>
  );
};
