import React from 'react';
import { BarChart3, CalendarDays, CheckSquare, HeartPulse, MessageSquareText, Users } from 'lucide-react';

export type NavTab = 'today' | 'health' | 'plan' | 'coach' | 'groups' | 'insights';

const ITEMS: Array<{ id: NavTab; label: string; icon: React.FC<{ className?: string; strokeWidth?: number }> }> = [
  { id: 'today', label: 'today', icon: CheckSquare },
  { id: 'health', label: 'health', icon: HeartPulse },
  { id: 'plan', label: 'plan', icon: CalendarDays },
  { id: 'coach', label: 'coach', icon: MessageSquareText },
  { id: 'groups', label: 'groups', icon: Users },
  { id: 'insights', label: 'stats', icon: BarChart3 },
];

export const BottomNav: React.FC<{
  active: NavTab;
  onChange: (tab: NavTab) => void;
}> = ({ active, onChange }) => {
  return (
    <div className="fixed bottom-0 left-0 right-0 z-40 border-t border-[var(--ef-border)]/80 bg-[var(--ef-nav-bg)] backdrop-blur-md pb-safe">
      <nav
        aria-label="Primary navigation"
        className="w-full max-w-md lg:max-w-lg mx-auto grid grid-cols-6 items-center h-[52px] px-0.5"
      >
        {ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = active === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onChange(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`tap-press relative flex flex-col items-center justify-center gap-0.5 h-full min-h-[44px] px-1 whitespace-nowrap ${
                isActive
                  ? 'text-[var(--ef-coral)]'
                  : 'text-[var(--ef-ink-secondary)] hover:text-[var(--ef-ink)]'
              }`}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 left-1/2 -translate-x-1/2 w-5 h-[2px] rounded-full bg-[var(--ef-coral)]"
                />
              )}
              <Icon className="w-[18px] h-[18px]" strokeWidth={isActive ? 2 : 1.6} />
              <span className={`text-[10px] leading-none tracking-tight ${isActive ? 'font-semibold' : 'font-normal'}`}>
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};
