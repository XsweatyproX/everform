import React from 'react';
import { X } from 'lucide-react';
import { useI18n } from '../context/I18nContext';

export const Toast: React.FC<{
  message: string;
  undoLabel?: string;
  onUndo?: () => void;
  onDismiss: () => void;
}> = ({ message, undoLabel, onUndo, onDismiss }) => {
  const { t } = useI18n();
  return (
    <div className="hm-hide-on-kb px-safe fixed bottom-[calc(5.6rem+env(safe-area-inset-bottom))] lg:bottom-6 left-0 right-0 z-50 flex justify-center px-4 pointer-events-none">
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-auto flex items-center gap-3 rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-elevated)] text-[var(--ef-ink)] px-4 py-3 shadow-[0_10px_28px_rgba(0,0,0,0.35)] max-w-[380px] w-full"
      >
        <span className="text-[13px] flex-1 truncate">{message}</span>
        {undoLabel && onUndo && (
          <button
            type="button"
            onClick={() => {
              onUndo();
              onDismiss();
            }}
            className="tap-press text-[13px] font-semibold text-[var(--ef-coral)] whitespace-nowrap shrink-0 px-2 py-1 min-h-[36px]"
          >
            {undoLabel}
          </button>
        )}
        <button
          type="button"
          onClick={onDismiss}
          aria-label={t('toast.dismiss')}
          className="text-[var(--ef-ink-muted)] hover:text-[var(--ef-ink)] min-w-[36px] min-h-[36px] flex items-center justify-center rounded-full"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
