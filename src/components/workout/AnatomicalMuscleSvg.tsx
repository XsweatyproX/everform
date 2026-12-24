import React from 'react';
import {
  getLocalizedDisclaimer,
  getLocalizedMuscleLabel,
  type MuscleActivityEntry,
  type MuscleGroup,
} from '../../core';
import { useI18n } from '../../context/I18nContext';

const TIER_FILL: Record<MuscleActivityEntry['tier'], string> = {
  gold: '#D9B675',
  bronze: '#D18E78',
  wood: '#8A5B47',
  none: 'var(--ef-elevated)',
};

const TIER_STROKE: Record<MuscleActivityEntry['tier'], string> = {
  gold: '#EED49B',
  bronze: '#E7B09E',
  wood: '#B07C64',
  none: 'var(--ef-border)',
};

/**
 * Compact anatomical upper/lower silhouette for Workout Planner horizontal muscle cards.
 * Highlights target muscle groups in Habimora warm coral against themed card surfaces.
 */
export const MuscleThumbnailSvg: React.FC<{
  highlightMuscles: MuscleGroup[];
  className?: string;
}> = ({ highlightMuscles, className = 'w-16 h-16' }) => {
  const { language, t } = useI18n();
  const has = (m: MuscleGroup) =>
    highlightMuscles.includes('full_body') || highlightMuscles.includes(m);

  const fillFor = (m: MuscleGroup) => (has(m) ? 'var(--ef-coral)' : 'var(--ef-elevated)');
  const strokeFor = (m: MuscleGroup) => (has(m) ? 'var(--ef-coral)' : 'var(--ef-border)');

  return (
    <svg
      viewBox="0 0 100 92"
      className={className}
      role="img"
      aria-label={`${t('workoutx.targetMuscles')}: ${highlightMuscles.map((m) => getLocalizedMuscleLabel(language, m)).join(', ')}`}
    >
      {/* Head / Neck silhouette */}
      <circle cx="50" cy="11" r="6.5" fill="var(--ef-bg)" stroke="var(--ef-border)" strokeWidth="1.2" />
      <path d="M45 18 L55 18 L57 24 L43 24 Z" fill="var(--ef-bg)" />

      {/* Shoulders (Delts) */}
      <path
        d="M27 25 C22 26 19 31 20 38 L27 38 L31 27 Z"
        fill={fillFor('shoulders')}
        stroke={strokeFor('shoulders')}
        strokeWidth="1.1"
      />
      <path
        d="M73 25 C78 26 81 31 80 38 L73 38 L69 27 Z"
        fill={fillFor('shoulders')}
        stroke={strokeFor('shoulders')}
        strokeWidth="1.1"
      />

      {/* Chest (Pectorals) */}
      <path
        d="M32 25 L49 26 L49 38 C43 40 35 39 31 36 Z"
        fill={fillFor('chest')}
        stroke={strokeFor('chest')}
        strokeWidth="1.1"
      />
      <path
        d="M68 25 L51 26 L51 38 C57 40 65 39 69 36 Z"
        fill={fillFor('chest')}
        stroke={strokeFor('chest')}
        strokeWidth="1.1"
      />

      {/* Upper Back lats peek */}
      <path
        d="M31 37 L35 48 L31 46 Z"
        fill={fillFor('upper_back')}
        stroke={strokeFor('upper_back')}
        strokeWidth="0.9"
      />
      <path
        d="M69 37 L65 48 L69 46 Z"
        fill={fillFor('upper_back')}
        stroke={strokeFor('upper_back')}
        strokeWidth="0.9"
      />

      {/* Arms (Biceps / Triceps / Forearms) */}
      <path
        d="M20 39 L26 39 L25 51 L18 50 Z"
        fill={has('biceps') ? fillFor('biceps') : fillFor('triceps')}
        stroke={has('biceps') ? strokeFor('biceps') : strokeFor('triceps')}
        strokeWidth="1"
      />
      <path
        d="M80 39 L74 39 L75 51 L82 50 Z"
        fill={has('biceps') ? fillFor('biceps') : fillFor('triceps')}
        stroke={has('biceps') ? strokeFor('biceps') : strokeFor('triceps')}
        strokeWidth="1"
      />
      <path
        d="M18 52 L24 52 L22 64 L17 63 Z"
        fill={fillFor('forearms')}
        stroke={strokeFor('forearms')}
        strokeWidth="0.9"
      />
      <path
        d="M82 52 L76 52 L78 64 L83 63 Z"
        fill={fillFor('forearms')}
        stroke={strokeFor('forearms')}
        strokeWidth="0.9"
      />

      {/* Core / Abs */}
      <path
        d="M37 40 L63 40 L61 62 L39 62 Z"
        fill={has('core') ? fillFor('core') : fillFor('lower_back')}
        stroke={has('core') ? strokeFor('core') : strokeFor('lower_back')}
        strokeWidth="1.1"
      />
      <line x1="50" y1="41" x2="50" y2="61" stroke="var(--ef-canvas)" strokeWidth="1" opacity="0.6" />
      <line x1="39" y1="48" x2="61" y2="48" stroke="var(--ef-canvas)" strokeWidth="0.9" opacity="0.5" />
      <line x1="40" y1="55" x2="60" y2="55" stroke="var(--ef-canvas)" strokeWidth="0.9" opacity="0.5" />

      {/* Lower Body (Quads / Glutes / Hamstrings / Calves) */}
      <path
        d="M38 64 L49 64 L48 80 L36 79 Z"
        fill={has('quads') ? fillFor('quads') : has('glutes') ? fillFor('glutes') : fillFor('hamstrings')}
        stroke={has('quads') ? strokeFor('quads') : strokeFor('hamstrings')}
        strokeWidth="1"
      />
      <path
        d="M62 64 L51 64 L52 80 L64 79 Z"
        fill={has('quads') ? fillFor('quads') : has('glutes') ? fillFor('glutes') : fillFor('hamstrings')}
        stroke={has('quads') ? strokeFor('quads') : strokeFor('hamstrings')}
        strokeWidth="1"
      />
      <path
        d="M37 81 L47 81 L46 90 L38 90 Z"
        fill={fillFor('calves')}
        stroke={strokeFor('calves')}
        strokeWidth="0.9"
      />
      <path
        d="M63 81 L53 81 L54 90 L62 90 Z"
        fill={fillFor('calves')}
        stroke={strokeFor('calves')}
        strokeWidth="0.9"
      />
    </svg>
  );
};

