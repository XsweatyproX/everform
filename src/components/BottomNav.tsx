import React from 'react';
import { BarChart3, Dumbbell, Home, User } from 'lucide-react';
import { OnyxIcon } from './ui/Icon';

export type NavTab = 'home' | 'activity' | 'insights' | 'profile';

/**
 * Seamlessly maps legacy 6-tab stored values ('today', 'health', 'plan', 'coach', 'groups')
 * onto the 4-destination navigation hierarchy.
 */
export function normalizeNavTab(raw: unknown): NavTab {
  if (raw === 'home' || raw === 'activity' || raw === 'insights' || raw === 'profile') {
    return raw;
  }
  if (raw === 'today') return 'home';
  if (raw === 'health' || raw === 'plan' || raw === 'coach' || raw === 'groups') {
    return 'activity';
  }
  return 'home';
}

const ITEMS: Array<{
  id: NavTab;
  label: string;
  icon: typeof Home;
}> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'activity', label: 'Activity', icon: Dumbbell },
  { id: 'insights', label: 'Insights', icon: BarChart3 },
  { id: 'profile', label: 'Profile', icon: User },
];

export const BottomNav: React.FC<{
  active: NavTab;
  onChange: (tab: NavTab) => void;
}> = ({ active, onChange }) => {
  return (
    <>
      {/* Mobile / Compact Viewport: Floating Pill Dock */}
      <div className="lg:hidden hm-hide-on-kb fixed bottom-3 left-4 right-4 z-40 pb-safe px-safe pointer-events-none">
        <nav
          aria-label="Primary navigation"
          className="pointer-events-auto max-w-md mx-auto grid grid-cols-4 items-center h-[62px] px-2 rounded-full border border-[var(--ef-border-strong)]/80 bg-[var(--ef-nav-bg)] backdrop-blur-xl shadow-2xl"
        >
          {ITEMS.map((item) => {
            const isActive = active === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChange(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`tap-press relative flex flex-col items-center justify-center gap-1 h-[48px] rounded-full transition-colors ${
                  isActive
                    ? 'bg-[var(--ef-coral-soft)] text-[var(--ef-coral)] border border-[var(--ef-coral)]/35'
                    : 'text-[var(--ef-ink-muted)] hover:text-[var(--ef-ink)]'
                }`}
              >
                <OnyxIcon icon={item.icon} size={18} active={isActive} />
                <span className={`text-[10px] leading-none tracking-tight ${isActive ? 'font-semibold' : 'font-medium'}`}>
                  {item.label}
                </span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Desktop / Wide Viewport: Compact Left Navigation Rail */}
      <aside
        aria-label="Primary navigation"
        className="hidden lg:flex fixed left-4 top-1/2 -translate-y-1/2 z-40 flex-col items-center gap-2 p-2 rounded-[28px] border border-[var(--ef-border)] bg-[var(--ef-nav-bg)] backdrop-blur-xl shadow-2xl w-[72px]"
      >
        {ITEMS.map((item) => {
          const isActive = active === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onChange(item.id)}
              aria-current={isActive ? 'page' : undefined}
              title={item.label}
              className={`tap-press w-full py-3 rounded-2xl flex flex-col items-center justify-center gap-1 transition-colors ${
                isActive
                  ? 'bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)]'
                  : 'text-[var(--ef-ink-muted)] hover:text-[var(--ef-ink)] hover:bg-[var(--ef-surface)]'
              }`}
            >
              <OnyxIcon icon={item.icon} size={19} active={isActive} />
              <span className="text-[10px] font-medium leading-none">{item.label}</span>
            </button>
          );
        })}
      </aside>
    </>
  );
};
