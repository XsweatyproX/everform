import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  getLangHtmlCode,
  isRtlLanguage,
  LANG_STORAGE_KEY,
  normalizeAppLanguage,
  translate,
  type AppLanguage,
  type TranslationKey,
} from '../core/i18n';

interface I18nContextValue {
  language: AppLanguage;
  isRtl: boolean;
  setLanguage: (lang: AppLanguage) => void;
  t: (key: TranslationKey) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

function readStoredLanguage(): AppLanguage {
  if (typeof window === 'undefined') return 'English';
  try {
    return normalizeAppLanguage(window.localStorage.getItem(LANG_STORAGE_KEY));
  } catch {
    return 'English';
  }
}

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [language, setLanguageState] = useState<AppLanguage>(() => readStoredLanguage());

  const applyDocumentDirection = useCallback((lang: AppLanguage) => {
    if (typeof document === 'undefined') return;
    document.documentElement.lang = getLangHtmlCode(lang);
    document.documentElement.dir = isRtlLanguage(lang) ? 'rtl' : 'ltr';
  }, []);

  useEffect(() => {
    applyDocumentDirection(language);
  }, [applyDocumentDirection, language]);

  // Listen to storage events or manual updates from Onboarding / Settings
  useEffect(() => {
    const sync = () => {
      const next = readStoredLanguage();
      setLanguageState(next);
    };
    window.addEventListener('storage', sync);
    window.addEventListener('hbm_lang_change', sync);
    return () => {
      window.removeEventListener('storage', sync);
      window.removeEventListener('hbm_lang_change', sync);
    };
  }, []);

  const setLanguage = useCallback(
    (lang: AppLanguage) => {
      const next = normalizeAppLanguage(lang);
      setLanguageState(next);
      try {
        window.localStorage.setItem(LANG_STORAGE_KEY, next);
        window.dispatchEvent(new Event('hbm_lang_change'));
      } catch {
        // Ignore storage error
      }
      applyDocumentDirection(next);
    },
    [applyDocumentDirection]
  );

  const t = useCallback((key: TranslationKey) => translate(language, key), [language]);

  const value = useMemo<I18nContextValue>(
    () => ({
      language,
      isRtl: isRtlLanguage(language),
      setLanguage,
      t,
    }),
    [language, setLanguage, t]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
};

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    return {
      language: 'English',
      isRtl: false,
      setLanguage: () => {},
      t: (key) => translate('English', key),
    };
  }
  return ctx;
}
