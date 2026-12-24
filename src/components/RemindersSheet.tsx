import React, { useState } from 'react';
import { Bell, Info, LayoutGrid, X } from 'lucide-react';
import { DEFAULT_NOTIFICATION_CATEGORIES, type NotificationCategoryPrefs } from '../core';
import { useApp } from '../context/AppContext';
import { useFeatures } from '../context/FeaturesContext';
import { useI18n } from '../context/I18nContext';
import { useWellness } from '../context/WellnessContext';
import { dispatchLocalNotification } from '../services/healthReminders';
import { WidgetShowcaseSheet } from './WidgetShowcaseSheet';

interface RemindersSheetProps {
  open: boolean;
  onClose: () => void;
}

const CATEGORY_LABELS: Array<{ id: keyof NotificationCategoryPrefs; label: string; hint: string }> = [
  { id: 'habits', label: 'Habits', hint: 'Individual habit reminder times' },
  { id: 'workouts', label: 'Workouts & training', hint: 'Planned workout & active day cues' },
  { id: 'water', label: 'Water reminders', hint: 'Optional gentle hydration check-ins' },
  { id: 'exercise', label: 'Exercise & movement', hint: 'Midday posture or walk break' },
  { id: 'sleep', label: 'Sleep & bedtime', hint: 'Evening wind-down cue' },
  { id: 'hygiene', label: 'Personal hygiene', hint: 'Morning & evening care reminders' },
  { id: 'medication', label: 'Medication & supplements', hint: 'Scheduled Health Tracker reminders' },
  { id: 'routines', label: 'Daily routines', hint: 'Evening review prompt' },
];

