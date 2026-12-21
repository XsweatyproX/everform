import { useCallback, useRef, useState } from 'react';
import { createActionLock } from '../core';

/**
 * React hook wrapping Everform's portable single-flight ActionLock.
 * Prevents double-clicks, duplicate habit logs, duplicate subscriptions,
 * duplicate messages, and overlapping AI requests while exposing pending state.
 */
export function useActionGuard() {
  const lockRef = useRef(createActionLock());
  const [pendingKeys, setPendingKeys] = useState<Record<string, boolean>>({});

  const isPending = useCallback((key: string) => Boolean(pendingKeys[key]), [pendingKeys]);

  const runGuarded = useCallback(
    async <T,>(key: string, fn: () => Promise<T>): Promise<{ executed: boolean; value?: T }> => {
      if (lockRef.current.isLocked(key)) {
        return { executed: false };
      }
      setPendingKeys((prev) => ({ ...prev, [key]: true }));
      try {
        return await lockRef.current.run(key, fn);
      } finally {
        setPendingKeys((prev) => {
          const next = { ...prev };
          delete next[key];
          return next;
        });
      }
    },
    []
  );

  return { runGuarded, isPending, pendingKeys };
}
