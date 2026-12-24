import React from 'react';
import { useI18n } from '../context/I18nContext';

export const SkeletonBlock: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div
    aria-hidden="true"
    className={`rounded-xl bg-[var(--ef-elevated)]/80 animate-pulse motion-reduce:animate-none ${className}`}
  />
);

export const DashboardSkeleton: React.FC = () => {
  const { tx } = useI18n();
  return (
  <div className="space-y-3" aria-label={tx('ui.loadingDashboard')} role="status">
    <div className="space-y-2 pb-2 border-b border-[var(--ef-border)]/50">
      <div className="flex items-center justify-between gap-2">
        <SkeletonBlock className="h-3.5 w-32" />
        <SkeletonBlock className="h-3.5 w-24" />
      </div>
      <div className="flex items-baseline justify-between gap-3">
        <SkeletonBlock className="h-8 w-40" />
        <SkeletonBlock className="h-4 w-20" />
      </div>
      <SkeletonBlock className="h-1.5 w-full rounded-full" />
    </div>
    <div className="space-y-2">
      {[1, 2, 3].map((k) => (
        <div
          key={k}
          className="rounded-[18px] border border-[var(--ef-border)]/70 bg-[var(--ef-surface)] p-4 flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3 flex-1">
            <SkeletonBlock className="w-10 h-10 rounded-xl shrink-0" />
            <div className="space-y-2 flex-1">
              <SkeletonBlock className="h-4 w-3/5" />
              <SkeletonBlock className="h-3 w-2/5" />
            </div>
          </div>
          <SkeletonBlock className="w-9 h-9 rounded-full shrink-0" />
        </div>
      ))}
    </div>
  </div>
  );
};

export const HealthSkeleton: React.FC = () => {
  const { tx } = useI18n();
  return (
  <div className="space-y-4" aria-label={tx('ui.loadingHealth')} role="status">
    <div className="rounded-[22px] border border-[var(--ef-border)]/70 bg-[var(--ef-surface)] p-4 space-y-3">
      <div className="flex items-center justify-between">
        <SkeletonBlock className="h-5 w-36" />
        <SkeletonBlock className="h-5 w-16 rounded-full" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <SkeletonBlock className="h-16 rounded-2xl" />
        <SkeletonBlock className="h-16 rounded-2xl" />
      </div>
    </div>
    <div className="rounded-[22px] border border-[var(--ef-border)]/70 bg-[var(--ef-surface)] p-4 space-y-3">
      {[1, 2, 3].map((k) => (
        <div key={k} className="flex items-center justify-between gap-3 py-1">
          <div className="space-y-1.5 flex-1">
            <SkeletonBlock className="h-3 w-20" />
            <SkeletonBlock className="h-4 w-40" />
          </div>
          <SkeletonBlock className="h-8 w-24 rounded-full" />
        </div>
      ))}
    </div>
  </div>
  );
};

export const JournalSkeleton: React.FC = () => {
  const { tx } = useI18n();
  return (
  <div className="space-y-3" aria-label={tx('ui.loadingJournal')} role="status">
    {[1, 2].map((k) => (
      <div
        key={k}
        className="rounded-[22px] border border-[var(--ef-border)]/70 bg-[var(--ef-surface)] p-4 space-y-2.5"
      >
        <div className="flex items-center justify-between">
          <div className="space-y-1.5">
            <SkeletonBlock className="h-3.5 w-24" />
            <SkeletonBlock className="h-3 w-36" />
          </div>
          <div className="flex gap-1.5">
            <SkeletonBlock className="w-8 h-8 rounded-full" />
            <SkeletonBlock className="w-8 h-8 rounded-full" />
          </div>
        </div>
        <SkeletonBlock className="h-4 w-full" />
        <SkeletonBlock className="h-4 w-4/5" />
      </div>
    ))}
  </div>
  );
};

export const CommunitySkeleton: React.FC = () => {
  const { tx } = useI18n();
  return (
  <div className="space-y-3" aria-label={tx('ui.loadingCommunity')} role="status">
    {[1, 2, 3].map((k) => (
      <div
        key={k}
        className="rounded-[22px] border border-[var(--ef-border)]/70 bg-[var(--ef-surface)] p-4 flex items-center justify-between gap-3"
      >
        <div className="space-y-2 flex-1">
          <SkeletonBlock className="h-4 w-44" />
          <SkeletonBlock className="h-3 w-28" />
        </div>
        <SkeletonBlock className="h-9 w-20 rounded-full shrink-0" />
      </div>
    ))}
  </div>
  );
};

export const SpacesSkeleton: React.FC = () => {
  const { tx } = useI18n();
  return (
  <div className="grid grid-cols-1 gap-3" aria-label={tx('ui.loadingSpaces')} role="status">
    {[1, 2].map((k) => (
      <div
        key={k}
        className="rounded-[22px] border border-[var(--ef-border)]/70 bg-[var(--ef-surface)] p-4 space-y-2.5"
      >
        <div className="flex items-center justify-between">
          <SkeletonBlock className="h-4 w-36" />
          <SkeletonBlock className="h-4 w-16 rounded-full" />
        </div>
        <SkeletonBlock className="h-3.5 w-52" />
      </div>
    ))}
  </div>
  );
};

export const SettingsSkeleton: React.FC = () => {
  const { tx } = useI18n();
  return (
  <div className="max-w-md lg:max-w-2xl mx-auto px-5 py-6 space-y-5" aria-label={tx('ui.loadingSettings')} role="status">
    <div className="rounded-[24px] border border-[var(--ef-border)]/70 bg-[var(--ef-surface)] p-5 space-y-4">
      <div className="flex items-center gap-3.5">
        <SkeletonBlock className="w-12 h-12 rounded-full" />
        <div className="space-y-2 flex-1">
          <SkeletonBlock className="h-4 w-32" />
          <SkeletonBlock className="h-3 w-48" />
        </div>
      </div>
      <SkeletonBlock className="h-10 w-full rounded-2xl" />
    </div>
    <div className="rounded-[24px] border border-[var(--ef-border)]/70 bg-[var(--ef-surface)] p-5 space-y-3">
      <SkeletonBlock className="h-5 w-28" />
      <SkeletonBlock className="h-11 w-full rounded-2xl" />
    </div>
  </div>
  );
};
