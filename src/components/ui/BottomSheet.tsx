import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { useI18n } from '../../context/I18nContext';

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidthClass?: string;
}

export const BottomSheet: React.FC<BottomSheetProps> = ({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidthClass = 'max-w-lg',
}) => {
  const { t } = useI18n();
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`hm-sheet-in w-full ${maxWidthClass} max-h-[90dvh] flex flex-col rounded-t-[28px] sm:rounded-[28px] border border-[var(--ef-border)] bg-[var(--ef-canvas)] text-[var(--ef-ink)] shadow-2xl overflow-hidden`}
      >
        <div className="flex items-start justify-between gap-3 px-5 pt-4 pb-3 border-b border-[var(--ef-border)]/70 shrink-0">
          <div className="min-w-0">
            <h2 className="text-[18px] font-semibold tracking-tight leading-snug">{title}</h2>
            {subtitle && (
              <p className="text-[12px] text-[var(--ef-ink-secondary)] mt-0.5 leading-snug">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={`${t('action.close')}: ${title}`}
            className="tap-press min-w-[40px] min-h-[40px] rounded-full border border-[var(--ef-border)] bg-[var(--ef-surface)] flex items-center justify-center text-[var(--ef-ink-secondary)] hover:text-[var(--ef-ink)] shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="hm-scroll flex-1 overflow-y-auto px-5 py-4 pb-safe px-safe">{children}</div>
      </div>
    </div>
  );
};
