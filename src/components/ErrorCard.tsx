import React from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { normalizeAppError, type NormalizedAppError } from '../core/errors';
import { useI18n } from '../context/I18nContext';

interface ErrorCardProps {
  error: unknown;
  context?: 'auth' | 'sync' | 'load' | 'save' | 'ai' | 'group' | 'billing' | 'upload' | 'general';
  onRetry?: () => void;
  onDismiss?: () => void;
  compact?: boolean;
}

export const ErrorCard: React.FC<ErrorCardProps> = ({
  error,
  context = 'general',
  onRetry,
  onDismiss,
  compact = false,
}) => {
  const { language, t } = useI18n();
  if (!error) return null;

  const info: NormalizedAppError =
    typeof error === 'object' && error !== null && 'title' in error && 'message' in error && 'nextAction' in error
      ? (error as NormalizedAppError)
      : normalizeAppError(error, context, language);

  return (
    <div
      role="alert"
      className={`rounded-[20px] border border-[#A64236]/50 bg-[#A64236]/12 text-[var(--ef-ink)] ${
        compact ? 'p-3.5 space-y-2' : 'p-4 space-y-2.5'
      }`}
    >
      <div className="flex items-start gap-2.5">
        <AlertCircle className="w-4 h-4 text-[var(--ef-coral)] shrink-0 mt-0.5" aria-hidden="true" />
        <div className="min-w-0 flex-1 space-y-1">
          <h3 className="text-[13px] font-semibold leading-snug">{info.title}</h3>
          <p className="text-[12px] text-[var(--ef-ink-secondary)] leading-relaxed">{info.message}</p>
          <p className="text-[11px] text-[var(--ef-ink-muted)] leading-relaxed">{info.nextAction}</p>
        </div>
      </div>

      {(onRetry || onDismiss) && (
        <div className="flex items-center gap-2 ps-6">
          {onRetry && info.retryable && (
            <button
              type="button"
              onClick={onRetry}
              className="tap-press min-h-[36px] px-3.5 rounded-full border border-[var(--ef-border)] bg-[var(--ef-surface)] text-[12px] font-medium inline-flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              {t('error.tryAgain')}
            </button>
          )}
          {onDismiss && (
            <button
              type="button"
              onClick={onDismiss}
              className="tap-press min-h-[36px] px-3 rounded-full text-[12px] text-[var(--ef-ink-secondary)] hover:text-[var(--ef-ink)]"
            >
              {t('error.dismiss')}
            </button>
          )}
        </div>
      )}
    </div>
  );
};
