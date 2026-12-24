import { isAnalyticsConsented } from '../core';
import { apiUrl, safeParseJson } from './apiBase';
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
  | 'page_load_performance'
  | 'session_heartbeat'
  | 'review_submitted';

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
    } else {
      const localToken = typeof window !== 'undefined' ? window.localStorage.getItem('hbm_session_token') : null;
      if (localToken) {
        headers['x-habimora-session'] = localToken;
        headers.Authorization = `Bearer ${localToken}`;
      }
    }

    await fetch(apiUrl('/api/analytics/event'), {
      method: 'POST',
      headers,
      credentials: 'include',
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

export interface AdminReviewRecord {
  id: string;
  rating: 1 | 2 | 3 | 4 | 5;
  category: 'overall' | 'habits' | 'health' | 'workouts' | 'ai_coach' | 'design';
  comment: string;
  displayLabel: string;
  authProvider: 'google' | 'password' | 'anon';
  createdAt: string;
}

export type ReviewCategory = AdminReviewRecord['category'];

export interface AdminOverviewResponse {
  generatedAt: string;
  adminEmail: string | null;
  aiConfigured: boolean;
  storageMode: 'firestore_admin' | 'memory_and_local_store';
  liveNowCount: number;
  dau: number;
  wau: number;
  mau: number;
  totalEvents: number;
  avgLoadMs: number | null;
  onboarding: {
    started: number;
    completed: number;
    abandoned: number;
    completionRate: number;
  };
  engagement: {
    avgSessionSec: number;
    maxSessionSec: number;
    totalTrackedSessions: number;
    totalMinutesSpent: number;
    timeByFeature: Array<{
      feature: string;
      totalSec: number;
      sharePct: number;
    }>;
  };
  dailySeries: Array<{
    dateKey: string;
    label: string;
    activeUsers: number;
    events: number;
    avgSessionSec: number;
  }>;
  featureBreakdown: Array<{
    event: string;
    count: number;
    sharePct: number;
  }>;
  commonErrors: Array<{ code: string; count: number }>;
  liveSessions: Array<{
    sessionTag: string;
    authProvider: 'google' | 'password' | 'anon';
    lastEvent: string;
    featureTag: string | null;
    lastSeenAt: string;
    activeNow: boolean;
    eventsInSession: number;
    durationSec: number;
  }>;
  accounts: {
    totalPasswordAccounts: number;
    activeSessionCount: number;
    recentAccounts: Array<{
      username: string;
      createdAt: string;
      updatedAt: string;
      habitsCount: number;
      entriesCount: number;
      workoutsCount: number;
    }>;
  };
  reviews: {
    totalCount: number;
    averageRating: number | null;
    distribution: Array<{
      stars: number;
      count: number;
      pct: number;
    }>;
    recent: AdminReviewRecord[];
  };
}

// Kept strictly in JS memory (never written to localStorage or sessionStorage)
let inMemoryAdminToken: string | null = null;

export function hasAdminSessionToken(): boolean {
  return Boolean(inMemoryAdminToken);
}

export function clearAdminSessionToken(): void {
  inMemoryAdminToken = null;
}

async function getAdminAuthHeaders(): Promise<Record<string, string> | null> {
  if (inMemoryAdminToken) {
    return {
      'x-habimora-admin': inMemoryAdminToken,
      Authorization: `Bearer ${inMemoryAdminToken}`,
    };
  }
  if (!auth.currentUser) return null;
  const token = await auth.currentUser.getIdToken().catch(() => null);
  if (!token) return null;
  return { Authorization: `Bearer ${token}` };
}

export interface AdminAuthStatus {
  configured: boolean;
  source: 'env' | 'claimed' | 'unconfigured';
}

export async function fetchAdminAuthStatus(): Promise<AdminAuthStatus> {
  const res = await fetch(apiUrl('/api/admin/auth/status'), { credentials: 'include' });
  const data = await safeParseJson<AdminAuthStatus>(res);
  if (!res.ok || !data) {
    return { configured: true, source: 'env' };
  }
  return data;
}

export async function setupAdminAccount(
  username: string,
  password: string
): Promise<{ ok: true; username: string } | { ok: false; error: string }> {
  const res = await fetch(apiUrl('/api/admin/auth/setup'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ username: username.trim(), password }),
  });
  const data = (await safeParseJson<{
    ok?: boolean;
    token?: string;
    username?: string;
    error?: string;
  }>(res)) || {};
  if (!res.ok || !data.token) {
    return { ok: false, error: data.error || 'Could not configure admin account.' };
  }
  inMemoryAdminToken = data.token;
  return { ok: true, username: data.username || username.trim() };
}

