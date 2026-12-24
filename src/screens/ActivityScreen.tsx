import React, { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Bell,
  BookOpen,
  CalendarDays,
  ChevronRight,
  Droplets,
  Dumbbell,
  Flame,
  FolderHeart,
  Footprints,
  HeartPulse,
  LayoutGrid,
  MessageSquareText,
  Moon,
  Sparkles,
  Sun,
  Target,
  Timer,
  User as UserIcon,
  Users,
} from 'lucide-react';
import {
  calculateOverallDailyStreak,
  calculateSleepDurationMinutes,
  type TranslationKey,
} from '../core';
import { useApp } from '../context/AppContext';
import { useFeatures } from '../context/FeaturesContext';
import { useHealth } from '../context/HealthContext';
import { useI18n } from '../context/I18nContext';
import { useWellness } from '../context/WellnessContext';
import { useWorkouts } from '../context/WorkoutContext';
import { useUserDraft } from '../hooks/useUserDraft';
import { DashboardSkeleton } from '../components/Skeleton';
import { SectionErrorBoundary } from '../components/SectionErrorBoundary';
import { BentoCard } from '../components/ui/BentoCard';
import { OnyxIcon } from '../components/ui/Icon';
import type { InsightsSubTab } from './InsightsScreen';
import type { PlanSubTab } from './PlanScreen';

const GymModule = lazy(() =>
  import('../components/workout/GymModule').then((m) => ({ default: m.GymModule }))
);
const PlanScreen = lazy(() =>
  import('./PlanScreen').then((m) => ({ default: m.PlanScreen }))
);
const HealthScreen = lazy(() =>
  import('./HealthScreen').then((m) => ({ default: m.HealthScreen }))
);
const AICoachScreen = lazy(() =>
  import('./AICoachScreen').then((m) => ({ default: m.AICoachScreen }))
);
const GroupsScreen = lazy(() =>
  import('./GroupsScreen').then((m) => ({ default: m.GroupsScreen }))
);

export type ActivitySection = 'overview' | 'plan' | 'health' | 'workouts' | 'coach' | 'groups';

interface ActivityScreenProps {
  requestedSection?: ActivitySection | null;
  requestedPlanSubTab?: PlanSubTab | null;
  requestedToken?: number;
  onSelectDate: (d: string) => void;
  onOpenSettings: () => void;
  onOpenInsights?: (subTab?: InsightsSubTab) => void;
  onOpenReminders?: () => void;
}

const SECTIONS: Array<{ id: ActivitySection; labelKey: TranslationKey; icon: typeof LayoutGrid }> = [
  { id: 'overview', labelKey: 'hub.all', icon: LayoutGrid },
  { id: 'plan', labelKey: 'hub.planFlow', icon: CalendarDays },
  { id: 'health', labelKey: 'hub.health', icon: HeartPulse },
  { id: 'workouts', labelKey: 'hub.gym', icon: Dumbbell },
  { id: 'coach', labelKey: 'hub.coach', icon: MessageSquareText },
  { id: 'groups', labelKey: 'hub.groups', icon: Users },
];

