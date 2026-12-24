/**
 * Habimora portable Health & Wellness domain engine.
 * Zero React, DOM, or browser dependencies — safe to reuse verbatim in React Native / Expo.
 *
 * Includes:
 * - Medication & supplement types (kept distinct via `kind`)
 * - Deterministic dose log IDs preventing duplicate records
 * - Timezone-safe & DST-safe daily dose slot scheduling
 * - Duplicate item detection & validation synced with firestore.rules
 * - Quiet hours & notification deduplication helpers
 * - Strict adherence analytics (zero fabricated numbers)
 * - Portable `.ics` calendar export for OS-level background reminders
 * - Sanitized, non-clinical AI wellness context builder
 */

import { addDays, diffDays, getWeekday } from './dates';
import { getCurrentStoredLanguage, getLangHtmlCode, getLocalizedWeekdayShort, translate, type AppLanguage } from './i18n';
import { TIME_PATTERN } from './validation';
import type { Habit, HabitCategoryId, HabitIconName, WeekdayNumber } from './types';

export type HealthItemKind = 'medication' | 'supplement';
export type HealthScheduleType = 'daily' | 'specific_days' | 'interval' | 'as_needed';
export type HealthItemStatus = 'active' | 'completed' | 'discontinued';
export type DoseLogStatus = 'taken' | 'skipped' | 'missed';

export type HealthAuditAction =
  | 'med_created'
  | 'med_updated'
  | 'med_discontinued'
  | 'med_deleted'
  | 'supp_created'
  | 'supp_updated'
  | 'supp_deleted'
  | 'dose_taken'
  | 'dose_skipped'
  | 'dose_missed'
  | 'dose_cleared'
  | 'health_exported'
  | 'health_vault_enabled'
  | 'health_vault_disabled'
  | 'habit_linked'
  | 'health_wiped';

export const HEALTH_LIMITS = {
  NAME_MAX: 80,
  DOSAGE_PLAIN_MAX: 120,
  INSTRUCTIONS_PLAIN_MAX: 400,
  NOTES_PLAIN_MAX: 500,
  LOG_NOTE_PLAIN_MAX: 300,
  MAX_REMINDER_TIMES: 8,
  MAX_INTERVAL_DAYS: 365,
  AUDIT_SUMMARY_MAX: 160,
} as const;

