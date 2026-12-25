import {
  getCurrentStoredLanguage,
  tr,
  type DataRepository,
  type Habit,
  type HabitEntry,
  type UserProfile,
} from '../core';
import { apiUrl, safeParseJson } from './apiBase';
import { auth } from './firebase';

const SESSION_TOKEN_KEY = 'hbm_session_token';

export function getLocalSessionToken(): string | null {
  try {
    return localStorage.getItem(SESSION_TOKEN_KEY) || sessionStorage.getItem(SESSION_TOKEN_KEY) || null;
  } catch {
    return null;
  }
}

export function setLocalSessionToken(token: string | null): void {
  try {
    if (token) {
      localStorage.setItem(SESSION_TOKEN_KEY, token);
    } else {
      localStorage.removeItem(SESSION_TOKEN_KEY);
      sessionStorage.removeItem(SESSION_TOKEN_KEY);
    }
  } catch {
    // Ignore storage quota
  }
}

async function getAuthHeaders(): Promise<Record<string, string>> {
  const token = getLocalSessionToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (token) {
    headers['x-habimora-session'] = token;
    headers['Authorization'] = `Bearer ${token}`;
  } else if (auth.currentUser) {
    const idToken = await auth.currentUser.getIdToken().catch(() => null);
    if (idToken) {
      headers['Authorization'] = `Bearer ${idToken}`;
    }
  }
  return headers;
}

export interface CheckUsernameResponse {
  available: boolean;
  normalized?: string;
  error?: string;
  message?: string;
  networkError?: boolean;
}

export interface AuthSessionResponse {
  ok: boolean;
  user?: {
    uid: string;
    username?: string | null;
    displayName: string;
    authProvider: 'password' | 'google';
  };
  token?: string;
  recoveryKey?: string;
  newRecoveryKey?: string;
  error?: string;
}

export async function apiCheckUsername(
  username: string,
  signal?: AbortSignal
): Promise<CheckUsernameResponse> {
  const controller = new AbortController();
  let timedOut = false;
  const timeoutId = globalThis.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, 8000);

  const forwardAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) {
      globalThis.clearTimeout(timeoutId);
      const err = new DOMException('Aborted', 'AbortError');
      throw err;
    }
    signal.addEventListener('abort', forwardAbort, { once: true });
  }

  try {
    const res = await fetch(
      apiUrl(`/api/auth/check-username?username=${encodeURIComponent(username.trim())}`),
      {
        credentials: 'include',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      }
    );
    const data = await safeParseJson<CheckUsernameResponse>(res);
    if (!res.ok || !data) {
      const serverMsg =
        data && typeof data.error === 'string' && data.error.length > 0
          ? data.error
          : data && typeof data.message === 'string' && data.message.length > 0
          ? data.message
          : null;
      return {
        available: false,
        networkError: true,
        message: serverMsg || tr(getCurrentStoredLanguage(), 'authClient.checkUserReachFail'),
      };
    }
    return {
      available: Boolean(data.available),
      normalized: data.normalized,
      error: data.error,
      message: data.message,
      networkError: false,
    };
  } catch (err) {
    if (signal?.aborted && !timedOut) {
      throw err;
    }
    if (timedOut) {
      return {
        available: false,
        networkError: true,
        message: tr(getCurrentStoredLanguage(), 'authClient.checkUserTimeout'),
      };
    }
    return {
      available: false,
      networkError: true,
      message: tr(getCurrentStoredLanguage(), 'authClient.checkUserReachFail'),
    };
  } finally {
    globalThis.clearTimeout(timeoutId);
    if (signal) {
      signal.removeEventListener('abort', forwardAbort);
    }
  }
}

export async function apiRegister(username: string, password: string): Promise<AuthSessionResponse> {
  const res = await fetch(apiUrl('/api/auth/register'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ username: username.trim(), password }),
  });
  const data = await safeParseJson<AuthSessionResponse>(res);
  if (!res.ok || !data) {
    throw new Error(data?.error || tr(getCurrentStoredLanguage(), 'authClient.createReachFail'));
  }
  if (data.token) {
    setLocalSessionToken(data.token);
  }
  return data;
}

