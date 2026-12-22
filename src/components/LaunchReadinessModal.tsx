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

export type VerificationState =
  | 'verified'
  | 'awaiting_manual'
  | 'partial'
  | 'blocked';

interface ReadinessItem {
  id: string;
  name: string;
  state: VerificationState;
  summary: string;
  details: string;
}

const STATE_META: Record<
  VerificationState,
  { label: string; colorClass: string; bgClass: string; icon: React.ReactNode }
> = {
  verified: {
    label: 'Verified',
    colorClass: 'text-[#8EC79F]',
    bgClass: 'border-[#8EC79F]/35 bg-[#8EC79F]/10',
    icon: <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />,
  },
  awaiting_manual: {
    label: 'Manual QA',
    colorClass: 'text-[var(--ef-coral)]',
    bgClass: 'border-[var(--ef-coral)]/40 bg-[var(--ef-coral)]/10',
    icon: <Clock className="w-3.5 h-3.5 shrink-0" />,
  },
  partial: {
    label: 'Partial',
    colorClass: 'text-[#D9B675]',
    bgClass: 'border-[#D9B675]/35 bg-[#D9B675]/10',
    icon: <Wrench className="w-3.5 h-3.5 shrink-0" />,
  },
  blocked: {
    label: 'Blocker',
    colorClass: 'text-[#E07A6B]',
    bgClass: 'border-[#E07A6B]/40 bg-[#E07A6B]/10',
    icon: <AlertTriangle className="w-3.5 h-3.5 shrink-0" />,
  },
};

const READINESS_ITEMS: ReadinessItem[] = [
  {
    id: 'habits',
    name: 'Habits & Core Sync',
    state: 'verified',
    summary: 'Scheduling, streaks, offline sync queue, timezone rollovers, and double-tap guards tested.',
    details:
      'Pure domain engine verified with automated Vitest tests plus cross-account Firestore rules isolation checks and ActionLock concurrency guards.',
  },
  {
    id: 'ai_coach',
    name: 'AI Coach',
    state: 'verified',
    summary: 'Authenticated server proxy routes enforce Firebase ID token verification and sliding-window rate limits.',
    details:
      'Server-side GEMINI_API_KEY stays isolated in server.ts. All /api/ai/* routes verify tokens cryptographically, enforce input allowlists, and apply IP + user limits.',
  },
  {
    id: 'spaces_journal',
    name: 'My Spaces, Journal & Health',
    state: 'verified',
    summary: 'Strictly owner-only Firestore isolation and AES-256-GCM Health Vault verified.',
    details:
      'Private user collections (/spaces, /journal, /medications, /medicationLogs, /healthAuditLogs, /healthSettings) reject cross-account reads, writes, and enumeration in emulator isolation tests.',
  },
  {
    id: 'connections',
    name: 'Habit Connections & Private Groups',
    state: 'partial',
    summary: 'Opt-in discovery, blocking, reporting, and owner-only invite storage active; server invite join needs Admin credentials.',
    details:
      'Direct /groupInvites reads are restricted to group owners. Joining by invite code via POST /api/groups/join fails closed (HTTP 503) until Firebase Admin service-account credentials are configured.',
  },
  {
    id: 'routines_goals_focus',
    name: 'Routines, Goals, Wellness & Recap',
    state: 'verified',
    summary: 'Guided routines, goals, focus timer, hydration, steps, sleep, and yearly recap verified.',
    details:
      'Unit-tested domain logic, responsive mobile viewports verified cleanly, and private journal/spaces excluded from exports and social profiles.',
  },
  {
    id: 'workouts_and_celebrations',
    name: 'Gym Workouts, Muscle Map & Confetti Engine',
    state: 'verified',
    summary: '42+ curated exercises, active workout overlay, timestamp rest timer, anatomical SVGs, and 3-tier celebration bursts verified.',
    details:
      'Strictly computed from real user sessions with local offline persistence, owner-only Firestore & Express API storage, snapshot preservation, and reduced-motion accessibility fallbacks.',
  },
  {
    id: 'reminders',
    name: 'Reminders & Quiet Hours',
    state: 'partial',
    summary: 'Open-tab/Service Worker notifications & .ics calendar exports work; closed-app OS push needs native builds.',
    details:
      'Permission is requested only on explicit user action. Reliable closed-app scheduled reminders require native iOS/Android notifications (Capacitor / local notifications) or server Web Push.',
  },
  {
    id: 'subscriptions',
    name: 'Subscriptions',
    state: 'partial',
    summary: 'Web preview runs in clearly labeled sandbox mode; real charges are blocked (HTTP 501) until billing is wired.',
    details:
      'No real payment is charged in web sandbox mode. Production launch requires Stripe (web) and StoreKit / Google Play Billing / RevenueCat (native) with server-side receipt verification.',
  },
  {
    id: 'apple_auth',
    name: 'Apple Sign-In & Multi-Instance Ops',
    state: 'blocked',
    summary: 'Continue with Apple & Upstash Redis hooks wired; blocked on external credentials.',
    details:
      'Requires Apple Developer credentials in Firebase Console, Firebase Admin service account for invite-code joins, and Upstash Redis credentials before scaling beyond one server instance.',
  },
];