export interface HealthItem {
  id: string;
  userId: string;
  kind: HealthItemKind;
  name: string;
  /** Plaintext or `enc:v1:...` AES-256-GCM ciphertext envelope */
  dosage: string;
  /** Plaintext or `enc:v1:...` AES-256-GCM ciphertext envelope */
  instructions: string;
  /** Plaintext or `enc:v1:...` AES-256-GCM ciphertext envelope */
  notes: string;
  isEncrypted: boolean;
  scheduleType: HealthScheduleType;
  daysOfWeek: WeekdayNumber[];
  intervalDays: number | null;
  reminderTimes: string[]; // HH:MM (24h local), max 8
  remindersEnabled: boolean;
  startDate: string; // YYYY-MM-DD
  endDate: string | null; // YYYY-MM-DD or null
  status: HealthItemStatus;
  linkedHabitId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MedicationLog {
  /** Deterministic ID: `${itemId}_${entryDate}_${slotKey}` */
  id: string;
  userId: string;
  itemId: string;
  kind: HealthItemKind;
  entryDate: string; // YYYY-MM-DD
  scheduledTime: string; // HH:MM or 'as_needed'
  status: DoseLogStatus;
  takenAt: string | null;
  note: string;
  isEncrypted?: boolean;
  updatedAt: string;
}

export interface HealthAuditLog {
  id: string;
  userId: string;
  action: HealthAuditAction;
  targetId: string | null;
  summary: string; // non-sensitive description (no dosage/clinical notes)
  createdAt: string;
}

export interface HealthVaultMeta {
  userId: string;
  enabled: boolean;
  saltB64?: string | null;
  verifier?: string | null;
  iterations?: number | null;
  updatedAt: string;
}

export interface ScheduledDoseSlot {
  logId: string;
  item: HealthItem;
  entryDate: string;
  scheduledTime: string; // HH:MM or 'as_needed'
  log: MedicationLog | null;
  state: 'taken' | 'skipped' | 'missed' | 'due' | 'upcoming' | 'as_needed';
}

export interface HealthAdherenceSummary {
  scheduledDoses: number;
  takenCount: number;
  skippedCount: number;
  missedCount: number;
  adherenceRate: number | null; // null when 0 scheduled doses
  activeMedications: number;
  activeSupplements: number;
}

export interface WellnessHabitPreset {
  id: string;
  name: string;
  description: string;
  categoryId: HabitCategoryId;
  icon: HabitIconName;
  targetValue: number;
  targetUnit: string;
  habitType: 'check' | 'quantity' | 'duration';
  reminderTime: string | null;
}

export const WELLNESS_HABIT_PRESETS: WellnessHabitPreset[] = [
  {
    id: 'wellness_water',
    name: 'drink water',
    description: 'Stay steadily hydrated throughout the day.',
    categoryId: 'hydration',
    icon: 'droplets',
    targetValue: 8,
    targetUnit: 'glasses',
    habitType: 'quantity',
    reminderTime: '10:00',
  },
  {
    id: 'wellness_sleep',
    name: 'sleep wind-down',
    description: 'Keep a calm pre-sleep routine at a steady time.',
    categoryId: 'sleep',
    icon: 'moon',
    targetValue: 1,
    targetUnit: 'routine',
    habitType: 'check',
    reminderTime: '22:00',
  },
  {
    id: 'wellness_morning',
    name: 'morning wellness',
    description: 'Daylight, hydration, and a quiet check-in after waking.',
    categoryId: 'mindfulness',
    icon: 'sun',
    targetValue: 1,
    targetUnit: 'routine',
    habitType: 'check',
    reminderTime: '07:30',
  },
  {
    id: 'wellness_walk',
    name: 'daily movement',
    description: 'A gentle walk or stretch to reset energy.',
    categoryId: 'activity',
    icon: 'footprints',
    targetValue: 20,
    targetUnit: 'min',
    habitType: 'duration',
    reminderTime: null,
  },
];

export function formatSlotKey(scheduledTime: string): string {
  return scheduledTime.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function formatMedicationLogId(itemId: string, entryDate: string, scheduledTime: string): string {
  return `${itemId}_${entryDate}_${formatSlotKey(scheduledTime)}`;
}

export function buildReminderDedupeKey(itemId: string, entryDate: string, scheduledTime: string): string {
  return `medrem_${itemId}_${entryDate}_${formatSlotKey(scheduledTime)}`;
}

export function getLocalTimeHHMM(date: Date = new Date(), timeZone?: string): string {
  if (timeZone) {
    try {
      const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone,
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      }).formatToParts(date);
      const h = parts.find((p) => p.type === 'hour')?.value;
      const m = parts.find((p) => p.type === 'minute')?.value;
      if (h && m) return `${h}:${m}`;
    } catch {
      // Fallback to device local time
    }
  }
  const h = String(date.getHours()).padStart(2, '0');
  const m = String(date.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

export function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return -1;
  return h * 60 + m;
}

export function isWithinQuietHours(timeHHMM: string, quietStart: string, quietEnd: string): boolean {
  const t = timeToMinutes(timeHHMM);
  const s = timeToMinutes(quietStart);
  const e = timeToMinutes(quietEnd);
  if (t < 0 || s < 0 || e < 0 || s === e) return false;
  if (s < e) {
    return t >= s && t < e;
  }
  // Overnight quiet hours (e.g. 22:30 -> 07:00)
  return t >= s || t < e;
}

export function isHealthItemScheduledOnDate(item: HealthItem, dateKey: string): boolean {
  if (item.status !== 'active') return false;
  if (dateKey < item.startDate) return false;
  if (item.endDate && dateKey > item.endDate) return false;

  switch (item.scheduleType) {
    case 'daily':
    case 'as_needed':
      return true;
    case 'specific_days': {
      const dow = getWeekday(dateKey);
      return item.daysOfWeek.includes(dow);
    }
    case 'interval': {
      const step = Math.max(1, item.intervalDays ?? 1);
      const delta = diffDays(dateKey, item.startDate);
      return delta >= 0 && delta % step === 0;
    }
  }
}

export function getScheduledSlotsForDate(
  items: HealthItem[],
  logs: MedicationLog[],
  dateKey: string,
  todayKey: string,
  currentHHMM: string
): ScheduledDoseSlot[] {
  const logsById = new Map<string, MedicationLog>();
  for (const log of logs) logsById.set(log.id, log);

  const slots: ScheduledDoseSlot[] = [];
  const nowMin = timeToMinutes(currentHHMM);

  for (const item of items) {
    if (!isHealthItemScheduledOnDate(item, dateKey)) continue;

    if (item.scheduleType === 'as_needed') {
      const logId = formatMedicationLogId(item.id, dateKey, 'as_needed');
      const log = logsById.get(logId) ?? null;
      slots.push({
        logId,
        item,
        entryDate: dateKey,
        scheduledTime: 'as_needed',
        log,
        state: log?.status ?? 'as_needed',
      });
      continue;
    }

    const times = item.reminderTimes.length > 0 ? [...item.reminderTimes].sort() : ['09:00'];
    for (const time of times) {
      const logId = formatMedicationLogId(item.id, dateKey, time);
      const log = logsById.get(logId) ?? null;

      let state: ScheduledDoseSlot['state'];
      if (log) {
        state = log.status;
      } else if (dateKey < todayKey) {
        state = 'missed';
      } else if (dateKey > todayKey) {
        state = 'upcoming';
      } else {
        const slotMin = timeToMinutes(time);
        if (slotMin >= 0 && nowMin >= 0 && nowMin > slotMin + 60) {
          state = 'missed';
        } else if (slotMin >= 0 && nowMin >= 0 && nowMin >= slotMin - 15) {
          state = 'due';
        } else {
          state = 'upcoming';
        }
      }

      slots.push({
        logId,
        item,
        entryDate: dateKey,
        scheduledTime: time,
        log,
        state,
      });
    }
  }

  return slots.sort((a, b) => {
    if (a.scheduledTime === 'as_needed' && b.scheduledTime !== 'as_needed') return 1;
    if (b.scheduledTime === 'as_needed' && a.scheduledTime !== 'as_needed') return -1;
    const tCmp = a.scheduledTime.localeCompare(b.scheduledTime);
    if (tCmp !== 0) return tCmp;
    return a.item.name.localeCompare(b.item.name);
  });
}

export function calculateHealthAdherence(
  items: HealthItem[],
  logs: MedicationLog[],
  todayKey: string,
  days = 7,
  currentHHMM = '23:59'
): HealthAdherenceSummary {
  let scheduledDoses = 0;
  let takenCount = 0;
  let skippedCount = 0;
  let missedCount = 0;

  for (let i = 0; i < days; i++) {
    const dateKey = addDays(todayKey, -i);
    const slots = getScheduledSlotsForDate(items, logs, dateKey, todayKey, currentHHMM);
    for (const s of slots) {
      if (s.scheduledTime === 'as_needed') {
        if (s.log?.status === 'taken') takenCount += 1;
        continue;
      }
      if (s.state === 'upcoming' || s.state === 'due') continue;
      scheduledDoses += 1;
      if (s.state === 'taken') takenCount += 1;
      else if (s.state === 'skipped') skippedCount += 1;
      else if (s.state === 'missed') missedCount += 1;
    }
  }

  return {
    scheduledDoses,
    takenCount,
    skippedCount,
    missedCount,
    adherenceRate: scheduledDoses > 0 ? Math.round((takenCount / scheduledDoses) * 100) : null,
    activeMedications: items.filter((i) => i.kind === 'medication' && i.status === 'active').length,
    activeSupplements: items.filter((i) => i.kind === 'supplement' && i.status === 'active').length,
  };
}

export function normalizeHealthName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function detectDuplicateHealthItem(
  existing: HealthItem[],
  candidate: { kind: HealthItemKind; name: string },
  excludeId?: string
): HealthItem | null {
  const norm = normalizeHealthName(candidate.name);
  if (!norm) return null;
  return (
    existing.find(
      (i) =>
        i.id !== excludeId &&
        i.kind === candidate.kind &&
        i.status === 'active' &&
        normalizeHealthName(i.name) === norm
    ) ?? null
  );
}

export function validateHealthItemInput(data: {
  name: string;
  dosage: string;
  instructions: string;
  notes: string;
  scheduleType: HealthScheduleType;
  daysOfWeek: WeekdayNumber[];
  intervalDays: number | null;
  reminderTimes: string[];
  startDate: string;
  endDate: string | null;
}, lang: AppLanguage = getCurrentStoredLanguage()): string | null {
  if (!data.name.trim()) return translate(lang, 'errx.enterHealthName');
  if (data.name.trim().length > HEALTH_LIMITS.NAME_MAX) return translate(lang, 'errx.healthNameTooLong');
  if (data.dosage.trim().length > HEALTH_LIMITS.DOSAGE_PLAIN_MAX) {
    return translate(lang, 'errx.descTooLong', { max: HEALTH_LIMITS.DOSAGE_PLAIN_MAX });
  }
  if (data.instructions.trim().length > HEALTH_LIMITS.INSTRUCTIONS_PLAIN_MAX) {
    return translate(lang, 'errx.descTooLong', { max: HEALTH_LIMITS.INSTRUCTIONS_PLAIN_MAX });
  }
  if (data.notes.trim().length > HEALTH_LIMITS.NOTES_PLAIN_MAX) {
    return translate(lang, 'errx.descTooLong', { max: HEALTH_LIMITS.NOTES_PLAIN_MAX });
  }
  if (data.scheduleType === 'specific_days' && data.daysOfWeek.length === 0) {
    return translate(lang, 'habitsx.noDaysSelected');
  }
  if (data.scheduleType === 'interval') {
    if (!data.intervalDays || data.intervalDays < 1 || data.intervalDays > HEALTH_LIMITS.MAX_INTERVAL_DAYS) {
      return translate(lang, 'errx.targetRange', { min: 1, max: HEALTH_LIMITS.MAX_INTERVAL_DAYS });
    }
  }
  if (data.reminderTimes.length > HEALTH_LIMITS.MAX_REMINDER_TIMES) {
    return translate(lang, 'errx.targetRange', { min: 1, max: HEALTH_LIMITS.MAX_REMINDER_TIMES });
  }
  for (const t of data.reminderTimes) {
    if (!TIME_PATTERN.test(t)) return translate(lang, 'errx.invalidTime');
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data.startDate)) return translate(lang, 'errx.invalidTime');
  if (data.endDate && (!/^\d{4}-\d{2}-\d{2}$/.test(data.endDate) || data.endDate < data.startDate)) {
    return translate(lang, 'errx.invalidTime');
  }
  return null;
}

