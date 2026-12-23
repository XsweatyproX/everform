import React from 'react';
import { BarChart3, CalendarDays, CheckCircle2, Home, User } from 'lucide-react';
import { useI18n } from '../context/I18nContext';
import { triggerHaptic } from '../services/nativeBridge';
import { OnyxIcon } from './ui/Icon';

export type NavTab = 'home' | 'habits' | 'plan' | 'stats' | 'profile';

/**
 * Seamlessly maps legacy stored nav tab values ('today', 'activity', 'insights',
 * 'health', 'coach', 'groups') onto the 5-tab navigation hierarchy.
 */
export function normalizeNavTab(raw: unknown): NavTab {
  if (raw === 'home' || raw === 'habits' || raw === 'plan' || raw === 'stats' || raw === 'profile') {
    return raw;
  }
  if (raw === 'today') return 'home';
  if (raw === 'insights') return 'stats';
  if (raw === 'activity' || raw === 'health' || raw === 'coach' || raw === 'groups') {
    return 'plan';
  }
  return 'home';
}

export const BottomNav: React.FC<{
  active: NavTab;
  onChange: (tab: NavTab) => void;
}> = ({ active, onChange }) => {
  const { t, isRtl } = useI18n();

  const items: Array<{ id: NavTab; label: string; icon: typeof Home }> = [
    { id: 'home', label: t('nav.home'), icon: Home },
    { id: 'habits', label: t('nav.habits'), icon: CheckCircle2 },
    { id: 'plan', label: t('nav.plan'), icon: CalendarDays },
    { id: 'stats', label: t('nav.stats'), icon: BarChart3 },
    { id: 'profile', label: t('nav.profile'), icon: User },
  ];

  const activeIndex = Math.max(
    0,
    items.findIndex((i) => i.id === active)
  );

  const handleSelect = (id: NavTab) => {
    if (id !== active) {
      triggerHaptic('light');
    }
    onChange(id);
  };

  return (
    <>
      {/* Mobile / Compact Viewport: Frosted Floating 5-Tab Pill Dock */}
      <div className="lg:hidden hm-hide-on-kb fixed bottom-3 left-3 right-3 z-40 pb-safe px-safe pointer-events-none">
        <nav
          aria-label="Primary navigation"
          className="hm-glass-dock pointer-events-auto max-w-md mx-auto h-[64px] p-1.5 rounded-full"
        >
          <div className="relative grid grid-cols-5 items-center h-full">
            <span
              aria-hidden="true"
              className="hm-nav-glider pointer-events-none absolute top-0 bottom-0 start-0 w-1/5 rounded-full bg-[var(--ef-coral-soft)] border border-[var(--ef-coral)]/35 shadow-xs"
              style={{ transform: `translateX(${(isRtl ? -1 : 1) * activeIndex * 100}%)` }}
            />
            {items.map((item) => {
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
                    className={`text-[10px] leading-none tracking-tight whitespace-nowrap truncate max-w-[60px] ${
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

      {/* Desktop / Wide Viewport: Frosted Left Navigation Rail */}
      <aside
        aria-label="Primary navigation"
        className="hm-glass-dock hidden lg:flex fixed start-4 top-1/2 -translate-y-1/2 z-40 flex-col p-2 rounded-[28px] w-[76px]"
      >
        <div className="relative flex flex-col gap-1.5">
          <span
            aria-hidden="true"
            className="hm-nav-glider pointer-events-none absolute left-0 right-0 top-0 h-[56px] rounded-2xl bg-[var(--ef-check-bg)] shadow-sm"
            style={{ transform: `translateY(calc(${activeIndex * 100}% + ${activeIndex * 6}px))` }}
          />
          {items.map((item) => {
            const isActive = active === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                aria-current={isActive ? 'page' : undefined}
                title={item.label}
                className={`tap-press relative z-10 w-full h-[56px] rounded-2xl flex flex-col items-center justify-center gap-1 transition-colors duration-200 ${
                  isActive
                    ? 'text-[var(--ef-check-fg)]'
                    : 'text-[var(--ef-ink-muted)] hover:text-[var(--ef-ink)]'
                }`}
              >
                <OnyxIcon
                  icon={item.icon}
                  size={18}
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
