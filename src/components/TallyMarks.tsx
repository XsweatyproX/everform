import React from 'react';

interface TallyMarksProps {
  count: number;
  className?: string;
  maxGroups?: number;
}

export const TallyMarks: React.FC<TallyMarksProps> = ({
  count,
  className = '',
  maxGroups = 4,
}) => {
  if (count <= 0) return null;

  const fullGroups = Math.floor(count / 5);
  const remainder = count % 5;
  const displayGroups = Math.min(fullGroups, maxGroups);
  const showOverflow = fullGroups > maxGroups;

  return (
    <span className={`inline-flex items-center gap-2 select-none ${className}`} aria-label={`${count} tally count`}>
      {Array.from({ length: displayGroups }).map((_, i) => (
        <svg
          key={`bundle-${i}`}
          width="24"
          height="16"
          viewBox="0 0 24 16"
          fill="none"
          className="shrink-0 stroke-current text-[var(--ef-ink)]"
          strokeWidth="1.8"
          strokeLinecap="round"
          aria-hidden="true"
        >
          {/* 4 vertical lines with subtle organic tilts */}
          <line x1="3.5" y1="2" x2="3" y2="14" />
          <line x1="9" y1="1.5" x2="9.5" y2="14.5" />
          <line x1="14.5" y1="2" x2="14" y2="14" />
          <line x1="20" y1="1.5" x2="20.5" y2="14.5" />
          {/* Diagonal slash */}
          <line x1="1" y1="13.5" x2="23" y2="2.5" strokeWidth="1.9" />
        </svg>
      ))}

      {/* Remainder group */}
      {remainder > 0 && !showOverflow && (
        <svg
          width={remainder * 6 + 4}
          height="16"
          viewBox={`0 0 ${remainder * 6 + 4} 16`}
          fill="none"
          className="shrink-0 stroke-current text-[var(--ef-ink)]"
          strokeWidth="1.8"
          strokeLinecap="round"
          aria-hidden="true"
        >
          {Array.from({ length: remainder }).map((_, idx) => (
            <line
              key={`rem-${idx}`}
              x1={idx * 6 + 3}
              y1={idx % 2 === 0 ? 2 : 1.5}
              x2={idx * 6 + 3.5}
              y2={idx % 2 === 0 ? 14 : 14.5}
            />
          ))}
        </svg>
      )}

      {showOverflow && (
        <span className="text-[12px] font-editorial text-[var(--ef-ink-muted)]">
          +{count - maxGroups * 5}
        </span>
      )}
    </span>
  );
};