interface FullBodyMuscleSvgProps {
  muscleStats: Record<MuscleGroup, MuscleActivityEntry>;
  selectedMuscle: MuscleGroup | null;
  onSelectMuscle: (muscle: MuscleGroup) => void;
  mode?: 'tiers' | 'trained_areas';
}

/**
 * Dual-view Front & Back anatomical SVG muscle diagram driven purely by real logged sessions.
 */
export const FullBodyMuscleSvg: React.FC<FullBodyMuscleSvgProps> = ({
  muscleStats,
  selectedMuscle,
  onSelectMuscle,
  mode = 'tiers',
}) => {
  const { language, t, tx } = useI18n();
  const getRegionStyle = (muscle: MuscleGroup) => {
    const entry = muscleStats[muscle];
    const isSelected = selectedMuscle === muscle;
    const isTrained = entry && entry.sessionCount > 0;

    if (mode === 'trained_areas') {
      return {
        fill: isTrained ? 'var(--ef-coral)' : 'var(--ef-elevated)',
        stroke: isSelected ? 'var(--ef-ink)' : isTrained ? 'var(--ef-coral)' : 'var(--ef-border)',
        strokeWidth: isSelected ? 1.8 : 1.05,
      };
    }

    const tier = entry?.tier ?? 'none';
    return {
      fill: TIER_FILL[tier],
      stroke: isSelected ? 'var(--ef-ink)' : TIER_STROKE[tier],
      strokeWidth: isSelected ? 1.8 : 1.05,
    };
  };

  const interactiveProps = (muscle: MuscleGroup) => ({
    role: 'button' as const,
    tabIndex: 0,
    'aria-label': `${getLocalizedMuscleLabel(language, muscle)}: ${muscleStats[muscle]?.sessionCount ?? 0} ${t('workoutx.sessionsUnit')}`,
    onClick: () => onSelectMuscle(muscle),
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onSelectMuscle(muscle);
      }
    },
    className: 'cursor-pointer transition-opacity hover:opacity-90 focus:outline-none',
  });

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3 items-center justify-items-center">
        {/* FRONT VIEW */}
        <div className="flex flex-col items-center gap-1.5 w-full">
          <svg viewBox="0 0 160 270" className="w-full max-w-[155px] h-auto" aria-label={tx('workout.anteriorMapAria')}>
            {/* Silhouette outline */}
            <circle cx="80" cy="22" r="12" fill="var(--ef-bg)" stroke="var(--ef-border)" strokeWidth="1.2" />
            <path d="M72 34 L88 34 L91 44 L69 44 Z" fill="var(--ef-bg)" stroke="var(--ef-border)" strokeWidth="0.9" />

            {/* Shoulders Front */}
            <path d="M47 45 C36 47 32 56 35 67 L46 66 L52 47 Z" {...getRegionStyle('shoulders')} {...interactiveProps('shoulders')} />
            <path d="M113 45 C124 47 128 56 125 67 L114 66 L108 47 Z" {...getRegionStyle('shoulders')} {...interactiveProps('shoulders')} />

            {/* Chest */}
            <path d="M53 46 L79 49 L79 73 C68 75 55 72 49 65 Z" {...getRegionStyle('chest')} {...interactiveProps('chest')} />
            <path d="M107 46 L81 49 L81 73 C92 75 105 72 111 65 Z" {...getRegionStyle('chest')} {...interactiveProps('chest')} />

            {/* Biceps */}
            <path d="M35 69 L46 69 L45 96 L33 94 Z" {...getRegionStyle('biceps')} {...interactiveProps('biceps')} />
            <path d="M125 69 L114 69 L115 96 L127 94 Z" {...getRegionStyle('biceps')} {...interactiveProps('biceps')} />

            {/* Forearms */}
            <path d="M33 98 L44 98 L40 129 L29 127 Z" {...getRegionStyle('forearms')} {...interactiveProps('forearms')} />
            <path d="M127 98 L116 98 L120 129 L131 127 Z" {...getRegionStyle('forearms')} {...interactiveProps('forearms')} />

            {/* Core (Abs + Obliques) */}
            <path d="M57 76 L103 76 L99 127 L61 127 Z" {...getRegionStyle('core')} {...interactiveProps('core')} />
            <line x1="80" y1="77" x2="80" y2="125" stroke="#0B0B0D" strokeWidth="1.2" opacity="0.65" />
            <line x1="60" y1="92" x2="100" y2="92" stroke="#0B0B0D" strokeWidth="1" opacity="0.55" />
            <line x1="61" y1="107" x2="99" y2="107" stroke="#0B0B0D" strokeWidth="1" opacity="0.55" />

            {/* Pelvis connector */}
            <path d="M57 129 L103 129 L98 144 L81 147 L79 147 L62 144 Z" fill="var(--ef-bg)" stroke="var(--ef-border)" strokeWidth="0.9" />

            {/* Quads */}
            <path d="M56 144 L78 148 L76 196 L53 192 Z" {...getRegionStyle('quads')} {...interactiveProps('quads')} />
            <path d="M104 144 L82 148 L84 196 L107 192 Z" {...getRegionStyle('quads')} {...interactiveProps('quads')} />

            {/* Knees */}
            <ellipse cx="64" cy="201" rx="9" ry="5" fill="var(--ef-bg)" stroke="var(--ef-border)" strokeWidth="0.9" />
            <ellipse cx="96" cy="201" rx="9" ry="5" fill="var(--ef-bg)" stroke="var(--ef-border)" strokeWidth="0.9" />

            {/* Calves / Shins */}
            <path d="M55 208 L73 208 L70 248 L57 248 Z" {...getRegionStyle('calves')} {...interactiveProps('calves')} />
            <path d="M105 208 L87 208 L90 248 L103 248 Z" {...getRegionStyle('calves')} {...interactiveProps('calves')} />

            {/* Feet */}
            <path d="M56 250 L71 250 L72 260 L53 260 Z" fill="var(--ef-bg)" stroke="var(--ef-border)" strokeWidth="1" />
            <path d="M104 250 L89 250 L88 260 L107 260 Z" fill="var(--ef-bg)" stroke="var(--ef-border)" strokeWidth="1" />
          </svg>
          <span className="text-[11px] uppercase tracking-[0.14em] text-[var(--ef-ink-muted)] font-medium">
            {t('workoutx.frontView')}
          </span>
        </div>

        {/* BACK VIEW */}
        <div className="flex flex-col items-center gap-1.5 w-full">
          <svg viewBox="0 0 160 270" className="w-full max-w-[155px] h-auto" aria-label={tx('workout.posteriorMapAria')}>
            {/* Silhouette outline */}
            <circle cx="80" cy="22" r="12" fill="var(--ef-bg)" stroke="var(--ef-border)" strokeWidth="1.2" />
            <path d="M71 34 L89 34 L94 46 L66 46 Z" fill="var(--ef-bg)" stroke="var(--ef-border)" strokeWidth="0.9" />

            {/* Rear Shoulders */}
            <path d="M46 46 C36 48 32 57 35 68 L46 67 L52 48 Z" {...getRegionStyle('shoulders')} {...interactiveProps('shoulders')} />
            <path d="M114 46 C124 48 128 57 125 68 L114 67 L108 48 Z" {...getRegionStyle('shoulders')} {...interactiveProps('shoulders')} />

            {/* Upper Back (Traps + Lats) */}
            <path d="M53 47 L107 47 L103 87 L80 94 L57 87 Z" {...getRegionStyle('upper_back')} {...interactiveProps('upper_back')} />
            <line x1="80" y1="48" x2="80" y2="93" stroke="#0B0B0D" strokeWidth="1.2" opacity="0.6" />

            {/* Triceps */}
            <path d="M35 70 L46 70 L45 96 L33 94 Z" {...getRegionStyle('triceps')} {...interactiveProps('triceps')} />
            <path d="M125 70 L114 70 L115 96 L127 94 Z" {...getRegionStyle('triceps')} {...interactiveProps('triceps')} />

            {/* Forearms */}
            <path d="M33 98 L44 98 L40 129 L29 127 Z" {...getRegionStyle('forearms')} {...interactiveProps('forearms')} />
            <path d="M127 98 L116 98 L120 129 L131 127 Z" {...getRegionStyle('forearms')} {...interactiveProps('forearms')} />

            {/* Lower Back */}
            <path d="M60 90 L80 95 L100 90 L97 118 L63 118 Z" {...getRegionStyle('lower_back')} {...interactiveProps('lower_back')} />

            {/* Glutes */}
            <path d="M57 120 L79 120 L78 148 C67 151 56 146 54 136 Z" {...getRegionStyle('glutes')} {...interactiveProps('glutes')} />
            <path d="M103 120 L81 120 L82 148 C93 151 104 146 106 136 Z" {...getRegionStyle('glutes')} {...interactiveProps('glutes')} />

            {/* Hamstrings */}
            <path d="M55 150 L78 150 L75 198 L54 195 Z" {...getRegionStyle('hamstrings')} {...interactiveProps('hamstrings')} />
            <path d="M105 150 L82 150 L85 198 L106 195 Z" {...getRegionStyle('hamstrings')} {...interactiveProps('hamstrings')} />

            {/* Calves */}
            <path d="M55 204 L74 204 L71 246 L57 246 Z" {...getRegionStyle('calves')} {...interactiveProps('calves')} />
            <path d="M105 204 L86 204 L89 246 L103 246 Z" {...getRegionStyle('calves')} {...interactiveProps('calves')} />

            {/* Heels */}
            <path d="M57 249 L71 249 L72 260 L54 260 Z" fill="var(--ef-bg)" stroke="var(--ef-border)" strokeWidth="1" />
            <path d="M103 249 L89 249 L88 260 L106 260 Z" fill="var(--ef-bg)" stroke="var(--ef-border)" strokeWidth="1" />
          </svg>
          <span className="text-[11px] uppercase tracking-[0.14em] text-[var(--ef-ink-muted)] font-medium">
            {t('workoutx.backView')}
          </span>
        </div>
      </div>

      {/* Legend */}
      {mode === 'tiers' ? (
        <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
          {(['gold', 'bronze', 'wood'] as const).map((tier) => {
            const count = Object.values(muscleStats).filter((m) => m.tier === tier).length;
            const tierLabel =
              tier === 'gold'
                ? t('workoutx.tierGold')
                : tier === 'bronze'
                  ? t('workoutx.tierBronze')
                  : t('workoutx.tierWood');
            return (
              <span
                key={tier}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--ef-border)] bg-[var(--ef-surface)] px-3 py-1 text-[11px] font-medium text-[var(--ef-ink)] tabular-nums"
              >
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: TIER_FILL[tier] }}
                  aria-hidden="true"
                />
                {tierLabel}: {count}
              </span>
            );
          })}
        </div>
      ) : (
        <div className="flex items-center justify-center gap-4 text-[11px] text-[var(--ef-ink-secondary)]">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[var(--ef-coral)]" aria-hidden="true" />
            {t('workoutx.loggedActivity')}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[var(--ef-elevated)] border border-[var(--ef-border)]" aria-hidden="true" />
            {t('workoutx.restedUnlogged')}
          </span>
        </div>
      )}

      <p className="text-[11px] text-[var(--ef-ink-muted)] leading-relaxed text-center px-2">
        {getLocalizedDisclaimer(language, 'muscleMap')}
      </p>
    </div>
  );
};
