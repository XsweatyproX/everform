import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, Cookie, Globe, Info, Shield } from 'lucide-react';
import {
  AGE_RANGE_OPTIONS,
  createDefaultWellnessProfile,
  getPersonalizedWellnessGuidance,
  ONBOARDING_GOALS,
  recommendTemplatesForGoals,
  type AgeRange,
  type HabitTemplate,
  type LegalDocId,
} from '../core';
import { useApp } from '../context/AppContext';
import { useActionGuard } from '../hooks/useActionGuard';
import { useUserDraft } from '../hooks/useUserDraft';
import { trackEvent } from '../services/analytics';
import { readPreAuthLegalAck, writePreAuthLegalAck } from '../services/consent';
import { writeJson } from '../services/webStorage';
import { saveWellnessProfile } from '../services/wellnessRepo';
import { HabitIcon } from '../components/AppIcons';
import { ErrorCard } from '../components/ErrorCard';
import { HabimoraMark, HabimoraWordmark } from '../components/HabimoraLogo';
import { UsernameAuthForm } from '../components/UsernameAuthForm';

type Step = 'welcome' | 'goals' | 'routine' | 'habits' | 'ready';

const SUPPORTED_LANGUAGES = [
  'English',
  'Español',
  'Français',
  'Deutsch',
  'Hausa',
  'العربية',
] as const;

interface OnboardingScreenProps {
  onOpenLegal?: (doc: LegalDocId) => void;
  onOpenCookiePrefs?: () => void;
}

interface OnboardingDraft {
  step: Step;
  selectedGoals: string[];
  ageRange: AgeRange;
  preferredStartTime: string;
  preferredTimeOfDay: 'morning' | 'afternoon' | 'evening' | 'anytime';
  startingHabitCount: number;
  selectedTemplateIds: string[];
  customHabitName: string;
}

const DEFAULT_ONBOARDING_DRAFT: OnboardingDraft = {
  step: 'goals',
  selectedGoals: ['reading', 'growth'],
  ageRange: 'prefer_not',
  preferredStartTime: '07:30',
  preferredTimeOfDay: 'morning',
  startingHabitCount: 3,
  selectedTemplateIds: ['tpl_reading', 'tpl_movement', 'tpl_water'],
  customHabitName: '',
};

