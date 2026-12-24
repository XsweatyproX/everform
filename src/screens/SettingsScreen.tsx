import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Award,
  BarChart3,
  Bell,
  Check,
  ChevronRight,
  ClipboardCheck,
  Copy,
  CreditCard,
  Download,
  Dumbbell,
  Eye,
  EyeOff,
  FileText,
  Globe,
  HeartPulse,
  HelpCircle,
  KeyRound,
  LayoutGrid,
  Lock,
  LogOut,
  Monitor,
  Moon,
  PartyPopper,
  RefreshCw,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Star,
  Sun,
  Trash2,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import {
  DEFAULT_CELEBRATION_PREFS,
  LEGAL_POLICY_VERSION,
  LIMITS,
  SUPPORTED_LANGUAGES,
  validatePasswordStrength,
  validateUsername,
  type AppLanguage,
  type LegalDocId,
  type ThemePreference,
} from '../core';
import { useApp } from '../context/AppContext';
import { useCelebration } from '../context/CelebrationContext';
import { useFeatures } from '../context/FeaturesContext';
import { useI18n } from '../context/I18nContext';
import { useTheme } from '../context/ThemeContext';
import { useWellness } from '../context/WellnessContext';
import {
  fetchAdminAnalyticsSummary,
  hasAdminSessionToken,
  type AdminAnalyticsSummary,
} from '../services/analytics';
import { apiCheckUsername } from '../services/authClient';
import { AdminDashboardSheet } from '../components/AdminDashboardSheet';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { LaunchReadinessModal } from '../components/LaunchReadinessModal';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { RateReviewSheet } from '../components/RateReviewSheet';
import { RemindersSheet } from '../components/RemindersSheet';
import { SettingsSkeleton } from '../components/Skeleton';
import { SubscriptionSheet } from '../components/SubscriptionSheet';
import { WellnessProfileSheet } from '../components/WellnessProfileSheet';
import { WidgetShowcaseSheet } from '../components/WidgetShowcaseSheet';

interface SettingsScreenProps {
  onClose: () => void;
  onOpenLegal: (doc: LegalDocId) => void;
  onOpenCookiePrefs: () => void;
  embedded?: boolean;
}

