import React, { useState } from 'react';
import { Calendar, Dumbbell, History, LayoutGrid, Library } from 'lucide-react';
import type { TranslationKey } from '../../core';
import { useI18n } from '../../context/I18nContext';
import { OnyxIcon } from '../ui/Icon';
import { ExerciseLibrarySheet } from './ExerciseLibrarySheet';
import { WorkoutDashboardView } from './WorkoutDashboardView';
import { WorkoutHistoryView } from './WorkoutHistoryView';
import { WorkoutLibraryView } from './WorkoutLibraryView';
import { WorkoutPlannerView } from './WorkoutPlannerView';

export type GymSubTab = 'dashboard' | 'planner' | 'library' | 'history';

export const GymModule: React.FC<{ initialTab?: GymSubTab }> = ({ initialTab = 'dashboard' }) => {
  const { t } = useI18n();
  const [tab, setTab] = useState<GymSubTab>(initialTab);
  const [exerciseDrawerOpen, setExerciseDrawerOpen] = useState(false);

  const subTabs: Array<{ id: GymSubTab; labelKey: TranslationKey; icon: typeof LayoutGrid }> = [
    { id: 'dashboard', labelKey: 'workout.dashboard', icon: LayoutGrid },
    { id: 'planner', labelKey: 'workout.planner', icon: Calendar },
    { id: 'library', labelKey: 'plan.routines', icon: Library },
    { id: 'history', labelKey: 'workout.history', icon: History },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        {subTabs.map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`tap-press min-h-[36px] px-3.5 rounded-full text-[12px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                active
                  ? 'bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] font-semibold'
                  : 'border border-[var(--ef-border)] bg-[var(--ef-surface)] text-[var(--ef-ink-secondary)]'
              }`}
            >
              <OnyxIcon icon={item.icon} size={14} active={active} />
              <span>{t(item.labelKey)}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setExerciseDrawerOpen(true)}
          className="tap-press min-h-[36px] px-3.5 rounded-full border border-[var(--ef-border)] bg-[var(--ef-surface)] text-[var(--ef-ink-secondary)] text-[12px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
        >
          <OnyxIcon icon={Dumbbell} size={14} />
          <span>{t('workout.library')}</span>
        </button>
      </div>

      {tab === 'dashboard' && <WorkoutDashboardView onNavigateTab={(next) => setTab(next)} />}
      {tab === 'planner' && <WorkoutPlannerView onOpenLibrary={() => setTab('library')} />}
      {tab === 'library' && <WorkoutLibraryView />}
      {tab === 'history' && <WorkoutHistoryView />}

      <ExerciseLibrarySheet
        open={exerciseDrawerOpen}
        onClose={() => setExerciseDrawerOpen(false)}
      />
    </div>
  );
};
