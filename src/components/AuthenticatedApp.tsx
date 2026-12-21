import React, { lazy, Suspense, useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { LEGAL_POLICY_VERSION, needsLegalReacceptance, type LegalDocId } from '../core';
import { useApp } from '../context/AppContext';
import { FeaturesProvider } from '../context/FeaturesContext';
import { HealthProvider } from '../context/HealthContext';
import { WellnessProvider } from '../context/WellnessContext';
import { useUserDraft } from '../hooks/useUserDraft';
import { BottomNav, type NavTab } from './BottomNav';
import { DashboardSkeleton } from './Skeleton';
import { TodayScreen } from '../screens/TodayScreen';

const AICoachScreen = lazy(() => import('../screens/AICoachScreen').then((m) => ({ default: m.AICoachScreen })));
const GroupsScreen = lazy(() => import('../screens/GroupsScreen').then((m) => ({ default: m.GroupsScreen })));
const HealthScreen = lazy(() => import('../screens/HealthScreen').then((m) => ({ default: m.HealthScreen })));
const InsightsScreen = lazy(() => import('../screens/InsightsScreen').then((m) => ({ default: m.InsightsScreen })));
const PlanScreen = lazy(() => import('../screens/PlanScreen').then((m) => ({ default: m.PlanScreen })));
const SettingsScreen = lazy(() => import('../screens/SettingsScreen').then((m) => ({ default: m.SettingsScreen })));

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
  const { user, profile, setSelectedDate, acceptLegalPolicies } = useApp();
  const [activeTab, setActiveTab] = useUserDraft<NavTab>(user?.uid, 'active_nav_tab', 'today', 'ui');
  const [showSettings, setShowSettings] = useState(false);
  const [acceptingLegal, setAcceptingLegal] = useState(false);

  // Guard against unrecognized stored tab values
  useEffect(() => {
    const valid: NavTab[] = ['today', 'health', 'plan', 'coach', 'groups', 'insights'];
    if (!valid.includes(activeTab)) {
      setActiveTab('today');
    }
  }, [activeTab, setActiveTab]);

  if (!profile) {
    return <ScreenFallback />;
  }

  const jumpToDate = (d: string) => {
    setSelectedDate(d);
    setActiveTab('today');
  };

  const requiresLegalReacceptance = needsLegalReacceptance(profile.acceptedTermsVersion);

  return (
    <>
      {showSettings ? (
        <Suspense fallback={<ScreenFallback />}>
          <SettingsScreen
            onClose={() => setShowSettings(false)}
            onOpenLegal={onOpenLegal}
            onOpenCookiePrefs={onOpenCookiePrefs}
          />
        </Suspense>
      ) : (
        <>
          {activeTab === 'today' && (
            <TodayScreen
              onOpenSettings={() => setShowSettings(true)}
              onOpenCoach={() => setActiveTab('coach')}
              onOpenHealth={() => setActiveTab('health')}
              onOpenPlan={() => setActiveTab('plan')}
            />
          )}
          <Suspense fallback={<ScreenFallback />}>
            {activeTab === 'health' && (
              <HealthScreen onOpenSettings={() => setShowSettings(true)} />
            )}
            {activeTab === 'plan' && (
              <PlanScreen
                onOpenSettings={() => setShowSettings(true)}
                onSelectDate={jumpToDate}
                onOpenHealth={() => setActiveTab('health')}
              />
            )}
            {activeTab === 'coach' && (
              <AICoachScreen onOpenSettings={() => setShowSettings(true)} />
            )}
            {activeTab === 'groups' && (
              <GroupsScreen onOpenSettings={() => setShowSettings(true)} />
            )}
            {activeTab === 'insights' && (
              <InsightsScreen
                onOpenSettings={() => setShowSettings(true)}
                onSelectDate={jumpToDate}
                onOpenJournal={() => setActiveTab('plan')}
              />
            )}
          </Suspense>

          <BottomNav active={activeTab} onChange={setActiveTab} />
        </>
      )}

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
                  We published version <span className="font-medium text-[var(--ef-ink)]">{LEGAL_POLICY_VERSION}</span> clarifying data handling, client-side Health Vault boundaries, and cookie controls.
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
    </>
  );
};

export const AuthenticatedApp: React.FC<AuthenticatedAppProps> = (props) => (
  <FeaturesProvider>
    <HealthProvider>
      <WellnessProvider>
        <AuthenticatedShell {...props} />
      </WellnessProvider>
    </HealthProvider>
  </FeaturesProvider>
);
