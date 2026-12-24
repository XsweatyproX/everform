import React from 'react';

export const HABIMORA_LOGO_SRC = '/assets/aistudio/image_71d3a205.png';

interface LogoProps {
  size?: number;
  className?: string;
  animate?: boolean;
  rounded?: boolean;
}

/**
 * Official Habimora Brand Mark:
 * Displays the official abstract human figure in motion asset directly
 * with smooth continuous-corner framing and optional subtle entrance motion.
 */
export const HabimoraMark: React.FC<LogoProps> = ({
  size = 28,
  className = '',
  animate = false,
  rounded = true,
}) => (
  <img
    src={HABIMORA_LOGO_SRC}
    alt="Habimora logo"
    width={size}
    height={size}
    draggable={false}
    className={`object-cover select-none shrink-0 ${
      rounded ? 'rounded-[24%]' : ''
    } ${animate ? 'motion-safe:animate-[hm-logo-in_480ms_cubic-bezier(0.22,1,0.36,1)_both]' : ''} ${className}`}
    style={{ width: size, height: size }}
  />
);

export const HabimoraWordmark: React.FC<{ compact?: boolean; animate?: boolean }> = ({
  compact = false,
  animate = false,
}) => (
  <span className="inline-flex items-center gap-2.5 select-none whitespace-nowrap shrink-0 group">
    <span className="inline-flex items-center justify-center rounded-[11px] bg-[#040A18] ring-1 ring-white/10 shadow-xs transition-transform duration-300 group-hover:scale-105 overflow-hidden">
      <HabimoraMark size={compact ? 26 : 32} animate={animate} rounded={false} />
    </span>
    <span
      className={`font-editorial font-bold tracking-tight text-[var(--ef-ink)] ${
        compact ? 'text-[19px]' : 'text-[23px]'
      }`}
    >
      habimora
    </span>
  </span>
);
