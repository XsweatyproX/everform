import React, { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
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
  const [requestedActivitySection, setRequestedActivitySection] = useState<ActivitySection | null>(null);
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
      } else if (e.key === 'Escape' && commandOpen) {
        setCommandOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [commandOpen]);

  // Automatically normalize any legacy stored tab value on mount
  useEffect(() => {
    if (rawTab !== activeTab) {
      setRawTab(activeTab);
    }
  }, [activeTab, rawTab, setRawTab]);

  // Support PWA homescreen shortcuts (?tab=home|activity|insights|profile)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const raw = new URLSearchParams(window.location.search).get('tab');
    if (raw === 'home' || raw === 'activity' || raw === 'insights' || raw === 'profile') {
      setRawTab(raw);
      const url = new URL(window.location.href);
      url.searchParams.delete('tab');
      window.history.replaceState({ tab: raw }, '', url.pathname + url.search + url.hash);
    }
  }, [setRawTab]);

  // Browser / Android hardware back navigation sync across tabs, modals & workout overlay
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
  }, [activeTab, minimizeWorkoutOverlay, remindersOpen, setRawTab, workoutOverlayOpen]);

  const navigateTab = useCallback(
    (next: NavTab) => {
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

  const openActivitySection = useCallback(
    (section: ActivitySection, planSubTab?: PlanSubTab) => {
      setRequestedActivitySection(section);
      setRequestedPlanSubTab(planSubTab ?? null);
      setNavToken((t) => t + 1);
      navigateTab('activity');
    },
    [navigateTab]
  );

  const openInsightsSection = useCallback(
    (subTab: InsightsSubTab = 'stats') => {
      setRequestedInsightsSubTab(subTab);
      setNavToken((t) => t + 1);
      navigateTab('insights');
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
    { id: 'home', title: 'Today', subtitle: 'Daily habits & progress', group: 'Navigate', onSelect: () => navigateTab('home') },
    { id: 'coach', title: 'Habimora Coach', subtitle: 'Ask AI about habits & streaks', group: 'Navigate', onSelect: () => openActivitySection('coach') },
    { id: 'workouts', title: 'Workouts', subtitle: 'Log sets, PRs & templates', group: 'Navigate', onSelect: () => openActivitySection('workouts') },
    { id: 'wellness', title: 'Wellness & Steps', subtitle: 'Steps, water, sleep & guided moves', group: 'Navigate', onSelect: () => openActivitySection('health') },
    { id: 'insights', title: 'Insights & Weekly Wrap', subtitle: 'Stats, muscle map & wrap', group: 'Navigate', onSelect: () => openInsightsSection('stats') },
    { id: 'sleep_now', title: "I'm sleeping now", subtitle: 'Activate Sleep Lockdown timer', group: 'Action', onSelect: () => { if (user) startSleepLock(user.uid, false); } },
    { id: 'reminders', title: 'Reminders', subtitle: 'Schedule habit & wellness alerts', group: 'Action', onSelect: () => setRemindersOpen(true) },
    { id: 'settings', title: 'Settings & Profile', subtitle: 'Account, theme, export & help', group: 'Navigate', onSelect: () => navigateTab('profile') },
  ];

  return (
    <div className="lg:pl-[88px] px-safe min-h-[100dvh] bg-[var(--ef-canvas)]">
      <OfflineBanner isOnline={isOnline} />
      <div key={activeTab} className="hm-screen-in">
        {activeTab === 'home' && (
          <TodayScreen
            onOpenSettings={() => navigateTab('profile')}
            onOpenCoach={() => openActivitySection('coach')}
            onOpenHealth={() => openActivitySection('health')}
            onOpenPlan={(sub) => openActivitySection('plan', sub)}
            onOpenWorkouts={() => openActivitySection('workouts')}
            onOpenGroups={() => openActivitySection('groups')}
            onOpenInsights={(sub) => openInsightsSection(sub)}
            onOpenReminders={() => setRemindersOpen(true)}
          />
        )}

        <Suspense fallback={<ScreenFallback />}>
          {activeTab === 'activity' && (
            <ActivityScreen
              requestedSection={requestedActivitySection}
              requestedPlanSubTab={requestedPlanSubTab}
              requestedToken={navToken}
              onSelectDate={jumpToDate}
              onOpenSettings={() => navigateTab('profile')}
              onOpenInsights={(sub) => openInsightsSection(sub)}
              onOpenReminders={() => setRemindersOpen(true)}
            />
          )}
          {activeTab === 'insights' && (
            <InsightsScreen
              requestedSubTab={requestedInsightsSubTab}
              requestedToken={navToken}
              onOpenSettings={() => navigateTab('profile')}
              onSelectDate={jumpToDate}
              onOpenGoals={() => openActivitySection('plan', 'goals')}
              onOpenFocus={() => openActivitySection('plan', 'focus')}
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
          aria-labelledby="legal-update-title"
        >
          <div className="w-full max-w-md rounded-t-[28px] sm:rounded-[28px] border border-[var(--ef-border)] bg-[var(--ef-canvas)] p-5 pb-safe space-y-4">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-5 h-5 text-[var(--ef-coral)] shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1">
                <h2 id="legal-update-title" className="font-editorial text-[21px] font-semibold">
                  Updated Terms & Privacy Policy
                </h2>
                <p className="text-[13px] text-[var(--ef-ink-secondary)] leading-relaxed">
                  We published version <span className="font-medium text-[var(--ef-ink)]">{LEGAL_POLICY_VERSION}</span> clarifying data handling, client-side Health Vault boundaries, workout log privacy, and cookie controls.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 text-[12px]">
              <button
                type="button"
                onClick={() => onOpenLegal('terms')}
                className="underline text-[var(--ef-ink)] min-h-[36px] px-1"
              >
                Terms of Service
              </button>
              <button
                type="button"
                onClick={() => onOpenLegal('privacy')}
                className="underline text-[var(--ef-ink)] min-h-[36px] px-1"
              >
                Privacy Policy
              </button>
              <button
                type="button"
                onClick={() => onOpenLegal('cookies')}
                className="underline text-[var(--ef-ink)] min-h-[36px] px-1"
              >
                Cookie Policy
              </button>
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
              className="tap-press w-full min-h-[48px] rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-[14px] font-semibold disabled:opacity-60"
            >
              {acceptingLegal ? 'Saving acknowledgement…' : 'Review & accept updated terms'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export const AuthenticatedApp: React.FC<AuthenticatedAppProps> = (props) => (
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
