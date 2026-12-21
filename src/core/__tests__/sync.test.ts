import { describe, expect, it } from 'vitest';
import { createSyncOperation, enqueueOperation, flushSyncQueue } from '../sync';

describe('offline sync queue', () => {
  it('coalesces duplicate upserts for the same entity to prevent duplicate writes', () => {
    let q = enqueueOperation([], createSyncOperation('u1', 'upsert_entry', 'h1_2026-12-21', { val: 5 }));
    q = enqueueOperation(q, createSyncOperation('u1', 'upsert_entry', 'h1_2026-12-21', { val: 10 }));
    expect(q).toHaveLength(1);
    expect(q[0].payload.val).toBe(10);
  });

  it('drops superseded upsert when an entity is deleted offline', () => {
    let q = enqueueOperation([], createSyncOperation('u1', 'upsert_habit', 'h1', { name: 'read' }));
    q = enqueueOperation(q, createSyncOperation('u1', 'delete_habit', 'h1', {}));
    expect(q).toHaveLength(1);
    expect(q[0].type).toBe('delete_habit');
  });

  it('keeps failed operations for retry while committing successful ones', async () => {
    const q = [
      createSyncOperation('u1', 'upsert_entry', 'e1', { v: 1 }),
      createSyncOperation('u1', 'upsert_entry', 'e2', { v: 2 }),
    ];
    const result = await flushSyncQueue(q, async (op) => {
      if (op.entityId === 'e1') throw new Error('offline');
    });
    expect(result.syncedCount).toBe(1);
    expect(result.failedCount).toBe(1);
    expect(result.remaining).toHaveLength(1);
    expect(result.remaining[0].entityId).toBe('e1');
    expect(result.remaining[0].attempts).toBe(1);
  });
});