export const ActivityScreen: React.FC<ActivityScreenProps> = ({
  requestedSection,
  requestedPlanSubTab,
  requestedToken,
  onSelectDate,
  onOpenSettings,
  onOpenInsights,
  onOpenReminders,
}) => {
  const { user, profile, habits, entries, aiReviews, todayKey } = useApp();
  const { routines, goals, focusSessions, spaces, journalEntries, groups } = useFeatures();
  const { items: healthItems, todaySlots, adherence7d } = useHealth();
  const { wellnessProfile, todayWater, todaySteps, todaySleep } = useWellness();
  const { activeSession, sessions, getPlannedForDate } = useWorkouts();
  const { t, tx, formatNumber } = useI18n();

  const [section, setSection] = useUserDraft<ActivitySection>(user?.uid, 'activity_section', 'overview', 'ui');
  const [activeSub, setActiveSub] = useState<ActivitySection>(section);
  const [planSubTab, setPlanSubTab] = useState<PlanSubTab | null>(requestedPlanSubTab ?? null);
  const [planToken, setPlanToken] = useState<number>(0);

  useEffect(() => {
    setActiveSub(section);
  }, [section]);

  useEffect(() => {
    if (requestedSection) {
      setSection(requestedSection);
      setActiveSub(requestedSection);
    }
    if (requestedPlanSubTab) {
      setPlanSubTab(requestedPlanSubTab);
      setPlanToken((t) => t + 1);
    }
  }, [requestedSection, requestedPlanSubTab, requestedToken, setSection]);

  const selectSection = (next: ActivitySection, sub?: PlanSubTab) => {
    setSection(next);
    setActiveSub(next);
    if (sub) {
      setPlanSubTab(sub);
      setPlanToken((t) => t + 1);
    }
  };

  const streak = useMemo(
    () => calculateOverallDailyStreak(habits, entries, todayKey, profile?.weekStartsOn ?? 1),
    [habits, entries, todayKey, profile?.weekStartsOn]
  );

  const plannedWorkout = useMemo(() => getPlannedForDate(todayKey), [getPlannedForDate, todayKey]);
  const dueMedsCount = useMemo(
    () => todaySlots.filter((s) => s.state === 'due' || s.state === 'missed').length,
    [todaySlots]
  );
  const completedWorkoutsCount = useMemo(
    () => sessions.filter((s) => s.status === 'completed').length,
    [sessions]
  );
  const focusMinutes = useMemo(
    () =>
      Math.round(
        focusSessions
          .filter((s) => s.status === 'completed' && (s.mode === 'focus' || s.mode === 'custom'))
          .reduce((acc, s) => acc + s.durationSec, 0) / 60
      ),
    [focusSessions]
  );
  const sleepHoursText = useMemo(() => {
    const mins = todaySleep
      ? todaySleep.durationMinutes
      : calculateSleepDurationMinutes(wellnessProfile.preferredBedtime, wellnessProfile.preferredWakeTime);
    return `${Math.round((mins / 60) * 10) / 10}h`;
  }, [todaySleep, wellnessProfile.preferredBedtime, wellnessProfile.preferredWakeTime]);

  return (
    <div className="min-h-[100dvh] bg-[var(--ef-canvas)] text-[var(--ef-ink)] pb-nav">
      <header className="sticky top-0 z-30 bg-[var(--ef-canvas)]/95 backdrop-blur-md pt-safe border-b border-[var(--ef-border)]/50">
        <div className="max-w-md lg:max-w-5xl mx-auto px-4 sm:px-5 h-[54px] flex items-center justify-between gap-2">
          <div>
            <h1 className="font-editorial text-[24px] font-semibold tracking-tight leading-none">{tx('c.actTitle')}</h1>
          </div>
          <div className="flex items-center gap-1.5">
            {onOpenReminders && (
              <button
                type="button"
                onClick={onOpenReminders}
                aria-label={tx('screens.notificationCentre')}
                title={tx('f.notifTitle')}
                className="tap-press w-9 h-9 rounded-full border border-[var(--ef-border)] bg-[var(--ef-surface)] flex items-center justify-center text-[var(--ef-ink-secondary)] hover:text-[var(--ef-coral)]"
              >
                <OnyxIcon icon={Bell} size={16} />
              </button>
            )}
            <button
              type="button"
              onClick={onOpenSettings}
              aria-label={tx('f.profileSettingsAria')}
              className="tap-press w-9 h-9 rounded-full border border-[var(--ef-border)] bg-[var(--ef-surface)] flex items-center justify-center overflow-hidden text-[var(--ef-ink-secondary)]"
            >
              {profile?.avatarUrl && /^https:\/\//.test(profile.avatarUrl) ? (
                <img
                  src={profile.avatarUrl}
                  alt={profile.displayName}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <OnyxIcon icon={UserIcon} size={16} />
              )}
            </button>
          </div>
        </div>

        {/* Clean Top Section Switcher */}
        <div className="max-w-md lg:max-w-5xl mx-auto px-4 sm:px-5 pb-3">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {SECTIONS.map((s) => {
              const isActive = activeSub === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => selectSection(s.id)}
                  className={`tap-press min-h-[36px] px-3.5 rounded-full text-[12px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                    isActive
                      ? 'bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] font-semibold'
                      : 'border border-[var(--ef-border)] bg-[var(--ef-surface)] text-[var(--ef-ink-secondary)] hover:text-[var(--ef-ink)]'
                  }`}
                >
                  <OnyxIcon icon={s.icon} size={14} active={isActive} />
                  <span>{t(s.labelKey)}</span>
                </button>
              );
            })}
          </div>
        </div>
      </header>

      <main className="max-w-md lg:max-w-5xl mx-auto px-4 sm:px-5 pt-4">
        {activeSub === 'overview' && (
          <div className="space-y-4">
            <div className="flex items-baseline justify-between gap-2">
              <div>
                <h2 className="font-editorial text-[20px] font-semibold">{tx('screens.allTools')}</h2>
                <p className="text-[12px] text-[var(--ef-ink-secondary)]">
                  {tx('c.actSub')}
                </p>
              </div>
              <span className="text-[11px] font-medium text-[var(--ef-coral)] tabular-nums shrink-0">
                {streak.current}d streak
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Planner, Routines, Goals, Focus, Flow */}
              <BentoCard className="space-y-3 sm:col-span-2">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span className="w-10 h-10 rounded-2xl bg-[var(--ef-coral-soft)] border border-[var(--ef-coral)]/35 flex items-center justify-center text-[var(--ef-coral)] shrink-0">
                      <CalendarDays className="w-5 h-5" />
                    </span>
                    <div>
                      <h3 className="font-editorial text-[18px] font-semibold">{tx('f.plannerFlowGoals')}</h3>
                      <p className="text-[12px] text-[var(--ef-ink-secondary)]">
                        {tx('c.actPlanSub')}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => selectSection('plan', 'week')}
                    className="tap-press min-h-[34px] px-3 rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-[12px] font-semibold shrink-0"
                  >
                    Open Plan
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {[
                    { id: 'week' as PlanSubTab, label: 'Week & Calendar', meta: `${habits.filter((h) => h.status === 'active').length} habits`, icon: CalendarDays, accent: 'text-[var(--ef-coral)]' },
                    { id: 'flow' as PlanSubTab, label: 'Daily Flow', meta: 'Morning & night', icon: Sun, accent: 'text-[var(--ef-amber)]' },
                    { id: 'routines' as PlanSubTab, label: 'Routines', meta: `${routines.length} saved`, icon: Flame, accent: 'text-[var(--ef-coral)]' },
                    { id: 'goals' as PlanSubTab, label: 'Goals', meta: `${goals.length} active`, icon: Target, accent: 'text-[var(--ef-sage)]' },
                    { id: 'focus' as PlanSubTab, label: 'Focus Timer', meta: `${focusMinutes}m logged`, icon: Timer, accent: 'text-[var(--ef-slate)]' },
                    { id: 'spaces' as PlanSubTab, label: 'My Spaces', meta: `${spaces.length} items`, icon: FolderHeart, accent: 'text-[var(--ef-amber)]' },
                  ].map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => selectSection('plan', item.id)}
                        className="tap-press rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-bg)] p-3 text-start hover:border-[var(--ef-coral)]/50 transition-colors"
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <Icon className={`w-4 h-4 ${item.accent}`} />
                          <ChevronRight className="w-3.5 h-3.5 text-[var(--ef-ink-muted)]" />
                        </div>
                        <p className="text-[13px] font-semibold mt-1.5 truncate">{item.label}</p>
                        <p className="text-[11px] text-[var(--ef-ink-secondary)] tabular-nums truncate">{item.meta}</p>
                      </button>
                    );
                  })}
                </div>
              </BentoCard>

              {/* Health & Wellness */}
              <BentoCard className="space-y-3" onClick={() => selectSection('health')}>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="w-10 h-10 rounded-2xl bg-[var(--ef-sage-soft)] border border-[var(--ef-sage)]/35 flex items-center justify-center text-[var(--ef-sage)] shrink-0">
                      <HeartPulse className="w-5 h-5" />
                    </span>
                    <div>
                      <h3 className="font-editorial text-[17px] font-semibold">{tx('c.tdHealthWellness')}</h3>
                      <p className="text-[11px] text-[var(--ef-ink-secondary)]">
                        {healthItems.length} tracked ·{' '}
                        {dueMedsCount > 0
                          ? `${dueMedsCount} due now`
                          : adherence7d.adherenceRate !== null
                            ? `${adherence7d.adherenceRate}% 7d adherence`
                            : 'Private vault'}
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[var(--ef-ink-muted)] shrink-0 mt-1" />
                </div>
                <div className="grid grid-cols-3 gap-2 text-[11px] pt-1 border-t border-[var(--ef-border)]/50">
                  <div className="flex items-center gap-1 text-[var(--ef-ink-secondary)] tabular-nums truncate">
                    <Droplets className="w-3.5 h-3.5 text-[var(--ef-slate)] shrink-0" />
                    <span>{formatNumber(todayWater?.totalMl ?? 0)}ml</span>
                  </div>
                  <div className="flex items-center gap-1 text-[var(--ef-ink-secondary)] tabular-nums truncate">
                    <Footprints className="w-3.5 h-3.5 text-[var(--ef-sage)] shrink-0" />
                    <span>{formatNumber(todaySteps?.steps ?? 0)}</span>
                  </div>
                  <div className="flex items-center gap-1 text-[var(--ef-ink-secondary)] tabular-nums truncate">
                    <Moon className="w-3.5 h-3.5 text-[var(--ef-amber)] shrink-0" />
                    <span>{sleepHoursText}</span>
                  </div>
                </div>
              </BentoCard>

              {/* AI Coach */}
              <BentoCard className="space-y-3" onClick={() => selectSection('coach')}>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="w-10 h-10 rounded-2xl bg-[var(--ef-coral-soft)] border border-[var(--ef-coral)]/35 flex items-center justify-center text-[var(--ef-coral)] shrink-0">
                      <Sparkles className="w-5 h-5" />
                    </span>
                    <div>
                      <h3 className="font-editorial text-[17px] font-semibold">Habimora AI Coach</h3>
                      <p className="text-[11px] text-[var(--ef-ink-secondary)]">
                        {profile?.aiCoachingEnabled === false
                          ? 'AI coaching paused in Settings'
                          : aiReviews[0]?.title || 'Reflections, chat & pattern adjustments'}
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[var(--ef-ink-muted)] shrink-0 mt-1" />
                </div>
                <p className="text-[12px] text-[var(--ef-ink-secondary)] line-clamp-2 pt-1 border-t border-[var(--ef-border)]/50">
                  {aiReviews[0]?.summary || 'Review weekly consistency, spot missed triggers, and apply one-tap habit adjustments.'}
                </p>
              </BentoCard>

              {/* Groups & Community */}
              <BentoCard className="space-y-2.5" onClick={() => selectSection('groups')}>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="w-10 h-10 rounded-2xl bg-[var(--ef-amber-soft)] border border-[var(--ef-amber)]/35 flex items-center justify-center text-[var(--ef-amber)] shrink-0">
                      <Users className="w-5 h-5" />
                    </span>
                    <div>
                      <h3 className="font-editorial text-[17px] font-semibold">{tx('f.groupsCommunity')}</h3>
                      <p className="text-[11px] text-[var(--ef-ink-secondary)] tabular-nums">
                        {groups.length} accountability group{groups.length === 1 ? '' : 's'}
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[var(--ef-ink-muted)] shrink-0 mt-1" />
                </div>
                <p className="text-[12px] text-[var(--ef-ink-secondary)] pt-1 border-t border-[var(--ef-border)]/50">
                  Invite-only challenges, discovery profiles, and peer accountability chat.
                </p>
              </BentoCard>

              {/* Gym & Workouts */}
              <BentoCard className="space-y-2.5" onClick={() => selectSection('workouts')}>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="w-10 h-10 rounded-2xl bg-[var(--ef-slate-soft)] border border-[var(--ef-slate)]/35 flex items-center justify-center text-[var(--ef-slate)] shrink-0">
                      <Dumbbell className="w-5 h-5" />
                    </span>
                    <div>
                      <h3 className="font-editorial text-[17px] font-semibold">{tx('f.gymWorkouts')}</h3>
                      <p className="text-[11px] text-[var(--ef-ink-secondary)] tabular-nums">
                        {activeSession
                          ? `In progress: ${activeSession.routineNameSnapshot}`
                          : plannedWorkout.routine
                            ? `Planned today: ${plannedWorkout.routine.name}`
                            : `${completedWorkoutsCount} logged workouts`}
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[var(--ef-ink-muted)] shrink-0 mt-1" />
                </div>
                <p className="text-[12px] text-[var(--ef-ink-secondary)] pt-1 border-t border-[var(--ef-border)]/50">
                  Split scheduler, live rest timer, curated exercise library & PR tracking.
                </p>
              </BentoCard>
            </div>

            {/* Direct Shortcuts to Insights & Journal */}
            {onOpenInsights && (
              <BentoCard className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-semibold uppercase tracking-[0.1em] text-[var(--ef-ink-muted)]">
                    {tx('c.actAnalytics')}
                  </span>
                  <button
                    type="button"
                    onClick={() => onOpenInsights('stats')}
                    className="text-[12px] font-medium text-[var(--ef-coral)]"
                  >
                    Open Insights
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenInsights('stats')}
                    className="tap-press rounded-xl border border-[var(--ef-border)] bg-[var(--ef-bg)] px-3 py-2.5 text-start flex items-center gap-2"
                  >
                    <BarChart3 className="w-4 h-4 text-[var(--ef-coral)] shrink-0" />
                    <span className="text-[12px] font-medium truncate">{tx('f.habitStats')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenInsights('journal')}
                    className="tap-press rounded-xl border border-[var(--ef-border)] bg-[var(--ef-bg)] px-3 py-2.5 text-start flex items-center gap-2"
                  >
                    <BookOpen className="w-4 h-4 text-[var(--ef-sage)] shrink-0" />
                    <span className="text-[12px] font-medium truncate">Journal ({journalEntries.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenInsights('recap')}
                    className="tap-press rounded-xl border border-[var(--ef-border)] bg-[var(--ef-bg)] px-3 py-2.5 text-start flex items-center gap-2"
                  >
                    <Sparkles className="w-4 h-4 text-[var(--ef-amber)] shrink-0" />
                    <span className="text-[12px] font-medium truncate">{tx('f.yearlyRecap')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenInsights('fitness')}
                    className="tap-press rounded-xl border border-[var(--ef-border)] bg-[var(--ef-bg)] px-3 py-2.5 text-start flex items-center gap-2"
                  >
                    <Dumbbell className="w-4 h-4 text-[var(--ef-slate)] shrink-0" />
                    <span className="text-[12px] font-medium truncate">{tx('f.muscleMap')}</span>
                  </button>
                </div>
              </BentoCard>
            )}
          </div>
        )}

        {activeSub !== 'overview' && (
          <SectionErrorBoundary
            key={activeSub}
            sectionName={
              activeSub === 'coach'
                ? 'Habimora AI Coach'
                : activeSub === 'workouts'
                ? 'Workouts'
                : activeSub === 'plan'
                ? 'Plan & Flow'
                : activeSub === 'health'
                ? 'Health & Wellness'
                : 'Groups'
            }
          >
            <Suspense fallback={<DashboardSkeleton />}>
              {activeSub === 'workouts' && <GymModule />}
              {activeSub === 'plan' && (
                <PlanScreen
                  embedded
                  requestedSubTab={planSubTab}
                  requestedToken={planToken}
                  onOpenSettings={onOpenSettings}
                  onSelectDate={onSelectDate}
                  onOpenHealth={() => selectSection('health')}
                />
              )}
              {activeSub === 'health' && (
                <HealthScreen embedded onOpenSettings={onOpenSettings} />
              )}
              {activeSub === 'coach' && (
                <AICoachScreen embedded onOpenSettings={onOpenSettings} />
              )}
              {activeSub === 'groups' && (
                <GroupsScreen embedded onOpenSettings={onOpenSettings} />
              )}
            </Suspense>
          </SectionErrorBoundary>
        )}
      </main>
    </div>
  );
};
