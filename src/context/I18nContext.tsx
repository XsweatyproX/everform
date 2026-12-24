import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  detectDeviceLanguage,
  formatLocaleDate,
  formatLocaleNumber,
  formatLocaleTime,
  getLangHtmlCode,
  getUserLangStorageKey,
  isRtlLanguage,
  isSupportedLanguage,
  LANG_STORAGE_KEY,
  normalizeAppLanguage,
  tr,
  translate,
  type AppLanguage,
  type ExtraUiKey,
  type TranslationKey,
} from '../core/i18n';

interface I18nContextValue {
  language: AppLanguage;
  isRtl: boolean;
  setLanguage: (lang: AppLanguage) => void;
  syncAccountLanguage: (uid: string | null | undefined) => void;
  t: (key: TranslationKey, vars?: Record<string, string | number>) => string;
  tx: (key: ExtraUiKey, vars?: Record<string, string | number>) => string;
  formatDate: (value: Date | string | number, options?: Intl.DateTimeFormatOptions) => string;
  formatTime: (value: Date | string | number, options?: Intl.DateTimeFormatOptions) => string;
  formatNumber: (value: number, options?: Intl.NumberFormatOptions) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

function readStoredLanguage(): AppLanguage {
  if (typeof window === 'undefined') return 'English';
  try {
    const raw = window.localStorage.getItem(LANG_STORAGE_KEY);
    if (isSupportedLanguage(raw)) return raw;
    return detectDeviceLanguage();
  } catch {
    return detectDeviceLanguage();
  }
}

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [language, setLanguageState] = useState<AppLanguage>(() => readStoredLanguage());
  const activeUidRef = useRef<string | null>(null);

  const applyDocumentDirection = useCallback((lang: AppLanguage) => {
    if (typeof document === 'undefined') return;
    document.documentElement.lang = getLangHtmlCode(lang);
    document.documentElement.dir = isRtlLanguage(lang) ? 'rtl' : 'ltr';
  }, []);

  useEffect(() => {
    applyDocumentDirection(language);
  }, [applyDocumentDirection, language]);

  // Listen to storage events across tabs or external hbm_lang_change dispatches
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
        if (activeUidRef.current) {
          window.localStorage.setItem(getUserLangStorageKey(activeUidRef.current), next);
        }
        window.dispatchEvent(new Event('hbm_lang_change'));
      } catch {
        // Ignore storage quota or private mode restrictions
      }
      applyDocumentDirection(next);
    },
    [applyDocumentDirection]
  );

  // Restore saved per-account language preference on sign-in or account switch
  const syncAccountLanguage = useCallback(
    (uid: string | null | undefined) => {
      const cleanUid = uid?.trim() || null;
      if (activeUidRef.current === cleanUid) return;
      activeUidRef.current = cleanUid;
      if (!cleanUid || typeof window === 'undefined') return;
      try {
        const accountStored = window.localStorage.getItem(getUserLangStorageKey(cleanUid));
        if (isSupportedLanguage(accountStored)) {
          setLanguageState(accountStored);
          window.localStorage.setItem(LANG_STORAGE_KEY, accountStored);
          applyDocumentDirection(accountStored);
        } else {
          const current = readStoredLanguage();
          window.localStorage.setItem(getUserLangStorageKey(cleanUid), current);
        }
      } catch {
        // Ignore storage errors
      }
    },
    [applyDocumentDirection]
  );

  const t = useCallback(
    (key: TranslationKey, vars?: Record<string, string | number>) => translate(language, key, vars),
    [language]
  );

  const tx = useCallback(
    (key: ExtraUiKey, vars?: Record<string, string | number>) => tr(language, key, vars),
    [language]
  );

  const formatDate = useCallback(
    (value: Date | string | number, options?: Intl.DateTimeFormatOptions) =>
      formatLocaleDate(language, value, options),
    [language]
  );

  const formatTime = useCallback(
    (value: Date | string | number, options?: Intl.DateTimeFormatOptions) =>
      formatLocaleTime(language, value, options),
    [language]
  );

  const formatNumber = useCallback(
    (value: number, options?: Intl.NumberFormatOptions) => formatLocaleNumber(language, value, options),
    [language]
  );

  const value = useMemo<I18nContextValue>(
    () => ({
      language,
      isRtl: isRtlLanguage(language),
      setLanguage,
      syncAccountLanguage,
      t,
      tx,
      formatDate,
      formatTime,
      formatNumber,
    }),
    [language, setLanguage, syncAccountLanguage, t, tx, formatDate, formatTime, formatNumber]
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
      syncAccountLanguage: () => {},
      t: (key, vars) => translate('English', key, vars),
      tx: (key, vars) => tr('English', key, vars),
      formatDate: (value, options) => formatLocaleDate('English', value, options),
      formatTime: (value, options) => formatLocaleTime('English', value, options),
      formatNumber: (value, options) => formatLocaleNumber('English', value, options),
    };
  }
  return ctx;
}
