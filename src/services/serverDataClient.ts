import { apiUrl, safeParseJson } from './apiBase';
import { getLocalSessionToken } from './authClient';
import { auth } from './firebase';

/**
 * Returns true when the signed-in user is NOT authenticated via Firebase Auth
 * (i.e. username/password session accounts with uid prefix `usr_`).
 */
export function shouldUseServerBackend(userId: string): boolean {
  return auth.currentUser?.uid !== userId;
}

export async function buildAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const token = getLocalSessionToken();
  if (token) {
    headers['x-habimora-session'] = token;
    headers['Authorization'] = `Bearer ${token}`;
  } else if (auth.currentUser) {
    const idToken = await auth.currentUser.getIdToken().catch(() => null);
    if (idToken) headers['Authorization'] = `Bearer ${idToken}`;
  }
  return headers;
}

export async function serverGetJson<T>(path: string, fallbackError: string): Promise<T> {
  const res = await fetch(apiUrl(path), {
    method: 'GET',
    headers: await buildAuthHeaders(),
    credentials: 'include',
  });
  const data = await safeParseJson<T & { error?: string }>(res);
  if (!res.ok || !data) {
    throw new Error(data?.error || fallbackError);
  }
  return data;
}

export async function serverPostJson<T = { ok?: boolean }>(
  path: string,
  body: unknown,
  fallbackError: string
): Promise<T> {
  const res = await fetch(apiUrl(path), {
    method: 'POST',
    headers: await buildAuthHeaders(),
    credentials: 'include',
    body: JSON.stringify(body),
  });
  const data = await safeParseJson<T & { error?: string }>(res);
  if (!res.ok) {
    throw new Error(data?.error || fallbackError);
  }
  return (data ?? ({ ok: true } as T));
}

export async function serverDeleteJson<T = { ok?: boolean }>(
  path: string,
  fallbackError: string
): Promise<T> {
  const res = await fetch(apiUrl(path), {
    method: 'DELETE',
    headers: await buildAuthHeaders(),
    credentials: 'include',
  });
  const data = await safeParseJson<T & { error?: string }>(res);
  if (!res.ok) {
    throw new Error(data?.error || fallbackError);
  }
  return (data ?? ({ ok: true } as T));
}