export function formatHealthScheduleSummary(item: HealthItem, lang: AppLanguage = 'English'): string {
  const times = item.reminderTimes.length > 0 ? item.reminderTimes.join(', ') : '';
  let freq = translate(lang, 'habitsx.dailyLabel');
  if (item.scheduleType === 'as_needed') return translate(lang, 'healthx.asNeeded');
  if (item.scheduleType === 'interval') {
    const raw = item.intervalDays === 1
      ? translate(lang, 'habitsx.dailyLabel')
      : translate(lang, 'habitsx.everyNDaysShort', { count: item.intervalDays ?? 2 });
    freq = raw ? raw.charAt(0).toUpperCase() + raw.slice(1) : raw;
  } else if (item.scheduleType === 'specific_days') {
    freq = item.daysOfWeek.map((d) => getLocalizedWeekdayShort(lang, d)).join(', ');
  }
  return times ? `${freq} · ${times}` : freq;
}

export function formatDueTimeLabel(hhmm: string, lang: AppLanguage = 'English'): string {
  if (hhmm === 'as_needed') return translate(lang, 'healthx.asNeeded');
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return hhmm;
  try {
    const dt = new Date(2026, 0, 1, h, m, 0, 0);
    return new Intl.DateTimeFormat(getLangHtmlCode(lang), { hour: 'numeric', minute: '2-digit' }).format(dt);
  } catch {
    const suffix = h >= 12 ? 'PM' : 'AM';
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
  }
}

