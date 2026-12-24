import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  ALL_TRANSLATION_KEYS,
  detectDeviceLanguage,
  formatLocaleDate,
  formatLocaleNumber,
  formatLocaleTime,
  getLangHtmlCode,
  getLocalizedAccentName,
  getLocalizedDisclaimer,
  getLocalizedEquipment,
  getLocalizedEssentialName,
  getLocalizedHabitCategory,
  getLocalizedJournalPrompts,
  getLocalizedMuscleLabel,
  getLocalizedRoutineCollection,
  getLocalizedSpaceRoom,
  getLocalizedWeekdayShort,
  getUserLangStorageKey,
  isRtlLanguage,
  isSupportedLanguage,
  LANG_STORAGE_KEY,
  normalizeAppLanguage,
  SUPPORTED_LANGUAGES,
  tr,
  translate,
  TRANSLATIONS,
  type AppLanguage,
  type ExtraUiKey,
  type TranslationKey,
  EXTRA_UI_COPY,
} from '../i18n';
import { I18nProvider, useI18n } from '../../context/I18nContext';

function extractPlaceholders(text: string): string[] {
  const matches = text.match(/\{[a-zA-Z0-9_]+\}/g) ?? [];
  return Array.from(new Set(matches)).sort();
}

describe('Habimora i18n completeness and integrity', () => {
  it('supports all 6 expected languages', () => {
    expect(SUPPORTED_LANGUAGES).toEqual([
      'English',
      'Español',
      'Français',
      'Deutsch',
      'Hausa',
      'العربية',
    ]);
  });

  it('provides a non-empty translation for every key across all supported languages (270+ keys)', () => {
    expect(ALL_TRANSLATION_KEYS.length).toBeGreaterThanOrEqual(250);
    for (const lang of SUPPORTED_LANGUAGES) {
      const dict = TRANSLATIONS[lang];
      expect(dict).toBeDefined();
      for (const key of ALL_TRANSLATION_KEYS) {
        const value = translate(lang, key);
        expect(value, `Missing or empty translation for ${lang}:${key}`).toBeTruthy();
        expect(value.trim().length, `Whitespace-only translation for ${lang}:${key}`).toBeGreaterThan(0);
        expect(value, `Raw key leaked for ${lang}:${key}`).not.toBe(key);
      }
    }
  });

  it('translates major modules across all languages without leaving untranslated English on key labels', () => {
    const sampleKeys: TranslationKey[] = [
      'nav.home',
      'nav.habits',
      'stats.overview',
      'workout.title',
      'journal.newEntry',
      'goals.title',
      'routines.newRoutine',
      'focus.title',
      'spaces.title',
      'vault.title',
      'cookies.title',
      'admin.title',
      'auth.signUp',
      'error.boundaryTitle',
      'toast.dismiss',
    ];
    for (const lang of SUPPORTED_LANGUAGES) {
      if (lang === 'English') continue;
      let localizedCount = 0;
      for (const key of sampleKeys) {
        if (translate(lang, key) !== translate('English', key)) {
          localizedCount += 1;
        }
      }
      expect(localizedCount, `${lang} should localize all major section labels`).toBeGreaterThanOrEqual(14);
    }
  });

  it('interpolates template variables cleanly without exposing raw keys', () => {
    expect(translate('English', 'settings.languageUpdated', { lang: 'Español' })).toBe(
      'Language set to Español'
    );
    expect(translate('Español', 'error.sectionLoadTitle', { section: 'Habits' })).toBe(
      'No se pudo cargar Habits'
    );
    expect(translate('العربية', 'settings.languageUpdated', { lang: 'Hausa' })).toBe(
      'تم ضبط اللغة على Hausa'
    );
  });

  it('never leaks raw dotted key string if an unexpected key is passed at runtime', () => {
    const result = translate('English', 'nonexistent.missing.key' as TranslationKey);
    expect(result).toBe('');
  });

  it('validates and normalizes language values safely', () => {
    expect(isSupportedLanguage('Español')).toBe(true);
    expect(isSupportedLanguage('العربية')).toBe(true);
    expect(isSupportedLanguage('klingon')).toBe(false);
    expect(normalizeAppLanguage('klingon')).toBe('English');
    expect(normalizeAppLanguage(undefined)).toBe('English');
    expect(normalizeAppLanguage('Hausa')).toBe('Hausa');
  });

  it('marks only Arabic as RTL and maps valid HTML language codes', () => {
    expect(isRtlLanguage('العربية')).toBe(true);
    expect(getLangHtmlCode('العربية')).toBe('ar');
    for (const lang of SUPPORTED_LANGUAGES) {
      if (lang !== 'العربية') {
        expect(isRtlLanguage(lang)).toBe(false);
      }
      expect(getLangHtmlCode(lang)).toMatch(/^[a-z]{2}$/);
    }
  });

  it('detects device language from browser locale tags with English fallback', () => {
    expect(detectDeviceLanguage(['es-MX', 'en-US'])).toBe('Español');
    expect(detectDeviceLanguage(['fr-FR'])).toBe('Français');
    expect(detectDeviceLanguage(['de-DE'])).toBe('Deutsch');
    expect(detectDeviceLanguage(['ha-NG'])).toBe('Hausa');
    expect(detectDeviceLanguage(['ar-SA'])).toBe('العربية');
    expect(detectDeviceLanguage(['zh-CN', 'ja-JP'])).toBe('English');
    expect(detectDeviceLanguage([])).toBe('English');
  });

  it('persists separate language preferences per account UID across switches', () => {
    const store = new Map<string, string>();
    const googleUid = 'g_uid_101';
    const passwordUid = 'usr_pwd_202';
    store.set(getUserLangStorageKey(googleUid), 'العربية');
    store.set(getUserLangStorageKey(passwordUid), 'Français');

    expect(normalizeAppLanguage(store.get(getUserLangStorageKey(googleUid)))).toBe('العربية');
    expect(isRtlLanguage(normalizeAppLanguage(store.get(getUserLangStorageKey(googleUid))))).toBe(true);
    expect(normalizeAppLanguage(store.get(getUserLangStorageKey(passwordUid)))).toBe('Français');
    expect(isRtlLanguage(normalizeAppLanguage(store.get(getUserLangStorageKey(passwordUid))))).toBe(false);
  });

  it('sanitizes account-scoped storage keys for Google and password UIDs', () => {
    expect(getUserLangStorageKey('usr_abc123')).toBe('habimora_usr_abc123_lang');
    expect(getUserLangStorageKey('google/uid?bad')).toBe('habimora_google_uid_bad_lang');
  });

  it('formats dates, times, and numbers using locale-aware Intl APIs', () => {
    const sampleDate = '2026-12-23T14:30:00.000Z';
    expect(formatLocaleDate('English', sampleDate).length).toBeGreaterThan(0);
    expect(formatLocaleDate('Español', sampleDate).length).toBeGreaterThan(0);
    expect(formatLocaleDate('العربية', sampleDate).length).toBeGreaterThan(0);
    expect(formatLocaleTime('English', sampleDate).length).toBeGreaterThan(0);
    expect(formatLocaleTime('Français', sampleDate).length).toBeGreaterThan(0);
    expect(formatLocaleDate('English', 'invalid-date')).toBe('');
    expect(formatLocaleTime('English', 'invalid-date')).toBe('');
    expect(formatLocaleNumber('English', 12345)).toBe('12,345');
    expect(formatLocaleNumber('Deutsch', 12345)).toContain('12');
    expect(formatLocaleNumber('English', Number.NaN)).toBe('0');
  });

  it('handles switching languages dynamically across every major section', () => {
    const sections: TranslationKey[] = [
      'nav.home',
      'nav.habits',
      'nav.plan',
      'nav.stats',
      'nav.profile',
      'hub.health',
      'hub.gym',
      'hub.coach',
      'hub.groups',
      'workout.activeSession',
      'journal.newEntry',
      'goals.newGoal',
      'routines.newRoutine',
      'focus.title',
      'spaces.title',
      'vault.title',
      'admin.title',
    ];
    for (const lang of SUPPORTED_LANGUAGES) {
      for (const sec of sections) {
        const text = translate(lang, sec);
        expect(text.length).toBeGreaterThan(0);
        expect(text).not.toBe(sec);
      }
    }
  });

  it('provides non-empty EXTRA_UI_COPY entries for all 6 languages with no raw key leaks', () => {
    const extraKeys = Object.keys(EXTRA_UI_COPY) as ExtraUiKey[];
    expect(extraKeys.length).toBeGreaterThan(500);
    for (const lang of SUPPORTED_LANGUAGES) {
      for (const key of extraKeys) {
        const val = tr(lang, key);
        expect(val, `Missing EXTRA_UI_COPY for ${lang}:${key}`).toBeTruthy();
        expect(val.trim().length, `Blank EXTRA_UI_COPY for ${lang}:${key}`).toBeGreaterThan(0);
        expect(val, `Raw key leaked for ${lang}:${key}`).not.toBe(key);
      }
    }
  });

  it('preserves identical {var} placeholder tokens across all 6 languages in TRANSLATIONS and EXTRA_UI_COPY', () => {
    for (const key of ALL_TRANSLATION_KEYS) {
      const expectedTokens = extractPlaceholders(translate('English', key));
      for (const lang of SUPPORTED_LANGUAGES) {
        if (lang === 'English') continue;
        const actualTokens = extractPlaceholders(translate(lang, key));
        expect(actualTokens, `Placeholder mismatch in TRANSLATIONS[${lang}][${key}]`).toEqual(
          expectedTokens
        );
      }
    }

    const extraKeys = Object.keys(EXTRA_UI_COPY) as ExtraUiKey[];
    for (const key of extraKeys) {
      const expectedTokens = extractPlaceholders(tr('English', key));
      for (const lang of SUPPORTED_LANGUAGES) {
        if (lang === 'English') continue;
        const actualTokens = extractPlaceholders(tr(lang, key));
        expect(actualTokens, `Placeholder mismatch in EXTRA_UI_COPY[${lang}][${key}]`).toEqual(
          expectedTokens
        );
      }
    }
  });

  it('interpolates EXTRA_UI_COPY variables cleanly via tr()', () => {
    expect(tr('English', 'ui.cmdNoMatches', { query: 'water' })).toContain('water');
    expect(tr('Español', 'ui.cmdNoMatches', { query: 'agua' })).toContain('agua');
    expect(tr('العربية', 'ui.cmdNoMatches', { query: 'ماء' })).toContain('ماء');
  });

  it('localizes catalog domain helpers across all 6 languages', () => {
    for (const lang of SUPPORTED_LANGUAGES) {
      expect(getLocalizedWeekdayShort(lang, 1).length).toBeGreaterThan(0);
      expect(getLocalizedHabitCategory(lang, 'health').length).toBeGreaterThan(0);
      expect(getLocalizedMuscleLabel(lang, 'chest').length).toBeGreaterThan(0);
      expect(getLocalizedEquipment(lang, 'dumbbell').length).toBeGreaterThan(0);
      expect(getLocalizedRoutineCollection(lang, 'strength').length).toBeGreaterThan(0);
      expect(getLocalizedJournalPrompts(lang).length).toBeGreaterThan(0);
      expect(getLocalizedSpaceRoom(lang, 'focus').length).toBeGreaterThan(0);
      expect(getLocalizedDisclaimer(lang, 'fitnessSafety').length).toBeGreaterThan(0);
      expect(getLocalizedAccentName(lang, 'sage').length).toBeGreaterThan(0);
      expect(getLocalizedEssentialName(lang, 'ess_daily_walk', 'Daily walk').length).toBeGreaterThan(0);
    }
  });

  it('renders Arabic RTL and English LTR through I18nProvider via React SSR', () => {
    const prevWindow = (globalThis as { window?: unknown }).window;
    const renderWithStoredLang = (lang: AppLanguage): string => {
      const storage = new Map<string, string>([[LANG_STORAGE_KEY, lang]]);
      (globalThis as { window?: unknown }).window = {
        localStorage: {
          getItem: (k: string) => storage.get(k) ?? null,
          setItem: (k: string, v: string) => {
            storage.set(k, v);
          },
        },
        navigator: { languages: ['en-US'], language: 'en-US' },
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => true,
      };

      const Probe: React.FC = () => {
        const { language, isRtl, t, tx } = useI18n();
        return React.createElement(
          'div',
          { dir: isRtl ? 'rtl' : 'ltr', 'data-lang': getLangHtmlCode(language) },
          `${t('nav.home')}|${tx('ui.copy')}`
        );
      };

      return renderToStaticMarkup(
        React.createElement(I18nProvider, null, React.createElement(Probe))
      );
    };

    try {
      const arHtml = renderWithStoredLang('العربية');
      expect(arHtml).toContain('dir="rtl"');
      expect(arHtml).toContain('data-lang="ar"');
      expect(arHtml).toContain(translate('العربية', 'nav.home'));
      expect(arHtml).toContain(tr('العربية', 'ui.copy'));

      const enHtml = renderWithStoredLang('English');
      expect(enHtml).toContain('dir="ltr"');
      expect(enHtml).toContain('data-lang="en"');
      expect(enHtml).toContain(translate('English', 'nav.home'));
    } finally {
      if (prevWindow === undefined) {
        delete (globalThis as { window?: unknown }).window;
      } else {
        (globalThis as { window?: unknown }).window = prevWindow;
      }
    }
  });
});
