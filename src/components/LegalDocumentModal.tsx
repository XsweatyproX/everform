import React, { useEffect, useState } from 'react';
import { FileText, Info, X } from 'lucide-react';
import { getLocalizedLegalHeader, LEGAL_DOCUMENTS, type LegalDocId, type TranslationKey } from '../core';
import { useI18n } from '../context/I18nContext';

interface LegalDocumentModalProps {
  open: boolean;
  initialDoc?: LegalDocId;
  onClose: () => void;
  onOpenCookiePrefs?: () => void;
}

const DOC_ORDER: LegalDocId[] = ['terms', 'privacy', 'cookies'];

const DOC_LABEL_KEYS: Record<LegalDocId, TranslationKey> = {
  terms: 'legal.terms',
  privacy: 'legal.privacy',
  cookies: 'legal.cookies',
};

export const LegalDocumentModal: React.FC<LegalDocumentModalProps> = ({
  open,
  initialDoc = 'terms',
  onClose,
  onOpenCookiePrefs,
}) => {
  const { language, t, tx, formatDate } = useI18n();
  const [activeId, setActiveId] = useState<LegalDocId>(initialDoc);

  useEffect(() => {
    if (open) setActiveId(initialDoc);
  }, [initialDoc, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const doc = LEGAL_DOCUMENTS[activeId];
  const localizedHeader = getLocalizedLegalHeader(language, activeId, doc.title, doc.subtitle);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-modal-title"
    >
      <div className="w-full max-w-2xl max-h-[92dvh] flex flex-col rounded-t-[28px] sm:rounded-[28px] border border-[var(--ef-border)] bg-[var(--ef-canvas)] text-[var(--ef-ink)] overflow-hidden">
        {/* Top bar */}
        <div className="px-5 py-4 border-b border-[var(--ef-border)]/70 flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[11px] text-[var(--ef-coral)] font-medium uppercase tracking-wider">
              <FileText className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>
                {t('legal.versionLabel')} {doc.version} · {t('legal.effectiveLabel')} {formatDate(doc.effectiveDate)}
              </span>
            </div>
            <h2 id="legal-modal-title" className="font-editorial text-[22px] sm:text-[24px] font-semibold leading-tight mt-0.5">
              {localizedHeader.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('action.close')}
            className="tap-press w-9 h-9 rounded-full border border-[var(--ef-border)] flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Document Switcher */}
        <div className="px-5 pt-3 pb-2 border-b border-[var(--ef-border)]/40 shrink-0">
          <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)]">
            {DOC_ORDER.map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => setActiveId(id)}
                className={`tap-press min-h-[36px] px-2 rounded-xl text-[12px] font-medium truncate ${
                  activeId === id
                    ? 'bg-[var(--ef-elevated)] text-[var(--ef-ink)]'
                    : 'text-[var(--ef-ink-secondary)]'
                }`}
              >
                {t(DOC_LABEL_KEYS[id])}
              </button>
            ))}
          </div>
        </div>

        {/* Scrollable Legal Text */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          <p className="text-[13px] text-[var(--ef-ink-secondary)] leading-relaxed">{localizedHeader.subtitle}</p>

          <div className="rounded-2xl border border-[var(--ef-coral)]/40 bg-[var(--ef-surface)] p-3.5 flex gap-2.5 text-[12px] text-[var(--ef-ink-secondary)] leading-relaxed">
            <Info className="w-4 h-4 text-[var(--ef-coral)] shrink-0 mt-0.5" aria-hidden="true" />
            <p>{doc.reviewNotice}</p>
          </div>

          <div className="space-y-4 pb-2">
            {doc.sections.map((section) => (
              <section key={section.id} className="space-y-1.5">
                <h3 className="font-editorial text-[17px] font-semibold text-[var(--ef-ink)]">
                  {section.heading}
                </h3>
                {section.paragraphs.map((p, idx) => (
                  <p key={idx} className="text-[13px] text-[var(--ef-ink-secondary)] leading-relaxed">
                    {p}
                  </p>
                ))}
                {section.bullets && section.bullets.length > 0 && (
                  <ul className="space-y-1.5 ps-4 list-disc text-[13px] text-[var(--ef-ink-secondary)] leading-relaxed">
                    {section.bullets.map((b, i) => (
                      <li key={i}>{b}</li>
                    ))}
                  </ul>
                )}
              </section>
            ))}
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-[var(--ef-border)]/70 pb-safe flex flex-wrap items-center justify-between gap-2 shrink-0 bg-[var(--ef-surface)]/50">
          {onOpenCookiePrefs ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenCookiePrefs();
              }}
              className="tap-press min-h-[38px] px-3.5 rounded-full border border-[var(--ef-border)] text-[12px] font-medium text-[var(--ef-ink)]"
            >
              {tx('legal.manageCookies')}
            </button>
          ) : (
            <span className="text-[11px] text-[var(--ef-ink-muted)]">{tx('legal.archiveFooter')}</span>
          )}
          <button
            type="button"
            onClick={onClose}
            className="tap-press min-h-[38px] px-5 rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-[12px] font-semibold ms-auto"
          >
            {t('action.done')}
          </button>
        </div>
      </div>
    </div>
  );
};
