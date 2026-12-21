import React from 'react';

/**
 * Hand-drawn-inspired tally mark SVG for completed counts (groups of 5 with diagonal strike),
 * matching the quiet editorial character of the reference screenshot.
 */
export const TallyMark: React.FC<{ count: number; maxVisible?: number }> = ({
  count,
  maxVisible = 10,
}) => {
  const displayCount = Math.min(Math.max(0, count), maxVisible);
  const overflow = count > maxVisible ? count - maxVisible : 0;

  if (displayCount === 0) {
    return (
      <span className="text-[12px] text-[var(--ef-ink-muted)] italic font-editorial">
        start today
      </span>
    );
  }

  const groups: number[] = [];
  let remaining = displayCount;
  while (remaining > 0) {
    groups.push(Math.min(5, remaining));
    remaining -= 5;
  }

  const groupWidth = 34;
  const totalWidth = groups.length * groupWidth + (groups.length - 1) * 6;

  return (
    <span className="inline-flex items-center gap-2" aria-label={`${count} completed`}>
      <svg
        width={totalWidth}
        height="22"
        viewBox={`0 0 ${totalWidth} 22`}
        fill="none"
        className="text-[var(--ef-ink)] shrink-0"
      >
        {groups.map((g, gi) => {
          const ox = gi * (groupWidth + 6);
          const strokes = Math.min(g, 4);
          return (
            <g key={gi} transform={`translate(${ox}, 0)`}>
              {Array.from({ length: strokes }, (_, i) => {
                const x = 4 + i * 7.5;
                // Subtle organic tilt per stroke
                const tilt = i % 2 === 0 ? -0.6 : 0.7;
                return (
                  <line
                    key={i}
                    x1={x}
                    y1={3}
                    x2={x + tilt}
                    y2={19}
                    stroke="currentColor"
                    strokeWidth="2.1"
                    strokeLinecap="round"
                  />
                );
              })}
              {g === 5 && (
                <line
                  x1={1}
                  y1={16.5}
                  x2={31}
                  y2={5.5}
                  stroke="var(--ef-coral)"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
              )}
            </g>
          );
        })}
      </svg>
      {overflow > 0 && (
        <span className="text-[11px] text-[var(--ef-ink-secondary)] tabular-nums">+{overflow}</span>
      )}
    </span>
  );
};
