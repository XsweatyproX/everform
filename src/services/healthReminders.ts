/**
 * Smart Health Reminder Scheduler (web / PWA adapter).
 *
 * Uses Service Worker `registration.showNotification` whenever available so
 * alerts integrate cleanly with the OS notification tray and deduplicate via
 * deterministic `tag` + persisted `localStorage` keys across reloads/tabs.
 *
 * Timezone & DST safe:
 *   Evaluates current date (`YYYY-MM-DD`) and local clock (`HH:MM`) inside the
 *   user's IANA timezone via `Intl.DateTimeFormat`, never raw UTC offsets.
 *
 * Important platform note:
 *   Web PWAs cannot guarantee alarms when the app/browser is force-closed
 *   without a server-side Web Push (VAPID) scheduler or native iOS/Android
 *   OS alarms (`expo-notifications`). Habimora provides `.ics` calendar export
 *   for immediate closed-app OS reminders on every device.
 */

import {
  buildReminderDedupeKey,
  getCurrentStoredLanguage,
  getLocalDateKey,
  getLocalTimeHHMM,
  getScheduledSlotsForDate,
  isWithinQuietHours,
  timeToMinutes,
  tr,
  translate,
  type HealthItem,
  type MedicationLog,
  type ReminderSettings,
} from '../core';
import { readJson, writeJson } from './webStorage';

const FIRED_STORAGE_PREFIX = 'habimora_fired_health_rem_';
const MAX_STORED_KEYS = 200;

export async function dispatchLocalNotification(title: string, body: string, tag: string): Promise<boolean> {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') {
    return false;
  }
  const options: NotificationOptions = {
    body,
    tag,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    silent: false,
  };
  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, options);
        return true;
      }
    }
    new Notification(title, options);
    return true;
  } catch {
    return false;
  }
}

export async function checkAndFireDueHealthReminders(params: {
  userId: string;
  items: HealthItem[];
  logs: MedicationLog[];
  timeZone?: string;
  reminderSettings: ReminderSettings;
}): Promise<number> {
  const { userId, items, logs, timeZone, reminderSettings } = params;
  if (!reminderSettings.browserEnabled) return 0;
  if (reminderSettings.categories?.medication === false) return 0;
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return 0;

  const now = new Date();
  const dateKey = getLocalDateKey(now, timeZone);
  const currentHHMM = getLocalTimeHHMM(now, timeZone);

  if (isWithinQuietHours(currentHHMM, reminderSettings.quietHoursStart, reminderSettings.quietHoursEnd)) {
    return 0;
  }

  const nowMin = timeToMinutes(currentHHMM);
  const storageKey = `${FIRED_STORAGE_PREFIX}${userId}`;
  const firedList = readJson<string[]>(storageKey, []);
  const firedSet = new Set(firedList);

  const slots = getScheduledSlotsForDate(items, logs, dateKey, dateKey, currentHHMM);
  let firedCount = 0;
  const newlyFired: string[] = [];

  for (const slot of slots) {
    if (!slot.item.remindersEnabled) continue;
    if (slot.scheduledTime === 'as_needed') continue;
    if (slot.log) continue; // Already taken, skipped, or missed

    const slotMin = timeToMinutes(slot.scheduledTime);
    if (slotMin < 0 || nowMin < 0) continue;

    // Fire strictly within the 15-minute window starting at the scheduled minute
    if (nowMin >= slotMin && nowMin <= slotMin + 15) {
      const key = buildReminderDedupeKey(slot.item.id, dateKey, slot.scheduledTime);
      if (firedSet.has(key)) continue;

      const lang = getCurrentStoredLanguage();
      const hideMedName = reminderSettings.privacyHideMedNames !== false;
      const label =
        slot.item.kind === 'medication' ? tr(lang, 'hrem.medLabel') : tr(lang, 'hrem.suppLabel');
      const title = hideMedName ? `Habimora · ${label}` : `Habimora · ${slot.item.name}`;
      const body = hideMedName
        ? tr(lang, 'hrem.bodyHidden', { time: slot.scheduledTime })
        : tr(lang, 'hrem.bodyShown', { label, time: slot.scheduledTime });
      const sent = await dispatchLocalNotification(title, body, key);
      if (sent) {
        firedSet.add(key);
        newlyFired.push(key);
        firedCount += 1;
        appendNotificationHistory(userId, {
          category: translate(lang, 'health.title'),
          title: `Habimora · ${label}`,
          body: tr(lang, 'hrem.historyBody', { time: slot.scheduledTime }),
        });
      }
    }
  }

  if (newlyFired.length > 0) {
    const trimmed = [...firedList, ...newlyFired].slice(-MAX_STORED_KEYS);
    writeJson(storageKey, trimmed);
  }

  return firedCount;
}

export function clearFiredReminderHistory(userId: string): void {
  writeJson(`${FIRED_STORAGE_PREFIX}${userId}`, []);
}

export interface NotificationHistoryItem {
  id: string;
  category: string;
  title: string;
  body: string;
  sentAt: string;
}

const HISTORY_PREFIX = 'habimora_notif_history_';

export function appendNotificationHistory(
  userId: string,
  item: Omit<NotificationHistoryItem, 'id' | 'sentAt'>
): void {
  const k = `${HISTORY_PREFIX}${userId}`;
  const list = readJson<NotificationHistoryItem[]>(k, []);
  const next: NotificationHistoryItem[] = [
    { id: `ntf_${Date.now()}`, ...item, sentAt: new Date().toISOString() },
    ...list,
  ].slice(0, 30);
  writeJson(k, next);
}

export function getNotificationHistory(userId: string): NotificationHistoryItem[] {
  return readJson<NotificationHistoryItem[]>(`${HISTORY_PREFIX}${userId}`, []);
}

