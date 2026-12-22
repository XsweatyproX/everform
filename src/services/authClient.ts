import type { DataRepository, Habit, HabitEntry, UserProfile } from '../core';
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
    authProvider: 'password' | 'google' | 'apple';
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
  try {
    const res = await fetch(`/api/auth/check-username?username=${encodeURIComponent(username.trim())}`, {
      credentials: 'include',
      signal,
    });
    const data = (await res.json().catch(() => null)) as CheckUsernameResponse | null;
    if (!res.ok || !data) {
      return {
        available: false,
        networkError: true,
        message: data?.error || 'Could not reach server to check username. Tap retry.',
      };
    }
    return data;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    return {
      available: false,
      networkError: true,
      message: 'Unable to verify username right now. Check your connection and retry.',
    };
  }
}

export async function apiRegister(username: string, password: string): Promise<AuthSessionResponse> {
  const res = await fetch('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ username: username.trim(), password }),
  });
  const data = (await res.json()) as AuthSessionResponse;
  if (!res.ok) {
    throw new Error(data.error || 'Failed to create account.');
  }
  if (data.token) {
    setLocalSessionToken(data.token);
  }
  return data;
}

export async function apiLogin(username: string, password: string): Promise<AuthSessionResponse> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ username: username.trim(), password }),
  });
  const data = (await res.json()) as AuthSessionResponse;
  if (!res.ok) {
    throw new Error(data.error || 'Invalid username or password.');
  }
  if (data.token) {
    setLocalSessionToken(data.token);
  }
  return data;
}

export async function apiGetSession(): Promise<AuthSessionResponse | null> {
  try {
    const res = await fetch('/api/auth/session', {
      headers: await getAuthHeaders(),
      credentials: 'include',
    });
    if (!res.ok) return null;
    return (await res.json()) as AuthSessionResponse;
  } catch {
    return null;
  }
}

export async function apiLogout(): Promise<void> {
  try {
    await fetch('/api/auth/logout', {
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
  const res = await fetch('/api/auth/change-username', {
    method: 'POST',
    headers: await getAuthHeaders(),
    credentials: 'include',
    body: JSON.stringify({ newUsername: newUsername.trim(), currentPassword }),
  });
  const data = (await res.json()) as { ok?: boolean; username?: string; error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'Unable to change username.');
  }
  return { username: data.username || newUsername.trim() };
}

export async function apiChangePassword(currentPassword: string, newPassword: string): Promise<void> {
  const res = await fetch('/api/auth/change-password', {
    method: 'POST',
    headers: await getAuthHeaders(),
    credentials: 'include',
    body: JSON.stringify({ currentPassword, newPassword }),
  });
  const data = (await res.json()) as { ok?: boolean; error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'Unable to update password.');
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
  const res = await fetch('/api/auth/link-username', {
    method: 'POST',
    headers: await getAuthHeaders(),
    credentials: 'include',
    body: JSON.stringify({ username: username.trim(), password, initialData }),
  });
  const data = (await res.json()) as { ok?: boolean; username?: string; recoveryKey?: string; error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'Unable to link username and password.');
  }
  return { username: data.username || username.trim(), recoveryKey: data.recoveryKey || '' };
}

export async function apiResetPassword(
  username: string,
  recoveryKey: string,
  newPassword: string
): Promise<AuthSessionResponse> {
  const res = await fetch('/api/auth/reset-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ username: username.trim(), recoveryKey: recoveryKey.trim(), newPassword }),
  });
  const data = (await res.json()) as AuthSessionResponse;
  if (!res.ok) {
    throw new Error(data.error || 'Invalid recovery credentials.');
  }
  if (data.token) {
    setLocalSessionToken(data.token);
  }
  return data;
}

// ---- Data Repository Implementation for Password Accounts ----
export const serverDataRepository: DataRepository = {
  async loadProfile(_userId: string): Promise<UserProfile | null> {
    try {
      const res = await fetch('/api/data/profile', {
        headers: await getAuthHeaders(),
        credentials: 'include',
      });
      if (!res.ok) return null;
      const data = (await res.json()) as { profile?: UserProfile };
      return data.profile || null;
    } catch {
      return null;
    }
  },

  async saveProfile(profile: UserProfile): Promise<void> {
    const res = await fetch('/api/data/profile', {
      method: 'POST',
      headers: await getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify(profile),
    });
    if (!res.ok) {
      throw new Error('Failed to save profile to server.');
    }
  },

  async loadHabits(_userId: string): Promise<Habit[]> {
    try {
      const res = await fetch('/api/data/habits', {
        headers: await getAuthHeaders(),
        credentials: 'include',
      });
      if (!res.ok) return [];
      const data = (await res.json()) as { habits?: Habit[] };
      const items = data.habits || [];
      items.sort((a, b) => a.sortOrder - b.sortOrder);
      return items;
    } catch {
      return [];
    }
  },

  async saveHabit(habit: Habit): Promise<void> {
    const res = await fetch('/api/data/habits', {
      method: 'POST',
      headers: await getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify(habit),
    });
    if (!res.ok) {
      throw new Error('Failed to save habit to server.');
    }
  },

  async deleteHabit(_userId: string, habitId: string): Promise<void> {
    const res = await fetch(`/api/data/habits/${encodeURIComponent(habitId)}`, {
      method: 'DELETE',
      headers: await getAuthHeaders(),
      credentials: 'include',
    });
    if (!res.ok) {
      throw new Error('Failed to delete habit from server.');
    }
  },

  async loadEntries(_userId: string): Promise<HabitEntry[]> {
    try {
      const res = await fetch('/api/data/entries', {
        headers: await getAuthHeaders(),
        credentials: 'include',
      });
      if (!res.ok) return [];
      const data = (await res.json()) as { entries?: HabitEntry[] };
      return data.entries || [];
    } catch {
      return [];
    }
  },

  async saveEntry(entry: HabitEntry): Promise<void> {
    const res = await fetch('/api/data/entries', {
      method: 'POST',
      headers: await getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify(entry),
    });
    if (!res.ok) {
      throw new Error('Failed to save entry to server.');
    }
  },

  async deleteEntry(_userId: string, entryId: string): Promise<void> {
    const res = await fetch(`/api/data/entries/${encodeURIComponent(entryId)}`, {
      method: 'DELETE',
      headers: await getAuthHeaders(),
      credentials: 'include',
    });
    if (!res.ok) {
      throw new Error('Failed to delete entry from server.');
    }
  },

  async batchReorderHabits(
    _userId: string,
    updates: Array<{ id: string; sortOrder: number }>
  ): Promise<void> {
    const res = await fetch('/api/data/reorder-habits', {
      method: 'POST',
      headers: await getAuthHeaders(),
      credentials: 'include',
      body: JSON.stringify({ updates }),
    });
    if (!res.ok) {
      throw new Error('Failed to reorder habits on server.');
    }
  },

  async deleteAllUserData(_userId: string): Promise<void> {
    const res = await fetch('/api/data/account', {
      method: 'DELETE',
      headers: await getAuthHeaders(),
      credentials: 'include',
    });
    if (!res.ok) {
      throw new Error('Failed to delete account from server.');
    }
  },
};