export const OnboardingScreen: React.FC<OnboardingScreenProps> = ({
  onOpenLegal,
  onOpenCookiePrefs,
}) => {
  const { user, signInWithGoogle, signInWithApple, authError, clearAuthError, completeOnboarding } = useApp();
  const { runGuarded, isPending } = useActionGuard();

  const [termsAccepted, setTermsAccepted] = useState<boolean>(() => Boolean(readPreAuthLegalAck()));
  const [termsReminder, setTermsReminder] = useState(false);
  const [language, setLanguage] = useState<string>(() => {
    try {
      return window.localStorage.getItem('hbm_lang') || 'English';
    } catch {
      return 'English';
    }
  });

  const handleLanguageChange = (val: string) => {
    setLanguage(val);
    try {
      window.localStorage.setItem('hbm_lang', val);
      window.dispatchEvent(new Event('hbm_lang_change'));
    } catch {
      // Ignore storage quota
    }
  };

  const [draft, setDraft, clearDraft] = useUserDraft<OnboardingDraft>(
    user?.uid,
    'onboarding_wizard',
    DEFAULT_ONBOARDING_DRAFT,
    'draft'
  );
  const [finishing, setFinishing] = useState(false);
  const [finishError, setFinishError] = useState<unknown>(null);
  const [stepDir, setStepDir] = useState<'next' | 'back'>('next');

  const startedTrackedRef = useRef(false);
  const completedRef = useRef(false);
  const currentStepRef = useRef<Step>(user ? draft.step : 'welcome');
  currentStepRef.current = user ? draft.step : 'welcome';

  useEffect(() => {
    if (user && !startedTrackedRef.current) {
      startedTrackedRef.current = true;
      void trackEvent('onboarding_started');
    }
  }, [user]);

  // Track abandonment only if authenticated user closes/leaves mid-onboarding without finishing
  useEffect(() => {
    const onUnload = () => {
      if (user && !completedRef.current && currentStepRef.current !== 'welcome') {
        void trackEvent('onboarding_abandoned', { step: currentStepRef.current });
      }
    };
    window.addEventListener('pagehide', onUnload);
    return () => window.removeEventListener('pagehide', onUnload);
  }, [user]);

  const step: Step = user ? (draft.step === 'welcome' ? 'goals' : draft.step) : 'welcome';

  const setStep = (nextStep: Step, dir: 'next' | 'back' = 'next') => {
    setStepDir(dir);
    setDraft((prev) => ({ ...prev, step: nextStep }));
  };

  const recommended = useMemo(
    () => recommendTemplatesForGoals(draft.selectedGoals, 5),
    [draft.selectedGoals]
  );

  const toggleGoal = (id: string) => {
    setDraft((prev) => ({
      ...prev,
      selectedGoals: prev.selectedGoals.includes(id)
        ? prev.selectedGoals.filter((g) => g !== id)
        : [...prev.selectedGoals, id],
    }));
  };

  const toggleTemplate = (id: string) => {
    setDraft((prev) => ({
      ...prev,
      selectedTemplateIds: prev.selectedTemplateIds.includes(id)
        ? prev.selectedTemplateIds.filter((t) => t !== id)
        : [...prev.selectedTemplateIds, id],
    }));
  };

  const chosenTemplates: HabitTemplate[] = useMemo(
    () => recommended.filter((t) => draft.selectedTemplateIds.includes(t.id)),
    [recommended, draft.selectedTemplateIds]
  );

  const handleSignIn = (provider: 'google' | 'apple') => {
    clearAuthError();
    if (!termsAccepted) {
      setTermsReminder(true);
      void trackEvent('onboarding_error', { step: 'welcome', reason: 'terms_unchecked' });
      return;
    }
    writePreAuthLegalAck();
    setTermsReminder(false);
    void runGuarded(provider, provider === 'google' ? signInWithGoogle : signInWithApple);
  };

  const handleFinish = async () => {
    setFinishing(true);
    setFinishError(null);
    try {
      if (user && draft.ageRange !== 'prefer_not') {
        const g = getPersonalizedWellnessGuidance({ ageRange: draft.ageRange, activityLevel: 'moderate' });
        const wp = {
          ...createDefaultWellnessProfile(user.uid),
          ageRange: draft.ageRange,
          dailyStepGoal: g.suggestedStepGoal,
          dailyWaterGoalMl: g.suggestedWaterMl,
          updatedAt: new Date().toISOString(),
        };
        writeJson(`habimora_${user.uid}_wellness_profile`, wp);
        if (navigator.onLine) {
          await saveWellnessProfile(wp).catch(() => {
            // WellnessProvider will reconcile from cache when mounted
          });
        }
      }
      await completeOnboarding({
        goals: draft.selectedGoals,
        preferredStartTime: draft.preferredStartTime,
        preferredTimeOfDay: draft.preferredTimeOfDay,
        startingHabitCount: draft.startingHabitCount,
        selectedTemplates: chosenTemplates,
        customHabitName: draft.customHabitName,
      });
      completedRef.current = true;
      clearDraft();
      void trackEvent('onboarding_completed', {
        goalsCount: draft.selectedGoals.length,
        habitsCount: chosenTemplates.length + (draft.customHabitName.trim() ? 1 : 0),
      });
    } catch (err) {
      setFinishError(err);
      void trackEvent('onboarding_error', { step: 'ready', reason: 'finish_failed' });
    } finally {
      setFinishing(false);
    }
  };

  // Unauthenticated Welcome / Sign-in gate (crafted to fit 1 mobile viewport cleanly)
  if (!user) {
    return (
      <div className="min-h-[100dvh] bg-[var(--ef-canvas)] text-[var(--ef-ink)] flex flex-col justify-between px-5 sm:px-6 pt-safe pb-safe">
        <div className="max-w-md mx-auto w-full pt-3 sm:pt-4 flex items-center justify-between gap-2">
          <HabimoraWordmark />
          <div className="flex items-center gap-1.5 shrink-0">
            <label className="tap-press min-h-[34px] px-2.5 rounded-full border border-[var(--ef-border)] bg-[var(--ef-surface)]/80 text-[11px] text-[var(--ef-ink-secondary)] inline-flex items-center gap-1 cursor-pointer">
              <Globe className="w-3 h-3 text-[var(--ef-coral)] shrink-0" aria-hidden="true" />
              <span className="sr-only">Language</span>
              <select
                value={language}
                aria-label="Language"
                onChange={(e) => handleLanguageChange(e.target.value)}
                className="bg-transparent text-[11px] font-medium text-[var(--ef-ink)] focus:outline-hidden cursor-pointer max-w-[82px]"
              >
                {SUPPORTED_LANGUAGES.map((lang) => (
                  <option key={lang} value={lang} className="bg-[var(--ef-surface)] text-[var(--ef-ink)]">
                    {lang}
                  </option>
                ))}
              </select>
            </label>
            {onOpenCookiePrefs && (
              <button
                type="button"
                onClick={onOpenCookiePrefs}
                className="tap-press min-h-[34px] px-2.5 rounded-full border border-[var(--ef-border)] text-[11px] text-[var(--ef-ink-secondary)] inline-flex items-center gap-1"
              >
                <Cookie className="w-3 h-3" aria-hidden="true" />
                Cookies
              </button>
            )}
          </div>
        </div>

        <main className="hm-screen-in max-w-md mx-auto w-full my-auto py-3 sm:p-7 sm:rounded-[28px] sm:hm-glass space-y-4 sm:space-y-5">
          <div className="space-y-2 sm:space-y-3.5">
            <div className="w-11 h-11 sm:w-14 sm:h-14 rounded-[15px] sm:rounded-[18px] border border-[var(--ef-border)] bg-[var(--ef-surface)] flex items-center justify-center">
              <HabimoraMark size={28} className="text-[var(--ef-ink)] sm:scale-110" />
            </div>
            <h1 className="font-editorial text-[30px] sm:text-[40px] leading-[1.06] font-semibold tracking-tight text-[var(--ef-ink)]">
              Build better, every day.
            </h1>
            <p className="text-[13.5px] sm:text-[15.5px] leading-relaxed text-[var(--ef-ink-secondary)]">
              Build habits, track daily health, and keep calm routines that fit your schedule—offline and synced safely to your account.
            </p>
          </div>

          {authError && (
            <ErrorCard error={authError} context="auth" compact onDismiss={clearAuthError} />
          )}

          {/* Mandatory Pre-Registration Legal Acceptance */}
          <div className="rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)]/80 p-3 space-y-2">
            <label className="flex items-start gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={termsAccepted}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setTermsAccepted(checked);
                  if (checked) {
                    writePreAuthLegalAck();
                    setTermsReminder(false);
                  }
                }}
                className="mt-0.5 w-4 h-4 rounded accent-[var(--ef-coral)] shrink-0"
              />
              <span className="text-[12px] text-[var(--ef-ink-secondary)] leading-snug">
                I confirm I meet eligibility age rules and accept the{' '}
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    onOpenLegal?.('terms');
                  }}
                  className="underline text-[var(--ef-ink)] font-medium"
                >
                  Terms of Service
                </button>
                , and acknowledge the{' '}
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    onOpenLegal?.('privacy');
                  }}
                  className="underline text-[var(--ef-ink)] font-medium"
                >
                  Privacy Policy
                </button>{' '}
                &{' '}
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    onOpenLegal?.('cookies');
                  }}
                  className="underline text-[var(--ef-ink)] font-medium"
                >
                  Cookie Policy
                </button>
                .
              </span>
            </label>
            {termsReminder && (
              <p role="alert" className="text-[11px] font-medium text-[var(--ef-coral)] pl-6">
                Please accept the Terms of Service and acknowledge our Privacy Policy to continue.
              </p>
            )}
          </div>

          {/* Username & Password Authentication Form */}
          <UsernameAuthForm
            termsAccepted={termsAccepted}
            onRequireTerms={() => setTermsReminder(true)}
            onSuccess={() => {
              // Proceed in onboarding
            }}
          />

          <div className="relative flex py-1 items-center">
            <div className="flex-grow border-t border-[var(--ef-border)]/60"></div>
            <span className="shrink-0 mx-3 text-[11px] text-[var(--ef-ink-muted)] uppercase tracking-wider font-medium">
              or continue with
            </span>
            <div className="flex-grow border-t border-[var(--ef-border)]/60"></div>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:gap-2.5">
            <button
              type="button"
              disabled={isPending('google') || isPending('apple')}
              onClick={() => handleSignIn('google')}
              className="tap-press min-h-[42px] sm:min-h-[46px] rounded-xl border border-[var(--ef-border)] bg-[var(--ef-surface)] text-[var(--ef-ink)] text-[13px] sm:text-[14px] font-semibold flex items-center justify-center gap-2 disabled:opacity-60 hover:bg-[var(--ef-elevated)]"
            >
              <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" aria-hidden="true">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
              </svg>
              <span>{isPending('google') ? 'Signing in…' : 'Google'}</span>
            </button>
            <button
              type="button"
              disabled={isPending('apple') || isPending('google')}
              onClick={() => handleSignIn('apple')}
              className="tap-press min-h-[42px] sm:min-h-[46px] rounded-xl border border-[var(--ef-border)] bg-[var(--ef-surface)] text-[var(--ef-ink)] text-[13px] sm:text-[14px] font-semibold flex items-center justify-center gap-2 disabled:opacity-60 hover:bg-[var(--ef-elevated)]"
            >
              <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 fill-current" aria-hidden="true">
                <path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45z" />
              </svg>
              <span>{isPending('apple') ? 'Connecting…' : 'Apple'}</span>
            </button>
          </div>

          <p className="flex items-center justify-center gap-1.5 text-[11px] sm:text-[12px] text-[var(--ef-ink-secondary)] text-center pt-0.5">
            <Shield className="w-3.5 h-3.5 text-[var(--ef-coral)] shrink-0" aria-hidden="true" />
            Private to your account. Export or erase anytime.
          </p>
        </main>

        <footer className="max-w-md mx-auto w-full text-center text-[11px] text-[var(--ef-ink-secondary)] pb-2 flex items-center justify-center gap-3 flex-wrap">
          <button type="button" onClick={() => onOpenLegal?.('terms')} className="hover:underline">
            Terms
          </button>
          <span aria-hidden="true">·</span>
          <button type="button" onClick={() => onOpenLegal?.('privacy')} className="hover:underline">
            Privacy
          </button>
          <span aria-hidden="true">·</span>
          <button type="button" onClick={() => onOpenLegal?.('cookies')} className="hover:underline">
            Cookies
          </button>
        </footer>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] bg-[var(--ef-canvas)] text-[var(--ef-ink)] flex flex-col px-5 px-safe pt-safe pb-safe">
      {/* Compact top progress bar */}
      <div className="max-w-md mx-auto w-full flex items-center justify-between py-3">
        <button
          type="button"
          onClick={() => {
            if (step === 'routine') setStep('goals', 'back');
            else if (step === 'habits') setStep('routine', 'back');
            else if (step === 'ready') setStep('habits', 'back');
          }}
          disabled={step === 'goals' || step === 'welcome'}
          aria-label="Back"
          className="tap-press w-10 h-10 rounded-full flex items-center justify-center text-[var(--ef-ink-secondary)] disabled:opacity-0"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div className="flex items-center gap-1.5" aria-label={`Onboarding step: ${step}`}>
          {(['goals', 'routine', 'habits', 'ready'] as Step[]).map((s, idx) => {
            const currentIdx = ['goals', 'routine', 'habits', 'ready'].indexOf(step);
            return (
              <span
                key={s}
                className={`h-1 rounded-full transition-all ${
                  idx <= currentIdx ? 'w-7 bg-[var(--ef-coral)]' : 'w-4 bg-[var(--ef-border)]'
                }`}
              />
            );
          })}
        </div>
        <button
          type="button"
          onClick={async () => {
            completedRef.current = true;
            clearDraft();
            void trackEvent('onboarding_completed', { skipped: true });
            await completeOnboarding({
              goals: [],
              preferredStartTime: '07:30',
              preferredTimeOfDay: 'anytime',
              startingHabitCount: 3,
              selectedTemplates: [],
            });
          }}
          className="tap-press text-[13px] text-[var(--ef-ink-secondary)] hover:text-[var(--ef-ink)] min-h-[40px] px-2"
        >
          Skip setup
        </button>
      </div>

      <main
        key={step}
        className={`max-w-md mx-auto w-full flex-1 flex flex-col py-4 ${
          stepDir === 'back' ? 'hm-step-back' : 'hm-step-next'
        }`}
      >
        {step === 'goals' && (
          <div className="flex-1 flex flex-col justify-between gap-6">
            <div className="space-y-5">
              <div className="space-y-2">
                <h1 className="font-editorial text-[34px] leading-tight font-semibold">
                  Choose your focus
                </h1>
                <p className="text-sm text-[var(--ef-ink-secondary)]">
                  Pick up to a few areas—Habimora uses this to suggest starter habits you can edit or skip anytime.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {ONBOARDING_GOALS.map((g) => {
                  const active = draft.selectedGoals.includes(g.id);
                  return (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => toggleGoal(g.id)}
                      className={`tap-press min-h-[48px] rounded-2xl border px-3.5 text-left text-[14px] flex items-center justify-between gap-2 ${
                        active
                          ? 'bg-[var(--ef-surface)] border-[var(--ef-coral)] text-[var(--ef-ink)] font-medium'
                          : 'border-[var(--ef-border)] text-[var(--ef-ink-secondary)]'
                      }`}
                    >
                      <span className="truncate">{g.label}</span>
                      {active && <Check className="w-4 h-4 text-[var(--ef-coral)] shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                const nextRec = recommendTemplatesForGoals(draft.selectedGoals, draft.startingHabitCount);
                setStepDir('next');
                setDraft((prev) => ({
                  ...prev,
                  selectedTemplateIds: nextRec.map((t) => t.id),
                  step: 'routine',
                }));
                void trackEvent('onboarding_step_completed', { step: 'goals', count: draft.selectedGoals.length });
              }}
              className="tap-press w-full min-h-[50px] rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-[15px] font-semibold"
            >
              Continue
            </button>
          </div>
        )}

        {step === 'routine' && (
          <div className="flex-1 flex flex-col justify-between gap-6">
            <div className="space-y-6">
              <div className="space-y-2">
                <h1 className="font-editorial text-[34px] leading-tight font-semibold">
                  Your daily rhythm
                </h1>
                <p className="text-sm text-[var(--ef-ink-secondary)]">
                  These optional settings calibrate smart reminder defaults and gentle wellness targets.
                </p>
              </div>

              <label className="block space-y-1.5">
                <span className="text-sm text-[var(--ef-ink-secondary)] flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5 text-[var(--ef-coral)]" aria-hidden="true" />
                  Preferred language
                </span>
                <select
                  value={language}
                  aria-label="Preferred language"
                  onChange={(e) => handleLanguageChange(e.target.value)}
                  className="w-full rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)] px-4 py-3 text-sm text-[var(--ef-ink)]"
                >
                  {SUPPORTED_LANGUAGES.map((lang) => (
                    <option key={lang} value={lang}>
                      {lang}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1.5">
                <span className="text-sm text-[var(--ef-ink-secondary)]">When does your day usually start?</span>
                <input
                  type="time"
                  value={draft.preferredStartTime}
                  onChange={(e) => setDraft((prev) => ({ ...prev, preferredStartTime: e.target.value }))}
                  className="w-full rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)] px-4 py-3 text-base tabular-nums text-[var(--ef-ink)]"
                />
                <span className="block text-[11px] text-[var(--ef-ink-muted)]">
                  Pre-fills reminder suggestions when adding new habits.
                </span>
              </label>

              <div className="space-y-2">
                <span className="text-sm text-[var(--ef-ink-secondary)]">Best window for habits</span>
                <div className="grid grid-cols-2 gap-2">
                  {(['morning', 'afternoon', 'evening', 'anytime'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setDraft((prev) => ({ ...prev, preferredTimeOfDay: t }))}
                      className={`tap-press min-h-[44px] rounded-2xl border capitalize text-sm ${
                        draft.preferredTimeOfDay === t
                          ? 'bg-[var(--ef-surface)] border-[var(--ef-coral)] text-[var(--ef-ink)] font-medium'
                          : 'border-[var(--ef-border)] text-[var(--ef-ink-secondary)]'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              <label className="block space-y-1.5">
                <span className="text-sm text-[var(--ef-ink-secondary)]">Age range (optional — no birth date stored)</span>
                <select
                  value={draft.ageRange}
                  onChange={(e) => setDraft((prev) => ({ ...prev, ageRange: e.target.value as AgeRange }))}
                  className="w-full rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)] px-4 py-3 text-sm text-[var(--ef-ink)]"
                >
                  {AGE_RANGE_OPTIONS.map((o) => (
                    <option key={o.id} value={o.id}>{o.label}</option>
                  ))}
                </select>
                <p className="text-[11px] text-[var(--ef-ink-muted)] flex items-start gap-1.5">
                  <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[var(--ef-coral)]" aria-hidden="true" />
                  Only suggests age-appropriate daily hydration & step goals; leave as “Prefer not to say” to skip.
                </p>
              </label>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-[var(--ef-ink-secondary)]">Starting habits</span>
                  <span className="font-semibold tabular-nums text-[var(--ef-coral)]">{draft.startingHabitCount}</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={5}
                  value={draft.startingHabitCount}
                  onChange={(e) => setDraft((prev) => ({ ...prev, startingHabitCount: Number(e.target.value) }))}
                  className="w-full accent-[var(--ef-coral)]"
                />
                <p className="text-xs text-[var(--ef-ink-muted)]">
                  Starting with 1–3 habits makes consistency easier to build.
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => {
                  setStep('habits');
                  void trackEvent('onboarding_step_completed', { step: 'routine' });
                }}
                className="tap-press w-full min-h-[50px] rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-[15px] font-semibold"
              >
                See recommendations
              </button>
              <button
                type="button"
                onClick={() => setStep('habits')}
                className="w-full min-h-[36px] text-[12px] text-[var(--ef-ink-secondary)]"
              >
                Skip this step
              </button>
            </div>
          </div>
        )}

        {step === 'habits' && (
          <div className="flex-1 flex flex-col justify-between gap-6">
            <div className="space-y-5">
              <div className="space-y-2">
                <h1 className="font-editorial text-[34px] leading-tight font-semibold">
                  Pick your first habits
                </h1>
                <p className="text-sm text-[var(--ef-ink-secondary)]">
                  Toggle the habits to add today. You can archive, pause, or edit them anytime.
                </p>
              </div>

              <div className="space-y-2.5">
                {recommended.map((tpl) => {
                  const active = draft.selectedTemplateIds.includes(tpl.id);
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => toggleTemplate(tpl.id)}
                      className={`tap-press w-full rounded-[20px] border p-3.5 flex items-center gap-3.5 text-left ${
                        active
                          ? 'bg-[var(--ef-surface)] border-[var(--ef-coral)]'
                          : 'border-[var(--ef-border)] opacity-75'
                      }`}
                    >
                      <span className="w-10 h-10 rounded-xl bg-[var(--ef-elevated)] flex items-center justify-center shrink-0">
                        <HabitIcon name={tpl.icon} className="w-5 h-5" />
                      </span>
                      <span className="flex-1 min-w-0">
                        <span className="block font-editorial text-[18px] font-semibold truncate">{tpl.name}</span>
                        <span className="block text-xs text-[var(--ef-ink-secondary)] truncate">
                          {tpl.habitType === 'check' ? 'daily check' : `${tpl.targetValue} ${tpl.targetUnit}`}
                        </span>
                      </span>
                      <span
                        className={`w-7 h-7 rounded-full border flex items-center justify-center shrink-0 transition-[background-color,border-color,color,transform] duration-200 ${
                          active
                            ? 'hm-check-pop bg-[var(--ef-check-bg)] border-[var(--ef-check-bg)] text-[var(--ef-check-fg)]'
                            : 'border-[var(--ef-border)] text-transparent'
                        }`}
                      >
                        <Check
                          className={`w-4 h-4 transition-[transform,opacity] duration-200 ${
                            active ? 'scale-100 opacity-100' : 'scale-50 opacity-0'
                          }`}
                          strokeWidth={2.5}
                        />
                      </span>
                    </button>
                  );
                })}
              </div>

              <label className="block space-y-1.5">
                <span className="text-xs text-[var(--ef-ink-secondary)]">Or add your own habit</span>
                <input
                  type="text"
                  value={draft.customHabitName}
                  onChange={(e) => setDraft((prev) => ({ ...prev, customHabitName: e.target.value }))}
                  placeholder="e.g. practice guitar"
                  className="w-full rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)] px-4 py-3 text-sm text-[var(--ef-ink)] placeholder:text-[var(--ef-ink-muted)]"
                />
              </label>
            </div>

            <button
              type="button"
              onClick={() => {
                setStep('ready');
                void trackEvent('onboarding_step_completed', { step: 'habits', selected: chosenTemplates.length });
              }}
              className="tap-press w-full min-h-[50px] rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-[15px] font-semibold"
            >
              Continue
            </button>
          </div>
        )}

        {step === 'ready' && (
          <div className="flex-1 flex flex-col justify-between gap-6">
            <div className="space-y-5 my-auto">
              <div className="space-y-2">
                <HabimoraMark size={36} className="text-[var(--ef-coral)]" />
                <h1 className="font-editorial text-[36px] leading-tight font-semibold">
                  Ready to begin
                </h1>
                <p className="text-sm text-[var(--ef-ink-secondary)]">
                  Here’s your starting lineup for today. Keep it calm and repeatable.
                </p>
              </div>
              {finishError ? (
                <ErrorCard error={finishError} context="save" compact onRetry={() => void handleFinish()} />
              ) : null}
              <div className="rounded-[24px] border border-[var(--ef-border)] bg-[var(--ef-surface)] divide-y divide-[var(--ef-border)]/60">
                {chosenTemplates.map((t) => (
                  <div key={t.id} className="px-4 py-3.5 flex items-center gap-3">
                    <HabitIcon name={t.icon} className="w-5 h-5 text-[var(--ef-coral)] shrink-0" />
                    <span className="font-editorial text-[17px] font-semibold flex-1 truncate">{t.name}</span>
                    <span className="text-xs text-[var(--ef-ink-secondary)] tabular-nums">
                      {t.habitType === 'check' ? 'daily' : `${t.targetValue} ${t.targetUnit}`}
                    </span>
                  </div>
                ))}
                {draft.customHabitName.trim() && (
                  <div className="px-4 py-3.5 flex items-center gap-3">
                    <HabitIcon name="target" className="w-5 h-5 text-[var(--ef-coral)] shrink-0" />
                    <span className="font-editorial text-[17px] font-semibold flex-1 truncate">
                      {draft.customHabitName.trim().toLowerCase()}
                    </span>
                    <span className="text-xs text-[var(--ef-ink-secondary)]">daily</span>
                  </div>
                )}
                {chosenTemplates.length === 0 && !draft.customHabitName.trim() && (
                  <div className="px-4 py-5 text-sm text-[var(--ef-ink-secondary)] text-center">
                    Starting with a blank canvas. You can create your first habit anytime.
                  </div>
                )}
              </div>
            </div>

            <button
              type="button"
              disabled={finishing}
              onClick={() => void handleFinish()}
              className="tap-press w-full min-h-[52px] rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-[15px] font-semibold disabled:opacity-50"
            >
              {finishing ? 'Preparing your space…' : 'Start my journey'}
            </button>
          </div>
        )}
      </main>
    </div>
  );
};