export async function loginAdminAccount(
  username: string,
  password: string
): Promise<{ ok: true; username: string } | { ok: false; error: string; needsSetup?: boolean }> {
  const res = await fetch(apiUrl('/api/admin/auth/login'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ username: username.trim(), password }),
  });
  const data = (await safeParseJson<{
    ok?: boolean;
    token?: string;
    username?: string;
    error?: string;
    needsSetup?: boolean;
  }>(res)) || {};
  if (!res.ok || !data.token) {
    return {
      ok: false,
      error: data.error || 'Invalid admin username or password.',
      needsSetup: Boolean(data.needsSetup),
    };
  }
  inMemoryAdminToken = data.token;
  return { ok: true, username: data.username || username.trim() };
}

export async function logoutAdminAccount(): Promise<void> {
  const token = inMemoryAdminToken;
  inMemoryAdminToken = null;
  if (!token) return;
  try {
    await fetch(apiUrl('/api/admin/auth/logout'), {
      method: 'POST',
      headers: {
        'x-habimora-admin': token,
        Authorization: `Bearer ${token}`,
      },
      credentials: 'include',
    });
  } catch {
    // Best effort
  }
}

export async function fetchAdminAnalyticsSummary(): Promise<AdminAnalyticsSummary | null> {
  const headers = await getAdminAuthHeaders();
  if (!headers) return null;
  const res = await fetch(apiUrl('/api/analytics/summary'), { headers, credentials: 'include' });
  if (!res.ok) return null;
  return await safeParseJson<AdminAnalyticsSummary>(res);
}

export async function fetchAdminOverview(): Promise<AdminOverviewResponse | null> {
  const headers = await getAdminAuthHeaders();
  if (!headers) return null;
  const res = await fetch(apiUrl('/api/admin/overview'), { headers, credentials: 'include' });
  if (!res.ok) return null;
  return await safeParseJson<AdminOverviewResponse>(res);
}

export async function submitUserReview(payload: {
  rating: 1 | 2 | 3 | 4 | 5;
  category: ReviewCategory;
  comment: string;
  displayLabel?: string;
}): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    };
    if (auth.currentUser) {
      const token = await auth.currentUser.getIdToken().catch(() => null);
      if (token) headers.Authorization = `Bearer ${token}`;
    } else {
      const localToken = typeof window !== 'undefined' ? window.localStorage.getItem('hbm_session_token') : null;
      if (localToken) {
        headers['x-habimora-session'] = localToken;
        headers.Authorization = `Bearer ${localToken}`;
      }
    }
    const res = await fetch(apiUrl('/api/feedback'), {
      method: 'POST',
      headers,
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    const data = (await safeParseJson<{ ok?: boolean; id?: string; error?: string }>(res)) || {};
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.error || 'Could not submit your review right now.' };
    }
    return { ok: true, id: data.id || '' };
  } catch {
    return { ok: false, error: 'Could not reach server. Please try again.' };
  }
}

export async function deleteAdminReview(reviewId: string): Promise<boolean> {
  const headers = await getAdminAuthHeaders();
  if (!headers) return false;
  try {
    const res = await fetch(apiUrl(`/api/admin/reviews/${encodeURIComponent(reviewId)}`), {
      method: 'DELETE',
      headers,
      credentials: 'include',
    });
    return res.ok;
  } catch {
    return false;
  }
}

let activeScreenLabel = 'Home';
export function setActiveAnalyticsScreen(label: string): void {
  activeScreenLabel = label.slice(0, 32) || 'Home';
}
export function getActiveAnalyticsScreen(): string {
  return activeScreenLabel;
}

