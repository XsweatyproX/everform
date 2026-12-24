import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Eye,
  EyeOff,
  Lock,
  LogOut,
  MessageSquare,
  RefreshCw,
  ShieldCheck,
  Star,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  deleteAdminReview,
  fetchAdminAuthStatus,
  fetchAdminOverview,
  hasAdminSessionToken,
  loginAdminAccount,
  logoutAdminAccount,
  setupAdminAccount,
  type AdminOverviewResponse,
} from '../services/analytics';
import { useI18n } from '../context/I18nContext';

interface AdminDashboardSheetProps {
  open: boolean;
  onClose: () => void;
  onOpenLaunchReadiness: () => void;
  onAuthChange?: (authorized: boolean) => void;
}

function formatEventLabel(ev: string): string {
  return ev
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (m) => m.toUpperCase());
}

function formatRelative(iso: string): string {
  const diffSec = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  const min = Math.round(diffSec / 60);
  if (min < 60) return `${min}m ago`;
  const hrs = Math.round(min / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.round(hrs / 24)}d ago`;
}

function formatDuration(totalSec: number): string {
  const sec = Math.max(0, Math.round(totalSec || 0));
  if (sec < 60) return `${sec}s`;
  const min = Math.floor(sec / 60);
  const remSec = sec % 60;
  if (min < 60) return remSec > 0 ? `${min}m ${remSec}s` : `${min}m`;
  const hrs = Math.floor(min / 60);
  const remMin = min % 60;
  return remMin > 0 ? `${hrs}h ${remMin}m` : `${hrs}h`;
}

function formatCategoryLabel(category: string): string {
  return category.replace(/_/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase());
}

export const AdminDashboardSheet: React.FC<AdminDashboardSheetProps> = ({
  open,
  onClose,
  onOpenLaunchReadiness,
  onAuthChange,
}) => {
  const { t, tx, formatDate, formatNumber } = useI18n();
  const [data, setData] = useState<AdminOverviewResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'overview' | 'interactions' | 'users' | 'reviews'>('overview');
  const [deletingReviewId, setDeletingReviewId] = useState<string | null>(null);

  // Admin auth gate state (when not already signed in via verified admin Gmail)
  const [needsAuth, setNeedsAuth] = useState(false);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [authChecking, setAuthChecking] = useState(false);
  const [admUsername, setAdmUsername] = useState('');
  const [admPassword, setAdmPassword] = useState('');
  const [admConfirmPassword, setAdmConfirmPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [shakeTick, setShakeTick] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAdminOverview();
      if (!res) {
        setData(null);
        setNeedsAuth(true);
        setAuthChecking(true);
        const status = await fetchAdminAuthStatus().catch(() => ({
          configured: true,
          source: 'env' as const,
        }));
        setNeedsSetup(!status.configured);
        setAuthChecking(false);
        onAuthChange?.(false);
        return;
      }
      setData(res);
      setNeedsAuth(false);
      setNeedsSetup(false);
      onAuthChange?.(true);
    } catch {
      setError(tx('c.admLoadErr'));
    } finally {
      setLoading(false);
    }
  }, [onAuthChange]);

  useEffect(() => {
    if (!open) return;
    void load();
  }, [open, load]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open || needsAuth) return;
    const timer = window.setInterval(() => {
      void load();
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [open, needsAuth, load]);

  const handleAdminAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);

    const u = admUsername.trim();
    if (!u || !admPassword) {
      setAuthError('Enter both admin username and password.');
      setShakeTick((n) => n + 1);
      return;
    }

    if (needsSetup) {
      if (admPassword.length < 6) {
        setAuthError('Choose a password with at least 6 characters.');
        setShakeTick((n) => n + 1);
        return;
      }
      if (admPassword !== admConfirmPassword) {
        setAuthError('Passwords do not match.');
        setShakeTick((n) => n + 1);
        return;
      }
    }

    setAuthSubmitting(true);
    try {
      const res = needsSetup
        ? await setupAdminAccount(u, admPassword)
        : await loginAdminAccount(u, admPassword);
      if (!res.ok) {
        setAuthError(res.error);
        if ('needsSetup' in res && res.needsSetup) setNeedsSetup(true);
        setShakeTick((n) => n + 1);
        return;
      }
      setAdmPassword('');
      setAdmConfirmPassword('');
      setNeedsAuth(false);
      setNeedsSetup(false);
      await load();
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleAdminSignOut = async () => {
    await logoutAdminAccount();
    setData(null);
    setNeedsAuth(true);
    onAuthChange?.(false);
    const status = await fetchAdminAuthStatus().catch(() => ({
      configured: true,
      source: 'env' as const,
    }));
    setNeedsSetup(!status.configured);
  };

  const handleDeleteReview = async (id: string) => {
    setDeletingReviewId(id);
    try {
      const ok = await deleteAdminReview(id);
      if (ok) {
        await load();
      } else {
        setError(tx('c.admDeleteRevErr'));
      }
    } finally {
      setDeletingReviewId(null);
    }
  };

  const chartMaxEvents = useMemo(() => {
    if (!data?.dailySeries.length) return 10;
    return Math.max(10, ...data.dailySeries.map((d) => d.events));
  }, [data]);

  const chartMaxUsers = useMemo(() => {
    if (!data?.dailySeries.length) return 5;
    return Math.max(5, ...data.dailySeries.map((d) => d.activeUsers));
  }, [data]);

  const chartMaxDuration = useMemo(() => {
    if (!data?.dailySeries.length) return 60;
    return Math.max(60, ...data.dailySeries.map((d) => d.avgSessionSec || 0));
  }, [data]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-xs p-0 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={t('admin.title')}
    >
      <div
        className="w-full sm:max-w-2xl max-h-[92dvh] flex flex-col rounded-t-[28px] sm:rounded-[28px] hm-squircle border border-[var(--ef-border)] bg-[var(--ef-canvas)] text-[var(--ef-ink)] shadow-2xl overflow-hidden hm-sheet-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <header className="px-5 py-4 border-b border-[var(--ef-border)] bg-[var(--ef-surface)] flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              {needsAuth ? (
                <Lock className="w-4 h-4 text-[var(--ef-coral)] shrink-0" />
              ) : (
                <ShieldCheck className="w-4 h-4 text-[var(--ef-sage)] shrink-0" />
              )}
              <h2 className="font-editorial text-lg font-semibold truncate">
                {needsAuth ? (needsSetup ? t('admin.setupTitle') : t('admin.loginTitle')) : t('admin.title')}
              </h2>
            </div>
            <p className="text-[11px] text-[var(--ef-ink-secondary)] truncate">
              {needsAuth
                ? 'Protected owner analytics & launch controls'
                : data?.adminEmail
                ? `Verified admin: ${data.adminEmail}`
                : 'Restricted owner telemetry'}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {!needsAuth && hasAdminSessionToken() && (
              <button
                type="button"
                onClick={() => void handleAdminSignOut()}
                aria-label={tx('screens.adminSignOutAria')}
                className="tap-press px-3 h-10 rounded-full border border-[var(--ef-border)] bg-[var(--ef-elevated)] text-xs font-medium inline-flex items-center gap-1.5"
              >
                <LogOut className="w-3.5 h-3.5" />
                Lock
              </button>
            )}
            {!needsAuth && (
              <button
                type="button"
                onClick={() => void load()}
                aria-label={tx('screens.adminRefreshAria')}
                className="tap-press w-10 h-10 rounded-full border border-[var(--ef-border)] bg-[var(--ef-elevated)] flex items-center justify-center"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-[var(--ef-coral)]' : ''}`} />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label={tx('f.admCloseAria')}
              className="tap-press w-10 h-10 rounded-full border border-[var(--ef-border)] bg-[var(--ef-elevated)] flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Auth Gate: First-Run Setup or Sign In */}
        {needsAuth ? (
          <div className="p-6 overflow-y-auto hm-scroll pb-safe">
            {authChecking ? (
              <div className="space-y-3 py-6">
                <div className="h-11 rounded-xl hm-shimmer" />
                <div className="h-11 rounded-xl hm-shimmer" />
                <div className="h-11 rounded-full hm-shimmer" />
              </div>
            ) : (
              <form
                key={`adm-auth-${shakeTick}`}
                onSubmit={(e) => void handleAdminAuthSubmit(e)}
                className={`max-w-sm mx-auto space-y-4 ${shakeTick > 0 ? 'hm-shake' : ''}`}
              >
                <p className="text-xs text-[var(--ef-ink-secondary)] leading-relaxed">
                  {needsSetup
                    ? tx('c.admSetupIntro')
                    : tx('c.admSignInIntro')}
                </p>

                {authError && (
                  <div className="rounded-xl border border-[#C93B32]/40 bg-[#C93B32]/10 px-3.5 py-2.5 text-xs text-[#E07A6B]">
                    {authError}
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[var(--ef-ink-secondary)] block">
                    Admin username
                  </label>
                  <input
                    type="text"
                    value={admUsername}
                    onChange={(e) => setAdmUsername(e.target.value)}
                    placeholder={tx('f.admUserPlaceholder')}
                    autoCapitalize="none"
                    autoCorrect="off"
                    autoComplete="username"
                    enterKeyHint="next"
                    className="w-full min-h-[46px] rounded-xl border border-[var(--ef-border)] bg-[var(--ef-surface)] px-3.5 text-sm text-[var(--ef-ink)] focus:outline-hidden focus:border-[var(--ef-coral)]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[var(--ef-ink-secondary)] block">
                    {needsSetup ? 'Create admin password' : 'Admin password'}
                  </label>
                  <div className="relative">
                    <input
                      type={showPwd ? 'text' : 'password'}
                      value={admPassword}
                      onChange={(e) => setAdmPassword(e.target.value)}
                      placeholder="••••••••"
                      autoComplete={needsSetup ? 'new-password' : 'current-password'}
                      enterKeyHint={needsSetup ? 'next' : 'go'}
                      className="w-full min-h-[46px] rounded-xl border border-[var(--ef-border)] bg-[var(--ef-surface)] ps-3.5 pe-10 text-sm text-[var(--ef-ink)] focus:outline-hidden focus:border-[var(--ef-coral)]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPwd((v) => !v)}
                      aria-label={showPwd ? 'Hide password' : 'Show password'}
                      className="absolute end-3 top-1/2 -translate-y-1/2 text-[var(--ef-ink-secondary)]"
                    >
                      {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {needsSetup && (
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-[var(--ef-ink-secondary)] block">
                      Confirm admin password
                    </label>
                    <input
                      type={showPwd ? 'text' : 'password'}
                      value={admConfirmPassword}
                      onChange={(e) => setAdmConfirmPassword(e.target.value)}
                      placeholder={tx('f.authReenterPass')}
                      autoComplete="new-password"
                      enterKeyHint="go"
                      className="w-full min-h-[46px] rounded-xl border border-[var(--ef-border)] bg-[var(--ef-surface)] px-3.5 text-sm text-[var(--ef-ink)] focus:outline-hidden focus:border-[var(--ef-coral)]"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={authSubmitting}
                  className="tap-press w-full min-h-[46px] rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-sm font-semibold disabled:opacity-50"
                >
                  {authSubmitting
                    ? needsSetup
                      ? 'Saving admin login…'
                      : 'Verifying…'
                    : needsSetup
                    ? 'Save & Enter Admin Console'
                    : 'Unlock Admin Console'}
                </button>
              </form>
            )}
          </div>
        ) : (
          <>
            {/* Tabs */}
            <div className="px-5 py-2.5 border-b border-[var(--ef-border)] bg-[var(--ef-surface)] shrink-0 flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex p-1 rounded-xl bg-[var(--ef-elevated)] border border-[var(--ef-border)]/70 overflow-x-auto no-scrollbar max-w-full">
                {([
                  { id: 'overview', label: t('admin.overview') },
                  { id: 'interactions', label: t('admin.interactions') },
                  { id: 'users', label: t('admin.users') },
                  { id: 'reviews', label: t('admin.reviews') },
                ] as const).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`px-3 min-h-[34px] rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                      activeTab === tab.id
                        ? 'bg-[var(--ef-surface)] text-[var(--ef-ink)] font-semibold shadow-xs'
                        : 'text-[var(--ef-ink-secondary)] hover:text-[var(--ef-ink)]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={onOpenLaunchReadiness}
                className="tap-press inline-flex items-center gap-1.5 px-3 min-h-[36px] rounded-full border border-[var(--ef-border)] bg-[var(--ef-elevated)] text-[11px] font-semibold text-[var(--ef-ink)] shrink-0"
              >
                <ClipboardCheck className="w-3.5 h-3.5 text-[var(--ef-coral)]" />
                {tx('c.admLaunchReadiness')}
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-5 hm-scroll pb-safe">
              {error && (
                <div className="rounded-2xl border border-[#C93B32]/40 bg-[#C93B32]/10 p-3.5 text-xs text-[#E07A6B] flex items-center justify-between gap-3">
                  <span>{error}</span>
                  <button
                    type="button"
                    onClick={() => void load()}
                    className="underline font-semibold shrink-0"
                  >
                    {tx('c.retry')}
                  </button>
                </div>
              )}

              {!data && loading && (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {[0, 1, 2, 3].map((i) => (
                      <div key={i} className="h-20 rounded-2xl hm-shimmer" />
                    ))}
                  </div>
                  <div className="h-44 rounded-2xl hm-shimmer" />
                </div>
              )}

          {data && activeTab === 'overview' && (
            <>
              {/* Live KPI strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)] p-3.5">
                  <div className="flex items-center gap-1.5 text-[11px] text-[var(--ef-sage)] font-medium">
                    <span className="w-2 h-2 rounded-full bg-[var(--ef-sage)] animate-pulse" />
                    Live (15m)
                  </div>
                  <div className="mt-1 text-2xl font-semibold tabular-nums">{data.liveNowCount}</div>
                  <div className="text-[10px] text-[var(--ef-ink-muted)]">{tx('c.admActiveSessions')}</div>
                </div>
                <div className="rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)] p-3.5">
                  <div className="text-[11px] text-[var(--ef-ink-secondary)] font-medium">DAU / WAU</div>
                  <div className="mt-1 text-2xl font-semibold tabular-nums">
                    {data.dau} <span className="text-sm text-[var(--ef-ink-muted)]">/ {data.wau}</span>
                  </div>
                  <div className="text-[10px] text-[var(--ef-ink-muted)]">MAU {data.mau}</div>
                </div>
                <div className="rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)] p-3.5">
                  <div className="flex items-center gap-1 text-[11px] text-[var(--ef-ink-secondary)] font-medium">
                    <Clock className="w-3.5 h-3.5 text-[var(--ef-sage)]" />
                    Avg Time Spent
                  </div>
                  <div className="mt-1 text-2xl font-semibold tabular-nums">
                    {formatDuration(data.engagement.avgSessionSec)}
                  </div>
                  <div className="text-[10px] text-[var(--ef-ink-muted)] tabular-nums">
                    {data.engagement.totalMinutesSpent}m total · {data.engagement.totalTrackedSessions} sess
                  </div>
                </div>
                <div className="rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)] p-3.5">
                  <div className="flex items-center gap-1 text-[11px] text-[var(--ef-ink-secondary)] font-medium">
                    <Star className="w-3.5 h-3.5 text-[var(--ef-amber)] fill-[var(--ef-amber)]" />
                    {tx('c.admAvgRating')}
                  </div>
                  <div className="mt-1 text-2xl font-semibold tabular-nums">
                    {data.reviews.averageRating !== null ? data.reviews.averageRating.toFixed(1) : '—'}
                    {data.reviews.averageRating !== null && (
                      <span className="text-sm text-[var(--ef-amber)] ms-0.5">★</span>
                    )}
                  </div>
                  <div className="text-[10px] text-[var(--ef-ink-muted)] tabular-nums">
                    {data.reviews.totalCount} review{data.reviews.totalCount === 1 ? '' : 's'}
                  </div>
                </div>
              </div>

              {/* 14-day Activity Graph */}
              <section className="rounded-[22px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <BarChart3 className="w-4 h-4 text-[var(--ef-coral)]" />
                    <h3 className="text-sm font-semibold">14-Day Events & Active Users</h3>
                  </div>
                  <span className="text-[10px] text-[var(--ef-ink-muted)]">
                    {data.storageMode === 'firestore_admin' ? 'Firestore durable' : 'Live server memory'}
                  </span>
                </div>

                <div className="overflow-x-auto no-scrollbar">
                  <svg viewBox="0 0 560 156" className="w-full min-w-[360px] h-[156px]" role="img" aria-label={tx('c.admChartEventsAria')}>
                    {[0.25, 0.5, 0.75, 1].map((t) => (
                      <line
                        key={t}
                        x1="0"
                        x2="560"
                        y1={124 - t * 100}
                        y2={124 - t * 100}
                        stroke="var(--ef-border)"
                        strokeDasharray="3 3"
                        strokeWidth="1"
                      />
                    ))}
                    {data.dailySeries.map((pt, i) => {
                      const x = i * 40 + 8;
                      const barH = Math.max(pt.events > 0 ? 4 : 0, (pt.events / chartMaxEvents) * 96);
                      return (
                        <g key={pt.dateKey}>
                          <rect
                            x={x}
                            y={124 - barH}
                            width="24"
                            height={barH}
                            rx="5"
                            fill="var(--ef-coral)"
                            fillOpacity={pt.events > 0 ? 0.85 : 0.15}
                          />
                          {i % 2 === 0 && (
                            <text
                              x={x + 12}
                              y="144"
                              textAnchor="middle"
                              fontSize="9"
                              fill="var(--ef-ink-muted)"
                            >
                              {pt.label}
                            </text>
                          )}
                        </g>
                      );
                    })}
                    {/* Active users trend line */}
                    <polyline
                      fill="none"
                      stroke="var(--ef-sage)"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points={data.dailySeries
                        .map((pt, i) => {
                          const x = i * 40 + 20;
                          const y = 124 - (pt.activeUsers / chartMaxUsers) * 90;
                          return `${x},${y}`;
                        })
                        .join(' ')}
                    />
                  </svg>
                </div>

                <div className="flex items-center gap-4 text-[11px] text-[var(--ef-ink-secondary)]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-[var(--ef-coral)]" /> Events
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-0.5 bg-[var(--ef-sage)]" /> Active users
                  </span>
                </div>
              </section>

              {/* 14-day Avg Time Spent Bar Chart */}
              <section className="rounded-[22px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-[var(--ef-sage)]" />
                    <h3 className="text-sm font-semibold">14-Day Avg Time Spent</h3>
                  </div>
                  <span className="text-[10px] text-[var(--ef-ink-muted)] tabular-nums">
                    {tx('c.admLongestSession', { duration: formatDuration(data.engagement.maxSessionSec) })}
                  </span>
                </div>

                <div className="overflow-x-auto no-scrollbar">
                  <svg viewBox="0 0 560 156" className="w-full min-w-[360px] h-[156px]" role="img" aria-label={tx('c.admChartDurationAria')}>
                    {[0.25, 0.5, 0.75, 1].map((t) => (
                      <line
                        key={t}
                        x1="0"
                        x2="560"
                        y1={124 - t * 100}
                        y2={124 - t * 100}
                        stroke="var(--ef-border)"
                        strokeDasharray="3 3"
                        strokeWidth="1"
                      />
                    ))}
                    {data.dailySeries.map((pt, i) => {
                      const x = i * 40 + 8;
                      const sec = pt.avgSessionSec || 0;
                      const barH = Math.max(sec > 0 ? 4 : 0, (sec / chartMaxDuration) * 96);
                      return (
                        <g key={`dur-${pt.dateKey}`}>
                          <rect
                            x={x}
                            y={124 - barH}
                            width="24"
                            height={barH}
                            rx="5"
                            fill="var(--ef-sage)"
                            fillOpacity={sec > 0 ? 0.85 : 0.15}
                          />
                          {i % 2 === 0 && (
                            <text
                              x={x + 12}
                              y="144"
                              textAnchor="middle"
                              fontSize="9"
                              fill="var(--ef-ink-muted)"
                            >
                              {pt.label}
                            </text>
                          )}
                        </g>
                      );
                    })}
                  </svg>
                </div>

                <div className="flex items-center justify-between text-[11px] text-[var(--ef-ink-secondary)]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-[var(--ef-sage)]" /> Avg session duration
                  </span>
                  <span className="tabular-nums text-[var(--ef-ink-muted)]">
                    {data.totalEvents} events (30d) · Load {data.avgLoadMs !== null ? `${data.avgLoadMs}ms` : '—'}
                  </span>
                </div>
              </section>

              {/* Onboarding Funnel + System Health */}
              <div className="grid sm:grid-cols-2 gap-3">
                <section className="rounded-[22px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-4 space-y-3">
                  <h3 className="text-sm font-semibold">{tx('f.admOnboardingFunnel')}</h3>
                  <div className="text-xs text-[var(--ef-ink-secondary)] space-y-2.5">
                    {[
                      {
                        label: 'Started',
                        value: data.onboarding.started,
                        pct: data.onboarding.started > 0 ? 100 : 0,
                        barClass: 'bg-[var(--ef-ink-muted)]',
                        textClass: 'text-[var(--ef-ink)]',
                        suffix: '',
                      },
                      {
                        label: 'Completed',
                        value: data.onboarding.completed,
                        pct:
                          data.onboarding.started > 0
                            ? Math.round((data.onboarding.completed / data.onboarding.started) * 100)
                            : 0,
                        barClass: 'bg-[var(--ef-sage)]',
                        textClass: 'text-[var(--ef-sage)]',
                        suffix: ` (${data.onboarding.completionRate}%)`,
                      },
                      {
                        label: 'Abandoned',
                        value: data.onboarding.abandoned,
                        pct:
                          data.onboarding.started > 0
                            ? Math.round((data.onboarding.abandoned / data.onboarding.started) * 100)
                            : 0,
                        barClass: 'bg-[var(--ef-coral)]',
                        textClass: 'text-[var(--ef-coral)]',
                        suffix: '',
                      },
                    ].map((row) => (
                      <div key={row.label} className="space-y-1">
                        <div className="flex justify-between">
                          <span>{row.label}</span>
                          <span className={`font-semibold tabular-nums ${row.textClass}`}>
                            {row.value}
                            {row.suffix}
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-[var(--ef-bar-track)] overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${row.barClass}`}
                            style={{ width: `${row.value > 0 ? Math.max(4, row.pct) : 0}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </section>

                <section className="rounded-[22px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-4 space-y-2.5">
                  <h3 className="text-sm font-semibold">{tx('f.admPlatformStatus')}</h3>
                  <div className="text-xs space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[var(--ef-ink-secondary)]">Habimora AI Coach</span>
                      <span className={`inline-flex items-center gap-1 font-medium ${data.aiConfigured ? 'text-[var(--ef-sage)]' : 'text-[var(--ef-amber)]'}`}>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {data.aiConfigured ? 'Configured' : 'Missing key'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[var(--ef-ink-secondary)]">Firestore Admin SDK</span>
                      <span className="font-medium text-[var(--ef-ink)]">
                        {data.storageMode === 'firestore_admin' ? 'Connected' : 'Pending service account'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[var(--ef-ink-secondary)]">{tx('f.admLastRefresh')}</span>
                      <span className="text-[var(--ef-ink-muted)] tabular-nums">
                        {formatRelative(data.generatedAt)}
                      </span>
                    </div>
                  </div>
                </section>
              </div>

              {/* Common Errors */}
              {data.commonErrors.length > 0 && (
                <section className="rounded-[22px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-4 space-y-2.5">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-[var(--ef-amber)]" />
                    <h3 className="text-sm font-semibold">{tx('f.admTopErrors')}</h3>
                  </div>
                  <div className="space-y-1.5">
                    {data.commonErrors.map((err) => (
                      <div key={err.code} className="flex items-center justify-between text-xs rounded-xl bg-[var(--ef-elevated)] px-3 py-2">
                        <code className="font-mono text-[11px] text-[var(--ef-ink)]">{err.code}</code>
                        <span className="font-semibold tabular-nums text-[var(--ef-coral)]">{err.count}</span>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </>
          )}

          {data && activeTab === 'interactions' && (
            <div className="space-y-4">
              <section className="rounded-[22px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Activity className="w-4 h-4 text-[var(--ef-coral)]" />
                    <h3 className="text-sm font-semibold">{tx('f.admFeatureUsage')}</h3>
                  </div>
                  <span className="text-[11px] text-[var(--ef-ink-muted)] tabular-nums">
                    {data.totalEvents} total events
                  </span>
                </div>

                {data.featureBreakdown.length === 0 ? (
                  <p className="text-xs text-[var(--ef-ink-secondary)] py-6 text-center">
                    {tx('c.admNoFeatureEvents')}
                  </p>
                ) : (
                  <div className="space-y-3">
                    {data.featureBreakdown.map((item) => (
                      <div key={item.event} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-[var(--ef-ink)]">{formatEventLabel(item.event)}</span>
                          <span className="text-[var(--ef-ink-secondary)] tabular-nums">
                            {item.count} · {item.sharePct}%
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-[var(--ef-bar-track)] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[var(--ef-coral)] transition-all duration-300"
                            style={{ width: `${Math.max(3, item.sharePct)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="rounded-[22px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-[var(--ef-sage)]" />
                    <h3 className="text-sm font-semibold">{tx('f.admTimeSpent')}</h3>
                  </div>
                  <span className="text-[11px] text-[var(--ef-ink-muted)] tabular-nums">
                    {data.engagement.totalMinutesSpent}m total
                  </span>
                </div>

                {data.engagement.timeByFeature.length === 0 ? (
                  <p className="text-xs text-[var(--ef-ink-secondary)] py-6 text-center">
                    {tx('c.admTimeSpentEmpty')}
                  </p>
                ) : (
                  <div className="space-y-3">
                    {data.engagement.timeByFeature.map((item) => (
                      <div key={item.feature} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-[var(--ef-ink)]">{item.feature}</span>
                          <span className="text-[var(--ef-ink-secondary)] tabular-nums">
                            {formatDuration(item.totalSec)} · {item.sharePct}%
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-[var(--ef-bar-track)] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[var(--ef-sage)] transition-all duration-300"
                            style={{ width: `${Math.max(3, item.sharePct)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {data && activeTab === 'users' && (
            <div className="space-y-4">
              {/* Live Sessions */}
              <section className="rounded-[22px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-[var(--ef-sage)]" />
                  <h3 className="text-sm font-semibold">{tx('f.admActiveSessions')}</h3>
                </div>
                {data.liveSessions.length === 0 ? (
                  <p className="text-xs text-[var(--ef-ink-secondary)] py-4 text-center">
                    {tx('c.admNoActiveSess')}
                  </p>
                ) : (
                  <div className="space-y-2">
                    {data.liveSessions.map((sess) => (
                      <div
                        key={sess.sessionTag}
                        className="rounded-xl border border-[var(--ef-border)] bg-[var(--ef-elevated)] px-3 py-2.5 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span
                              className={`w-2 h-2 rounded-full shrink-0 ${
                                sess.activeNow ? 'bg-[var(--ef-sage)]' : 'bg-[var(--ef-ink-muted)]'
                              }`}
                            />
                            <span className="font-mono font-medium text-[var(--ef-ink)]">#{sess.sessionTag}</span>
                            <span className="text-[10px] uppercase tracking-wider text-[var(--ef-ink-muted)]">
                              {sess.authProvider}
                            </span>
                          </div>
                          <div className="text-[11px] text-[var(--ef-ink-secondary)] truncate mt-0.5">
                            {tx('c.admLastEvent', { event: formatEventLabel(sess.lastEvent) })}
                            {sess.featureTag ? ` (${sess.featureTag})` : ''}
                          </div>
                        </div>
                        <div className="text-end shrink-0">
                          <div className="text-[11px] font-medium tabular-nums">
                            {formatDuration(sess.durationSec)} · {sess.eventsInSession} ev
                          </div>
                          <div className="text-[10px] text-[var(--ef-ink-muted)]">{formatRelative(sess.lastSeenAt)}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Password Accounts Directory (no hashes/secrets) */}
              <section className="rounded-[22px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold">{tx('f.admRegisteredAccounts')}</h3>
                  <span className="text-[11px] text-[var(--ef-ink-muted)] tabular-nums">
                    {data.accounts.totalPasswordAccounts} total
                  </span>
                </div>
                {data.accounts.recentAccounts.length === 0 ? (
                  <p className="text-xs text-[var(--ef-ink-secondary)] py-4 text-center">
                    {tx('screens.noPasswordAccounts')}
                  </p>
                ) : (
                  <div className="space-y-2">
                    {data.accounts.recentAccounts.map((acc) => (
                      <div
                        key={acc.username}
                        className="rounded-xl border border-[var(--ef-border)] bg-[var(--ef-elevated)] px-3 py-2.5 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-[var(--ef-ink)] truncate">@{acc.username}</div>
                          <div className="text-[10px] text-[var(--ef-ink-muted)]">
                            {formatDate(acc.createdAt)}
                          </div>
                        </div>
                        <div className="text-[11px] text-[var(--ef-ink-secondary)] tabular-nums text-end shrink-0">
                          {formatNumber(acc.habitsCount)} {t('nav.habits').toLowerCase()} · {formatNumber(acc.entriesCount)} · {formatNumber(acc.workoutsCount)} {t('hub.gym').toLowerCase()}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <p className="text-[11px] text-[var(--ef-ink-muted)] leading-relaxed">
                Password hashes and recovery keys are never transmitted or displayed. To also list all Firebase Auth Google/Apple accounts, configure <code>FIREBASE_SERVICE_ACCOUNT_JSON</code> on the server.
              </p>
            </div>
          )}

          {data && activeTab === 'reviews' && (
            <div className="space-y-4">
              {/* Rating Summary + 5★ -> 1★ Distribution Bar Chart */}
              <section className="rounded-[22px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="text-3xl font-semibold tabular-nums text-[var(--ef-ink)]">
                      {data.reviews.averageRating !== null ? data.reviews.averageRating.toFixed(1) : '—'}
                    </div>
                    <div>
                      <div className="flex items-center gap-0.5">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <Star
                            key={star}
                            className={`w-4 h-4 ${
                              data.reviews.averageRating !== null && star <= Math.round(data.reviews.averageRating)
                                ? 'text-[var(--ef-amber)] fill-[var(--ef-amber)]'
                                : 'text-[var(--ef-ink-muted)]/40'
                            }`}
                          />
                        ))}
                      </div>
                      <div className="text-[11px] text-[var(--ef-ink-secondary)] mt-0.5 tabular-nums">
                        Based on {data.reviews.totalCount} review{data.reviews.totalCount === 1 ? '' : 's'}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  {[...data.reviews.distribution]
                    .sort((a, b) => b.stars - a.stars)
                    .map((row) => (
                      <div key={row.stars} className="flex items-center gap-2.5 text-xs">
                        <span className="w-8 inline-flex items-center gap-0.5 font-medium tabular-nums shrink-0">
                          {row.stars}
                          <Star className="w-3 h-3 text-[var(--ef-amber)] fill-[var(--ef-amber)]" />
                        </span>
                        <div className="flex-1 h-2 rounded-full bg-[var(--ef-bar-track)] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[var(--ef-amber)] transition-all duration-300"
                            style={{ width: `${row.count > 0 ? Math.max(4, row.pct) : 0}%` }}
                          />
                        </div>
                        <span className="w-16 text-end text-[11px] text-[var(--ef-ink-secondary)] tabular-nums shrink-0">
                          {row.count} ({row.pct}%)
                        </span>
                      </div>
                    ))}
                </div>
              </section>

              {/* Recent User Reviews */}
              <section className="rounded-[22px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-[var(--ef-coral)]" />
                  <h3 className="text-sm font-semibold">{tx('f.admRecentReviews')}</h3>
                </div>

                {data.reviews.recent.length === 0 ? (
                  <p className="text-xs text-[var(--ef-ink-secondary)] py-6 text-center">
                    {tx('c.admNoReviews')}
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {data.reviews.recent.map((rev) => (
                      <div
                        key={rev.id}
                        className="rounded-xl border border-[var(--ef-border)] bg-[var(--ef-elevated)] p-3 space-y-1.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="inline-flex items-center gap-0.5">
                                {[1, 2, 3, 4, 5].map((star) => (
                                  <Star
                                    key={star}
                                    className={`w-3.5 h-3.5 ${
                                      star <= rev.rating
                                        ? 'text-[var(--ef-amber)] fill-[var(--ef-amber)]'
                                        : 'text-[var(--ef-ink-muted)]/35'
                                    }`}
                                  />
                                ))}
                              </span>
                              <span className="text-[10px] font-medium uppercase tracking-wider text-[var(--ef-sage)]">
                                {formatCategoryLabel(rev.category)}
                              </span>
                            </div>
                            <div className="text-[11px] text-[var(--ef-ink-muted)] truncate">
                              {rev.displayLabel} · {rev.authProvider} · {formatRelative(rev.createdAt)}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleDeleteReview(rev.id)}
                            disabled={deletingReviewId === rev.id}
                            aria-label={tx('f.admDeleteReviewAria')}
                            className="tap-press w-8 h-8 rounded-full border border-[var(--ef-border)] bg-[var(--ef-surface)] flex items-center justify-center text-[var(--ef-ink-muted)] hover:text-[#E07A6B] hover:border-[#C93B32]/40 disabled:opacity-40 shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        {rev.comment && (
                          <p className="text-xs text-[var(--ef-ink)] leading-relaxed whitespace-pre-wrap break-words">
                            {rev.comment}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
