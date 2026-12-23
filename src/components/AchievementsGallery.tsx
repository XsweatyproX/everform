import React, { useMemo } from 'react';
import { Award, CheckCircle2, Dumbbell, Flame, Heart, Lock, Target } from 'lucide-react';
import { calculateAchievements, type AchievementInputs, type AchievementItem } from '../core';
import { useI18n } from '../context/I18nContext';
import { BentoCard } from './ui/BentoCard';

function getAccentStyle(accent: AchievementItem['accent'], unlocked: boolean): string {
  if (!unlocked) return 'bg-[var(--ef-bg)] text-[var(--ef-ink-muted)] border-[var(--ef-border)]';
  if (accent === 'coral') return 'bg-[var(--ef-coral)]/12 text-[var(--ef-coral)] border-[var(--ef-coral)]/40';
  if (accent === 'sage') return 'bg-[var(--ef-sage)]/12 text-[var(--ef-sage)] border-[var(--ef-sage)]/40';
  if (accent === 'amber') return 'bg-[var(--ef-amber)]/12 text-[var(--ef-amber)] border-[var(--ef-amber)]/40';
  return 'bg-[var(--ef-slate)]/15 text-[var(--ef-ink)] border-[var(--ef-slate)]/40';
}

function getCategoryIcon(category: AchievementItem['category']) {
  if (category === 'consistency') return Flame;
  if (category === 'fitness') return Dumbbell;
  if (category === 'wellness') return Heart;
  if (category === 'focus') return Target;
  return CheckCircle2;
}

export const AchievementsGallery: React.FC<{ inputs: AchievementInputs }> = ({ inputs }) => {
  const { t } = useI18n();
  const items = useMemo(() => calculateAchievements(inputs), [inputs]);
  const unlockedCount = items.filter((i) => i.unlocked).length;

  return (
    <div className="space-y-4">
      <BentoCard className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="w-11 h-11 rounded-2xl bg-[var(--ef-amber)]/15 text-[var(--ef-amber)] flex items-center justify-center shrink-0">
            <Award className="w-5 h-5" />
          </span>
          <div>
            <h2 className="font-editorial text-xl font-semibold">{t('stats.achievements')}</h2>
            <p className="text-xs text-[var(--ef-ink-secondary)]">
              Earned strictly from your real check-ins &amp; logs.
            </p>
          </div>
        </div>
        <div className="text-end shrink-0">
          <div className="font-editorial text-2xl font-semibold tabular-nums text-[var(--ef-coral)]">
            {unlockedCount}/{items.length}
          </div>
          <div className="text-[10px] uppercase tracking-wider text-[var(--ef-ink-muted)]">Unlocked</div>
        </div>
      </BentoCard>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {items.map((item) => {
          const Icon = item.unlocked ? getCategoryIcon(item.category) : Lock;
          const pct = Math.round((item.progress / item.target) * 100);
          return (
            <div
              key={item.id}
              className={`rounded-[22px] hm-squircle border p-4 space-y-2.5 transition ${
                item.unlocked
                  ? 'border-[var(--ef-border)] bg-[var(--ef-surface)]'
                  : 'border-[var(--ef-border)]/70 bg-[var(--ef-surface)]/70 opacity-85'
              }`}
            >
              <div className="flex items-start gap-3">
                <span
                  className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${getAccentStyle(
                    item.accent,
                    item.unlocked
                  )}`}
                >
                  <Icon className="w-4 h-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="font-editorial text-[17px] font-semibold leading-tight truncate">
                    {item.title}
                  </div>
                  <p className="text-[11px] text-[var(--ef-ink-secondary)] mt-0.5 leading-relaxed">
                    {item.description}
                  </p>
                </div>
              </div>
              <div className="space-y-1">
                <div className="h-1.5 w-full rounded-full bg-[var(--ef-bg)] overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      item.unlocked
                        ? item.accent === 'sage'
                          ? 'bg-[var(--ef-sage)]'
                          : item.accent === 'amber'
                          ? 'bg-[var(--ef-amber)]'
                          : item.accent === 'slate'
                          ? 'bg-[var(--ef-slate)]'
                          : 'bg-[var(--ef-coral)]'
                        : 'bg-[var(--ef-ink-muted)]/40'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <div className="flex justify-between text-[10px] text-[var(--ef-ink-muted)] tabular-nums">
                  <span>{item.unlocked ? 'Unlocked' : 'In progress'}</span>
                  <span>
                    {item.progress} / {item.target}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
