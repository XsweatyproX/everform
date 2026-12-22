import { isAnalyticsConsented } from '../core';
import { readCookieConsent } from './consent';
import { auth } from './firebase';

export type AnalyticsEventName =
  | 'onboarding_started'
  | 'onboarding_step_completed'
  | 'onboarding_abandoned'
  | 'onboarding_completed'
  | 'onboarding_error'
  | 'habit_created'
  | 'habit_completed'
  | 'habit_archived'
  | 'journal_opened'
  | 'journal_entry_created'
  | 'journal_draft_saved'
  | 'health_dashboard_opened'
  | 'wellness_feature_opened'
  | 'reminder_settings_updated'
  | 'dashboard_opened'
  | 'routine_created'
  | 'routine_started'
  | 'routine_completed'
  | 'workout_started'
  | 'workout_completed'
  | 'personal_record_unlocked'
  | 'focus_session_started'
  | 'focus_session_completed'
  | 'feature_discovered'
  | 'search_used'
  | 'api_error'
  | 'sync_failure'
  | 'page_load_performance';

const FORBIDDEN_PROP_KEYS = new Set([
  'email',
  'displayname',
  'name',
  'medication',
  'dosage',
  'instructions',
  'note',
  'notes',
  'content',
  'journal',
  'passphrase',
  'token',
  'password',
]);

let runtimeOptOut = false;

export function setAnalyticsProfileOptOut(optOut: boolean): void {
  runtimeOptOut = Boolean(optOut);
}

export function sanitizeAnalyticsProps(
  props?: Record<string, string | number | boolean | null | undefined>
): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = {};
  if (!props) return out;
  for (const [k, v] of Object.entries(props)) {
    if (FORBIDDEN_PROP_KEYS.has(k.toLowerCase())) continue;
    if (typeof v === 'string') {
      out[k.slice(0, 32)] = v.slice(0, 64);
    } else if (typeof v === 'number' && Number.isFinite(v)) {
      out[k.slice(0, 32)] = Math.round(v * 100) / 100;
    } else if (typeof v === 'boolean') {
      out[k.slice(0, 32)] = v;
    }
  }
  return out;
}

export function getPseudoSessionId(): string {
  if (typeof window === 'undefined') return 'ssr';
  try {
    const key = 'habimora_analytics_sid';
    let sid = window.sessionStorage.getItem(key);
    if (!sid) {
      sid = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
      window.sessionStorage.setItem(key, sid);
    }
    return sid;
  } catch {
    return 'ephem';
  }
}

export async function trackEvent(
  eventName: AnalyticsEventName,
  props?: Record<string, string | number | boolean | null | undefined>
): Promise<void> {
  const consent = readCookieConsent();
  if (!isAnalyticsConsented(consent, runtimeOptOut)) {
    return;
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return;
  }

  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (auth.currentUser) {
      const token = await auth.currentUser.getIdToken().catch(() => null);
      if (token) headers.Authorization = `Bearer ${token}`;
    }

    await fetch('/api/analytics/event', {
      method: 'POST',
      headers,
      keepalive: true,
      body: JSON.stringify({
        event: eventName,
        sessionId: getPseudoSessionId(),
        props: sanitizeAnalyticsProps(props),
        ts: new Date().toISOString(),
      }),
    });
  } catch {
    // Analytics must never interrupt user workflows
  }
}

export interface AdminAnalyticsSummary {
  retentionWindowDays: number;
  dau: number;
  wau: number;
  mau: number;
  onboarding: {
    started: number;
    completed: number;
    abandoned: number;
    completionRate: number;
  };
  topFeatures: Array<{ event: string; count: number }>;
  leastUsedFeatures: Array<{ event: string; count: number }>;
  commonErrors: Array<{ code: string; count: number }>;
  avgLoadMs: number | null;
  totalEvents: number;
  storageMode: 'firestore_admin' | 'memory_beta';
}

export async function fetchAdminAnalyticsSummary(): Promise<AdminAnalyticsSummary | null> {
  if (!auth.currentUser) return null;
  const token = await auth.currentUser.getIdToken().catch(() => null);
  if (!token) return null;
  const res = await fetch('/api/analytics/summary', {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) return null;
  return (await res.json()) as AdminAnalyticsSummary;
}