export const SettingsScreen: React.FC<SettingsScreenProps> = ({
  onClose,
  onOpenLegal,
  onOpenCookiePrefs,
  embedded = false,
}) => {
  const {
    user,
    profile,
    habits,
    loadingData,
    isOnline,
    syncState,
    pendingOpsCount,
    lastSyncError,
    updateProfile,
    changeUsername,
    changePassword,
    linkUsername,
    signOutUser,
    triggerSyncNow,
    exportAllDataJson,
    deleteAccountData,
    showToast,
  } = useApp();
  const { prefs: celebrationPrefs, previewCelebration } = useCelebration();
  const { theme, setTheme } = useTheme();
  const { subscription, blockedUsers, unblockAccount } = useFeatures();
  const { wellnessProfile } = useWellness();

  const [displayName, setDisplayName] = useState(profile?.displayName ?? '');
  const [savingName, setSavingName] = useState(false);

  // Sheet / Modal states
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [subscriptionOpen, setSubscriptionOpen] = useState(false);
  const [remindersOpen, setRemindersOpen] = useState(false);
  const [wellnessOpen, setWellnessOpen] = useState(false);
  const [widgetsOpen, setWidgetsOpen] = useState(false);
  const [readinessOpen, setReadinessOpen] = useState(false);
  const [adminDashboardOpen, setAdminDashboardOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const { language, setLanguage, t, tx, formatNumber } = useI18n();

  // Admin analytics (only populated for verified admin email on backend)
  const [adminAnalytics, setAdminAnalytics] = useState<AdminAnalyticsSummary | null>(null);
  const [showAdminAnalytics, setShowAdminAnalytics] = useState(false);

  // Link Username & Password Modal (for Google/Apple users without username/password yet)
  const [showLinkAccountSheet, setShowLinkAccountSheet] = useState(false);
  const [linkUsernameInput, setLinkUsernameInput] = useState('');
  const [checkingLinkUsername, setCheckingLinkUsername] = useState(false);
  const [linkUsernameFeedback, setLinkUsernameFeedback] = useState<{
    status: 'idle' | 'valid' | 'invalid' | 'taken';
    message: string;
  }>({ status: 'idle', message: '' });
  const [linkPasswordInput, setLinkPasswordInput] = useState('');
  const [linkConfirmPassword, setLinkConfirmPassword] = useState('');
  const [showLinkPassword, setShowLinkPassword] = useState(false);
  const [showLinkConfirmPassword, setShowLinkConfirmPassword] = useState(false);
  const [linkingAccount, setLinkingAccount] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [createdRecoveryKeyModal, setCreatedRecoveryKeyModal] = useState<string | null>(null);
  const [copiedRecoveryKey, setCopiedRecoveryKey] = useState(false);
  const linkDebounceRef = useRef<number | null>(null);

  // Change Username Modal
  const [showChangeUsernameSheet, setShowChangeUsernameSheet] = useState(false);
  const [newUsernameInput, setNewUsernameInput] = useState('');
  const [checkingNewUsername, setCheckingNewUsername] = useState(false);
  const [newUsernameFeedback, setNewUsernameFeedback] = useState<{
    status: 'idle' | 'valid' | 'invalid' | 'taken';
    message: string;
  }>({ status: 'idle', message: '' });
  const [usernameCurrentPassword, setUsernameCurrentPassword] = useState('');
  const [showUsernameCurrPwd, setShowUsernameCurrPwd] = useState(false);
  const [changingUsername, setChangingUsername] = useState(false);
  const [changeUsernameError, setChangeUsernameError] = useState<string | null>(null);
  const changeUsernameDebounceRef = useRef<number | null>(null);

  // Change Password Modal
  const [showChangePasswordSheet, setShowChangePasswordSheet] = useState(false);
  const [currPasswordInput, setCurrPasswordInput] = useState('');
  const [nextPasswordInput, setNextPasswordInput] = useState('');
  const [confirmNextPasswordInput, setConfirmNextPasswordInput] = useState('');
  const [showCurrPwd, setShowCurrPwd] = useState(false);
  const [showNextPwd, setShowNextPwd] = useState(false);
  const [showConfirmNextPwd, setShowConfirmNextPwd] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [changePasswordError, setChangePasswordError] = useState<string | null>(null);

  useEffect(() => {
    setDisplayName(profile?.displayName ?? '');
  }, [profile?.displayName]);

  useEffect(() => {
    let cancelled = false;
    if (!user?.email && !hasAdminSessionToken()) return;
    void fetchAdminAnalyticsSummary().then((summary) => {
      if (!cancelled && summary) setAdminAnalytics(summary);
    });
    return () => {
      cancelled = true;
    };
  }, [user?.email]);

  // Live username availability check for Link Account modal
  useEffect(() => {
    if (!showLinkAccountSheet) return;
    if (linkDebounceRef.current) window.clearTimeout(linkDebounceRef.current);

    const trimmed = linkUsernameInput.trim();
    if (!trimmed) {
      setLinkUsernameFeedback({ status: 'idle', message: '' });
      setCheckingLinkUsername(false);
      return;
    }

    const localVal = validateUsername(trimmed);
    if (!localVal.valid) {
      setLinkUsernameFeedback({
        status: 'invalid',
        message: localVal.message ? `Username is invalid — ${localVal.message}` : 'Username is invalid',
      });
      setCheckingLinkUsername(false);
      return;
    }

    const controller = new AbortController();
    setCheckingLinkUsername(true);
    setLinkUsernameFeedback({ status: 'idle', message: 'Checking availability...' });
    linkDebounceRef.current = window.setTimeout(async () => {
      try {
        const res = await apiCheckUsername(trimmed, controller.signal);
        if (controller.signal.aborted) return;
        if (res.networkError) {
          setLinkUsernameFeedback({
            status: 'invalid',
            message: res.message || 'Could not reach server to check username. Try again.',
          });
        } else if (res.available) {
          setLinkUsernameFeedback({ status: 'valid', message: '✓ Username available' });
        } else if (
          res.error === 'too_short' ||
          res.error === 'too_long' ||
          res.error === 'invalid_characters' ||
          res.error === 'reserved'
        ) {
          setLinkUsernameFeedback({
            status: 'invalid',
            message: res.message ? `Username is invalid — ${res.message}` : 'Username is invalid',
          });
        } else {
          setLinkUsernameFeedback({
            status: 'taken',
            message: '✗ Username already taken',
          });
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setLinkUsernameFeedback({
          status: 'invalid',
          message: 'Could not reach server to check username. Try again.',
        });
      } finally {
        if (!controller.signal.aborted) {
          setCheckingLinkUsername(false);
        }
      }
    }, 320);

    return () => {
      controller.abort();
      if (linkDebounceRef.current) window.clearTimeout(linkDebounceRef.current);
    };
  }, [linkUsernameInput, showLinkAccountSheet]);

  // Live username availability check for Change Username modal
  useEffect(() => {
    if (!showChangeUsernameSheet) return;
    if (changeUsernameDebounceRef.current) window.clearTimeout(changeUsernameDebounceRef.current);

    const trimmed = newUsernameInput.trim();
    if (!trimmed) {
      setNewUsernameFeedback({ status: 'idle', message: '' });
      setCheckingNewUsername(false);
      return;
    }

    const currentUsername = (profile?.username || user?.username || '').trim().toLowerCase();
    if (currentUsername && trimmed.toLowerCase() === currentUsername) {
      setNewUsernameFeedback({ status: 'valid', message: '✓ Updated casing available' });
      setCheckingNewUsername(false);
      return;
    }

    const localVal = validateUsername(trimmed);
    if (!localVal.valid) {
      setNewUsernameFeedback({
        status: 'invalid',
        message: localVal.message ? `Username is invalid — ${localVal.message}` : 'Username is invalid',
      });
      setCheckingNewUsername(false);
      return;
    }

    const controller = new AbortController();
    setCheckingNewUsername(true);
    setNewUsernameFeedback({ status: 'idle', message: 'Checking availability...' });
    changeUsernameDebounceRef.current = window.setTimeout(async () => {
      try {
        const res = await apiCheckUsername(trimmed, controller.signal);
        if (controller.signal.aborted) return;
        if (res.networkError) {
          setNewUsernameFeedback({
            status: 'invalid',
            message: res.message || 'Could not reach server to check username. Try again.',
          });
        } else if (res.available) {
          setNewUsernameFeedback({ status: 'valid', message: '✓ Username available' });
        } else if (
          res.error === 'too_short' ||
          res.error === 'too_long' ||
          res.error === 'invalid_characters' ||
          res.error === 'reserved'
        ) {
          setNewUsernameFeedback({
            status: 'invalid',
            message: res.message ? `Username is invalid — ${res.message}` : 'Username is invalid',
          });
        } else {
          setNewUsernameFeedback({
            status: 'taken',
            message: '✗ Username already taken',
          });
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setNewUsernameFeedback({
          status: 'invalid',
          message: 'Could not reach server to check username. Try again.',
        });
      } finally {
        if (!controller.signal.aborted) {
          setCheckingNewUsername(false);
        }
      }
    }, 320);

    return () => {
      controller.abort();
      if (changeUsernameDebounceRef.current) window.clearTimeout(changeUsernameDebounceRef.current);
    };
  }, [newUsernameInput, profile?.username, showChangeUsernameSheet, user?.username]);

  const linkPasswordStrength = useMemo(
    () => validatePasswordStrength(linkPasswordInput),
    [linkPasswordInput]
  );
  const nextPasswordStrength = useMemo(
    () => validatePasswordStrength(nextPasswordInput),
    [nextPasswordInput]
  );

  if (loadingData && !profile) {
    return (
      <div className="min-h-[100dvh] bg-[var(--ef-canvas)]">
        <SettingsSkeleton />
      </div>
    );
  }

  const activeUsername = profile?.username || user?.username || null;
  const hasPasswordCredentials = Boolean(activeUsername || user?.authProvider === 'password');
  const providerLabel =
    user?.authProvider === 'password' ? 'Username & Password' : 'Google Account';

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    const trimmed = displayName.trim();
    if (!trimmed) {
      showToast(tx('c.setNameEmptyErr'));
      return;
    }
    setSavingName(true);
    try {
      await updateProfile({ displayName: trimmed });
      showToast(tx('c.setNameUpdated'));
    } finally {
      setSavingName(false);
    }
  };

  const handleLinkAccountSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLinkError(null);

    if (linkUsernameFeedback.status !== 'valid') {
      setLinkError(linkUsernameFeedback.message || 'Please choose an available username.');
      return;
    }
    if (!linkPasswordStrength.valid) {
      setLinkError(linkPasswordStrength.feedback[0] || 'Password does not meet security requirements.');
      return;
    }
    if (linkPasswordInput !== linkConfirmPassword) {
      setLinkError('Passwords do not match.');
      return;
    }

    setLinkingAccount(true);
    try {
      const res = await linkUsername(linkUsernameInput.trim(), linkPasswordInput);
      setCreatedRecoveryKeyModal(res.recoveryKey);
      setLinkUsernameInput('');
      setLinkPasswordInput('');
      setLinkConfirmPassword('');
      setLinkUsernameFeedback({ status: 'idle', message: '' });
    } catch (err: unknown) {
      setLinkError(err instanceof Error ? err.message : 'Unable to create login credentials.');
    } finally {
      setLinkingAccount(false);
    }
  };

  const handleChangeUsernameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setChangeUsernameError(null);

    if (newUsernameFeedback.status !== 'valid') {
      setChangeUsernameError(newUsernameFeedback.message || 'Please choose an available username.');
      return;
    }
    if (!usernameCurrentPassword) {
      setChangeUsernameError('Enter your current password to confirm.');
      return;
    }

    setChangingUsername(true);
    try {
      await changeUsername(newUsernameInput.trim(), usernameCurrentPassword);
      setShowChangeUsernameSheet(false);
      setNewUsernameInput('');
      setUsernameCurrentPassword('');
      setNewUsernameFeedback({ status: 'idle', message: '' });
    } catch (err: unknown) {
      setChangeUsernameError(err instanceof Error ? err.message : 'Unable to change username.');
    } finally {
      setChangingUsername(false);
    }
  };

  const handleChangePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setChangePasswordError(null);

    if (!currPasswordInput) {
      setChangePasswordError('Please enter your current password.');
      return;
    }
    if (!nextPasswordStrength.valid) {
      setChangePasswordError(nextPasswordStrength.feedback[0] || 'New password is too weak.');
      return;
    }
    if (nextPasswordInput !== confirmNextPasswordInput) {
      setChangePasswordError('New passwords do not match.');
      return;
    }

    setChangingPassword(true);
    try {
      await changePassword(currPasswordInput, nextPasswordInput);
      setShowChangePasswordSheet(false);
      setCurrPasswordInput('');
      setNextPasswordInput('');
      setConfirmNextPasswordInput('');
    } catch (err: unknown) {
      setChangePasswordError(err instanceof Error ? err.message : 'Unable to update password.');
    } finally {
      setChangingPassword(false);
    }
  };

  const handleExportJson = () => {
    const json = exportAllDataJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `habimora-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast(tx('c.setBackupExported'));
  };

  const copyRecoveryKey = (key: string) => {
    try {
      void navigator.clipboard.writeText(key);
      setCopiedRecoveryKey(true);
      setTimeout(() => setCopiedRecoveryKey(false), 2400);
    } catch {
      // Ignore clipboard error
    }
  };

  const initials = (profile?.displayName || activeUsername || 'H').slice(0, 1).toUpperCase();

  return (
    <div className={`min-h-[100dvh] bg-[var(--ef-canvas)] ${embedded ? 'pb-nav' : 'pb-14'}`}>
      <header className="sticky top-0 z-20 bg-[var(--ef-canvas)]/90 backdrop-blur-md pt-safe px-safe border-b border-[var(--ef-border)]/70">
        <div className="max-w-md lg:max-w-2xl mx-auto px-5 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {!embedded && (
              <button
                type="button"
                onClick={onClose}
                aria-label={tx('screens.backToDashboard')}
                className="tap-press w-10 h-10 rounded-full border border-[var(--ef-border)] bg-[var(--ef-surface)] flex items-center justify-center text-[var(--ef-ink)]"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <div>
              <h1 className="font-editorial text-[22px] font-semibold leading-tight text-[var(--ef-ink)]">
                {embedded ? 'Profile & Settings' : 'Settings'}
              </h1>
              <p className="text-[11px] text-[var(--ef-ink-secondary)]">
                {!isOnline
                  ? 'Offline — changes queued locally'
                  : syncState === 'syncing'
                  ? 'Syncing changes…'
                  : pendingOpsCount > 0
                  ? `${pendingOpsCount} pending sync`
                  : 'All changes synced'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setConfirmSignOut(true)}
            className="tap-press inline-flex items-center gap-1.5 px-3.5 min-h-[36px] rounded-full border border-[var(--ef-border)] text-xs font-medium text-[var(--ef-ink-secondary)] hover:text-[var(--ef-coral)]"
          >
            <LogOut className="w-3.5 h-3.5" />
            {tx('c.signOut')}
          </button>
        </div>
      </header>

      <main className="max-w-md lg:max-w-2xl mx-auto px-5 pt-5 space-y-5">
        {/* Account & Profile */}
        <section className="rounded-[24px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-5 space-y-4">
          <div className="flex items-center gap-3.5">
            {user?.photoURL ? (
              <img
                src={user.photoURL}
                alt={profile?.displayName || 'Profile'}
                className="w-12 h-12 rounded-full object-cover border border-[var(--ef-border)]"
                referrerPolicy="no-referrer"
              />
            ) : (
              <div className="w-12 h-12 rounded-full bg-[var(--ef-elevated)] border border-[var(--ef-border)] flex items-center justify-center font-editorial text-lg font-semibold text-[var(--ef-ink)]">
                {initials}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold text-[var(--ef-ink)] truncate">
                  {profile?.displayName || 'Habimora User'}
                </h2>
                {activeUsername && (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-[var(--ef-elevated)] border border-[var(--ef-border)] text-[var(--ef-coral)]">
                    @{activeUsername}
                  </span>
                )}
              </div>
              <p className="text-xs text-[var(--ef-ink-secondary)] truncate">
                {providerLabel}
                {user?.email ? ` · ${user.email}` : ''}
              </p>
            </div>
          </div>

          <form onSubmit={handleSaveName} className="flex gap-2">
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              maxLength={LIMITS.DISPLAY_NAME_MAX}
              placeholder={tx('screens.displayName')}
              aria-label={tx('screens.displayName')}
              className="flex-1 min-h-[42px] rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-elevated)] px-3.5 text-sm text-[var(--ef-ink)] focus:outline-hidden focus:border-[var(--ef-coral)]"
            />
            <button
              type="submit"
              disabled={savingName || !displayName.trim() || displayName.trim() === profile?.displayName}
              className="tap-press px-4 min-h-[42px] rounded-2xl bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-xs font-semibold disabled:opacity-50"
            >
              {savingName ? 'Saving…' : 'Save'}
            </button>
          </form>

          {/* Username & Password Security */}
          <div className="pt-2 border-t border-[var(--ef-border)]/70 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-[var(--ef-coral)]" />
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--ef-ink-secondary)]">
                  {tx('c.setLoginTitle')}
                </h3>
              </div>
              {hasPasswordCredentials && (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--ef-sage)]">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Enabled
                </span>
              )}
            </div>

            {!hasPasswordCredentials ? (
              <div className="rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-elevated)] p-3.5 space-y-3">
                <p className="text-xs text-[var(--ef-ink-secondary)] leading-relaxed">
                  Create a unique username and hashed password so you can also sign in to your account without Google or Apple.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setLinkError(null);
                    setCreatedRecoveryKeyModal(null);
                    setShowLinkAccountSheet(true);
                  }}
                  className="tap-press w-full min-h-[42px] rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-xs font-semibold flex items-center justify-center gap-2"
                >
                  <UserPlus className="w-4 h-4" />
                  {tx('c.setCreateLogin')}
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                {activeUsername && (
                  <div className="flex items-center justify-between rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-elevated)] px-3.5 py-2.5">
                    <span className="text-xs text-[var(--ef-ink-secondary)]">{tx('f.setSignedInUser')}</span>
                    <span className="text-xs font-semibold text-[var(--ef-ink)]">@{activeUsername}</span>
                  </div>
                )}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setChangeUsernameError(null);
                      setNewUsernameInput(activeUsername || '');
                      setUsernameCurrentPassword('');
                      setShowChangeUsernameSheet(true);
                    }}
                    className="tap-press min-h-[42px] rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-elevated)] px-3 text-xs font-medium text-[var(--ef-ink)] flex items-center justify-center gap-1.5 hover:border-[var(--ef-coral)]"
                  >
                    <UserCheck className="w-3.5 h-3.5 text-[var(--ef-coral)]" />
                    {tx('c.setChangeUser')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setChangePasswordError(null);
                      setCurrPasswordInput('');
                      setNextPasswordInput('');
                      setConfirmNextPasswordInput('');
                      setShowChangePasswordSheet(true);
                    }}
                    className="tap-press min-h-[42px] rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-elevated)] px-3 text-xs font-medium text-[var(--ef-ink)] flex items-center justify-center gap-1.5 hover:border-[var(--ef-coral)]"
                  >
                    <Lock className="w-3.5 h-3.5 text-[var(--ef-coral)]" />
                    {tx('c.setChangePass')}
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Appearance & Schedule Preferences */}
        <section className="rounded-[24px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-5 space-y-4">
          <h2 className="font-editorial text-lg font-semibold text-[var(--ef-ink)]">
            Appearance & Rhythm
          </h2>

          <div className="space-y-2">
            <span className="text-xs font-medium text-[var(--ef-ink-secondary)] block">{tx('c.setTheme')}</span>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'dark', label: 'Dark', icon: <Moon className="w-3.5 h-3.5" /> },
                  { id: 'light', label: 'Light', icon: <Sun className="w-3.5 h-3.5" /> },
                  { id: 'system', label: 'System', icon: <Monitor className="w-3.5 h-3.5" /> },
                ] as Array<{ id: ThemePreference; label: string; icon: React.ReactNode }>
              ).map((opt) => {
                const active = theme === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setTheme(opt.id);
                      void updateProfile({ theme: opt.id });
                    }}
                    className={`tap-press min-h-[42px] rounded-2xl border text-xs font-medium flex items-center justify-center gap-1.5 transition-colors ${
                      active
                        ? 'border-[var(--ef-coral)] bg-[var(--ef-elevated)] text-[var(--ef-ink)]'
                        : 'border-[var(--ef-border)] text-[var(--ef-ink-secondary)]'
                    }`}
                  >
                    {opt.icon}
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-1">
            <div className="space-y-1.5">
              <span className="text-xs font-medium text-[var(--ef-ink-secondary)] block">{tx('f.setWeekStartsOn')}</span>
              <div className="grid grid-cols-2 gap-1.5">
                {[
                  { value: 1 as const, label: 'Mon' },
                  { value: 0 as const, label: 'Sun' },
                ].map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => void updateProfile({ weekStartsOn: opt.value })}
                    className={`tap-press min-h-[38px] rounded-xl border text-xs font-medium ${
                      profile?.weekStartsOn === opt.value
                        ? 'border-[var(--ef-coral)] bg-[var(--ef-elevated)] text-[var(--ef-ink)]'
                        : 'border-[var(--ef-border)] text-[var(--ef-ink-secondary)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-xs font-medium text-[var(--ef-ink-secondary)] block">
                Rest days / week
              </span>
              <div className="grid grid-cols-4 gap-1">
                {[0, 1, 2, 3].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => void updateProfile({ restDaysPerWeek: n })}
                    className={`tap-press min-h-[38px] rounded-xl border text-xs font-medium tabular-nums ${
                      (profile?.restDaysPerWeek ?? 1) === n
                        ? 'border-[var(--ef-coral)] bg-[var(--ef-elevated)] text-[var(--ef-ink)]'
                        : 'border-[var(--ef-border)] text-[var(--ef-ink-secondary)]'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-elevated)] px-3.5 py-2.5 flex items-center justify-between text-xs">
            <span className="text-[var(--ef-ink-secondary)]">{tx('f.setStreakProtections')}</span>
            <span className="font-semibold text-[var(--ef-ink)] tabular-nums">
              {profile?.streakProtectionsRemaining ?? 0}
            </span>
          </div>
        </section>

        {/* Celebrations & Confetti Preferences */}
        <section className="rounded-[24px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-5 space-y-3">
          <div className="flex items-center gap-2">
            <PartyPopper className="w-4 h-4 text-[var(--ef-coral)]" />
            <h2 className="font-editorial text-lg font-semibold text-[var(--ef-ink)]">
              Celebrations & Confetti
            </h2>
          </div>

          <label className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-elevated)] px-3.5 py-3 cursor-pointer">
            <div className="min-w-0">
              <span className="text-sm font-medium text-[var(--ef-ink)] block">{tx('f.setEnableConfetti')}</span>
              <span className="text-[11px] text-[var(--ef-ink-secondary)] block">
                Celebrates habits, streaks, workouts, goals, focus & PR milestones
              </span>
            </div>
            <input
              type="checkbox"
              checked={celebrationPrefs.enabled}
              onChange={(e) =>
                void updateProfile({
                  celebrationPrefs: { ...DEFAULT_CELEBRATION_PREFS, ...celebrationPrefs, enabled: e.target.checked },
                })
              }
              className="w-4 h-4 accent-[var(--ef-coral)] shrink-0"
            />
          </label>

          <div className="space-y-1.5">
            <span className="text-xs font-medium text-[var(--ef-ink-secondary)] block">{tx('f.setConfettiIntensity')}</span>
            <div className="grid grid-cols-2 gap-2">
              {(['subtle', 'full'] as const).map((level) => (
                <button
                  key={level}
                  type="button"
                  onClick={() =>
                    void updateProfile({
                      celebrationPrefs: { ...DEFAULT_CELEBRATION_PREFS, ...celebrationPrefs, intensity: level },
                    })
                  }
                  className={`tap-press min-h-[38px] rounded-xl border text-xs font-medium capitalize ${
                    celebrationPrefs.intensity === level
                      ? 'border-[var(--ef-coral)] bg-[var(--ef-elevated)] text-[var(--ef-ink)]'
                      : 'border-[var(--ef-border)] text-[var(--ef-ink-secondary)]'
                  }`}
                >
                  {level}
                </button>
              ))}
            </div>
          </div>

          <label className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-elevated)] px-3.5 py-2.5 cursor-pointer">
            <div className="min-w-0">
              <span className="text-xs font-medium text-[var(--ef-ink)] block">{tx('f.setChimes')}</span>
              <span className="text-[11px] text-[var(--ef-ink-secondary)] block">
                Soft harmonic Web Audio tones calibrated by achievement level
              </span>
            </div>
            <input
              type="checkbox"
              checked={celebrationPrefs.soundEnabled}
              onChange={(e) =>
                void updateProfile({
                  celebrationPrefs: { ...DEFAULT_CELEBRATION_PREFS, ...celebrationPrefs, soundEnabled: e.target.checked },
                })
              }
              className="w-4 h-4 accent-[var(--ef-coral)] shrink-0"
            />
          </label>

          <div className="flex items-center gap-2 pt-1">
            {(['micro', 'standard', 'major'] as const).map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => previewCelebration(lvl)}
                className="tap-press flex-1 min-h-[36px] rounded-full border border-[var(--ef-border)] bg-[var(--ef-elevated)] text-[11px] font-medium capitalize"
              >
                {tx('c.setPreviewLvl', { level: lvl })}
              </button>
            ))}
          </div>
        </section>

        {/* Workouts & Fitness Units */}
        <section className="rounded-[24px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Dumbbell className="w-4 h-4 text-[var(--ef-coral)]" />
            <h2 className="font-editorial text-lg font-semibold text-[var(--ef-ink)]">
              Workouts & Training
            </h2>
          </div>

          <div className="space-y-1.5">
            <span className="text-xs font-medium text-[var(--ef-ink-secondary)] block">{tx('f.setWeightUnit')}</span>
            <div className="grid grid-cols-2 gap-2">
              {(['kg', 'lbs'] as const).map((u) => (
                <button
                  key={u}
                  type="button"
                  onClick={() => void updateProfile({ weightUnit: u })}
                  className={`tap-press min-h-[38px] rounded-xl border text-xs font-semibold uppercase ${
                    (profile?.weightUnit ?? 'kg') === u
                      ? 'border-[var(--ef-coral)] bg-[var(--ef-elevated)] text-[var(--ef-ink)]'
                      : 'border-[var(--ef-border)] text-[var(--ef-ink-secondary)]'
                  }`}
                >
                  {u === 'kg' ? 'Kilograms (kg)' : 'Pounds (lbs)'}
                </button>
              ))}
            </div>
          </div>

          <label className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-elevated)] px-3.5 py-2.5 cursor-pointer">
            <div className="min-w-0">
              <span className="text-xs font-medium text-[var(--ef-ink)] inline-flex items-center gap-1.5">
                <Award className="w-3.5 h-3.5 text-[var(--hm-gold)]" />
                Personal Record (PR) Alerts
              </span>
              <span className="text-[11px] text-[var(--ef-ink-secondary)] block">
                Celebrate newly broken exercise weight, volume, or rep records
              </span>
            </div>
            <input
              type="checkbox"
              checked={profile?.prNotificationsEnabled !== false}
              onChange={(e) => void updateProfile({ prNotificationsEnabled: e.target.checked })}
              className="w-4 h-4 accent-[var(--ef-coral)] shrink-0"
            />
          </label>

          {habits.some((h) => h.status === 'active') && (
            <div className="space-y-1.5">
              <label htmlFor="linked-workout-habit" className="text-xs font-medium text-[var(--ef-ink-secondary)] block">
                Auto-sync Completed Workouts to Habit
              </label>
              <select
                id="linked-workout-habit"
                value={profile?.linkedWorkoutHabitId ?? ''}
                onChange={(e) =>
                  void updateProfile({ linkedWorkoutHabitId: e.target.value ? e.target.value : null })
                }
                className="w-full min-h-[40px] rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-elevated)] px-3 text-xs text-[var(--ef-ink)]"
              >
                <option value="">{tx('f.setAskWorkout')}</option>
                {habits
                  .filter((h) => h.status === 'active')
                  .map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name}
                    </option>
                  ))}
              </select>
            </div>
          )}
        </section>

        {/* Wellness, Reminders & Widgets */}
        <section className="rounded-[24px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-5 space-y-2.5">
          <h2 className="font-editorial text-lg font-semibold text-[var(--ef-ink)] pb-1">
            {tx('screens.wellnessAlertsTitle')}
          </h2>

          <button
            type="button"
            onClick={() => setWellnessOpen(true)}
            className="tap-press w-full rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-elevated)] px-3.5 py-3 flex items-center justify-between text-start"
          >
            <div className="flex items-center gap-3 min-w-0">
              <HeartPulse className="w-4 h-4 text-[var(--ef-coral)] shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-medium text-[var(--ef-ink)]">{tx('screens.wellnessTargets')}</p>
                <p className="text-[11px] text-[var(--ef-ink-secondary)] truncate">
                  {formatNumber(wellnessProfile.dailyWaterGoalMl)} ml {tx('wellnessUI.tabWater').toLowerCase()} · {formatNumber(wellnessProfile.dailyStepGoal)} {tx('wellnessUI.tabSteps').toLowerCase()}
                </p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-[var(--ef-ink-muted)] shrink-0 hm-rtl-flip" />
          </button>

          <button
            type="button"
            onClick={() => setRemindersOpen(true)}
            className="tap-press w-full rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-elevated)] px-3.5 py-3 flex items-center justify-between text-start"
          >
            <div className="flex items-center gap-3 min-w-0">
              <Bell className="w-4 h-4 text-[var(--ef-coral)] shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-medium text-[var(--ef-ink)]">{tx('f.setRemindersQuiet')}</p>
                <p className="text-[11px] text-[var(--ef-ink-secondary)]">
                  {tx('c.setNotifSub')}
                </p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-[var(--ef-ink-muted)] shrink-0 hm-rtl-flip" />
          </button>

          <button
            type="button"
            onClick={() => setWidgetsOpen(true)}
            className="tap-press w-full rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-elevated)] px-3.5 py-3 flex items-center justify-between text-start"
          >
            <div className="flex items-center gap-3 min-w-0">
              <LayoutGrid className="w-4 h-4 text-[var(--ef-coral)] shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-medium text-[var(--ef-ink)]">{tx('f.setWidgetsPreview')}</p>
                <p className="text-[11px] text-[var(--ef-ink-secondary)]">
                  {tx('c.setWidgetSub')}
                </p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-[var(--ef-ink-muted)] shrink-0" />
          </button>
        </section>

        {/* AI Coach & Context Privacy */}
        <section className="rounded-[24px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[var(--ef-coral)]" />
            <h2 className="font-editorial text-lg font-semibold text-[var(--ef-ink)]">
              AI Coach & Privacy
            </h2>
          </div>

          {(
            [
              {
                key: 'aiCoachingEnabled',
                label: 'Enable Habimora AI Coach',
                hint: 'Turn personalized reviews and suggestions on or off',
                value: profile?.aiCoachingEnabled ?? true,
              },
              {
                key: 'aiAllowHabitContext',
                label: 'Share habit stats with AI Coach',
                hint: 'Habit names, completion rates, and streak summaries',
                value: profile?.aiAllowHabitContext ?? true,
              },
              {
                key: 'aiAllowJournalContext',
                label: 'Include journal reflection cues',
                hint: 'Opt-in only — private entries stay excluded by default',
                value: profile?.aiAllowJournalContext ?? false,
              },
              {
                key: 'aiAllowHealthContext',
                label: 'Include anonymized medication adherence %',
                hint: 'Numeric percentage only — medication names are never sent',
                value: profile?.aiAllowHealthContext ?? false,
              },
            ] as const
          ).map((item) => (
            <label
              key={item.key}
              className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-elevated)] px-3.5 py-3 cursor-pointer"
            >
              <div className="min-w-0">
                <span className="text-sm font-medium text-[var(--ef-ink)] block">{item.label}</span>
                <span className="text-[11px] text-[var(--ef-ink-secondary)] block">{item.hint}</span>
              </div>
              <input
                type="checkbox"
                checked={item.value}
                onChange={(e) => void updateProfile({ [item.key]: e.target.checked })}
                className="w-4 h-4 accent-[var(--ef-coral)] shrink-0"
              />
            </label>
          ))}
        </section>

        {/* Membership & Install */}
        <section className="rounded-[24px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-editorial text-lg font-semibold text-[var(--ef-ink)]">
                Membership &amp; App
              </h2>
              <p className="text-xs text-[var(--ef-ink-secondary)]">
                Current access: <strong className="text-[var(--ef-ink)]">{tx('f.setAllFree')}</strong>
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSubscriptionOpen(true)}
              className="tap-press inline-flex items-center gap-1.5 px-3.5 min-h-[38px] rounded-full border border-[var(--ef-border)] bg-[var(--ef-elevated)] text-xs font-medium text-[var(--ef-ink)]"
            >
              <CreditCard className="w-3.5 h-3.5 text-[var(--ef-coral)]" />
              View membership
            </button>
          </div>

          <PWAInstallButton />
        </section>

        {/* Blocked Users (Safety) */}
        {blockedUsers.length > 0 && (
          <section className="rounded-[24px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-5 space-y-3">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-[var(--ef-coral)]" />
              <h2 className="font-editorial text-lg font-semibold text-[var(--ef-ink)]">
                Blocked Accounts ({blockedUsers.length})
              </h2>
            </div>
            <div className="space-y-2">
              {blockedUsers.map((b) => (
                <div
                  key={b.blockedUserId}
                  className="flex items-center justify-between rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-elevated)] px-3.5 py-2.5"
                >
                  <span className="text-xs font-medium text-[var(--ef-ink)]">{b.displayName}</span>
                  <button
                    type="button"
                    onClick={() => void unblockAccount(b.blockedUserId)}
                    className="tap-press text-xs font-medium text-[var(--ef-coral)] hover:underline"
                  >
                    {tx('c.setUnblock')}
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Legal, Cookies & Diagnostics */}
        <section className="rounded-[24px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Shield className="w-4 h-4 text-[var(--ef-coral)]" />
              <h2 className="font-editorial text-lg font-semibold text-[var(--ef-ink)]">
                {tx('c.setLegalCookies')}
              </h2>
            </div>
            <span className="text-[11px] text-[var(--ef-ink-muted)]">v{LEGAL_POLICY_VERSION}</span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {(
              [
                { id: 'terms' as LegalDocId, label: 'Terms of Service' },
                { id: 'privacy' as LegalDocId, label: 'Privacy Policy' },
                { id: 'cookies' as LegalDocId, label: 'Cookie Policy' },
              ]
            ).map((doc) => (
              <button
                key={doc.id}
                type="button"
                onClick={() => onOpenLegal(doc.id)}
                className="tap-press min-h-[40px] rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-elevated)] px-3 text-xs font-medium text-[var(--ef-ink)] flex items-center gap-1.5"
              >
                <FileText className="w-3.5 h-3.5 text-[var(--ef-coral)]" />
                {doc.label}
              </button>
            ))}
            <button
              type="button"
              onClick={onOpenCookiePrefs}
              className="tap-press min-h-[40px] rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-elevated)] px-3 text-xs font-medium text-[var(--ef-ink)] flex items-center gap-1.5"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-[var(--ef-coral)]" />
              Cookie Preferences
            </button>
          </div>

          <label className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-elevated)] px-3.5 py-2.5 cursor-pointer">
            <div className="min-w-0">
              <span className="text-xs font-medium text-[var(--ef-ink)] block">
                {tx('c.setOptOutAnalytics')}
              </span>
              <span className="text-[11px] text-[var(--ef-ink-secondary)] block">
                Overrides browser consent to disable anonymous event metrics
              </span>
            </div>
            <input
              type="checkbox"
              checked={profile?.analyticsOptOut === true}
              onChange={(e) => void updateProfile({ analyticsOptOut: e.target.checked })}
              className="w-4 h-4 accent-[var(--ef-coral)] shrink-0"
            />
          </label>

          {/* App Preferences: Language, Help & Version */}
          <div className="pt-1 space-y-2 border-t border-[var(--ef-border)]/70">
            <div className="flex items-center justify-between rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-elevated)] px-3.5 py-2.5 text-xs">
              <span className="flex items-center gap-2 font-medium text-[var(--ef-ink)]">
                <Globe className="w-4 h-4 text-[var(--ef-coral)]" />
                {t('settings.language')}
              </span>
              <select
                value={language}
                aria-label={t('settings.language')}
                onChange={(e) => {
                  const val = e.target.value as AppLanguage;
                  setLanguage(val);
                  showToast(t('settings.languageUpdated', { lang: val }));
                }}
                className="bg-transparent text-xs font-medium text-[var(--ef-ink-secondary)] focus:outline-hidden"
              >
                {SUPPORTED_LANGUAGES.map((lang) => (
                  <option key={lang} value={lang}>
                    {lang}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => setReviewOpen(true)}
              className="tap-press w-full rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-elevated)] px-3.5 py-2.5 flex items-center justify-between text-xs font-medium text-[var(--ef-ink)]"
            >
              <span className="flex items-center gap-2">
                <Star className="w-4 h-4 text-[var(--ef-amber)]" />
                {t('settings.rateReview')}
              </span>
              <ChevronRight className="w-4 h-4 text-[var(--ef-ink-muted)]" />
            </button>

            <button
              type="button"
              onClick={() => setHelpOpen(true)}
              className="tap-press w-full rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-elevated)] px-3.5 py-2.5 flex items-center justify-between text-xs font-medium text-[var(--ef-ink)]"
            >
              <span className="flex items-center gap-2">
                <HelpCircle className="w-4 h-4 text-[var(--ef-coral)]" />
                Help & Support FAQ
              </span>
              <ChevronRight className="w-4 h-4 text-[var(--ef-ink-muted)]" />
            </button>

            <div className="flex items-center justify-between px-1 text-[11px] text-[var(--ef-ink-muted)]">
              <span>Habimora Version</span>
              <span className="tabular-nums font-mono">1.2.0 (build 2026.12)</span>
            </div>

            {!adminAnalytics && (
              <button
                type="button"
                onClick={() => setAdminDashboardOpen(true)}
                className="tap-press w-full min-h-[40px] rounded-2xl border border-[var(--ef-border)]/70 bg-transparent px-3.5 py-2 flex items-center justify-between text-[11px] font-medium text-[var(--ef-ink-muted)] hover:text-[var(--ef-ink-secondary)] hover:border-[var(--ef-border)] transition-colors"
              >
                <span className="flex items-center gap-2">
                  <Lock className="w-3.5 h-3.5" />
                  {tx('c.setAdminSignIn')}
                </span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Admin-only Console & Launch Readiness (strictly verified admin session or owner Gmail) */}
          {adminAnalytics && (
            <div className="pt-2 space-y-2 border-t border-[var(--ef-border)]/70">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ef-sage)] px-1">
                Owner Admin Controls
              </div>
              <button
                type="button"
                onClick={() => setAdminDashboardOpen(true)}
                className="tap-press w-full rounded-2xl border border-[var(--ef-sage)]/45 bg-[var(--ef-sage)]/10 px-3.5 py-3 flex items-center justify-between text-xs font-semibold text-[var(--ef-ink)]"
              >
                <span className="flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-[var(--ef-sage)]" />
                  Admin Dashboard (Live Users & Graphs)
                </span>
                <span className="text-[11px] text-[var(--ef-sage)] tabular-nums">
                  DAU {adminAnalytics.dau} · WAU {adminAnalytics.wau}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setReadinessOpen(true)}
                className="tap-press w-full rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-elevated)] px-3.5 py-2.5 flex items-center justify-between text-xs font-medium text-[var(--ef-ink)]"
              >
                <span className="flex items-center gap-2">
                  <ClipboardCheck className="w-4 h-4 text-[var(--ef-coral)]" />
                  {tx('c.setLaunchStatus')}
                </span>
                <ChevronRight className="w-4 h-4 text-[var(--ef-ink-muted)]" />
              </button>

              <button
                type="button"
                onClick={() => setShowAdminAnalytics((v) => !v)}
                className="tap-press w-full rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-elevated)] px-3.5 py-2.5 flex items-center justify-between text-xs font-medium text-[var(--ef-ink)]"
              >
                <span className="flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-[var(--ef-coral)]" />
                  Quick Metrics Snapshot
                </span>
                <ChevronRight className={`w-4 h-4 text-[var(--ef-ink-muted)] transition-transform ${showAdminAnalytics ? 'rotate-90' : ''}`} />
              </button>
              {showAdminAnalytics && (
                <div className="rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-elevated)] p-3.5 text-xs space-y-1.5 text-[var(--ef-ink-secondary)]">
                  <div className="flex justify-between">
                    <span>DAU / WAU / MAU</span>
                    <span className="font-semibold text-[var(--ef-ink)] tabular-nums">
                      {adminAnalytics.dau} / {adminAnalytics.wau} / {adminAnalytics.mau}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>{tx('f.setOnbCompletion')}</span>
                    <span className="font-semibold text-[var(--ef-ink)] tabular-nums">
                      {adminAnalytics.onboarding.completionRate}% ({adminAnalytics.onboarding.completed}/{adminAnalytics.onboarding.started})
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>{tx('f.setTotalEvents30d')}</span>
                    <span className="font-semibold text-[var(--ef-ink)] tabular-nums">{adminAnalytics.totalEvents}</span>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>

        {/* Sync, Export & Delete Data */}
        <section className="rounded-[24px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-5 space-y-3">
          <h2 className="font-editorial text-lg font-semibold text-[var(--ef-ink)]">{tx('f.setYourData')}</h2>

          {lastSyncError && (
            <p className="text-xs text-[var(--ef-coral)] bg-[var(--ef-coral)]/10 border border-[var(--ef-coral)]/25 rounded-xl px-3 py-2">
              {tx('c.setLastSyncIssue', { error: lastSyncError })}
            </p>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => void triggerSyncNow()}
              className="tap-press min-h-[42px] rounded-full border border-[var(--ef-border)] bg-[var(--ef-elevated)] px-3 text-xs font-medium text-[var(--ef-ink)] flex items-center justify-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncState === 'syncing' ? 'animate-spin' : ''}`} />
              {tx('c.setSyncNow')}
            </button>
            <button
              type="button"
              onClick={handleExportJson}
              className="tap-press min-h-[42px] rounded-full border border-[var(--ef-border)] bg-[var(--ef-elevated)] px-3 text-xs font-medium text-[var(--ef-ink)] flex items-center justify-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              {tx('c.setExportJson')}
            </button>
          </div>

          <button
            type="button"
            disabled={deleting}
            onClick={() => setConfirmDelete(true)}
            className="tap-press w-full min-h-[44px] rounded-full border border-[#A64236]/40 bg-[#A64236]/10 text-[#E07A6B] text-xs font-semibold flex items-center justify-center gap-2 disabled:opacity-50"
          >
            <Trash2 className="w-4 h-4" />
            {deleting ? 'Deleting account data…' : 'Delete all my Habimora data'}
          </button>
        </section>
      </main>

      {/* Feature Sheets & Confirm Dialogs */}
      <SubscriptionSheet open={subscriptionOpen} onClose={() => setSubscriptionOpen(false)} />
      <RemindersSheet open={remindersOpen} onClose={() => setRemindersOpen(false)} />
      <WellnessProfileSheet open={wellnessOpen} onClose={() => setWellnessOpen(false)} />
      <WidgetShowcaseSheet open={widgetsOpen} onClose={() => setWidgetsOpen(false)} />
      <RateReviewSheet
        open={reviewOpen}
        onClose={() => setReviewOpen(false)}
        defaultLabel={user?.username ? `@${user.username}` : profile?.displayName}
        onSubmitted={() => showToast(tx('c.setThanksRating'))}
      />
      <AdminDashboardSheet
        open={adminDashboardOpen}
        onClose={() => setAdminDashboardOpen(false)}
        onOpenLaunchReadiness={() => {
          setAdminDashboardOpen(false);
          setReadinessOpen(true);
        }}
        onAuthChange={(authorized) => {
          if (authorized) {
            void fetchAdminAnalyticsSummary().then((summary) => setAdminAnalytics(summary));
          } else {
            setAdminAnalytics(null);
          }
        }}
      />
      {adminAnalytics && (
        <LaunchReadinessModal open={readinessOpen} onClose={() => setReadinessOpen(false)} />
      )}

      {helpOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4"
          onClick={() => setHelpOpen(false)}
        >
          <div
            className="w-full sm:max-w-md max-h-[82dvh] flex flex-col rounded-t-[28px] sm:rounded-[28px] hm-squircle border border-[var(--ef-border)] bg-[var(--ef-surface)] p-5 space-y-4 overflow-y-auto hm-scroll hm-sheet-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-editorial text-lg font-semibold text-[var(--ef-ink)]">{tx('f.setHelpFaq')}</h3>
              <button
                type="button"
                onClick={() => setHelpOpen(false)}
                aria-label={tx('f.setCloseHelpAria')}
                className="tap-press w-9 h-9 rounded-full border border-[var(--ef-border)] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs text-[var(--ef-ink-secondary)] leading-relaxed">
              <div className="rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-elevated)] p-3.5 space-y-1">
                <div className="font-semibold text-[var(--ef-ink)]">How do steps & sleep tracking work?</div>
                <p>Use Live Step Tracking (with device motion) or quick-add step buttons in Wellness. Tap “I&apos;m sleeping now” to lock the sleep screen and slide “Woken Up” in the morning to calculate exact hours.</p>
              </div>
              <div className="rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-elevated)] p-3.5 space-y-1">
                <div className="font-semibold text-[var(--ef-ink)]">Can I use Habimora offline?</div>
                <p>Yes. Habits, workouts, sleep timer, and journal drafts work offline and sync automatically when your connection returns.</p>
              </div>
              <div className="rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-elevated)] p-3.5 space-y-1">
                <div className="font-semibold text-[var(--ef-ink)]">Can I log in with both Google and username/password?</div>
                <p>Yes. If you signed in with Google first, go to Account Security above to add a username and hashed password.</p>
              </div>
              <div className="rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-elevated)] p-3.5 space-y-1">
                <div className="font-semibold text-[var(--ef-ink)]">How do I delete my account or export my data?</div>
                <p>Scroll to “Your Data” below to export everything as JSON or permanently delete all of your Habimora data.</p>
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmSignOut}
        title={tx('f.setSignOutTitle')}
        description={tx('c.setSignOutDesc')}
        confirmLabel={tx('c.signOut')}
        onCancel={() => setConfirmSignOut(false)}
        onConfirm={() => {
          setConfirmSignOut(false);
          void signOutUser();
        }}
      />

      <ConfirmDialog
        open={confirmDelete}
        title={tx('f.setDeleteAllTitle')}
        description={tx('c.setDeleteDesc')}
        confirmLabel={tx('c.setDeleteAllBtn')}
        destructive
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => {
          setConfirmDelete(false);
          setDeleting(true);
          void deleteAccountData().finally(() => setDeleting(false));
        }}
      />

      {/* Create Username & Password for Google/Apple Users Modal */}
      {showLinkAccountSheet && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="link-account-title"
        >
          <div className="w-full max-w-sm rounded-[24px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 id="link-account-title" className="font-editorial text-lg font-semibold text-[var(--ef-ink)]">
                Create Login Credentials
              </h3>
              <button
                type="button"
                aria-label={t('action.close')}
                onClick={() => {
                  setShowLinkAccountSheet(false);
                  setCreatedRecoveryKeyModal(null);
                }}
                className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--ef-ink-secondary)] hover:bg-[var(--ef-elevated)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {createdRecoveryKeyModal ? (
              <div className="space-y-4">
                <div className="p-3.5 rounded-xl border border-[var(--ef-border)] bg-[var(--ef-elevated)] space-y-2">
                  <span className="text-xs font-medium text-[var(--ef-sage)] block">
                    {tx('c.setCredsCreated')}
                  </span>
                  <p className="text-xs text-[var(--ef-ink-secondary)] leading-relaxed">
                    Save this recovery key somewhere safe. You can use it if you ever forget your password:
                  </p>
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <code className="font-mono text-sm font-bold text-[var(--ef-coral)] select-all">
                      {createdRecoveryKeyModal}
                    </code>
                    <button
                      type="button"
                      onClick={() => copyRecoveryKey(createdRecoveryKeyModal)}
                      className="tap-press inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--ef-border)] bg-[var(--ef-surface)] text-[11px] font-medium text-[var(--ef-ink)]"
                    >
                      {copiedRecoveryKey ? (
                        <Check className="w-3 h-3 text-[var(--ef-sage)]" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      {copiedRecoveryKey ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowLinkAccountSheet(false);
                    setCreatedRecoveryKeyModal(null);
                  }}
                  className="tap-press w-full min-h-[42px] rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-xs font-semibold"
                >
                  Done
                </button>
              </div>
            ) : (
              <form onSubmit={handleLinkAccountSubmit} className="space-y-3.5">
                {linkError && (
                  <div className="p-2.5 rounded-xl bg-[var(--ef-coral)]/10 border border-[var(--ef-coral)]/30 text-[11px] text-[var(--ef-coral)]">
                    {linkError}
                  </div>
                )}
                <p className="text-xs text-[var(--ef-ink-secondary)] leading-relaxed">
                  {tx('c.setLinkDesc')}
                </p>

                <div>
                  <label className="block text-xs font-medium text-[var(--ef-ink-secondary)] mb-1">
                    {tx('c.username')}
                  </label>
                  <div className="relative">
                    <span className="absolute start-3 top-1/2 -translate-y-1/2 text-xs text-[var(--ef-ink-muted)]">
                      @
                    </span>
                    <input
                      type="text"
                      value={linkUsernameInput}
                      onChange={(e) => setLinkUsernameInput(e.target.value)}
                      placeholder={tx('f.authUsername')}
                      maxLength={20}
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck="false"
                      className="w-full min-h-[42px] rounded-xl border border-[var(--ef-border)] bg-[var(--ef-elevated)] ps-7 pe-9 text-xs text-[var(--ef-ink)] focus:outline-hidden focus:border-[var(--ef-coral)]"
                    />
                    <div className="absolute end-3 top-1/2 -translate-y-1/2 flex items-center">
                      {checkingLinkUsername && <RefreshCw className="w-3.5 h-3.5 text-[var(--ef-coral)] animate-spin" />}
                      {!checkingLinkUsername && linkUsernameFeedback.status === 'valid' && (
                        <Check className="w-3.5 h-3.5 text-[var(--ef-sage)]" />
                      )}
                      {!checkingLinkUsername &&
                        (linkUsernameFeedback.status === 'invalid' || linkUsernameFeedback.status === 'taken') && (
                          <X className="w-3.5 h-3.5 text-[var(--ef-coral)]" />
                        )}
                    </div>
                  </div>
                  {linkUsernameFeedback.message && (
                    <p
                      className={`mt-1 text-[11px] font-medium ${
                        linkUsernameFeedback.status === 'valid'
                          ? 'text-[var(--ef-sage)]'
                          : 'text-[var(--ef-coral)]'
                      }`}
                    >
                      {linkUsernameFeedback.message}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--ef-ink-secondary)] mb-1">
                    {tx('c.password')}
                  </label>
                  <div className="relative">
                    <input
                      type={showLinkPassword ? 'text' : 'password'}
                      value={linkPasswordInput}
                      onChange={(e) => setLinkPasswordInput(e.target.value)}
                      placeholder={tx('f.setPassPolicyPlaceholder')}
                      className="w-full min-h-[42px] rounded-xl border border-[var(--ef-border)] bg-[var(--ef-elevated)] ps-3 pe-9 text-xs text-[var(--ef-ink)] focus:outline-hidden focus:border-[var(--ef-coral)]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowLinkPassword((v) => !v)}
                      aria-label={showLinkPassword ? 'Hide password' : 'Show password'}
                      className="absolute end-3 top-1/2 -translate-y-1/2 text-[var(--ef-ink-secondary)]"
                    >
                      {showLinkPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                  {linkPasswordInput && (
                    <div className="mt-1.5 space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-[var(--ef-ink-muted)]">{tx('c.strength')}</span>
                        <span
                          className={`font-medium ${
                            linkPasswordStrength.score >= 3
                              ? 'text-[var(--ef-sage)]'
                              : linkPasswordStrength.score === 2
                              ? 'text-[var(--ef-amber)]'
                              : 'text-[var(--ef-coral)]'
                          }`}
                        >
                          {linkPasswordStrength.label}
                        </span>
                      </div>
                      <div className="grid grid-cols-4 gap-1">
                        {[1, 2, 3, 4].map((level) => (
                          <span
                            key={level}
                            className={`h-1 rounded-full ${
                              linkPasswordStrength.score >= level
                                ? linkPasswordStrength.score >= 3
                                  ? 'bg-[var(--ef-sage)]'
                                  : 'bg-[var(--ef-coral)]'
                                : 'bg-[var(--ef-border)]'
                            }`}
                          />
                        ))}
                      </div>
                      {linkPasswordStrength.feedback.length > 0 && (
                        <p className="text-[11px] text-[var(--ef-coral)]">{linkPasswordStrength.feedback[0]}</p>
                      )}
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--ef-ink-secondary)] mb-1">
                    {tx('c.confirmPassword')}
                  </label>
                  <div className="relative">
                    <input
                      type={showLinkConfirmPassword ? 'text' : 'password'}
                      value={linkConfirmPassword}
                      onChange={(e) => setLinkConfirmPassword(e.target.value)}
                      placeholder={tx('f.authReenterPass')}
                      className="w-full min-h-[42px] rounded-xl border border-[var(--ef-border)] bg-[var(--ef-elevated)] ps-3 pe-9 text-xs text-[var(--ef-ink)] focus:outline-hidden focus:border-[var(--ef-coral)]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowLinkConfirmPassword((v) => !v)}
                      aria-label={showLinkConfirmPassword ? 'Hide password' : 'Show password'}
                      className="absolute end-3 top-1/2 -translate-y-1/2 text-[var(--ef-ink-secondary)]"
                    >
                      {showLinkConfirmPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                  {linkConfirmPassword && linkPasswordInput !== linkConfirmPassword && (
                    <p className="mt-1 text-[11px] text-[var(--ef-coral)]">Passwords do not match.</p>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowLinkAccountSheet(false)}
                    className="tap-press min-h-[40px] rounded-full border border-[var(--ef-border)] text-xs font-medium text-[var(--ef-ink-secondary)]"
                  >
                    {tx('c.cancel')}
                  </button>
                  <button
                    type="submit"
                    disabled={
                      linkingAccount ||
                      checkingLinkUsername ||
                      linkUsernameFeedback.status !== 'valid' ||
                      !linkPasswordStrength.valid ||
                      linkPasswordInput !== linkConfirmPassword
                    }
                    className="tap-press min-h-[40px] rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-xs font-semibold disabled:opacity-50"
                  >
                    {linkingAccount ? 'Saving…' : 'Create Credentials'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Change Username Modal */}
      {showChangeUsernameSheet && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="change-username-title"
        >
          <div className="w-full max-w-sm rounded-[24px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 id="change-username-title" className="font-editorial text-lg font-semibold text-[var(--ef-ink)]">
                Change Username
              </h3>
              <button
                type="button"
                aria-label={t('action.close')}
                onClick={() => setShowChangeUsernameSheet(false)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--ef-ink-secondary)] hover:bg-[var(--ef-elevated)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleChangeUsernameSubmit} className="space-y-3.5">
              {changeUsernameError && (
                <div className="p-2.5 rounded-xl bg-[var(--ef-coral)]/10 border border-[var(--ef-coral)]/30 text-[11px] text-[var(--ef-coral)]">
                  {changeUsernameError}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[var(--ef-ink-secondary)] mb-1">
                  New Username
                </label>
                <div className="relative">
                  <span className="absolute start-3 top-1/2 -translate-y-1/2 text-xs text-[var(--ef-ink-muted)]">@</span>
                  <input
                    type="text"
                    value={newUsernameInput}
                    onChange={(e) => setNewUsernameInput(e.target.value)}
                    placeholder={tx('f.setNewUsernamePlaceholder')}
                    maxLength={20}
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck="false"
                    className="w-full min-h-[42px] rounded-xl border border-[var(--ef-border)] bg-[var(--ef-elevated)] ps-7 pe-9 text-xs text-[var(--ef-ink)] focus:outline-hidden focus:border-[var(--ef-coral)]"
                  />
                  <div className="absolute end-3 top-1/2 -translate-y-1/2 flex items-center">
                    {checkingNewUsername && <RefreshCw className="w-3.5 h-3.5 text-[var(--ef-coral)] animate-spin" />}
                    {!checkingNewUsername && newUsernameFeedback.status === 'valid' && (
                      <Check className="w-3.5 h-3.5 text-[var(--ef-sage)]" />
                    )}
                    {!checkingNewUsername &&
                      (newUsernameFeedback.status === 'invalid' || newUsernameFeedback.status === 'taken') && (
                        <X className="w-3.5 h-3.5 text-[var(--ef-coral)]" />
                      )}
                  </div>
                </div>
                {newUsernameFeedback.message && (
                  <p
                    className={`mt-1 text-[11px] font-medium ${
                      newUsernameFeedback.status === 'valid' ? 'text-[var(--ef-sage)]' : 'text-[var(--ef-coral)]'
                    }`}
                  >
                    {newUsernameFeedback.message}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--ef-ink-secondary)] mb-1">
                  {tx('c.currentPassword')}
                </label>
                <div className="relative">
                  <input
                    type={showUsernameCurrPwd ? 'text' : 'password'}
                    value={usernameCurrentPassword}
                    onChange={(e) => setUsernameCurrentPassword(e.target.value)}
                    placeholder={tx('f.setVerifyCurrPass')}
                    className="w-full min-h-[42px] rounded-xl border border-[var(--ef-border)] bg-[var(--ef-elevated)] ps-3 pe-9 text-xs text-[var(--ef-ink)] focus:outline-hidden focus:border-[var(--ef-coral)]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowUsernameCurrPwd((v) => !v)}
                    aria-label={showUsernameCurrPwd ? 'Hide password' : 'Show password'}
                    className="absolute end-3 top-1/2 -translate-y-1/2 text-[var(--ef-ink-secondary)]"
                  >
                    {showUsernameCurrPwd ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowChangeUsernameSheet(false)}
                  className="tap-press min-h-[40px] rounded-full border border-[var(--ef-border)] text-xs font-medium text-[var(--ef-ink-secondary)]"
                >
                  {tx('c.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={
                    changingUsername ||
                    checkingNewUsername ||
                    newUsernameFeedback.status !== 'valid' ||
                    !usernameCurrentPassword
                  }
                  className="tap-press min-h-[40px] rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-xs font-semibold disabled:opacity-50"
                >
                  {changingUsername ? 'Updating…' : 'Update Username'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Change Password Modal */}
      {showChangePasswordSheet && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="change-password-title"
        >
          <div className="w-full max-w-sm rounded-[24px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 id="change-password-title" className="font-editorial text-lg font-semibold text-[var(--ef-ink)]">
                Change Password
              </h3>
              <button
                type="button"
                aria-label={t('action.close')}
                onClick={() => setShowChangePasswordSheet(false)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--ef-ink-secondary)] hover:bg-[var(--ef-elevated)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleChangePasswordSubmit} className="space-y-3.5">
              {changePasswordError && (
                <div className="p-2.5 rounded-xl bg-[var(--ef-coral)]/10 border border-[var(--ef-coral)]/30 text-[11px] text-[var(--ef-coral)]">
                  {changePasswordError}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[var(--ef-ink-secondary)] mb-1">
                  Current Password
                </label>
                <div className="relative">
                  <input
                    type={showCurrPwd ? 'text' : 'password'}
                    value={currPasswordInput}
                    onChange={(e) => setCurrPasswordInput(e.target.value)}
                    placeholder={tx('f.setCurrPass')}
                    className="w-full min-h-[42px] rounded-xl border border-[var(--ef-border)] bg-[var(--ef-elevated)] ps-3 pe-9 text-xs text-[var(--ef-ink)] focus:outline-hidden focus:border-[var(--ef-coral)]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurrPwd((v) => !v)}
                    aria-label={showCurrPwd ? 'Hide password' : 'Show password'}
                    className="absolute end-3 top-1/2 -translate-y-1/2 text-[var(--ef-ink-secondary)]"
                  >
                    {showCurrPwd ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--ef-ink-secondary)] mb-1">
                  {tx('c.newPassword')}
                </label>
                <div className="relative">
                  <input
                    type={showNextPwd ? 'text' : 'password'}
                    value={nextPasswordInput}
                    onChange={(e) => setNextPasswordInput(e.target.value)}
                    placeholder={tx('f.setPassPolicyPlaceholder')}
                    className="w-full min-h-[42px] rounded-xl border border-[var(--ef-border)] bg-[var(--ef-elevated)] ps-3 pe-9 text-xs text-[var(--ef-ink)] focus:outline-hidden focus:border-[var(--ef-coral)]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNextPwd((v) => !v)}
                    aria-label={showNextPwd ? 'Hide password' : 'Show password'}
                    className="absolute end-3 top-1/2 -translate-y-1/2 text-[var(--ef-ink-secondary)]"
                  >
                    {showNextPwd ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
                {nextPasswordInput && (
                  <div className="mt-1.5 space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-[var(--ef-ink-muted)]">{tx('c.strength')}</span>
                      <span
                        className={`font-medium ${
                          nextPasswordStrength.score >= 3
                            ? 'text-[var(--ef-sage)]'
                            : nextPasswordStrength.score === 2
                            ? 'text-[var(--ef-amber)]'
                            : 'text-[var(--ef-coral)]'
                        }`}
                      >
                        {nextPasswordStrength.label}
                      </span>
                    </div>
                    <div className="grid grid-cols-4 gap-1">
                      {[1, 2, 3, 4].map((level) => (
                        <span
                          key={level}
                          className={`h-1 rounded-full ${
                            nextPasswordStrength.score >= level
                              ? nextPasswordStrength.score >= 3
                                ? 'bg-[var(--ef-sage)]'
                                : 'bg-[var(--ef-coral)]'
                              : 'bg-[var(--ef-border)]'
                          }`}
                        />
                      ))}
                    </div>
                    {nextPasswordStrength.feedback.length > 0 && (
                      <p className="text-[11px] text-[var(--ef-coral)]">{nextPasswordStrength.feedback[0]}</p>
                    )}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--ef-ink-secondary)] mb-1">
                  {tx('c.confirmNewPassword')}
                </label>
                <div className="relative">
                  <input
                    type={showConfirmNextPwd ? 'text' : 'password'}
                    value={confirmNextPasswordInput}
                    onChange={(e) => setConfirmNextPasswordInput(e.target.value)}
                    placeholder={tx('f.setReenterNewPass')}
                    className="w-full min-h-[42px] rounded-xl border border-[var(--ef-border)] bg-[var(--ef-elevated)] ps-3 pe-9 text-xs text-[var(--ef-ink)] focus:outline-hidden focus:border-[var(--ef-coral)]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmNextPwd((v) => !v)}
                    aria-label={showConfirmNextPwd ? 'Hide password' : 'Show password'}
                    className="absolute end-3 top-1/2 -translate-y-1/2 text-[var(--ef-ink-secondary)]"
                  >
                    {showConfirmNextPwd ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
                {confirmNextPasswordInput && nextPasswordInput !== confirmNextPasswordInput && (
                  <p className="mt-1 text-[11px] text-[var(--ef-coral)]">Passwords do not match.</p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowChangePasswordSheet(false)}
                  className="tap-press min-h-[40px] rounded-full border border-[var(--ef-border)] text-xs font-medium text-[var(--ef-ink-secondary)]"
                >
                  {tx('c.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={
                    changingPassword ||
                    !currPasswordInput ||
                    !nextPasswordStrength.valid ||
                    nextPasswordInput !== confirmNextPasswordInput
                  }
                  className="tap-press min-h-[40px] rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-xs font-semibold disabled:opacity-50"
                >
                  {changingPassword ? 'Updating…' : 'Update Password'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};