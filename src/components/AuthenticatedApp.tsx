import React, { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { LEGAL_POLICY_VERSION, needsLegalReacceptance, type LegalDocId } from '../core';
import { useApp } from '../context/AppContext';
import { FeaturesProvider } from '../context/FeaturesContext';
import { HealthProvider } from '../context/HealthContext';
import { WellnessProvider } from '../context/WellnessContext';
import { WorkoutProvider, useWorkouts } from '../context/WorkoutContext';
import { useUserDraft } from '../hooks/useUserDraft';
import { registerAndroidBackHandler } from '../services/nativeBridge';
import { BottomNav, normalizeNavTab, type NavTab } from './BottomNav';
import { RemindersSheet } from './RemindersSheet';
import { DashboardSkeleton } from './Skeleton';
import { SleepLockdownOverlay, startSleepLock } from './SleepLockdownOverlay';
import { CommandMenu, OfflineBanner, type CommandItem } from './ui/TactileControls';
import { TodayScreen } from '../screens/TodayScreen';
import type { ActivitySection } from '../screens/ActivityScreen';
import type { InsightsSubTab } from '../screens/InsightsScreen';
import type { PlanSubTab } from '../screens/PlanScreen';
import { ActiveWorkoutScreen, FinishedWorkoutModal } from './workout/ActiveWorkoutScreen';
import { PersistentWorkoutBar } from './workout/PersistentWorkoutBar';

const HabitsScreen = lazy(() =>
  import('../screens/HabitsScreen').then((m) => ({ default: m.HabitsScreen }))
);
const PlanScreen = lazy(() =>
  import('../screens/PlanScreen').then((m) => ({ default: m.PlanScreen }))
);
const ActivityScreen = lazy(() =>
  import('../screens/ActivityScreen').then((m) => ({ default: m.ActivityScreen }))
);
const InsightsScreen = lazy(() =>
  import('../screens/InsightsScreen').then((m) => ({ default: m.InsightsScreen }))
);
const SettingsScreen = lazy(() =>
  import('../screens/SettingsScreen').then((m) => ({ default: m.SettingsScreen }))
);

const ScreenFallback = () => (
  <div className="min-h-[100dvh] bg-[var(--ef-canvas)] px-5 pt-6 max-w-md lg:max-w-4xl mx-auto">
    <DashboardSkeleton />
  </div>
);

interface AuthenticatedAppProps {
  onOpenLegal: (doc: LegalDocId) => void;
  onOpenCookiePrefs: () => void;
}

const AuthenticatedShell: React.FC<AuthenticatedAppProps> = ({ onOpenLegal, onOpenCookiePrefs }) => {
  const { user, profile, isOnline, setSelectedDate, acceptLegalPolicies } = useApp();
  const { workoutOverlayOpen, minimizeWorkoutOverlay } = useWorkouts();
  const [rawTab, setRawTab] = useUserDraft<string>(user?.uid, 'active_nav_tab', 'home', 'ui');
  const activeTab: NavTab = normalizeNavTab(rawTab);

  // Full-screen Hub overlay for AI Coach, Health, Gym Workouts, Groups & Community
  const [hubSection, setHubSection] = useState<ActivitySection | null>(null);
  const [requestedPlanSubTab, setRequestedPlanSubTab] = useState<PlanSubTab | null>(null);
  const [requestedInsightsSubTab, setRequestedInsightsSubTab] = useState<InsightsSubTab | null>(null);
  const [navToken, setNavToken] = useState(0);
  const [remindersOpen, setRemindersOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [acceptingLegal, setAcceptingLegal] = useState(false);

  // Global Cmd+K / Ctrl+K shortcut for quick navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((v) => !v);
      } else if (e.key === 'Escape') {
        if (commandOpen) setCommandOpen(false);
        else if (hubSection) setHubSection(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [commandOpen, hubSection]);

  // Automatically normalize any legacy stored tab value on mount
  useEffect(() => {
    if (rawTab !== activeTab) {
      setRawTab(activeTab);
    }
  }, [activeTab, rawTab, setRawTab]);

  // Support PWA homescreen shortcuts (?tab=home|habits|plan|stats|profile|activity|insights)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const raw = new URLSearchParams(window.location.search).get('tab');
    if (raw) {
      const normalized = normalizeNavTab(raw);
      setRawTab(normalized);
      const url = new URL(window.location.href);
      url.searchParams.delete('tab');
      window.history.replaceState({ tab: normalized }, '', url.pathname + url.search + url.hash);
    }
  }, [setRawTab]);

  // Browser / Android hardware back navigation sync across tabs, overlays & modals
  useEffect(() => {
    const onPopState = (ev: PopStateEvent) => {
      if (remindersOpen) {
        setRemindersOpen(false);
        return;
      }
      if (workoutOverlayOpen) {
        minimizeWorkoutOverlay();
        return;
      }
      if (hubSection) {
        setHubSection(null);
        return;
      }
      const next = normalizeNavTab((ev.state as { tab?: string } | null)?.tab ?? 'home');
      setRawTab(next);
    };
    window.addEventListener('popstate', onPopState);

    const unsubAndroidBack = registerAndroidBackHandler(() => {
      if (remindersOpen) {
        setRemindersOpen(false);
        return true;
      }
      if (workoutOverlayOpen) {
        minimizeWorkoutOverlay();
        return true;
      }
      if (hubSection) {
        setHubSection(null);
        return true;
      }
      if (activeTab !== 'home') {
        setRawTab('home');
        return true;
      }
      return false;
    });

    return () => {
      window.removeEventListener('popstate', onPopState);
      unsubAndroidBack();
    };
  }, [activeTab, hubSection, minimizeWorkoutOverlay, remindersOpen, setRawTab, workoutOverlayOpen]);

  const navigateTab = useCallback(
    (next: NavTab) => {
      setHubSection(null);
      if (next !== activeTab) {
        try {
          window.history.pushState({ tab: next }, '', window.location.pathname + window.location.search);
        } catch {
          // Ignore pushState sandbox restriction
        }
        setRawTab(next);
      }
    },
    [activeTab, setRawTab]
  );

  const openPlanSubTab = useCallback(
    (sub?: PlanSubTab) => {
      setHubSection(null);
      setRequestedPlanSubTab(sub ?? 'schedule');
      setNavToken((t) => t + 1);
      navigateTab('plan');
    },
    [navigateTab]
  );

  const openHubSection = useCallback((section: ActivitySection) => {
    setHubSection(section);
    setNavToken((t) => t + 1);
    try {
      window.history.pushState({ hub: section }, '', window.location.pathname + window.location.search);
    } catch {
      // Ignore
    }
  }, []);

  const openStatsSection = useCallback(
    (subTab: InsightsSubTab = 'stats') => {
      setHubSection(null);
      setRequestedInsightsSubTab(subTab);
      setNavToken((t) => t + 1);
      navigateTab('stats');
    },
    [navigateTab]
  );

  if (!profile) {
    return <ScreenFallback />;
  }

  const jumpToDate = (d: string) => {
    setSelectedDate(d);
    navigateTab('home');
  };

  const requiresLegalReacceptance = needsLegalReacceptance(profile.acceptedTermsVersion);

  const commandItems: CommandItem[] = [
    { id: 'home', title: 'Home', subtitle: 'Daily check-ins & progress', group: 'Navigate', onSelect: () => navigateTab('home') },
    { id: 'habits', title: 'Habits', subtitle: 'Manage, pause, or recover habits', group: 'Navigate', onSelect: () => navigateTab('habits') },
    { id: 'plan', title: 'Plan & Schedule', subtitle: 'Today, tomorrow, routines & goals', group: 'Navigate', onSelect: () => openPlanSubTab('schedule') },
    { id: 'coach', title: 'Habimora AI Coach', subtitle: 'Chat & saved history', group: 'Navigate', onSelect: () => openHubSection('coach') },
    { id: 'workouts', title: 'Gym & Workouts', subtitle: 'Log sets, PRs & templates', group: 'Navigate', onSelect: () => openHubSection('workouts') },
    { id: 'wellness', title: 'Health & Wellness', subtitle: 'Steps, water, sleep & meds vault', group: 'Navigate', onSelect: () => openHubSection('health') },
    { id: 'groups', title: 'Groups & Community', subtitle: 'Accountability groups & peers', group: 'Navigate', onSelect: () => openHubSection('groups') },
    { id: 'stats', title: 'Stats & Milestones', subtitle: 'Trends, wellness charts & badges', group: 'Navigate', onSelect: () => openStatsSection('stats') },
    { id: 'sleep_now', title: "I'm sleeping now", subtitle: 'Activate Sleep Lockdown timer', group: 'Action', onSelect: () => { if (user) startSleepLock(user.uid, false); } },
    { id: 'reminders', title: 'Reminders', subtitle: 'Schedule habit & wellness alerts', group: 'Action', onSelect: () => setRemindersOpen(true) },
    { id: 'profile', title: 'Profile & Settings', subtitle: 'Account, language, export & help', group: 'Navigate', onSelect: () => navigateTab('profile') },
  ];

  return (
    <div className="lg:ps-[92px] px-safe min-h-[100dvh] bg-[var(--ef-canvas)]">
      <OfflineBanner isOnline={isOnline} />

      <div key={hubSection ? `hub_${hubSection}` : activeTab} className="hm-screen-in">
        {hubSection ? (
          <Suspense fallback={<ScreenFallback />}>
            <div className="min-h-screen bg-[var(--ef-canvas)]">
              <div className="sticky top-0 z-30 bg-[var(--ef-canvas)]/92 backdrop-blur-md pt-safe border-b border-[var(--ef-border)]/50">
                <div className="max-w-md lg:max-w-4xl mx-auto px-5 h-[52px] flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setHubSection(null)}
                    aria-label="Back"
                    className="tap-press min-h-[40px] px-3 rounded-full border border-[var(--ef-border)] bg-[var(--ef-surface)] text-xs font-medium inline-flex items-center gap-1.5"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back</span>
                  </button>
                </div>
              </div>
              <ActivityScreen
                requestedSection={hubSection}
                requestedPlanSubTab={requestedPlanSubTab}
                requestedToken={navToken}
                onSelectDate={jumpToDate}
                onOpenSettings={() => navigateTab('profile')}
                onOpenInsights={(sub) => openStatsSection(sub)}
                onOpenReminders={() => setRemindersOpen(true)}
              />
            </div>
          </Suspense>
        ) : (
          <>
            {activeTab === 'home' && (
              <TodayScreen
                onOpenSettings={() => navigateTab('profile')}
                onOpenCoach={() => openHubSection('coach')}
                onOpenHealth={() => openHubSection('health')}
                onOpenPlan={(sub) => openPlanSubTab(sub)}
                onOpenWorkouts={() => openHubSection('workouts')}
                onOpenGroups={() => openHubSection('groups')}
                onOpenInsights={(sub) => openStatsSection(sub)}
                onOpenReminders={() => setRemindersOpen(true)}
              />
            )}

            <Suspense fallback={<ScreenFallback />}>
              {activeTab === 'habits' && (
                <HabitsScreen
                  onOpenSettings={() => navigateTab('profile')}
                  onOpenCoach={() => openHubSection('coach')}
                />
              )}
              {activeTab === 'plan' && (
                <PlanScreen
                  requestedSubTab={requestedPlanSubTab}
                  requestedToken={navToken}
                  onOpenSettings={() => navigateTab('profile')}
                  onSelectDate={jumpToDate}
                  onOpenHealth={() => openHubSection('health')}
                  onOpenCoach={() => openHubSection('coach')}
                  onOpenWorkouts={() => openHubSection('workouts')}
                  onOpenGroups={() => openHubSection('groups')}
                />
              )}
              {activeTab === 'stats' && (
                <InsightsScreen
                  requestedSubTab={requestedInsightsSubTab}
                  requestedToken={navToken}
                  onOpenSettings={() => navigateTab('profile')}
                  onSelectDate={jumpToDate}
                  onOpenGoals={() => openPlanSubTab('goals')}
                  onOpenFocus={() => openPlanSubTab('focus')}
                />
              )}
              {activeTab === 'profile' && (
                <SettingsScreen
                  embedded
                  onClose={() => navigateTab('home')}
                  onOpenLegal={onOpenLegal}
                  onOpenCookiePrefs={onOpenCookiePrefs}
                />
              )}
            </Suspense>
          </>
        )}
      </div>

      {!workoutOverlayOpen && (
        <>
          <PersistentWorkoutBar />
          <BottomNav active={activeTab} onChange={navigateTab} />
        </>
      )}

      <ActiveWorkoutScreen />
      <FinishedWorkoutModal />
      <RemindersSheet open={remindersOpen} onClose={() => setRemindersOpen(false)} />
      <CommandMenu open={commandOpen} onClose={() => setCommandOpen(false)} items={commandItems} />
      <SleepLockdownOverlay />

      {requiresLegalReacceptance && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Updated Terms and Privacy Policy"
        >
          <div className="w-full max-w-md rounded-t-[28px] sm:rounded-[28px] border border-[var(--ef-border)] bg-[var(--ef-canvas)] p-6 pb-safe space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-[var(--ef-elevated)] text-[var(--ef-coral)] flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h2 className="font-editorial text-[22px] font-semibold">Updated policies</h2>
                <p className="text-xs text-[var(--ef-ink-secondary)] leading-relaxed">
                  Please review and accept Habimora policy version {LEGAL_POLICY_VERSION} to continue syncing your
                  account.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {([
                ['terms', 'Terms of Service'],
                ['privacy', 'Privacy Policy'],
                ['cookies', 'Cookie Policy'],
              ] as Array<[LegalDocId, string]>).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => onOpenLegal(id)}
                  className="tap-press min-h-[40px] px-3.5 rounded-full border border-[var(--ef-border)] text-xs font-medium hover:border-[var(--ef-coral)]"
                >
                  {label}
                </button>
              ))}
            </div>
            <button
              type="button"
              disabled={acceptingLegal}
              onClick={async () => {
                setAcceptingLegal(true);
                try {
                  await acceptLegalPolicies();
                } finally {
                  setAcceptingLegal(false);
                }
              }}
              className="tap-press w-full min-h-[48px] rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-sm font-semibold disabled:opacity-50"
            >
              {acceptingLegal ? 'Saving…' : 'I accept the updated policies'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export const AuthenticatedApp: React.FC<AuthenticatedAppProps> = (props) => {
  return (
    <FeaturesProvider>
      <HealthProvider>
        <WellnessProvider>
          <WorkoutProvider>
            <AuthenticatedShell {...props} />
          </WorkoutProvider>
        </WellnessProvider>
      </HealthProvider>
    </FeaturesProvider>
  );
};
