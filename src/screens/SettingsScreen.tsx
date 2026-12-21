import React, { useEffect, useState } from 'react';
import {
  ArchiveRestore,
  ArrowLeft,
  BarChart3,
  Bell,
  ChevronRight,
  Cookie,
  CreditCard,
  Download,
  FileText,
  LayoutGrid,
  LogOut,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { LEGAL_POLICY_VERSION, SUBSCRIPTION_PLANS, type LegalDocId, type ThemePreference } from '../core';
import { useApp } from '../context/AppContext';
import { useFeatures } from '../context/FeaturesContext';
import { useHealth } from '../context/HealthContext';
import { useTheme } from '../context/ThemeContext';
import { useWellness } from '../context/WellnessContext';
import { fetchAdminAnalyticsSummary, type AdminAnalyticsSummary } from '../services/analytics';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { LaunchReadinessModal } from '../components/LaunchReadinessModal';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { RemindersSheet } from '../components/RemindersSheet';
import { SettingsSkeleton } from '../components/Skeleton';
import { SubscriptionSheet } from '../components/SubscriptionSheet';
import { WellnessProfileSheet } from '../components/WellnessProfileSheet';
import { WidgetShowcaseSheet } from '../components/WidgetShowcaseSheet';

interface SettingsScreenProps {
  onClose: () => void;
  onOpenLegal?: (doc: LegalDocId) => void;
  onOpenCookiePrefs?: () => void;
}

export const SettingsScreen: React.FC<SettingsScreenProps> = ({
  onClose,
  onOpenLegal,
  onOpenCookiePrefs,
}) => {
  const {
    user,
    profile,
    habits,
    isOnline,
    syncState,
    pendingOpsCount,
    lastSyncError,
    updateProfile,
    restoreHabit,
    deleteHabit,
    triggerSyncNow,
    exportAllDataJson,
    signOutUser,
    deleteAccountData,
  } = useApp();
  const { theme, setTheme } = useTheme();
  const {
    spaces,
    routines,
    goals,
    focusSessions,
    journalEntries,
    subscription,
    blockedUsers,
    unblockAccount,
    reminderSettings,
    isPending,
  } = useFeatures();
  const { rawItems: healthItems, logs: medicationLogs, auditLogs: healthAuditLogs, recordExportAudit } = useHealth();
  const { wellnessProfile, waterLogs, stepLogs, sleepLogs } = useWellness();

  const [displayName, setDisplayName] = useState(profile?.displayName ?? '');
  useEffect(() => {
    if (profile?.displayName !== undefined) setDisplayName(profile.displayName);
  }, [profile?.displayName]);
  const [savingName, setSavingName] = useState(false);
  const [confirmDeleteAccount, setConfirmDeleteAccount] = useState(false);
  const [showSubscription, setShowSubscription] = useState(false);
  const [showReminders, setShowReminders] = useState(false);
  const [showReadiness, setShowReadiness] = useState(false);
  const [showWellnessProfile, setShowWellnessProfile] = useState(false);
  const [showWidgets, setShowWidgets] = useState(false);
  const [adminSummary, setAdminSummary] = useState<AdminAnalyticsSummary | null>(null);

  useEffect(() => {
    let cancelled = false;
    void fetchAdminAnalyticsSummary().then((data) => {
      if (!cancelled && data) setAdminSummary(data);
    });
    return () => {
      cancelled = true;
    };
  }, [user?.uid]);

  const archivedHabits = habits.filter((h) => h.status === 'archived');

  const handleSaveName = async () => {
    if (!displayName.trim()) return;
    setSavingName(true);
    try {
      await updateProfile({ displayName: displayName.trim() });
    } finally {
      setSavingName(false);
    }
  };

  const handleExport = () => {
    const base = JSON.parse(exportAllDataJson()) as Record<string, unknown>;
    const full = {
      ...base,
      spaces,
      routines,
      goals,
      focusSessions,
      journalEntries,
      reminderSettings,
      subscription,
      healthItems,
      medicationLogs,
      healthAuditLogs,
      wellnessProfile,
      waterLogs,
      stepLogs,
      sleepLogs,
    };
    const blob = new Blob([JSON.stringify(full, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `everform-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    void recordExportAudit();
  };

  return (
    <div className="min-h-screen bg-[var(--ef-canvas)] text-[var(--ef-ink)] pb-16">
      <header className="sticky top-0 z-30 bg-[var(--ef-canvas)]/92 backdrop-blur-md pt-safe border-b border-[var(--ef-border)]/60">
        <div className="max-w-md lg:max-w-2xl mx-auto px-5 h-[56px] flex items-center gap-3">
          <button
            type="button"
            onClick={onClose}
            aria-label="Back"
            className="tap-press w-10 h-10 -ml-2 rounded-full flex items-center justify-center text-[var(--ef-ink)]"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h1 className="font-editorial text-[24px] font-semibold">Settings</h1>
        </div>
      </header>

      {!profile ? (
        <SettingsSkeleton />
      ) : (
      <main className="max-w-md lg:max-w-2xl mx-auto px-5 py-6 space-y-6">
        {/* Account */}
        <section className="rounded-[24px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-5 space-y-4">
          <h2 className="font-editorial text-xl font-semibold">Account</h2>
          <div className="flex items-center gap-3.5">
            {profile?.avatarUrl && /^https:\/\//.test(profile.avatarUrl) ? (
              <img
                src={profile.avatarUrl}
                alt={profile.displayName}
                referrerPolicy="no-referrer"
                className="w-12 h-12 rounded-full object-cover border border-[var(--ef-border)]"
              />
            ) : (
              <div className="w-12 h-12 rounded-full bg-[var(--ef-elevated)] border border-[var(--ef-border)] flex items-center justify-center font-editorial text-lg font-semibold">
                {(profile?.displayName ?? 'E').charAt(0).toUpperCase()}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold truncate">{profile?.displayName}</div>
              <div className="text-xs text-[var(--ef-ink-secondary)] truncate">{user?.email}</div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Display name"
              className="flex-1 min-h-[42px] rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-bg)] px-3.5 text-sm text-[var(--ef-ink)]"
            />
            <button
              type="button"
              onClick={() => void handleSaveName()}
              disabled={savingName}
              className="tap-press min-h-[42px] px-4 rounded-full bg-[var(--ef-elevated)] border border-[var(--ef-border)] text-xs font-medium"
            >
              {savingName ? 'Saving…' : 'Save'}
            </button>
          </div>
        </section>

        {/* Appearance */}
        <section className="rounded-[24px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-5 space-y-4">
          <h2 className="font-editorial text-xl font-semibold">Appearance</h2>
          <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-bg)]">
            {(['dark', 'light', 'system'] as ThemePreference[]).map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => {
                  setTheme(opt);
                  void updateProfile({ theme: opt });
                }}
                className={`tap-press min-h-[40px] rounded-xl text-[13px] font-medium capitalize ${
                  theme === opt
                    ? 'bg-[var(--ef-surface)] text-[var(--ef-ink)] shadow-sm'
                    : 'text-[var(--ef-ink-secondary)]'
                }`}
              >
                {opt}
              </button>
            ))}
          </div>

          <div className="flex items-center justify-between pt-1">
            <div>
              <div className="text-sm font-medium">Week starts on</div>
              <div className="text-xs text-[var(--ef-ink-secondary)]">Applies to 7-day strips & weekly streaks</div>
            </div>
            <div className="flex gap-1 p-1 rounded-xl border border-[var(--ef-border)] bg-[var(--ef-bg)]">
              {([1, 0] as const).map((day) => (
                <button
                  key={day}
                  type="button"
                  onClick={() => void updateProfile({ weekStartsOn: day })}
                  className={`tap-press px-3 min-h-[34px] rounded-lg text-xs font-medium ${
                    (profile?.weekStartsOn ?? 1) === day
                      ? 'bg-[var(--ef-surface)] text-[var(--ef-ink)]'
                      : 'text-[var(--ef-ink-secondary)]'
                  }`}
                >
                  {day === 1 ? 'Mon' : 'Sun'}
                </button>
              ))}
            </div>
          </div>

          <PWAInstallButton />
        </section>

        {/* Subscription & Reminders */}
        <section className="rounded-[24px] border border-[var(--ef-border)] bg-[var(--ef-surface)] divide-y divide-[var(--ef-border)]/60">
          <button
            type="button"
            onClick={() => setShowSubscription(true)}
            className="tap-press w-full p-4 flex items-center justify-between gap-3 text-left"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-9 h-9 rounded-xl bg-[var(--ef-elevated)] flex items-center justify-center shrink-0">
                <CreditCard className="w-4 h-4 text-[var(--ef-coral)]" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold">Subscription</p>
                <p className="text-xs text-[var(--ef-ink-secondary)] truncate">
                  {SUBSCRIPTION_PLANS.find((p) => p.id === (subscription?.planId ?? 'free'))?.name ?? 'Everform Free'}
                  {subscription?.cancelAtPeriodEnd ? ' · Canceling' : ''}
                </p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-[var(--ef-ink-muted)] shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => setShowReminders(true)}
            className="tap-press w-full p-4 flex items-center justify-between gap-3 text-left"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-9 h-9 rounded-xl bg-[var(--ef-elevated)] flex items-center justify-center shrink-0">
                <Bell className="w-4 h-4 text-[var(--ef-coral)]" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold">Reminders & quiet hours</p>
                <p className="text-xs text-[var(--ef-ink-secondary)] truncate">
                  Daily review {reminderSettings.dailyReviewTime} · Quiet {reminderSettings.quietHoursStart}–{reminderSettings.quietHoursEnd}
                </p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-[var(--ef-ink-muted)] shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => setShowWellnessProfile(true)}
            className="tap-press w-full p-4 flex items-center justify-between gap-3 text-left"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-9 h-9 rounded-xl bg-[var(--ef-elevated)] flex items-center justify-center shrink-0">
                <SlidersHorizontal className="w-4 h-4 text-[var(--ef-coral)]" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold">Wellness profile & goals</p>
                <p className="text-xs text-[var(--ef-ink-secondary)] truncate">
                  {wellnessProfile.dailyStepGoal.toLocaleString()} steps · {wellnessProfile.dailyWaterGoalMl} ml water · Bed {wellnessProfile.preferredBedtime}
                </p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-[var(--ef-ink-muted)] shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => setShowWidgets(true)}
            className="tap-press w-full p-4 flex items-center justify-between gap-3 text-left"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-9 h-9 rounded-xl bg-[var(--ef-elevated)] flex items-center justify-center shrink-0">
                <LayoutGrid className="w-4 h-4 text-[var(--ef-coral)]" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold">Widgets preview & native guide</p>
                <p className="text-xs text-[var(--ef-ink-secondary)] truncate">
                  Daily progress, water, steps, sleep & private health cards
                </p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-[var(--ef-ink-muted)] shrink-0" />
          </button>
        </section>

        {/* AI & Privacy Controls */}
        <section className="rounded-[24px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-5 space-y-4">
          <h2 className="font-editorial text-xl font-semibold">AI & privacy</h2>
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-sm font-medium">Everform AI coaching</div>
              <div className="text-xs text-[var(--ef-ink-secondary)]">Generate reviews from real statistics</div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={profile?.aiCoachingEnabled !== false}
              onClick={() => void updateProfile({ aiCoachingEnabled: !(profile?.aiCoachingEnabled !== false) })}
              className={`w-11 h-6 rounded-full transition-colors p-0.5 shrink-0 ${
                profile?.aiCoachingEnabled !== false ? 'bg-[var(--ef-coral)]' : 'bg-[var(--ef-border)]'
              }`}
            >
              <span
                className={`block w-5 h-5 rounded-full bg-[var(--ef-surface)] transition-transform ${
                  profile?.aiCoachingEnabled !== false ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
          <div className="flex items-center justify-between gap-3 pt-2 border-t border-[var(--ef-border)]/50">
            <div>
              <div className="text-sm font-medium">Share health adherence counts with AI</div>
              <div className="text-xs text-[var(--ef-ink-secondary)]">Aggregate % only — never names, dosages, or notes</div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={profile?.aiAllowHealthContext === true}
              onClick={() => void updateProfile({ aiAllowHealthContext: !(profile?.aiAllowHealthContext === true) })}
              className={`w-11 h-6 rounded-full transition-colors p-0.5 shrink-0 ${
                profile?.aiAllowHealthContext === true ? 'bg-[var(--ef-coral)]' : 'bg-[var(--ef-border)]'
              }`}
            >
              <span
                className={`block w-5 h-5 rounded-full bg-[var(--ef-surface)] transition-transform ${
                  profile?.aiAllowHealthContext === true ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
          <p className="text-xs text-[var(--ef-ink-muted)] leading-relaxed">
            Journal entries remain private and excluded from AI requests. All habits and health records live under your private user record protected by Firestore security rules.
          </p>
        </section>

        {/* Sync Status */}
        <section className="rounded-[24px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-editorial text-xl font-semibold">Sync & offline</h2>
              <p className="text-xs text-[var(--ef-ink-secondary)] mt-0.5">
                {!isOnline
                  ? 'Offline — changes are saved locally.'
                  : pendingOpsCount > 0
                  ? `${pendingOpsCount} pending change(s) queued.`
                  : syncState === 'error'
                  ? lastSyncError ?? 'Sync paused — will retry.'
                  : 'All changes synced to your account.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void triggerSyncNow()}
              disabled={!isOnline}
              className="tap-press min-h-[38px] px-3.5 rounded-full border border-[var(--ef-border)] text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-40"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncState === 'syncing' ? 'animate-spin' : ''}`} />
              Sync
            </button>
          </div>
        </section>

        {/* Archived Habits */}
        {archivedHabits.length > 0 && (
          <section className="rounded-[24px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-5 space-y-3">
            <h2 className="font-editorial text-xl font-semibold">Archived habits</h2>
            <div className="divide-y divide-[var(--ef-border)]/60">
              {archivedHabits.map((h) => (
                <div key={h.id} className="py-2.5 flex items-center justify-between gap-2">
                  <span className="font-editorial text-[16px] truncate">{h.name}</span>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void restoreHabit(h.id)}
                      className="tap-press min-h-[34px] px-3 rounded-full border border-[var(--ef-border)] text-xs inline-flex items-center gap-1"
                    >
                      <ArchiveRestore className="w-3.5 h-3.5" /> Restore
                    </button>
                    <button
                      type="button"
                      onClick={() => void deleteHabit(h.id)}
                      aria-label={`Delete ${h.name}`}
                      className="tap-press w-8 h-8 rounded-full border border-[#A64236]/40 text-[#B53D30] dark:text-[#EB8C80] flex items-center justify-center"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Legal, Policies & Telemetry Consent */}
        <section className="rounded-[24px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-5 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-editorial text-xl font-semibold">Legal & privacy</h2>
            <span className="text-[11px] text-[var(--ef-ink-muted)] tabular-nums">
              {profile?.acceptedTermsVersion ?? LEGAL_POLICY_VERSION}
            </span>
          </div>

          <div className="flex items-center justify-between gap-3 py-1">
            <div>
              <div className="text-sm font-medium">Product analytics opt-out</div>
              <div className="text-xs text-[var(--ef-ink-secondary)]">
                Block anonymous usage counts even if analytics cookies were accepted
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={profile?.analyticsOptOut === true}
              aria-label="Opt out of product analytics"
              onClick={() => void updateProfile({ analyticsOptOut: !(profile?.analyticsOptOut === true) })}
              className={`w-11 h-6 rounded-full transition-colors p-0.5 shrink-0 ${
                profile?.analyticsOptOut === true ? 'bg-[var(--ef-coral)]' : 'bg-[var(--ef-border)]'
              }`}
            >
              <span
                className={`block w-5 h-5 rounded-full bg-[var(--ef-surface)] transition-transform ${
                  profile?.analyticsOptOut === true ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={() => onOpenLegal?.('terms')}
              className="tap-press min-h-[38px] rounded-xl border border-[var(--ef-border)] px-3 text-xs font-medium inline-flex items-center justify-center gap-1.5"
            >
              <FileText className="w-3.5 h-3.5 text-[var(--ef-coral)]" />
              Terms of Service
            </button>
            <button
              type="button"
              onClick={() => onOpenLegal?.('privacy')}
              className="tap-press min-h-[38px] rounded-xl border border-[var(--ef-border)] px-3 text-xs font-medium inline-flex items-center justify-center gap-1.5"
            >
              <FileText className="w-3.5 h-3.5 text-[var(--ef-coral)]" />
              Privacy Policy
            </button>
            <button
              type="button"
              onClick={() => onOpenLegal?.('cookies')}
              className="tap-press min-h-[38px] rounded-xl border border-[var(--ef-border)] px-3 text-xs font-medium inline-flex items-center justify-center gap-1.5"
            >
              <FileText className="w-3.5 h-3.5 text-[var(--ef-coral)]" />
              Cookie Policy
            </button>
            <button
              type="button"
              onClick={() => onOpenCookiePrefs?.()}
              className="tap-press min-h-[38px] rounded-xl border border-[var(--ef-border)] px-3 text-xs font-medium inline-flex items-center justify-center gap-1.5"
            >
              <Cookie className="w-3.5 h-3.5 text-[var(--ef-coral)]" />
              Cookie preferences
            </button>
          </div>
          {profile?.acceptedLegalAt && (
            <p className="text-[11px] text-[var(--ef-ink-muted)] tabular-nums">
              Accepted policy {profile.acceptedTermsVersion} on {profile.acceptedLegalAt.slice(0, 10)}.
            </p>
          )}
        </section>

        {/* Admin-Only Product Analytics Summary (never rendered unless server verifies admin claim/email) */}
        {adminSummary && (
          <section className="rounded-[24px] border border-[var(--ef-coral)]/40 bg-[var(--ef-surface)] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-[var(--ef-coral)]" aria-hidden="true" />
                <h2 className="font-editorial text-xl font-semibold">Admin product analytics</h2>
              </div>
              <span className="text-[10px] uppercase tracking-wider text-[var(--ef-ink-muted)]">
                {adminSummary.storageMode}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center rounded-2xl border border-[var(--ef-border)]/70 bg-[var(--ef-bg)] p-3">
              <div>
                <div className="font-editorial text-xl font-semibold tabular-nums">{adminSummary.dau}</div>
                <div className="text-[11px] text-[var(--ef-ink-secondary)]">DAU</div>
              </div>
              <div className="border-x border-[var(--ef-border)]/60">
                <div className="font-editorial text-xl font-semibold tabular-nums">{adminSummary.wau}</div>
                <div className="text-[11px] text-[var(--ef-ink-secondary)]">WAU</div>
              </div>
              <div>
                <div className="font-editorial text-xl font-semibold tabular-nums">{adminSummary.mau}</div>
                <div className="text-[11px] text-[var(--ef-ink-secondary)]">MAU</div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl border border-[var(--ef-border)]/60 bg-[var(--ef-bg)] p-3 space-y-1">
                <div className="text-[var(--ef-ink-secondary)]">Onboarding completion</div>
                <div className="font-editorial text-lg font-semibold tabular-nums">
                  {adminSummary.onboarding.completionRate}%
                </div>
                <div className="text-[11px] text-[var(--ef-ink-muted)] tabular-nums">
                  {adminSummary.onboarding.completed}/{adminSummary.onboarding.started} completed · {adminSummary.onboarding.abandoned} left
                </div>
              </div>
              <div className="rounded-xl border border-[var(--ef-border)]/60 bg-[var(--ef-bg)] p-3 space-y-1">
                <div className="text-[var(--ef-ink-secondary)]">Avg page load</div>
                <div className="font-editorial text-lg font-semibold tabular-nums">
                  {adminSummary.avgLoadMs !== null ? `${adminSummary.avgLoadMs} ms` : '—'}
                </div>
                <div className="text-[11px] text-[var(--ef-ink-muted)] tabular-nums">
                  {adminSummary.totalEvents} total events
                </div>
              </div>
            </div>

            {adminSummary.topFeatures.length > 0 && (
              <div className="space-y-1.5 text-xs">
                <div className="text-[var(--ef-ink-secondary)] font-medium">Top features (30d)</div>
                <div className="space-y-1">
                  {adminSummary.topFeatures.slice(0, 5).map((f) => (
                    <div key={f.event} className="flex items-center justify-between">
                      <span className="font-mono text-[11px]">{f.event}</span>
                      <span className="tabular-nums text-[var(--ef-coral)]">{f.count}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {adminSummary.commonErrors.length > 0 && (
              <div className="space-y-1 text-xs">
                <div className="text-[var(--ef-ink-secondary)] font-medium">Common errors</div>
                {adminSummary.commonErrors.slice(0, 4).map((e) => (
                  <div key={e.code} className="flex items-center justify-between text-[11px]">
                    <span className="font-mono">{e.code}</span>
                    <span className="tabular-nums text-[#B53D30] dark:text-[#EB8C80]">{e.count}</span>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Data Export & Sign Out */}
        <section className="space-y-2.5">
          <button
            type="button"
            onClick={handleExport}
            className="tap-press w-full min-h-[48px] rounded-full border border-[var(--ef-border)] bg-[var(--ef-surface)] text-sm font-medium inline-flex items-center justify-center gap-2"
          >
            <Download className="w-4 h-4 text-[var(--ef-coral)]" />
            Export my data (JSON)
          </button>
          <button
            type="button"
            onClick={() => void signOutUser()}
            className="tap-press w-full min-h-[48px] rounded-full border border-[var(--ef-border)] bg-[var(--ef-surface)] text-sm font-medium inline-flex items-center justify-center gap-2"
          >
            <LogOut className="w-4 h-4" />
            Sign out
          </button>
          <button
            type="button"
            onClick={() => setConfirmDeleteAccount(true)}
            className="tap-press w-full min-h-[46px] rounded-full text-xs text-[#B53D30] dark:text-[#EB8C80] font-medium"
          >
            Delete all my Everform data
          </button>
        </section>

        {blockedUsers.length > 0 && (
          <section className="rounded-[24px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-5 space-y-3">
            <h2 className="font-editorial text-xl font-semibold">Blocked users</h2>
            <div className="divide-y divide-[var(--ef-border)]/60">
              {blockedUsers.map((b) => (
                <div key={b.blockedUserId} className="py-2.5 flex items-center justify-between gap-2">
                  <span className="text-sm truncate">{b.displayName}</span>
                  <button
                    type="button"
                    disabled={isPending(`unblock_${b.blockedUserId}`)}
                    onClick={() => void unblockAccount(b.blockedUserId)}
                    className="tap-press min-h-[34px] px-3 rounded-full border border-[var(--ef-border)] text-xs"
                  >
                    Unblock
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        <button
          type="button"
          onClick={() => setShowReadiness(true)}
          className="tap-press w-full rounded-[22px] border border-[var(--ef-border)] bg-[var(--ef-bg)] p-4 flex items-center justify-between gap-3 text-left text-[12px] text-[var(--ef-ink-secondary)]"
        >
          <div className="flex gap-3 items-start min-w-0">
            <ShieldCheck className="w-4 h-4 text-[var(--ef-coral)] shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              <strong className="text-[var(--ef-ink)] font-medium block mb-0.5">Launch readiness report</strong>
              View verification status, known limitations, and required independent security review before public launch.
            </p>
          </div>
          <ChevronRight className="w-4 h-4 text-[var(--ef-ink-muted)] shrink-0" />
        </button>
      </main>
      )}

      <SubscriptionSheet open={showSubscription} onClose={() => setShowSubscription(false)} />
      <RemindersSheet open={showReminders} onClose={() => setShowReminders(false)} />
      <LaunchReadinessModal open={showReadiness} onClose={() => setShowReadiness(false)} />
      <WellnessProfileSheet open={showWellnessProfile} onClose={() => setShowWellnessProfile(false)} />
      <WidgetShowcaseSheet open={showWidgets} onClose={() => setShowWidgets(false)} />

      {confirmDeleteAccount && (
        <ConfirmDialog
          title="Delete all Everform data?"
          description="This permanently deletes your profile, habits, health schedules, dose history, audit logs, journals, and saved AI reviews from Firestore and signs you out."
          confirmLabel="Delete everything"
          destructive
          onCancel={() => setConfirmDeleteAccount(false)}
          onConfirm={async () => {
            setConfirmDeleteAccount(false);
            await deleteAccountData();
          }}
        />
      )}
    </div>
  );
};
