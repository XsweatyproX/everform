/**
 * Timezone-safe calendar date helpers (YYYY-MM-DD local dates).
 * Avoids JS Date UTC drift and handles DST transitions cleanly by operating on calendar noon.
 */

import type { WeekdayNumber } from './types';

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isValidDateKey(value: string): boolean {
  if (!DATE_RE.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(y, m - 1, d, 12, 0, 0, 0);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

export function getLocalDateKey(date: Date = new Date(), timeZone?: string): string {
  if (timeZone) {
    try {
      const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).formatToParts(date);
      const y = parts.find((p) => p.type === 'year')?.value;
      const m = parts.find((p) => p.type === 'month')?.value;
      const d = parts.find((p) => p.type === 'day')?.value;
      if (y && m && d) return `${y}-${m}-${d}`;
    } catch {
      // Fallback to device local time zone if invalid IANA zone provided
    }
  }
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  // Anchor at local noon so DST spring-forward/fall-back never shifts the calendar day
  return new Date(y, m - 1, d, 12, 0, 0, 0);
}

export function addDays(dateKey: string, delta: number): string {
  const dt = parseDateKey(dateKey);
  dt.setDate(dt.getDate() + delta);
  return getLocalDateKey(dt);
}

export function diffDays(a: string, b: string): number {
  const dtA = parseDateKey(a);
  const dtB = parseDateKey(b);
  const utcA = Date.UTC(dtA.getFullYear(), dtA.getMonth(), dtA.getDate());
  const utcB = Date.UTC(dtB.getFullYear(), dtB.getMonth(), dtB.getDate());
  return Math.round((utcA - utcB) / 86_400_000);
}

export function getWeekday(dateKey: string): WeekdayNumber {
  return parseDateKey(dateKey).getDay() as WeekdayNumber;
}

export function getWeekStart(dateKey: string, weekStartsOn: 0 | 1 = 1): string {
  const dow = getWeekday(dateKey);
  const offset = (dow - weekStartsOn + 7) % 7;
  return addDays(dateKey, -offset);
}

export function getWeekDates(dateKey: string, weekStartsOn: 0 | 1 = 1): string[] {
  const start = getWeekStart(dateKey, weekStartsOn);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

import {
  getLangHtmlCode,
  getLocalizedWeekdayLetter,
  type AppLanguage,
} from './i18n';

export function getWeekdayLetter(dateKey: string, lang: AppLanguage = 'English'): string {
  return getLocalizedWeekdayLetter(lang, getWeekday(dateKey));
}

export function getWeekdayName(dateKey: string, lang: AppLanguage = 'English'): string {
  return new Intl.DateTimeFormat(getLangHtmlCode(lang), { weekday: 'long' })
    .format(parseDateKey(dateKey))
    .toLowerCase();
}

export function getMonthDayLabel(dateKey: string, lang: AppLanguage = 'English'): string {
  const dt = parseDateKey(dateKey);
  return new Intl.DateTimeFormat(getLangHtmlCode(lang), { month: 'long', day: 'numeric' })
    .format(dt)
    .toLowerCase();
}

export function getShortDateLabel(dateKey: string, lang: AppLanguage = 'English'): string {
  const dt = parseDateKey(dateKey);
  return new Intl.DateTimeFormat(getLangHtmlCode(lang), { month: 'short', day: 'numeric' }).format(dt);
}

export function getDateRange(startDateKey: string, endDateKey: string): string[] {
  const days = diffDays(endDateKey, startDateKey);
  if (days < 0) return [];
  const result: string[] = [];
  for (let i = 0; i <= days; i++) {
    result.push(addDays(startDateKey, i));
  }
  return result;
}

export function getDeviceTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

export function formatEntryId(habitId: string, dateKey: string): string {
  return `${habitId}_${dateKey}`;
}

export function isFutureDate(dateKey: string, todayKey: string): boolean {
  return dateKey > todayKey;
}