export function findMatchingHabitForHealthItem(item: HealthItem, habits: Habit[]): Habit | null {
  if (item.linkedHabitId) {
    const direct = habits.find((h) => h.id === item.linkedHabitId && h.status !== 'archived');
    if (direct) return direct;
  }
  const targetName = normalizeHealthName(item.name);
  return (
    habits.find((h) => h.status !== 'archived' && normalizeHealthName(h.name) === targetName) ?? null
  );
}

/**
 * Generates a portable RFC 5545 `.ics` calendar file for true OS-level background reminders
 * (works even when the browser or PWA tab is completely closed on iOS, Android, and desktop).
 * Omits dosage/instructions/notes by default for lock-screen privacy.
 */
export function buildHealthCalendarIcs(item: HealthItem): string {
  const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
  const compactDate = item.startDate.replace(/-/g, '');
  const nowStamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const times = item.reminderTimes.length > 0 ? item.reminderTimes : ['09:00'];
  const dayCodes = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

  let rrule = 'FREQ=DAILY';
  if (item.scheduleType === 'specific_days' && item.daysOfWeek.length > 0) {
    rrule = `FREQ=WEEKLY;BYDAY=${item.daysOfWeek.map((d) => dayCodes[d]).join(',')}`;
  } else if (item.scheduleType === 'interval' && item.intervalDays && item.intervalDays > 1) {
    rrule = `FREQ=DAILY;INTERVAL=${item.intervalDays}`;
  }
  if (item.endDate) {
    rrule += `;UNTIL=${item.endDate.replace(/-/g, '')}T235959Z`;
  }

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Habimora//Health Schedule//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
  ];

  const label = item.kind === 'medication' ? 'Medication reminder' : 'Supplement reminder';
  for (const time of times) {
    const [hh, mm] = time.split(':');
    const uid = `${item.id}-${hh}${mm}@habimora.app`;
    lines.push(
      'BEGIN:VEVENT',
      `UID:${uid}`,
      `DTSTAMP:${nowStamp}`,
      `DTSTART:${compactDate}T${hh}${mm}00`,
      `DURATION:PT5M`,
      `RRULE:${rrule}`,
      `SUMMARY:${esc(`Habimora: ${label}`)}`,
      `DESCRIPTION:${esc('Open Habimora to view details privately and log your dose.')}`,
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${esc(`Habimora ${label}`)}`,
      'TRIGGER:PT0M',
      'END:VALARM',
      'END:VEVENT'
    );
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

/**
 * Strictly aggregate, non-diagnostic health wellness summary for opt-in AI coaching.
 * Never includes raw medication names, dosages, prescriptions, instructions, or private notes.
 */
export function buildHealthContextForAI(
  items: HealthItem[],
  logs: MedicationLog[],
  todayKey: string,
  currentHHMM = '23:59'
) {
  const s7 = calculateHealthAdherence(items, logs, todayKey, 7, currentHHMM);
  const s30 = calculateHealthAdherence(items, logs, todayKey, 30, currentHHMM);
  const prev7 = calculateHealthAdherence(items, logs, addDays(todayKey, -7), 7, '23:59');

  return {
    activeMedicationsCount: s7.activeMedications,
    activeSupplementsCount: s7.activeSupplements,
    adherenceRate7d: s7.adherenceRate,
    previousAdherenceRate7d: prev7.adherenceRate,
    adherenceRate30d: s30.adherenceRate,
    takenLast7d: s7.takenCount,
    skippedLast7d: s7.skippedCount,
    missedLast7d: s7.missedCount,
    scheduledLast7d: s7.scheduledDoses,
  };
}

/**
 * Portable native notification schedule definitions ready for Expo Notifications / Capacitor.
 */
export function getNativeNotificationSchedules(items: HealthItem[]) {
  return items
    .filter((i) => i.status === 'active' && i.remindersEnabled && i.scheduleType !== 'as_needed')
    .flatMap((item) =>
      item.reminderTimes.map((time) => {
        const [hour, minute] = time.split(':').map(Number);
        return {
          id: `${item.id}_${formatSlotKey(time)}`,
          title: item.kind === 'medication' ? 'Medication reminder' : 'Supplement reminder',
          body: 'Open Habimora to view your schedule privately and log this dose.',
          hour,
          minute,
          scheduleType: item.scheduleType,
          daysOfWeek: item.daysOfWeek,
          intervalDays: item.intervalDays,
          startDate: item.startDate,
          endDate: item.endDate,
        };
      })
    );
}
