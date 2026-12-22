import React, { useEffect, useRef } from 'react';
import { Check, Sparkles } from 'lucide-react';
import {
  getCelebrationDurationMs,
  getEffectiveParticleCount,
  type CelebrationEvent,
  type CelebrationLevel,
  type CelebrationPreferences,
} from '../core';

export type { CelebrationLevel };

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  rotation: number;
  vRot: number;
  tilt: number;
  vTilt: number;
  shape: 'rect' | 'circle' | 'star';
  gravity: number;
  drag: number;
  alpha: number;
}

const PALETTE = [
  '#D18E78', // signature muted coral
  '#E09F7D', // warm terracotta apricot
  '#7EC496', // calm sage green
  '#D9B675', // champagne gold
  '#89A7C2', // calm slate mist
  '#F1EFE6', // warm ivory
  '#A8523B', // rich rust terracotta
];

function drawFourPointStar(ctx: CanvasRenderingContext2D, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const angle = (i * Math.PI) / 4;
    const rad = i % 2 === 0 ? r : r * 0.38;
    const px = Math.cos(angle) * rad;
    const py = Math.sin(angle) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}

function createBurstParticles(
  event: CelebrationEvent,
  intensity: CelebrationPreferences['intensity'],
  width: number,
  height: number
): Particle[] {
  const count = getEffectiveParticleCount(event.level, intensity);
  const cx = event.origin?.x ?? width / 2;
  const cy =
    event.origin?.y ??
    (event.level === 'major' ? height * 0.56 : event.level === 'standard' ? height * 0.62 : height * 0.55);

  const particles: Particle[] = [];

  if (event.level === 'micro') {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
      const speed = 2.6 + Math.random() * 4.8;
      particles.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 1.8,
        size: 3.5 + Math.random() * 3.5,
        color: PALETTE[Math.floor(Math.random() * PALETTE.length)],
        rotation: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.22,
        tilt: Math.random() * Math.PI * 2,
        vTilt: 0.08 + Math.random() * 0.14,
        shape: Math.random() > 0.68 ? 'star' : Math.random() > 0.45 ? 'circle' : 'rect',
        gravity: 0.22,
        drag: 0.94,
        alpha: 1,
      });
    }
    return particles;
  }

  if (event.level === 'standard') {
    for (let i = 0; i < count; i++) {
      const spread = (Math.random() - 0.5) * Math.PI * 1.15;
      const baseAngle = -Math.PI / 2 + spread;
      const speed = 5.5 + Math.random() * 8.5;
      particles.push({
        x: cx + (Math.random() - 0.5) * 32,
        y: cy,
        vx: Math.cos(baseAngle) * speed,
        vy: Math.sin(baseAngle) * speed - 1.5,
        size: 4.5 + Math.random() * 5.2,
        color: PALETTE[Math.floor(Math.random() * PALETTE.length)],
        rotation: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.2,
        tilt: Math.random() * Math.PI * 2,
        vTilt: 0.07 + Math.random() * 0.12,
        shape: Math.random() > 0.72 ? 'star' : Math.random() > 0.55 ? 'circle' : 'rect',
        gravity: 0.26,
        drag: 0.96,
        alpha: 1,
      });
    }
    return particles;
  }

  // Major celebration: dual emitters + upward celebratory fountain
  const leftOriginX = Math.max(40, width * 0.24);
  const rightOriginX = Math.min(width - 40, width * 0.76);
  for (let i = 0; i < count; i++) {
    const lane = i % 3;
    const ox = lane === 0 ? leftOriginX : lane === 1 ? rightOriginX : cx;
    const oy = lane === 2 ? cy : height * 0.72;
    const angleBias = lane === 0 ? -Math.PI * 0.36 : lane === 1 ? -Math.PI * 0.64 : -Math.PI * 0.5;
    const angle = angleBias + (Math.random() - 0.5) * 0.75;
    const speed = 7 + Math.random() * 11;
    particles.push({
      x: ox + (Math.random() - 0.5) * 24,
      y: oy,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 2.2,
      size: 5 + Math.random() * 6,
      color: PALETTE[Math.floor(Math.random() * PALETTE.length)],
      rotation: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 0.24,
      tilt: Math.random() * Math.PI * 2,
      vTilt: 0.08 + Math.random() * 0.15,
      shape: Math.random() > 0.66 ? 'star' : Math.random() > 0.55 ? 'circle' : 'rect',
      gravity: 0.25,
      drag: 0.968,
      alpha: 1,
    });
  }
  return particles;
}

