import React from 'react';

interface BentoCardProps {
  children: React.ReactNode;
  className?: string;
  onClick?: () => void;
  elevated?: boolean;
  padding?: 'sm' | 'md' | 'lg';
}

export const BentoCard: React.FC<BentoCardProps> = ({
  children,
  className = '',
  onClick,
  elevated = false,
  padding = 'md',
}) => {
  const padClass = padding === 'sm' ? 'p-3.5' : padding === 'lg' ? 'p-5' : 'p-4';
  const baseClass = `rounded-[22px] border border-[var(--ef-border)] ${
    elevated ? 'bg-[var(--ef-elevated)]' : 'bg-[var(--ef-surface)]'
  } ${padClass} ${onClick ? 'tap-press text-start w-full cursor-pointer hover:border-[var(--ef-border-strong)]' : ''} ${className}`;

  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={baseClass}>
        {children}
      </button>
    );
  }
  return <div className={baseClass}>{children}</div>;
};
