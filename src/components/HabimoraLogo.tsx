import React from 'react';

interface LogoProps {
  size?: number;
  className?: string;
}

/**
 * Original Habimora mark: an abstract continuous unfolding 'E' ring symbolizing
 * steady daily formation, repetition, and calm progress.
 */
export const HabimoraMark: React.FC<LogoProps> = ({ size = 28, className = '' }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <path
      d="M 44 19 A 18 18 0 1 0 44.5 44.5"
      stroke="currentColor"
      strokeWidth="5.5"
      strokeLinecap="round"
    />
    <line
      x1="15.5"
      y1="32"
      x2="41.5"
      y2="32"
      stroke="currentColor"
      strokeWidth="5.5"
      strokeLinecap="round"
    />
    <circle cx="46.5" cy="19.5" r="3.6" fill="var(--ef-coral)" />
  </svg>
);

export const HabimoraWordmark: React.FC<{ compact?: boolean }> = ({ compact = false }) => (
  <span className="inline-flex items-center gap-2 select-none whitespace-nowrap shrink-0">
    <HabimoraMark size={compact ? 22 : 26} className="text-[var(--ef-ink)]" />
    <span className={`font-editorial font-semibold tracking-tight text-[var(--ef-ink)] ${compact ? 'text-[19px]' : 'text-[22px]'}`}>
      habimora
    </span>
  </span>
);
