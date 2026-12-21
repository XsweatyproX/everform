import type { KeyValueStorage } from '../core';

/**
 * Web localStorage implementation of KeyValueStorage.
 * Swap this file for AsyncStorage / MMKV in React Native / Expo.
 */
export const webStorage: KeyValueStorage = {
  getItem(key: string): string | null {
    try {
      return typeof window !== 'undefined' ? window.localStorage.getItem(key) : null;
    } catch {
      return null;
    }
  },
  setItem(key: string, value: string): void {
    try {
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(key, value);
      }
    } catch {
      // Ignore storage quota errors gracefully
    }
  },
  removeItem(key: string): void {
    try {
      if (typeof window !== 'undefined') {
        window.localStorage.removeItem(key);
      }
    } catch {
      // Ignore
    }
  },
};

export function readJson<T>(key: string, fallback: T): T {
  const raw = webStorage.getItem(key);
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeJson<T>(key: string, value: T): void {
  webStorage.setItem(key, JSON.stringify(value));
}
