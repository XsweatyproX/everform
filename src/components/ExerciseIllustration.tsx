import React from 'react';
import type { PoseIllustrationKey } from '../core';
import { useI18n } from '../context/I18nContext';

/**
 * Clean, offline-safe editorial line-art illustrations for Habimora guided exercises.
 * Adapts automatically to light and dark themes using CSS variables (--ef-ink / --ef-coral).
 */
export const ExerciseIllustration: React.FC<{ pose: PoseIllustrationKey; className?: string }> = ({
  pose,
  className = 'w-full h-36',
}) => {
  const { tx } = useI18n();
  const stroke = 'var(--ef-ink)';
  const accent = 'var(--ef-coral)';

  return (
    <div className={`rounded-[20px] border border-[var(--ef-border)]/70 bg-[var(--ef-bg)] flex items-center justify-center overflow-hidden ${className}`}>
      <svg viewBox="0 0 220 130" className="w-full h-full max-w-[220px]" fill="none" role="img" aria-label={tx('workout.movementGuideAria', { pose: pose.replace(/_/g, ' ') })}>
        {/* Subtle ground line */}
        <line x1="28" y1="108" x2="192" y2="108" stroke="var(--ef-border)" strokeWidth="1.2" strokeLinecap="round" />

        {pose === 'neck_rolls' && (
          <>
            <circle cx="110" cy="40" r="13" stroke={stroke} strokeWidth="2.2" />
            <path d="M90 108V74C90 64 98 58 110 58C122 58 130 64 130 74V108" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" />
            <path d="M84 36C79 44 82 54 90 56" stroke={accent} strokeWidth="1.8" strokeLinecap="round" strokeDasharray="3 3" />
            <path d="M136 36C141 44 138 54 130 56" stroke={accent} strokeWidth="1.8" strokeLinecap="round" strokeDasharray="3 3" />
            <circle cx="105" cy="39" r="1.5" fill={stroke} />
          </>
        )}

        {pose === 'shoulder_circles' && (
          <>
            <circle cx="110" cy="36" r="12" stroke={stroke} strokeWidth="2.2" />
            <path d="M86 64C94 58 126 58 134 64" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" />
            <path d="M92 64V108M128 64V108" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" />
            <circle cx="80" cy="64" r="11" stroke={accent} strokeWidth="1.7" strokeDasharray="4 3" />
            <circle cx="140" cy="64" r="11" stroke={accent} strokeWidth="1.7" strokeDasharray="4 3" />
            <path d="M80 53L84 56M140 53L136 56" stroke={accent} strokeWidth="1.7" strokeLinecap="round" />
          </>
        )}

        {pose === 'overhead_reach' && (
          <>
            <circle cx="106" cy="40" r="11" stroke={stroke} strokeWidth="2.2" />
            <path d="M108 51C112 65 112 76 110 82" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" />
            <path d="M110 82L100 108M110 82L122 108" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" />
            <path d="M108 58C96 42 98 22 118 18" stroke={accent} strokeWidth="2.2" strokeLinecap="round" />
            <path d="M108 60L128 74" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" />
            <path d="M82 26C76 42 76 58 84 72" stroke={accent} strokeWidth="1.4" strokeDasharray="3 3" strokeLinecap="round" />
          </>
        )}

        {pose === 'cat_cow' && (
          <>
            <circle cx="148" cy="66" r="9" stroke={stroke} strokeWidth="2.2" />
            <path d="M76 80C94 58 122 58 140 70" stroke={accent} strokeWidth="2.4" strokeLinecap="round" />
            <path d="M76 80V108M138 74V108" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" />
            <path d="M76 82C96 90 120 90 138 76" stroke={stroke} strokeWidth="1.6" strokeDasharray="3 3" strokeLinecap="round" />
            <path d="M108 46L108 56M104 50L108 46L112 50" stroke={accent} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </>
        )}

        {pose === 'chair_squat' && (
          <>
            {/* Chair */}
            <path d="M62 72V108M62 84H88V108" stroke="var(--ef-border)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            {/* Person */}
            <circle cx="116" cy="40" r="10" stroke={stroke} strokeWidth="2.2" />
            <path d="M114 50L100 76L122 86L124 108" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M110 58L136 62" stroke={accent} strokeWidth="2.2" strokeLinecap="round" />
            <path d="M142 52V78M138 56L142 52L146 56" stroke={accent} strokeWidth="1.5" strokeLinecap="round" />
          </>
        )}

        {pose === 'wall_pushup' && (
          <>
            <line x1="158" y1="22" x2="158" y2="108" stroke="var(--ef-border)" strokeWidth="3" strokeLinecap="round" />
            <circle cx="122" cy="42" r="10" stroke={stroke} strokeWidth="2.2" />
            <path d="M118 52L94 108" stroke={stroke} strokeWidth="2.4" strokeLinecap="round" />
            <path d="M114 60L138 66L156 58" stroke={accent} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          </>
        )}

        {pose === 'walking' && (
          <>
            <circle cx="114" cy="30" r="10" stroke={stroke} strokeWidth="2.2" />
            <path d="M112 40L106 72" stroke={stroke} strokeWidth="2.3" strokeLinecap="round" />
            <path d="M106 72L126 90L128 108" stroke={accent} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M106 72L92 90L84 106" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M110 48L128 62M110 48L92 60" stroke={stroke} strokeWidth="2.1" strokeLinecap="round" />
          </>
        )}

        {pose === 'hamstring_stretch' && (
          <>
            <path d="M68 74V108M68 88H96V108" stroke="var(--ef-border)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="104" cy="42" r="10" stroke={stroke} strokeWidth="2.2" />
            <path d="M100 52L86 84L142 106" stroke={accent} strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M86 84L98 106" stroke={stroke} strokeWidth="2.1" strokeLinecap="round" />
            <path d="M98 60L126 86" stroke={stroke} strokeWidth="2" strokeLinecap="round" />
          </>
        )}

        {pose === 'child_pose' && (
          <>
            <path d="M64 106C70 86 92 78 124 90L156 106" stroke={stroke} strokeWidth="2.4" strokeLinecap="round" />
            <circle cx="144" cy="96" r="9" stroke={stroke} strokeWidth="2.1" />
            <path d="M64 106H102" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" />
            <path d="M136 90C114 70 86 70 68 84" stroke={accent} strokeWidth="1.5" strokeDasharray="3 3" strokeLinecap="round" />
          </>
        )}

        {pose === 'breathing' && (
          <>
            <circle cx="110" cy="60" r="22" stroke={accent} strokeWidth="1.6" strokeOpacity="0.45" />
            <circle cx="110" cy="60" r="34" stroke={accent} strokeWidth="1.2" strokeOpacity="0.3" strokeDasharray="4 4" />
            <circle cx="110" cy="48" r="9" stroke={stroke} strokeWidth="2.1" />
            <path d="M92 98C92 76 98 64 110 64C122 64 128 76 128 98" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" />
            <path d="M86 102H134" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" />
          </>
        )}
      </svg>
    </div>
  );
};
