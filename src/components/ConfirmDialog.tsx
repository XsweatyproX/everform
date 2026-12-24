import React from 'react';
import { useI18n } from '../context/I18nContext';

export const ConfirmDialog: React.FC<{
  open?: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}> = ({ open = true, title, description, confirmLabel, destructive = false, onConfirm, onCancel }) => {
  const { t } = useI18n();
  if (!open) return null;
  return (
  <div
    className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
    role="dialog"
    aria-modal="true"
    onClick={onCancel}
  >
    <div
      className="w-full max-w-sm rounded-[24px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-6 space-y-4"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="space-y-1.5">
        <h3 className="font-editorial text-xl font-semibold text-[var(--ef-ink)]">{title}</h3>
        <p className="text-sm text-[var(--ef-ink-secondary)] leading-relaxed">{description}</p>
      </div>
      <div className="flex items-center gap-3 pt-1">
        <button
          type="button"
          onClick={onCancel}
          className="tap-press flex-1 min-h-[44px] rounded-full border border-[var(--ef-border)] text-[var(--ef-ink)] text-sm font-medium"
        >
          {t('action.cancel')}
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className={`tap-press flex-1 min-h-[44px] rounded-full text-sm font-semibold ${
            destructive
              ? 'bg-[#A64236] text-[#F5F2EA]'
              : 'bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)]'
          }`}
        >
          {confirmLabel}
        </button>
      </div>
    </div>
  </div>
  );
};
