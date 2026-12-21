import React, { useEffect, useState } from 'react';

export type CelebrationLevel = 'small' | 'daily' | 'major';

export interface ConfettiParticle {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  rotation: number;
  vRot: number;
  opacity: number;
  shape: 'rect' | 'circle' | 'star';
}

interface ConfettiBurstProps {
  active: boolean;
  level?: CelebrationLevel;
  message?: string;
  onComplete?: () => void;
}

const MOTIVATIONAL_QUOTES = [
  'Great work!',
  'One step closer.',
  'Habit completed!',
  'Consistency pays off.',
  'You did it!',
  'Another win!',
  'Progress made.',
  'Daily routine complete!',
];

const BRAND_COLORS = ['#9F533C', '#B86B53', '#D18E78', '#1B1C18', '#63625B', '#E9E4D8'];

export const ConfettiBurst: React.FC<ConfettiBurstProps> = ({
  active,
  level = 'small',
  message,
  onComplete,
}) => {
  const [particles, setParticles] = useState<ConfettiParticle[]>([]);
  const [displayMessage, setDisplayMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!active) {
      setParticles([]);
      setDisplayMessage(null);
      return;
    }

    // Check prefers-reduced-motion
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      if (message) {
        setDisplayMessage(message);
        const t = setTimeout(() => {
          setDisplayMessage(null);
          onComplete?.();
        }, 1200);
        return () => clearTimeout(t);
      }
      onComplete?.();
      return;
    }

    const count = level === 'major' ? 90 : level === 'daily' ? 60 : 35;
    const newParticles: ConfettiParticle[] = Array.from({ length: count }, (_, i) => {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
      const speed = 4 + Math.random() * 9;
      return {
        id: i,
        x: window.innerWidth / 2,
        y: window.innerHeight * 0.65,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - (level === 'major' ? 5 : 3),
        size: 6 + Math.random() * 8,
        color: BRAND_COLORS[Math.floor(Math.random() * BRAND_COLORS.length)],
        rotation: Math.random() * 360,
        vRot: (Math.random() - 0.5) * 15,
        opacity: 1,
        shape: Math.random() > 0.6 ? 'circle' : Math.random() > 0.3 ? 'star' : 'rect',
      };
    });

    setParticles(newParticles);
    const chosenMsg =
      message || MOTIVATIONAL_QUOTES[Math.floor(Math.random() * MOTIVATIONAL_QUOTES.length)];
    setDisplayMessage(chosenMsg);

    let animationFrameId: number;
    let startTime = performance.now();
    const duration = level === 'major' ? 2600 : level === 'daily' ? 1800 : 900;

    const update = (now: number) => {
      const elapsed = now - startTime;
      const progress = elapsed / duration;

      if (progress >= 1) {
        setParticles([]);
        setDisplayMessage(null);
        onComplete?.();
        return;
      }

      setParticles((prev) =>
        prev.map((p) => ({
          ...p,
          x: p.x + p.vx,
          y: p.y + p.vy,
          vy: p.vy + 0.35, // gravity
          vx: p.vx * 0.97, // air resistance
          rotation: p.rotation + p.vRot,
          opacity: Math.max(0, 1 - progress * 1.1),
        }))
      );

      animationFrameId = requestAnimationFrame(update);
    };

    animationFrameId = requestAnimationFrame(update);

    return () => cancelAnimationFrame(animationFrameId);
  }, [active, level, message, onComplete]);

  if (!active || (particles.length === 0 && !displayMessage)) return null;

  return (
    <div className="fixed inset-0 pointer-events-none z-50 overflow-hidden flex items-center justify-center">
      {particles.map((p) => (
        <div
          key={p.id}
          className="absolute rounded-sm transition-transform"
          style={{
            left: `${p.x}px`,
            top: `${p.y}px`,
            width: `${p.size}px`,
            height: `${p.size}px`,
            backgroundColor: p.shape !== 'star' ? p.color : 'transparent',
            borderRadius: p.shape === 'circle' ? '50%' : p.shape === 'star' ? '0%' : '2px',
            transform: `rotate(${p.rotation}deg)`,
            opacity: p.opacity,
            boxShadow: p.opacity > 0.2 ? '0 0 6px rgba(159, 83, 60, 0.3)' : 'none',
          }}
        >
          {p.shape === 'star' && (
            <svg viewBox="0 0 24 24" fill={p.color} className="w-full h-full">
              <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
            </svg>
          )}
        </div>
      ))}

      {displayMessage && (
        <div className="animate-in fade-in zoom-in duration-200 rounded-full border border-[var(--ef-border)] bg-[var(--ef-surface)]/95 backdrop-blur-md px-6 py-3 shadow-xl text-center">
          <p className="font-editorial text-[18px] font-semibold text-[var(--ef-ink)]">
            {displayMessage}
          </p>
        </div>
      )}
    </div>
  );
};
