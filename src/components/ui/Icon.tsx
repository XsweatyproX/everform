import React from 'react';
import type { LucideIcon } from 'lucide-react';

interface IconProps {
  icon: LucideIcon;
  size?: number;
  active?: boolean;
  strokeWidth?: number;
  className?: string;
  label?: string;
}

/**
 * Standardized ONYX-inspired monochrome outline icon wrapper.
 * Uniform rounded caps/joins and consistent 1.65px weight by default.
 */
export const OnyxIcon: React.FC<IconProps> = ({
  icon: LucideComponent,
  size = 20,
  active = false,
  strokeWidth,
  className = '',
  label,
}) => {
  const weight = strokeWidth ?? (active ? 2 : 1.65);
  return (
    <LucideComponent
      size={size}
      strokeWidth={weight}
      aria-hidden={label ? undefined : true}
      aria-label={label}
      className={`shrink-0 transition-colors ${className}`}
    />
  );
};
