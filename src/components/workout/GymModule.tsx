import React, { useState } from 'react';
import { Calendar, Dumbbell, History, LayoutGrid, Library } from 'lucide-react';
import { OnyxIcon } from '../ui/Icon';
import { ExerciseLibrarySheet } from './ExerciseLibrarySheet';
import { WorkoutDashboardView } from './WorkoutDashboardView';
import { WorkoutHistoryView } from './WorkoutHistoryView';
import { WorkoutLibraryView } from './WorkoutLibraryView';
import { WorkoutPlannerView } from './WorkoutPlannerView';

export type GymSubTab = 'dashboard' | 'planner' | 'library' | 'history';

export const GymModule: React.FC<{ initialTab?: GymSubTab }> = ({ initialTab = 'dashboard' }) => {
  const [tab, setTab] = useState<GymSubTab>(initialTab);
  const [exerciseDrawerOpen, setExerciseDrawerOpen] = useState(false);

  const subTabs: Array<{ id: GymSubTab; label: string; icon: typeof LayoutGrid }> = [
    { id: 'dashboard', label: 'Overview', icon: LayoutGrid },
    { id: 'planner', label: 'Planner', icon: Calendar },
    { id: 'library', label: 'Routines', icon: Library },
    { id: 'history', label: 'History', icon: History },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        {subTabs.map((t) => {
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`tap-press min-h-[36px] px-3.5 rounded-full text-[12px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                active
                  ? 'bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] font-semibold'
                  : 'border border-[var(--ef-border)] bg-[var(--ef-surface)] text-[var(--ef-ink-secondary)]'
              }`}
            >
              <OnyxIcon icon={t.icon} size={14} active={active} />
              <span>{t.label}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setExerciseDrawerOpen(true)}
          className="tap-press min-h-[36px] px-3.5 rounded-full border border-[var(--ef-border)] bg-[var(--ef-surface)] text-[var(--ef-ink-secondary)] text-[12px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
        >
          <OnyxIcon icon={Dumbbell} size={14} />
          <span>Exercises</span>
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
