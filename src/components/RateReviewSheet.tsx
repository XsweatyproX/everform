import React, { useEffect, useState } from 'react';
import { CheckCircle2, Star, X } from 'lucide-react';
import type { TranslationKey } from '../core';
import { useI18n } from '../context/I18nContext';
import { submitUserReview, type ReviewCategory } from '../services/analytics';

interface RateReviewSheetProps {
  open: boolean;
  onClose: () => void;
  defaultLabel?: string;
  onSubmitted?: () => void;
}

const CATEGORIES: Array<{ id: ReviewCategory; labelKey: TranslationKey }> = [
  { id: 'overall', labelKey: 'review.overall' },
  { id: 'habits', labelKey: 'habits.title' },
  { id: 'health', labelKey: 'health.title' },
  { id: 'workouts', labelKey: 'hub.gym' },
  { id: 'ai_coach', labelKey: 'hub.coach' },
  { id: 'design', labelKey: 'review.design' },
];

const RATING_LABELS: Record<number, string> = {
  1: 'Needs work',
  2: 'Fair',
  3: 'Good',
  4: 'Great',
  5: 'Love it!',
};

export const RateReviewSheet: React.FC<RateReviewSheetProps> = ({
  open,
  onClose,
  defaultLabel,
  onSubmitted,
}) => {
  const { t } = useI18n();
  const [rating, setRating] = useState<number>(5);
  const [category, setCategory] = useState<ReviewCategory>('overall');
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleClose = () => {
    setSubmitted(false);
    setError(null);
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (rating < 1 || rating > 5) {
      setError('Choose a star rating from 1 to 5.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await submitUserReview({
        rating: rating as 1 | 2 | 3 | 4 | 5,
        category,
        comment: comment.trim(),
        displayLabel: defaultLabel,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setSubmitted(true);
      setComment('');
      onSubmitted?.();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-xs p-0 sm:p-4"
      onClick={handleClose}
      role="dialog"
      aria-modal="true"
      aria-label="Rate and review Habimora"
    >
      <div
        className="w-full sm:max-w-md rounded-t-[28px] sm:rounded-[28px] hm-squircle border border-[var(--ef-border)] bg-[var(--ef-canvas)] text-[var(--ef-ink)] shadow-2xl overflow-hidden hm-sheet-in"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="px-5 py-4 border-b border-[var(--ef-border)] bg-[var(--ef-surface)] flex items-center justify-between gap-3">
          <div>
            <h2 className="font-editorial text-lg font-semibold">{t('review.title')}</h2>
            <p className="text-[11px] text-[var(--ef-ink-secondary)]">
              Your feedback helps shape what we improve next.
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close rating sheet"
            className="tap-press w-9 h-9 rounded-full border border-[var(--ef-border)] bg-[var(--ef-elevated)] flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        <div className="p-5 pb-safe">
          {submitted ? (
            <div className="py-6 text-center space-y-3">
              <div className="w-12 h-12 mx-auto rounded-full bg-[var(--ef-sage)]/15 text-[var(--ef-sage)] flex items-center justify-center">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <h3 className="font-editorial text-lg font-semibold">Thank you for your review!</h3>
              <p className="text-xs text-[var(--ef-ink-secondary)]">
                We received your {rating}-star rating and appreciate you taking a moment to share.
              </p>
              <button
                type="button"
                onClick={handleClose}
                className="tap-press mt-2 min-h-[42px] px-6 rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-sm font-semibold"
              >
                {t('action.done')}
              </button>
            </div>
          ) : (
            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
              {error && (
                <div className="rounded-xl border border-[#C93B32]/40 bg-[#C93B32]/10 px-3.5 py-2.5 text-xs text-[#E07A6B]">
                  {error}
                </div>
              )}

              <div className="text-center space-y-2">
                <div className="inline-flex items-center gap-2">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setRating(n)}
                      aria-label={`Rate ${n} stars`}
                      className="tap-press p-1.5 rounded-xl transition-transform hover:scale-110"
                    >
                      <Star
                        className={`w-8 h-8 transition-colors ${
                          n <= rating
                            ? 'fill-[var(--ef-amber)] text-[var(--ef-amber)]'
                            : 'text-[var(--ef-border-strong)]'
                        }`}
                      />
                    </button>
                  ))}
                </div>
                <p className="text-xs font-medium text-[var(--ef-ink-secondary)]">
                  {RATING_LABELS[rating]}
                </p>
              </div>

              <div className="space-y-1.5">
                <span className="text-xs font-medium text-[var(--ef-ink-secondary)] block">
                  What are you rating?
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {CATEGORIES.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setCategory(c.id)}
                      className={`tap-press px-3 min-h-[34px] rounded-full text-xs font-medium border transition-colors ${
                        category === c.id
                          ? 'border-[var(--ef-coral)] bg-[var(--ef-coral-soft)] text-[var(--ef-coral)]'
                          : 'border-[var(--ef-border)] bg-[var(--ef-surface)] text-[var(--ef-ink-secondary)]'
                      }`}
                    >
                      {t(c.labelKey)}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--ef-ink-secondary)] flex items-center justify-between">
                  <span>Write a review (optional)</span>
                  <span className="text-[10px] text-[var(--ef-ink-muted)] tabular-nums">
                    {comment.length}/600
                  </span>
                </label>
                <textarea
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  maxLength={600}
                  rows={3}
                  placeholder="Tell us what you love or what could be better..."
                  className="w-full rounded-xl border border-[var(--ef-border)] bg-[var(--ef-surface)] p-3 text-sm text-[var(--ef-ink)] placeholder:text-[var(--ef-ink-muted)] focus:outline-hidden focus:border-[var(--ef-coral)] resize-none"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="tap-press w-full min-h-[46px] rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-sm font-semibold disabled:opacity-50"
              >
                {submitting ? 'Submitting…' : 'Send Rating & Review'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