export async function apiLogin(username: string, password: string): Promise<AuthSessionResponse> {
  const res = await fetch(apiUrl('/api/auth/login'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ username: username.trim(), password }),
  });
  const data = await safeParseJson<AuthSessionResponse>(res);
  if (!res.ok || !data) {
    throw new Error(data?.error || tr(getCurrentStoredLanguage(), 'ctx.authInvalidCreds'));
  }
  if (data.token) {
    setLocalSessionToken(data.token);
  }
  return data;
}

export async function apiGetSession(): Promise<AuthSessionResponse | null> {
  try {
    const res = await fetch(apiUrl('/api/auth/session'), {
      headers: await getAuthHeaders(),
      credentials: 'include',
    });
    if (!res.ok) return null;
    return await safeParseJson<AuthSessionResponse>(res);
  } catch {
    return null;
  }
}

export async function apiLogout(): Promise<void> {
  try {
    await fetch(apiUrl('/api/auth/logout'), {
      method: 'POST',
      headers: await getAuthHeaders(),
      credentials: 'include',
    });
  } catch {
    // Best effort
  } finally {
    setLocalSessionToken(null);
  }
}

export async function apiChangeUsername(newUsername: string, currentPassword: string): Promise<{ username: string }> {
  const res = await fetch(apiUrl('/api/auth/change-username'), {
    method: 'POST',
    headers: await getAuthHeaders(),
    credentials: 'include',
    body: JSON.stringify({ newUsername: newUsername.trim(), currentPassword }),
  });
  const data = await safeParseJson<{ ok?: boolean; username?: string; error?: string }>(res);
  if (!res.ok || !data) {
    throw new Error(data?.error || tr(getCurrentStoredLanguage(), 'authClient.changeUsernameFail'));
  }
  return { username: data.username || newUsername.trim() };
}

export async function apiChangePassword(currentPassword: string, newPassword: string): Promise<void> {
  const res = await fetch(apiUrl('/api/auth/change-password'), {
    method: 'POST',
    headers: await getAuthHeaders(),
    credentials: 'include',
    body: JSON.stringify({ currentPassword, newPassword }),
  });
  const data = await safeParseJson<{ ok?: boolean; error?: string }>(res);
  if (!res.ok || !data) {
    throw new Error(data?.error || tr(getCurrentStoredLanguage(), 'authClient.changePasswordFail'));
  }
}

export async function apiLinkUsername(
  username: string,
  password: string,
  initialData?: {
    profile?: UserProfile;
    habits?: Habit[];
    entries?: HabitEntry[];
  }
): Promise<{ username: string; recoveryKey: string }> {
  const res = await fetch(apiUrl('/api/auth/link-username'), {
    method: 'POST',
    headers: await getAuthHeaders(),
    credentials: 'include',
    body: JSON.stringify({ username: username.trim(), password, initialData }),
  });
  const data = await safeParseJson<{ ok?: boolean; username?: string; recoveryKey?: string; error?: string }>(res);
  if (!res.ok || !data) {
    throw new Error(data?.error || tr(getCurrentStoredLanguage(), 'authClient.linkUsernameFail'));
  }
  return { username: data.username || username.trim(), recoveryKey: data.recoveryKey || '' };
}

export async function apiResetPassword(
  username: string,
  recoveryKey: string,
  newPassword: string
): Promise<AuthSessionResponse> {
  const res = await fetch(apiUrl('/api/auth/reset-password'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ username: username.trim(), recoveryKey: recoveryKey.trim(), newPassword }),
  });
  const data = await safeParseJson<AuthSessionResponse>(res);
  if (!res.ok || !data) {
    throw new Error(data?.error || tr(getCurrentStoredLanguage(), 'ctx.authInvalidRecovery'));
  }
  if (data.token) {
    setLocalSessionToken(data.token);
  }
  return data;
}