const LAUNCH_BLOCKERS: Array<{ icon: React.ReactNode; title: string; detail: string }> = [
  {
    icon: <KeyRound className="w-4 h-4 text-[#E07A6B] shrink-0 mt-0.5" />,
    title: 'External credentials required',
    detail:
      'Configure Firebase Admin credentials for invite-code group joins, Apple Sign-In credentials in Firebase Console, Upstash Redis before multi-instance scaling, and Stripe/RevenueCat keys before charging.',
  },
  {
    icon: <Smartphone className="w-4 h-4 text-[#D9B675] shrink-0 mt-0.5" />,
    title: 'Platform-specific native builds',
    detail:
      'Wrap src/core/ in a native iOS/Android shell for App Store & Google Play distribution, OS lock-screen widgets, HealthKit/Health Connect step sync, and closed-app push alarms.',
  },
  {
    icon: <Lock className="w-4 h-4 text-[var(--ef-coral)] shrink-0 mt-0.5" />,
    title: 'Live physical device & OAuth QA',
    detail:
      'Run interactive Google & Apple Sign-In flows on physical iPhone and Android devices to verify keyboard behavior, push prompts, and share-card downloads.',
  },
  {
    icon: <ShieldCheck className="w-4 h-4 text-[#8EC79F] shrink-0 mt-0.5" />,
    title: 'Independent security review',
    detail:
      'Maintain regular rules testing and schedule an independent review of billing verification, teen safety protections, and moderation workflows before public release.',
  },
];

interface LaunchReadinessModalProps {
  open: boolean;
  onClose: () => void;
}

export const LaunchReadinessModal: React.FC<LaunchReadinessModalProps> = ({ open, onClose }) => {
  const [filter, setFilter] = useState<'all' | VerificationState>('all');

  const counts = useMemo(() => {
    const out: Record<VerificationState, number> = {
      verified: 0,
      awaiting_manual: 0,
      partial: 0,
      blocked: 0,
    };
    for (const item of READINESS_ITEMS) out[item.state] += 1;
    return out;
  }, []);

  const visible = useMemo(
    () => (filter === 'all' ? READINESS_ITEMS : READINESS_ITEMS.filter((i) => i.state === filter)),
    [filter]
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
              Final Verification Report
            </p>
            <h2 id="launch-readiness-title" className="font-editorial text-[24px] font-semibold leading-tight mt-0.5">
              Launch readiness
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close launch readiness report"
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
                Closed beta recommendation
              </span>
              <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full border border-[#D9B675]/40 bg-[#D9B675]/10 text-[#D9B675]">
                Conditional GO
              </span>
            </div>
            <p className="text-[13px] text-[var(--ef-ink-secondary)] leading-relaxed">
              Ready for a <strong className="text-[var(--ef-ink)] font-medium">small web closed beta</strong> with
              Google Sign-In and sandbox billing after running the 2-account live walkthrough.{' '}
              <strong className="text-[var(--ef-ink)] font-medium">NO-GO for public paid launch</strong> until Apple
              credentials, real billing receipts, native builds, and an independent security review are complete.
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
              All ({READINESS_ITEMS.length})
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
                {STATE_META[st].label} ({counts[st]})
              </button>
            ))}
          </div>

          {/* Feature verification cards */}
          <section className="space-y-2.5">
            {visible.map((item) => {
              const meta = STATE_META[item.state];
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
            <h3 className="font-editorial text-[19px] font-semibold">Remaining launch blockers</h3>
            <div className="space-y-2.5">
              {LAUNCH_BLOCKERS.map((b) => (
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
              Security & reliability hardening
            </p>
            <ul className="list-disc pl-4 space-y-1">
              <li>Verified Firebase ID token authentication and sliding-window rate limits across all protected server endpoints.</li>
              <li>Owner-only <span className="text-[var(--ef-ink)] font-mono">/groupInvites</span> rules with fail-closed server redemption until Firebase Admin credentials are provided.</li>
              <li>Executable multi-account Firestore isolation tests across private health, wellness, journal, spaces, groups, and connection collections.</li>
              <li>Atomic account deletion cleaning owned groups, invites, messages, memberships, connection requests, and local storage caches.</li>
            </ul>
          </section>

          <button
            type="button"
            onClick={onClose}
            className="tap-press w-full min-h-[48px] rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-[14px] font-semibold"
          >
            Close report
          </button>
        </div>
      </div>
    </div>
  );
};
