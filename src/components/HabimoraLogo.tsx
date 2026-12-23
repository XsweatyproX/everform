import React from 'react';

interface LogoProps {
  size?: number;
  className?: string;
}

/**
 * Official Habimora Brand Mark:
 * Abstract human figure in motion, representing daily progress, vitality, and personal growth.
 * Features coral, warm ivory, and sage palette on deep navy/current context.
 */
export const HabimoraMark: React.FC<LogoProps> = ({ size = 28, className = '' }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 512 512"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    {/* Head */}
    <circle cx="340" cy="155" r="52" fill="currentColor" className="text-[var(--ef-ivory,#F7EFE5)]" />
    
    {/* Body & Lead Limb (Warm Ivory) */}
    <path
      d="M 125 410 C 145 375, 205 305, 265 255 C 315 215, 355 205, 420 215 C 438 218, 445 238, 425 255 C 385 285, 305 325, 255 375 C 185 445, 115 435, 125 410 Z"
      fill="currentColor"
      className="text-[var(--ef-ivory,#F7EFE5)]"
    />

    {/* Coral Cape / Motion Swoosh */}
    <path
      d="M 155 215 C 215 185, 310 175, 380 220 C 355 230, 250 245, 155 215 Z"
      fill="var(--ef-coral, #E8634B)"
    />

    {/* Sage Back Leg / Ground Swoosh */}
    <path
      d="M 215 400 C 245 350, 305 330, 365 330 C 325 375, 285 405, 215 400 Z"
      fill="var(--ef-sage, #638D73)"
    />
  </svg>
);

export const HabimoraWordmark: React.FC<{ compact?: boolean }> = ({ compact = false }) => (
  <span className="inline-flex items-center gap-2.5 select-none whitespace-nowrap shrink-0 group">
    <div className="p-1 rounded-xl bg-gradient-to-br from-[var(--ef-card)] to-[var(--ef-surface)] border border-[var(--ef-border)] shadow-xs transition-transform duration-300 group-hover:scale-105">
      <HabimoraMark size={compact ? 22 : 28} />
    </div>
    <span className={`font-editorial font-bold tracking-tight text-[var(--ef-ink)] ${compact ? 'text-[19px]' : 'text-[23px]'}`}>
      habimora
    </span>
  </span>
);