// ---- Data Repository Implementation for Password Accounts ----
export const serverDataRepository: DataRepository = {
  async loadProfile(_userId: string): Promise<UserProfile | null> {
    const res = await fetch(apiUrl('/api/data/profile'), {
      headers: await getAuthHeaders(),
      credentials: 'include',
    });
    if (!res.ok) {
      throw new Error('Unable to load profile right now. Please try again shortly.');
    }
    const data = await safeParseJson<{ profile?: UserProfile }>(res);
    return data?.profile || null;
  },

  async saveProfile(profile: UserProfile): Promise<void> {
    const res = await fetch(apiUrl('/api/data/profile'), {
      method: 'POST',
      headers: await getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify(profile),
    });
    if (!res.ok) {
      throw new Error(tr(getCurrentStoredLanguage(), 'authClient.saveProfileFail'));
    }
  },

  async loadHabits(_userId: string): Promise<Habit[]> {
    const res = await fetch(apiUrl('/api/data/habits'), {
      headers: await getAuthHeaders(),
      credentials: 'include',
    });
    if (!res.ok) {
      throw new Error('Unable to load habits right now. Please try again shortly.');
    }
    const data = await safeParseJson<{ habits?: Habit[] }>(res);
    const items = data?.habits || [];
    items.sort((a, b) => a.sortOrder - b.sortOrder);
    return items;
  },

  async saveHabit(habit: Habit): Promise<void> {
    const res = await fetch(apiUrl('/api/data/habits'), {
      method: 'POST',
      headers: await getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify(habit),
    });
    if (!res.ok) {
      throw new Error(tr(getCurrentStoredLanguage(), 'authClient.saveHabitFail'));
    }
  },

  async deleteHabit(_userId: string, habitId: string): Promise<void> {
    const res = await fetch(apiUrl(`/api/data/habits/${encodeURIComponent(habitId)}`), {
      method: 'DELETE',
      headers: await getAuthHeaders(),
      credentials: 'include',
    });
    if (!res.ok) {
      throw new Error(tr(getCurrentStoredLanguage(), 'authClient.deleteHabitFail'));
    }
  },

  async loadEntries(_userId: string): Promise<HabitEntry[]> {
    const res = await fetch(apiUrl('/api/data/entries'), {
      headers: await getAuthHeaders(),
      credentials: 'include',
    });
    if (!res.ok) {
      throw new Error('Unable to load habit entries right now. Please try again shortly.');
    }
    const data = await safeParseJson<{ entries?: HabitEntry[] }>(res);
    return data?.entries || [];
  },

  async saveEntry(entry: HabitEntry): Promise<void> {
    const res = await fetch(apiUrl('/api/data/entries'), {
      method: 'POST',
      headers: await getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify(entry),
    });
    if (!res.ok) {
      throw new Error(tr(getCurrentStoredLanguage(), 'authClient.saveEntryFail'));
    }
  },

  async deleteEntry(_userId: string, entryId: string): Promise<void> {
    const res = await fetch(apiUrl(`/api/data/entries/${encodeURIComponent(entryId)}`), {
      method: 'DELETE',
      headers: await getAuthHeaders(),
      credentials: 'include',
    });
    if (!res.ok) {
      throw new Error(tr(getCurrentStoredLanguage(), 'authClient.deleteEntryFail'));
    }
  },

  async batchReorderHabits(
    _userId: string,
    updates: Array<{ id: string; sortOrder: number }>
  ): Promise<void> {
    const res = await fetch(apiUrl('/api/data/reorder-habits'), {
      method: 'POST',
      headers: await getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify({ updates }),
    });
    if (!res.ok) {
      throw new Error(tr(getCurrentStoredLanguage(), 'authClient.reorderFail'));
    }
  },

  async deleteAllUserData(
    _userId: string,
    options?: { phase?: 'complete' | 'firebase_failed'; error?: string }
  ): Promise<void> {
    const res = await fetch(apiUrl('/api/data/account'), {
      method: 'DELETE',
      headers: await getAuthHeaders(),
      credentials: 'include',
      body: options ? JSON.stringify(options) : undefined,
    });
    if (!res.ok) {
      throw new Error(tr(getCurrentStoredLanguage(), 'authClient.deleteAccountFail'));
    }
  },
};
