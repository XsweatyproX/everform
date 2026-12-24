import { lazy, Suspense, useEffect, useState } from 'react';
import type { LegalDocId } from './core';
import { CookieConsentBanner, CookiePreferencesModal } from './components/CookieConsentBanner';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LegalDocumentModal } from './components/LegalDocumentModal';
import { DashboardSkeleton } from './components/Skeleton';
import { Toast } from './components/Toast';
import { AppProvider, useApp } from './context/AppContext';
import { CelebrationProvider } from './context/CelebrationContext';
import { useI18n } from './context/I18nContext';
import { ThemeProvider } from './context/ThemeContext';
import { OnboardingScreen } from './screens/OnboardingScreen';
import { getActiveAnalyticsScreen, trackEvent } from './services/analytics';
import { readSessionHint } from './services/consent';
import { setupMobileViewportGuards } from './services/nativeBridge';

const AuthenticatedApp = lazy(() =>
  import('./components/AuthenticatedApp').then((m) => ({ default: m.AuthenticatedApp }))
);

function parseLegalParam(): LegalDocId | null {
  if (typeof window === 'undefined') return null;
  const raw = new URLSearchParams(window.location.search).get('legal');
  if (raw === 'terms' || raw === 'privacy' || raw === 'cookies') return raw;
  return null;
}

function HabimoraShell() {
  const { authReady, user, profile, toast, dismissToast } = useApp();
  const { syncAccountLanguage } = useI18n();
  const [legalDoc, setLegalDoc] = useState<LegalDocId | null>(() => parseLegalParam());
  const [cookiePrefsOpen, setCookiePrefsOpen] = useState(false);

  useEffect(() => {
    syncAccountLanguage(user?.uid);
  }, [user?.uid, syncAccountLanguage]);

  // Measure anonymous / consent-gated initial page load performance once
  useEffect(() => {
    const cleanupViewport = setupMobileViewportGuards();
    let totalVisibleSec = 0;
    let lastTickMs = Date.now();
    let pendingDeltaSec = 0;

    const flushHeartbeat = () => {
      if (document.visibilityState === 'visible') {
        const nowMs = Date.now();
        const inc = Math.max(0, Math.min(60, Math.round((nowMs - lastTickMs) / 1000)));
        totalVisibleSec += inc;
        pendingDeltaSec += inc;
        lastTickMs = nowMs;
      }
      if (pendingDeltaSec >= 5) {
        const delta = pendingDeltaSec;
        pendingDeltaSec = 0;
        void trackEvent('session_heartbeat', {
          durationSec: totalVisibleSec,
          deltaSec: delta,
          screen: getActiveAnalyticsScreen(),
        });
      }
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushHeartbeat();
      } else {
        lastTickMs = Date.now();
      }
    };

    const heartbeatTimer = window.setInterval(flushHeartbeat, 30_000);
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', flushHeartbeat);

    if (typeof window === 'undefined' || !('performance' in window)) {
      return () => {
        cleanupViewport();
        window.clearInterval(heartbeatTimer);
        document.removeEventListener('visibilitychange', onVisibilityChange);
        window.removeEventListener('pagehide', flushHeartbeat);
      };
    }
    const id = window.setTimeout(() => {
      const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
      const loadMs = nav && nav.loadEventEnd > 0
        ? Math.round(nav.loadEventEnd - nav.startTime)
        : Math.round(performance.now());
      if (loadMs > 0 && loadMs < 60_000) {
        void trackEvent('page_load_performance', { loadMs });
      }
    }, 1200);
    return () => {
      cleanupViewport();
      window.clearTimeout(id);
      window.clearInterval(heartbeatTimer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pagehide', flushHeartbeat);
    };
  }, []);

  const openLegalDoc = (doc: LegalDocId) => {
    setLegalDoc(doc);
  };

  const sessionHint = readSessionHint();

  const renderMainContent = () => {
    // Immediate first-frame welcome paint when no active session is hinted
    if (!authReady && !sessionHint) {
      return (
        <OnboardingScreen
          onOpenLegal={openLegalDoc}
          onOpenCookiePrefs={() => setCookiePrefsOpen(true)}
        />
      );
    }

    if (!authReady) {
      return (
        <div className="min-h-[100dvh] bg-[var(--ef-canvas)] px-5 pt-6 max-w-md lg:max-w-4xl mx-auto">
          <DashboardSkeleton />
        </div>
      );
    }

    if (!user || (profile && !profile.onboardingCompleted)) {
      return (
        <OnboardingScreen
          onOpenLegal={openLegalDoc}
          onOpenCookiePrefs={() => setCookiePrefsOpen(true)}
        />
      );
    }

    if (!profile) {
      return (
        <div className="min-h-[100dvh] bg-[var(--ef-canvas)] px-5 pt-6 max-w-md lg:max-w-4xl mx-auto">
          <DashboardSkeleton />
        </div>
      );
    }

    return (
      <Suspense
        fallback={
          <div className="min-h-[100dvh] bg-[var(--ef-canvas)] px-5 pt-6 max-w-md lg:max-w-4xl mx-auto">
            <DashboardSkeleton />
          </div>
        }
      >
        <AuthenticatedApp
          onOpenLegal={openLegalDoc}
          onOpenCookiePrefs={() => setCookiePrefsOpen(true)}
        />
      </Suspense>
    );
  };

  return (
    <>
      {renderMainContent()}

      <CookieConsentBanner
        onOpenLegalDoc={openLegalDoc}
        onOpenPreferences={() => setCookiePrefsOpen(true)}
      />

      <LegalDocumentModal
        open={Boolean(legalDoc)}
        initialDoc={legalDoc ?? 'terms'}
        onClose={() => {
          setLegalDoc(null);
          if (typeof window !== 'undefined' && window.location.search.includes('legal=')) {
            const url = new URL(window.location.href);
            url.searchParams.delete('legal');
            window.history.replaceState({}, '', url.pathname + url.search + url.hash);
          }
        }}
        onOpenCookiePrefs={() => setCookiePrefsOpen(true)}
      />

      <CookiePreferencesModal
        open={cookiePrefsOpen}
        onClose={() => setCookiePrefsOpen(false)}
        onOpenLegalDoc={openLegalDoc}
      />

      {toast && (
        <Toast
          message={toast.message}
          undoLabel={toast.undoLabel}
          onUndo={toast.onUndo}
          onDismiss={dismissToast}
        />
      )}
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <AppProvider>
          <CelebrationProvider>
            <HabimoraShell />
          </CelebrationProvider>
        </AppProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