interface ConfettiOverlayProps {
  event: CelebrationEvent | null;
  intensity?: CelebrationPreferences['intensity'];
  onDone?: (eventId: string) => void;
}

export const ConfettiBurst: React.FC<ConfettiOverlayProps> = ({
  event,
  intensity = 'full',
  onDone,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const reducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  useEffect(() => {
    if (!event) return;
    const duration = getCelebrationDurationMs(event.level);

    if (reducedMotion) {
      const timer = window.setTimeout(() => {
        onDone?.(event.id);
      }, Math.min(duration, 1500));
      return () => window.clearTimeout(timer);
    }

    const canvas = canvasRef.current;
    if (!canvas) {
      const timer = window.setTimeout(() => onDone?.(event.id), duration);
      return () => window.clearTimeout(timer);
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = window.innerWidth;
    const height = window.innerHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const particles = createBurstParticles(event, intensity, width, height);
    const startTime = performance.now();
    let rafId = 0;

    const frame = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / duration);
      ctx.clearRect(0, 0, width, height);

      let alive = false;
      for (const p of particles) {
        p.vx *= p.drag;
        p.vy = p.vy * p.drag + p.gravity;
        p.x += p.vx;
        p.y += p.vy;
        p.rotation += p.vRot;
        p.tilt += p.vTilt;

        const fadeStart = event.level === 'micro' ? 0.38 : 0.55;
        p.alpha =
          progress < fadeStart
            ? 1
            : Math.max(0, 1 - (progress - fadeStart) / (1 - fadeStart));

        if (p.alpha <= 0.01 || p.y > height + 40) continue;
        alive = true;

        ctx.save();
        ctx.globalAlpha = p.alpha;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        const tiltScale = 0.35 + 0.65 * Math.abs(Math.cos(p.tilt));
        ctx.scale(1, tiltScale);
        ctx.fillStyle = p.color;

        if (p.shape === 'circle') {
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.45, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.shape === 'star') {
          drawFourPointStar(ctx, p.size * 0.72);
        } else {
          ctx.fillRect(-p.size * 0.65, -p.size * 0.35, p.size * 1.3, p.size * 0.7);
        }
        ctx.restore();
      }

      if (progress < 1 && alive) {
        rafId = requestAnimationFrame(frame);
      } else {
        ctx.clearRect(0, 0, width, height);
        onDone?.(event.id);
      }
    };

    rafId = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(rafId);
      ctx.clearRect(0, 0, width, height);
    };
  }, [event, intensity, onDone, reducedMotion]);

  if (!event) return null;

  const showBanner = event.level !== 'micro';

  return (
    <div
      className="fixed inset-0 pointer-events-none z-[70] overflow-hidden"
      aria-live="polite"
    >
      {!reducedMotion && (
        <canvas
          ref={canvasRef}
          className="absolute inset-0 w-full h-full pointer-events-none"
        />
      )}

      {(showBanner || reducedMotion) && (
        <div className="absolute top-[max(env(safe-area-inset-top),1rem)] left-1/2 -translate-x-1/2 px-4 w-full max-w-sm flex justify-center">
          <div className="hm-sheet-in flex items-center gap-2.5 rounded-full border border-[var(--ef-coral)]/50 bg-[var(--ef-surface)]/95 backdrop-blur-md px-4 py-2.5 shadow-2xl">
            <span className="w-7 h-7 rounded-full bg-[var(--ef-coral-soft)] border border-[var(--ef-coral)]/40 text-[var(--ef-coral)] flex items-center justify-center shrink-0">
              {event.level === 'major' ? (
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <Check className="w-3.5 h-3.5" strokeWidth={2.5} aria-hidden="true" />
              )}
            </span>
            <div className="min-w-0">
              <p className="text-[13px] font-semibold text-[var(--ef-ink)] leading-tight truncate">
                {event.title}
              </p>
              {event.subtitle && (
                <p className="text-[11px] text-[var(--ef-ink-secondary)] leading-tight truncate">
                  {event.subtitle}
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