export const RemindersSheet: React.FC<RemindersSheetProps> = ({ open, onClose }) => {
  const { showToast } = useApp();
  const { t } = useI18n();
  const { reminderSettings, updateReminderSettings } = useFeatures();
  const { notificationHistory } = useWellness();
  const [widgetsOpen, setWidgetsOpen] = useState(false);
  const [permission, setPermission] = useState<string>(() =>
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );

  if (!open) return null;

  const categories = { ...DEFAULT_NOTIFICATION_CATEGORIES, ...(reminderSettings.categories ?? {}) };

  const toggleCategory = (id: keyof NotificationCategoryPrefs) => {
    updateReminderSettings({
      categories: { ...categories, [id]: !categories[id] },
    });
  };

  const requestPermission = async () => {
    if (typeof Notification === 'undefined') {
      setPermission('unsupported');
      showToast('Browser notifications are not supported on this device.');
      return;
    }
    const res = await Notification.requestPermission();
    setPermission(res);
    if (res === 'granted') {
      updateReminderSettings({ browserEnabled: true });
      showToast('Notifications enabled.');
    } else {
      updateReminderSettings({ browserEnabled: false });
      showToast('Notification permission was not granted.');
    }
  };

  const sendTestNotification = async () => {
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') {
      showToast('Enable notifications first to send a test alert.');
      return;
    }
    const ok = await dispatchLocalNotification(
      'Habimora check-in',
      'Take a calm moment to review today’s habits and wellness routines.',
      'habimora_test_reminder'
    );
    showToast(ok ? 'Test reminder sent.' : 'Could not display notification on this device.');
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full max-w-md max-h-[92vh] overflow-y-auto rounded-t-[28px] sm:rounded-[28px] border border-[var(--ef-border)] bg-[var(--ef-canvas)] p-5 pb-safe space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-editorial text-[24px] font-semibold">{t('reminders.title')}</h2>
            <p className="text-[12px] text-[var(--ef-ink-secondary)]">One unified schedule · respects quiet hours</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close reminders"
            className="tap-press w-9 h-9 rounded-full border border-[var(--ef-border)] flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)] p-3.5 flex gap-2.5 text-[12px] text-[var(--ef-ink-secondary)]">
          <Info className="w-4 h-4 text-[var(--ef-coral)] shrink-0 mt-0.5" />
          <p>
            Web reminders use Service Worker notifications while Habimora is open or active. For closed-app OS alarms, export <strong>.ics calendar alerts</strong> on any medication schedule or use native iOS/Android notifications.
          </p>
        </div>

        {/* Permission */}
        <div className="rounded-[20px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-[var(--ef-coral)]" />
              <span className="text-[14px] font-medium">Browser notifications</span>
            </div>
            <span className="text-[11px] uppercase tracking-wider text-[var(--ef-ink-muted)]">{permission}</span>
          </div>
          <div className="flex gap-2">
            {permission !== 'granted' ? (
              <button
                type="button"
                onClick={() => void requestPermission()}
                className="tap-press flex-1 min-h-[42px] rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-[13px] font-semibold"
              >
                Enable
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void sendTestNotification()}
                className="tap-press flex-1 min-h-[40px] rounded-full border border-[var(--ef-border)] text-[13px]"
              >
                Send test alert
              </button>
            )}
            <button
              type="button"
              onClick={() => setWidgetsOpen(true)}
              className="tap-press min-h-[40px] px-3.5 rounded-full border border-[var(--ef-border)] text-[12px] inline-flex items-center gap-1.5"
            >
              <LayoutGrid className="w-3.5 h-3.5 text-[var(--ef-coral)]" />Widgets
            </button>
          </div>
        </div>

        {/* Category Toggles */}
        <div className="rounded-[20px] border border-[var(--ef-border)] bg-[var(--ef-surface)] divide-y divide-[var(--ef-border)]/60">
          {CATEGORY_LABELS.map((c) => (
            <label key={c.id} className="px-4 py-3 flex items-center justify-between gap-3 cursor-pointer">
              <div className="min-w-0">
                <p className="text-[13px] font-medium">{c.label}</p>
                <p className="text-[11px] text-[var(--ef-ink-secondary)]">{c.hint}</p>
              </div>
              <input
                type="checkbox"
                checked={categories[c.id]}
                onChange={() => toggleCategory(c.id)}
                className="w-5 h-5 accent-[var(--ef-coral)] shrink-0"
              />
            </label>
          ))}
        </div>

        {/* Privacy & Times */}
        <div className="rounded-[20px] border border-[var(--ef-border)] bg-[var(--ef-surface)] divide-y divide-[var(--ef-border)]/60">
          <label className="p-4 flex items-center justify-between gap-3 cursor-pointer">
            <div>
              <p className="text-[13px] font-medium">Hide medication names on lock screen</p>
              <p className="text-[11px] text-[var(--ef-ink-secondary)]">Recommended for privacy</p>
            </div>
            <input
              type="checkbox"
              checked={reminderSettings.privacyHideMedNames !== false}
              onChange={(e) => updateReminderSettings({ privacyHideMedNames: e.target.checked })}
              className="w-5 h-5 accent-[var(--ef-coral)] shrink-0"
            />
          </label>
          <div className="p-4 grid grid-cols-2 gap-2.5">
            <label className="block">
              <span className="text-[11px] text-[var(--ef-ink-muted)] block mb-1">Daily check-in</span>
              <input
                type="time"
                value={reminderSettings.dailyReviewTime}
                onChange={(e) => updateReminderSettings({ dailyReviewTime: e.target.value })}
                className="w-full rounded-xl border border-[var(--ef-border)] bg-[var(--ef-canvas)] px-2.5 py-2 text-[13px] tabular-nums"
              />
            </label>
            <label className="block">
              <span className="text-[11px] text-[var(--ef-ink-muted)] block mb-1">Movement break</span>
              <input
                type="time"
                value={reminderSettings.movementBreakTime ?? '14:30'}
                onChange={(e) => updateReminderSettings({ movementBreakTime: e.target.value })}
                className="w-full rounded-xl border border-[var(--ef-border)] bg-[var(--ef-canvas)] px-2.5 py-2 text-[13px] tabular-nums"
              />
            </label>
            <label className="block">
              <span className="text-[11px] text-[var(--ef-ink-muted)] block mb-1">Bedtime cue</span>
              <input
                type="time"
                value={reminderSettings.bedtimeReminderTime ?? '22:00'}
                onChange={(e) => updateReminderSettings({ bedtimeReminderTime: e.target.value })}
                className="w-full rounded-xl border border-[var(--ef-border)] bg-[var(--ef-canvas)] px-2.5 py-2 text-[13px] tabular-nums"
              />
            </label>
            <label className="block">
              <span className="text-[11px] text-[var(--ef-ink-muted)] block mb-1">Water interval</span>
              <select
                value={reminderSettings.waterIntervalMin ?? 120}
                onChange={(e) => updateReminderSettings({ waterIntervalMin: Number(e.target.value) })}
                className="w-full rounded-xl border border-[var(--ef-border)] bg-[var(--ef-canvas)] px-2.5 py-2 text-[13px]"
              >
                <option value={60}>Every 1h</option>
                <option value={120}>Every 2h</option>
                <option value={180}>Every 3h</option>
              </select>
            </label>
          </div>
          <div className="p-4 space-y-2">
            <p className="text-[13px] font-medium">Quiet hours</p>
            <div className="grid grid-cols-2 gap-2.5">
              <label className="block">
                <span className="text-[11px] text-[var(--ef-ink-muted)] block mb-1">Start</span>
                <input
                  type="time"
                  value={reminderSettings.quietHoursStart}
                  onChange={(e) => updateReminderSettings({ quietHoursStart: e.target.value })}
                  className="w-full rounded-xl border border-[var(--ef-border)] bg-[var(--ef-canvas)] px-2.5 py-2 text-[13px] tabular-nums"
                />
              </label>
              <label className="block">
                <span className="text-[11px] text-[var(--ef-ink-muted)] block mb-1">End</span>
                <input
                  type="time"
                  value={reminderSettings.quietHoursEnd}
                  onChange={(e) => updateReminderSettings({ quietHoursEnd: e.target.value })}
                  className="w-full rounded-xl border border-[var(--ef-border)] bg-[var(--ef-canvas)] px-2.5 py-2 text-[13px] tabular-nums"
                />
              </label>
            </div>
          </div>
        </div>

        {/* Recent notification history */}
        {notificationHistory.length > 0 && (
          <div className="rounded-[20px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-4 space-y-2">
            <h3 className="text-[13px] font-semibold">Recent notifications</h3>
            <div className="divide-y divide-[var(--ef-border)]/50 max-h-36 overflow-y-auto">
              {notificationHistory.slice(0, 6).map((n) => (
                <div key={n.id} className="py-1.5 text-[12px]">
                  <div className="flex justify-between gap-2">
                    <span className="font-medium truncate">{n.title}</span>
                    <span className="text-[10px] text-[var(--ef-ink-muted)] shrink-0">{n.category}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <WidgetShowcaseSheet open={widgetsOpen} onClose={() => setWidgetsOpen(false)} />
    </div>
  );
};
