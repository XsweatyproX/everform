import { useCallback, useEffect, useState } from 'react';
import { readCookieConsent } from '../services/consent';
import { readJson, webStorage, writeJson } from '../services/webStorage';

const draftKey = (uid: string, name: string) => `everform_${uid}_draft_${name}`;
const uiPrefKey = (uid: string, name: string) => `everform_${uid}_ui_${name}`;

/**
 * Persists non-sensitive form drafts or UI preferences scoped strictly to the signed-in userId.
 * Never store passwords, medications, dosages, or clinical health notes in local drafts.
 */
export function useUserDraft<T>(
  uid: string | null | undefined,
  key: string,
  initialValue: T,
  kind: 'draft' | 'ui' = 'draft'
): [T, (next: T | ((prev: T) => T)) => void, () => void] {
  const fullKey = uid ? (kind === 'draft' ? draftKey(uid, key) : uiPrefKey(uid, key)) : null;

  const [value, setValue] = useState<T>(() => {
    if (!fullKey) return initialValue;
    return readJson<T>(fullKey, initialValue);
  });

  useEffect(() => {
    if (!fullKey) {
      setValue(initialValue);
      return;
    }
    setValue(readJson<T>(fullKey, initialValue));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fullKey]);

  const setPersisted = useCallback(
    (next: T | ((prev: T) => T)) => {
      setValue((prev) => {
        const resolved = typeof next === 'function' ? (next as (p: T) => T)(prev) : next;
        const consent = readCookieConsent();
        if (fullKey && (kind === 'draft' || consent.preferences)) {
          writeJson(fullKey, resolved);
        }
        return resolved;
      });
    },
    [fullKey, kind]
  );

  const clear = useCallback(() => {
    setValue(initialValue);
    if (fullKey) {
      webStorage.removeItem(fullKey);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fullKey]);

  return [value, setPersisted, clear];
}

export function clearUserDraftsAndPrefs(uid: string): void {
  if (typeof window === 'undefined' || !uid) return;
  try {
    const prefixes = [`everform_${uid}_draft_`, `everform_${uid}_ui_`];
    const toRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k && prefixes.some((p) => k.startsWith(p))) {
        toRemove.push(k);
      }
    }
    for (const k of toRemove) {
      window.localStorage.removeItem(k);
    }
  } catch {
    // Ignore storage errors cleanly
  }
}
