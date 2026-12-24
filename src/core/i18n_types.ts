/**
 * Shared language types, metadata, device detection, and Intl locale formatters.
 * Supports: English, Español, Français, Deutsch, Hausa, العربية (RTL).
 */

export type AppLanguage = 'English' | 'Español' | 'Français' | 'Deutsch' | 'Hausa' | 'العربية';

export const SUPPORTED_LANGUAGES: readonly AppLanguage[] = [
  'English',
  'Español',
  'Français',
  'Deutsch',
  'Hausa',
  'العربية',
] as const;

export const LANG_STORAGE_KEY = 'hbm_lang';

const LANG_CODE_MAP: Record<AppLanguage, string> = {
  English: 'en',
  Español: 'es',
  Français: 'fr',
  Deutsch: 'de',
  Hausa: 'ha',
  العربية: 'ar',
};

export function getUserLangStorageKey(uid: string): string {
  const safe = uid.trim().replace(/[^A-Za-z0-9_.:-]/g, '_');
  return `habimora_${safe}_lang`;
}

export function isSupportedLanguage(raw: unknown): raw is AppLanguage {
  return typeof raw === 'string' && (SUPPORTED_LANGUAGES as readonly string[]).includes(raw);
}

export function normalizeAppLanguage(raw: unknown): AppLanguage {
  if (isSupportedLanguage(raw)) {
    return raw;
  }
  return 'English';
}

export function detectDeviceLanguage(locales?: readonly string[]): AppLanguage {
  const list =
    locales ??
    (typeof navigator !== 'undefined'
      ? navigator.languages && navigator.languages.length > 0
        ? navigator.languages
        : navigator.language
          ? [navigator.language]
          : []
      : []);

  for (const raw of list) {
    if (typeof raw !== 'string') continue;
    const base = raw.trim().toLowerCase().split(/[-_]/)[0];
    if (base === 'es') return 'Español';
    if (base === 'fr') return 'Français';
    if (base === 'de') return 'Deutsch';
    if (base === 'ha') return 'Hausa';
    if (base === 'ar') return 'العربية';
    if (base === 'en') return 'English';
  }
  return 'English';
}

export function isRtlLanguage(lang: AppLanguage): boolean {
  return lang === 'العربية';
}

export function getLangHtmlCode(lang: AppLanguage): string {
  return LANG_CODE_MAP[lang] ?? 'en';
}

export function formatLocaleDate(
  lang: AppLanguage,
  value: Date | string | number,
  options: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', year: 'numeric' }
): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  try {
    return new Intl.DateTimeFormat(getLangHtmlCode(lang), options).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export function formatLocaleTime(
  lang: AppLanguage,
  value: Date | string | number,
  options: Intl.DateTimeFormatOptions = { hour: 'numeric', minute: '2-digit' }
): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  try {
    return new Intl.DateTimeFormat(getLangHtmlCode(lang), options).format(date);
  } catch {
    return date.toTimeString().slice(0, 5);
  }
}

export function formatLocaleNumber(
  lang: AppLanguage,
  value: number,
  options?: Intl.NumberFormatOptions
): string {
  if (!Number.isFinite(value)) return '0';
  try {
    return new Intl.NumberFormat(getLangHtmlCode(lang), options).format(value);
  } catch {
    return String(value);
  }
}

export function getCurrentStoredLanguage(): AppLanguage {
  if (typeof window === 'undefined') return 'English';
  try {
    const raw = window.localStorage.getItem(LANG_STORAGE_KEY);
    if (isSupportedLanguage(raw)) return raw;
    return detectDeviceLanguage();
  } catch {
    return detectDeviceLanguage();
  }
}
