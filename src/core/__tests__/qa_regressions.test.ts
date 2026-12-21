import { describe, expect, it } from 'vitest';
import {
  buildHealthCalendarIcs,
  buildHealthContextForAI,
  buildWidgetSnapshot,
  calculateGoalProgress,
  calculateSleepDurationMinutes,
  createSyncOperation,
  enqueueOperation,
  flushSyncQueue,
  formatMedicationLogId,
  getLocalDateKey,
  isWithinQuietHours,
  TIME_PATTERN,
  type Goal,
  type HealthItem,
  type MedicationLog,
} from '../index';
import { createRateLimitStore } from '../../../rateLimit';

describe('QA regression suite', () => {
  it('validates sleep times, calculates overnight durations, and detects timezone date boundaries', () => {
    expect(TIME_PATTERN.test('22:30')).toBe(true);
    expect(TIME_PATTERN.test('07:05')).toBe(true);
    expect(TIME_PATTERN.test('')).toBe(false);
    expect(TIME_PATTERN.test('24:00')).toBe(false);
    expect(TIME_PATTERN.test('08:60')).toBe(false);

    expect(calculateSleepDurationMinutes('22:30', '06:30')).toBe(480);
    expect(calculateSleepDurationMinutes('01:00', '08:15')).toBe(435);
    expect(calculateSleepDurationMinutes('bad', '07:00')).toBe(0);

    // Same UTC instant spans different calendar dates across Pacific vs Tokyo timezones
    const instant = new Date('2026-06-15T04:30:00.000Z');
    expect(getLocalDateKey(instant, 'America/Los_Angeles')).toBe('2026-06-14');
    expect(getLocalDateKey(instant, 'Asia/Tokyo')).toBe('2026-06-15');
  });

  it('coalesces offline sync operations and preserves failed ops cleanly', async () => {
    let queue = enqueueOperation(
      [],
      createSyncOperation('u1', 'upsert_habit', 'hab_1', { name: 'First' })
    );
    queue = enqueueOperation(
      queue,
      createSyncOperation('u1', 'upsert_habit', 'hab_1', { name: 'Second' })
    );
    expect(queue).toHaveLength(1);
    expect(queue[0].payload.name).toBe('Second');

    // Deleting supersedes pending upsert for the same habit while adding delete op
    queue = enqueueOperation(queue, createSyncOperation('u1', 'delete_habit', 'hab_1', {}));
    expect(queue).toHaveLength(1);
    expect(queue[0].type).toBe('delete_habit');

    queue = enqueueOperation(
      queue,
      createSyncOperation('u1', 'upsert_entry', 'hab_2_2026-06-15', { value: 1 })
    );

    const res = await flushSyncQueue(queue, async (op) => {
      if (op.type === 'delete_habit') throw new Error('Simulated offline failure');
    });
    expect(res.syncedCount).toBe(1);
    expect(res.failedCount).toBe(1);
    expect(res.remaining).toHaveLength(1);
    expect(res.remaining[0].type).toBe('delete_habit');
    expect(res.remaining[0].attempts).toBe(1);
  });

  it('strips medication names, dosages, instructions, and notes from AI context, ICS exports, and widget snapshots', () => {
    const secretItem: HealthItem = {
      id: 'med_secret',
      userId: 'u1',
      kind: 'medication',
      name: 'SecretRxName',
      dosage: '50mg ConfidentialDose',
      instructions: 'Take with ConfidentialInstruction',
      notes: 'ConfidentialNote',
      isEncrypted: false,
      scheduleType: 'daily',
      daysOfWeek: [1, 2, 3, 4, 5],
      intervalDays: null,
      reminderTimes: ['08:00'],
      remindersEnabled: true,
      startDate: '2026-06-01',
      endDate: null,
      status: 'active',
      linkedHabitId: null,
      createdAt: '2026-06-01T00:00:00.000Z',
      updatedAt: '2026-06-01T00:00:00.000Z',
    };

    const logs: MedicationLog[] = [
      {
        id: formatMedicationLogId(secretItem.id, '2026-06-15', '08:00'),
        userId: 'u1',
        itemId: secretItem.id,
        kind: 'medication',
        entryDate: '2026-06-15',
        scheduledTime: '08:00',
        status: 'taken',
        takenAt: '2026-06-15T08:05:00.000Z',
        note: 'ConfidentialDoseNote',
        updatedAt: '2026-06-15T08:05:00.000Z',
      },
    ];

    const aiPayload = JSON.stringify(buildHealthContextForAI([secretItem], logs, '2026-06-15', '09:00'));
    expect(aiPayload).not.toContain('SecretRxName');
    expect(aiPayload).not.toContain('ConfidentialDose');
    expect(aiPayload).not.toContain('ConfidentialInstruction');
    expect(aiPayload).not.toContain('ConfidentialNote');
    expect(aiPayload).not.toContain('ConfidentialDoseNote');

    const ics = buildHealthCalendarIcs(secretItem);
    expect(ics).not.toContain('SecretRxName');
    expect(ics).not.toContain('ConfidentialDose');
    expect(ics).not.toContain('ConfidentialInstruction');
    expect(ics).toContain('Medication reminder');

    const widget = JSON.stringify(
      buildWidgetSnapshot({
        dateKey: '2026-06-15',
        dailyProgress: {
          date: '2026-06-15',
          completedCount: 1,
          scheduledCount: 2,
          partialCount: 0,
          protectedCount: 0,
          percentage: 50,
          isRestDay: false,
        },
        currentStreak: 3,
        todayHabits: [{ id: 'h1', name: 'Read', completed: true }],
        waterMl: 500,
        waterGoalMl: 2000,
        stepsCount: 3000,
        stepsGoal: 7000,
        stepsSource: 'manual',
        todayHealthSlots: [
          {
            logId: logs[0].id,
            item: secretItem,
            entryDate: '2026-06-15',
            scheduledTime: '08:00',
            log: logs[0],
            state: 'due',
          },
        ],
        preferredBedtime: '22:30',
        windDownDone: false,
      })
    );
    expect(widget).not.toContain('SecretRxName');
    expect(widget).not.toContain('ConfidentialDose');
  });

  it('computes goal progress, overnight quiet hours, and in-memory rate limits accurately', async () => {
    const emptyMilestoneGoal: Goal = {
      id: 'g1',
      userId: 'u1',
      name: 'Empty',
      description: '',
      categoryId: 'growth',
      goalType: 'milestone',
      targetValue: 0,
      currentValue: 0,
      unit: 'milestones',
      deadline: null,
      milestones: [],
      linkedHabitIds: [],
      status: 'active',
      createdAt: '',
      updatedAt: '',
    };
    expect(calculateGoalProgress(emptyMilestoneGoal)).toBe(0);

    // Overnight quiet hours 22:30 -> 07:00
    expect(isWithinQuietHours('23:15', '22:30', '07:00')).toBe(true);
    expect(isWithinQuietHours('06:59', '22:30', '07:00')).toBe(true);
    expect(isWithinQuietHours('12:00', '22:30', '07:00')).toBe(false);

    const store = createRateLimitStore(false);
    expect((await store.check('qa:test', 2, 60_000)).allowed).toBe(true);
    expect((await store.check('qa:test', 2, 60_000)).allowed).toBe(true);
    const third = await store.check('qa:test', 2, 60_000);
    expect(third.allowed).toBe(false);
    expect(third.retryAfterSec).toBeGreaterThanOrEqual(1);
  });
});
