import React from 'react';
import { BarChart3, Dumbbell, Home, User } from 'lucide-react';
import { triggerHaptic } from '../services/nativeBridge';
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
  const activeIndex = Math.max(
    0,
    ITEMS.findIndex((i) => i.id === active)
  );

  const handleSelect = (id: NavTab) => {
    if (id !== active) {
      triggerHaptic('light');
    }
    onChange(id);
  };

  return (
    <>
      {/* Mobile / Compact Viewport: Frosted Floating Pill Dock with Sliding Indicator */}
      <div className="lg:hidden hm-hide-on-kb fixed bottom-3 left-4 right-4 z-40 pb-safe px-safe pointer-events-none">
        <nav
          aria-label="Primary navigation"
          className="hm-glass-dock pointer-events-auto max-w-md mx-auto h-[62px] p-1.5 rounded-full"
        >
          <div className="relative grid grid-cols-4 items-center h-full">
            <span
              aria-hidden="true"
              className="hm-nav-glider pointer-events-none absolute top-0 bottom-0 left-0 w-1/4 rounded-full bg-[var(--ef-coral-soft)] border border-[var(--ef-coral)]/35 shadow-xs"
              style={{ transform: `translateX(${activeIndex * 100}%)` }}
            />
            {ITEMS.map((item) => {
              const isActive = active === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelect(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`tap-press relative z-10 flex flex-col items-center justify-center gap-1 h-full min-h-[44px] rounded-full transition-colors duration-200 ${
                    isActive
                      ? 'text-[var(--ef-coral)]'
                      : 'text-[var(--ef-ink-muted)] hover:text-[var(--ef-ink)]'
                  }`}
                >
                  <OnyxIcon
                    icon={item.icon}
                    size={18}
                    active={isActive}
                    className={`transition-transform duration-200 ${isActive ? 'scale-105' : 'scale-100'}`}
                  />
                  <span
                    className={`text-[10px] leading-none tracking-tight whitespace-nowrap ${
                      isActive ? 'font-semibold' : 'font-medium'
                    }`}
                  >
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
      </div>

      {/* Desktop / Wide Viewport: Frosted Left Navigation Rail with Sliding Indicator */}
      <aside
        aria-label="Primary navigation"
        className="hm-glass-dock hidden lg:flex fixed left-4 top-1/2 -translate-y-1/2 z-40 flex-col p-2 rounded-[28px] w-[72px]"
      >
        <div className="relative flex flex-col gap-1.5">
          <span
            aria-hidden="true"
            className="hm-nav-glider pointer-events-none absolute left-0 right-0 top-0 h-[58px] rounded-2xl bg-[var(--ef-check-bg)] shadow-sm"
            style={{ transform: `translateY(calc(${activeIndex * 100}% + ${activeIndex * 6}px))` }}
          />
          {ITEMS.map((item) => {
            const isActive = active === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                aria-current={isActive ? 'page' : undefined}
                title={item.label}
                className={`tap-press relative z-10 w-full h-[58px] rounded-2xl flex flex-col items-center justify-center gap-1 transition-colors duration-200 ${
                  isActive
                    ? 'text-[var(--ef-check-fg)]'
                    : 'text-[var(--ef-ink-muted)] hover:text-[var(--ef-ink)]'
                }`}
              >
                <OnyxIcon
                  icon={item.icon}
                  size={19}
                  active={isActive}
                  className={`transition-transform duration-200 ${isActive ? 'scale-105' : 'scale-100'}`}
                />
                <span className="text-[10px] font-medium leading-none whitespace-nowrap">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </aside>
    </>
  );
};
