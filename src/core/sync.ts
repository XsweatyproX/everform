/**
 * Portable offline synchronization queue.
 * Deduplicates pending operations per (type, entityId) so offline edits coalesce safely
 * and never duplicate records when reconnecting.
 */

import type { SyncOperation, SyncOperationType } from './types';

function makeOpId(): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `op_${Date.now().toString(36)}_${rand}`;
}

export function createSyncOperation(
  userId: string,
  type: SyncOperationType,
  entityId: string,
  payload: Record<string, unknown>
): SyncOperation {
  return {
    opId: makeOpId(),
    userId,
    type,
    entityId,
    payload,
    createdAt: new Date().toISOString(),
    attempts: 0,
    lastError: null,
  };
}

/**
 * Coalesces a new operation into the queue:
 * - Multiple upserts to the same entity keep the latest payload.
 * - Deleting an entity supersedes pending upserts for that entity (while keeping delete to remove remote state).
 * - Multiple batch_reorder ops collapse to the latest ordering.
 */
export function enqueueOperation(queue: SyncOperation[], next: SyncOperation): SyncOperation[] {
  if (next.type === 'batch_reorder') {
    const filtered = queue.filter((op) => !(op.userId === next.userId && op.type === 'batch_reorder'));
    return [...filtered, next];
  }

  if (next.type === 'delete_habit') {
    const filtered = queue.filter(
      (op) => !(op.userId === next.userId && op.entityId === next.entityId && op.type === 'upsert_habit')
    );
    return [...filtered, next];
  }

  if (next.type === 'delete_entry') {
    const filtered = queue.filter(
      (op) => !(op.userId === next.userId && op.entityId === next.entityId && op.type === 'upsert_entry')
    );
    return [...filtered, next];
  }

  // Coalesce repeated upserts of the same entity
  const idx = queue.findIndex(
    (op) => op.userId === next.userId && op.type === next.type && op.entityId === next.entityId
  );
  if (idx >= 0) {
    const copy = queue.slice();
    copy[idx] = { ...next, opId: next.opId };
    return copy;
  }

  return [...queue, next];
}

export function markOperationFailed(queue: SyncOperation[], opId: string, errorMessage: string): SyncOperation[] {
  return queue.map((op) =>
    op.opId === opId
      ? { ...op, attempts: op.attempts + 1, lastError: errorMessage.slice(0, 200) }
      : op
  );
}

export function removeOperation(queue: SyncOperation[], opId: string): SyncOperation[] {
  return queue.filter((op) => op.opId !== opId);
}

export interface SyncFlushResult {
  remaining: SyncOperation[];
  syncedCount: number;
  failedCount: number;
  lastError: string | null;
}

/**
 * Flushes pending operations sequentially using a caller-supplied executor.
 * Preserves failed ops for retry without blocking independent ops.
 */
export async function flushSyncQueue(
  queue: SyncOperation[],
  executor: (op: SyncOperation) => Promise<void>,
  maxAttempts = 5
): Promise<SyncFlushResult> {
  let remaining = queue.slice();
  let syncedCount = 0;
  let failedCount = 0;
  let lastError: string | null = null;

  for (const op of queue) {
    if (op.attempts >= maxAttempts) {
      failedCount += 1;
      lastError = op.lastError ?? 'Reached retry limit.';
      continue;
    }
    try {
      await executor(op);
      remaining = removeOperation(remaining, op.opId);
      syncedCount += 1;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Network error';
      remaining = markOperationFailed(remaining, op.opId, msg);
      failedCount += 1;
      lastError = msg;
    }
  }

  return { remaining, syncedCount, failedCount, lastError };
}
