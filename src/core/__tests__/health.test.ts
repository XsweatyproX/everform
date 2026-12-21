import { describe, it, expect } from 'vitest';
import {
  formatMedicationLogId,
  buildReminderDedupeKey,
  getLocalTimeHHMM,
  isWithinQuietHours,
  isHealthItemScheduledOnDate,
  getScheduledSlotsForDate,
  calculateHealthAdherence,
  detectDuplicateHealthItem,
  validateHealthItemInput,
  buildHealthCalendarIcs,
  buildHealthContextForAI,
  formatHealthScheduleSummary,
  formatDueTimeLabel,
  getNativeNotificationSchedules,
  type HealthItem,
  type MedicationLog,
} from '../health';

function makeItem(overrides: Partial<HealthItem> = {}): HealthItem {
  return {
    id: 'med_1',
    userId: 'u1',
    kind: 'medication',
    name: 'Vitamin D3',
    dosage: '1000 IU',
    instructions: 'With breakfast',
    notes: 'Private doctor note',
    isEncrypted: false,
    scheduleType: 'daily',
    daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
    intervalDays: null,
    reminderTimes: ['08:00', '20:00'],
    remindersEnabled: true,
    startDate: '2026-05-01',
    endDate: null,
    status: 'active',
    linkedHabitId: null,
    createdAt: '2026-05-01T00:00:00.000Z',
    updatedAt: '2026-05-01T00:00:00.000Z',
    ...overrides,
  };
}

function makeLog(overrides: Partial<MedicationLog> = {}): MedicationLog {
  const itemId = overrides.itemId ?? 'med_1';
  const entryDate = overrides.entryDate ?? '2026-05-10';
  const scheduledTime = overrides.scheduledTime ?? '08:00';
  return {
    id: formatMedicationLogId(itemId, entryDate, scheduledTime),
    userId: 'u1',
    itemId,
    kind: 'medication',
    entryDate,
    scheduledTime,
    status: 'taken',
    takenAt: '2026-05-10T08:05:00.000Z',
    note: '',
    updatedAt: '2026-05-10T08:05:00.000Z',
    ...overrides,
  };
}

describe('health core engine', () => {
  it('generates deterministic log IDs and reminder dedupe keys', () => {
    expect(formatMedicationLogId('med_1', '2026-05-10', '08:30')).toBe('med_1_2026-05-10_0830');
    expect(formatMedicationLogId('med_1', '2026-05-10', '08:30')).toBe(
      formatMedicationLogId('med_1', '2026-05-10', '08:30')
    );
    expect(buildReminderDedupeKey('med_1', '2026-05-10', '08:30')).toBe('medrem_med_1_2026-05-10_0830');
  });

  it('handles scheduling rules across daily, specific_days, interval, as_needed, bounds, and status', () => {
    const daily = makeItem({ scheduleType: 'daily', startDate: '2026-05-01', endDate: '2026-05-10' });
    expect(isHealthItemScheduledOnDate(daily, '2026-04-30')).toBe(false);
    expect(isHealthItemScheduledOnDate(daily, '2026-05-05')).toBe(true);
    expect(isHealthItemScheduledOnDate(daily, '2026-05-11')).toBe(false);

    // 2026-05-04 is Monday (1)
    const monWed = makeItem({ scheduleType: 'specific_days', daysOfWeek: [1, 3] });
    expect(isHealthItemScheduledOnDate(monWed, '2026-05-04')).toBe(true);
    expect(isHealthItemScheduledOnDate(monWed, '2026-05-05')).toBe(false);
    expect(isHealthItemScheduledOnDate(monWed, '2026-05-06')).toBe(true);

    const every3 = makeItem({ scheduleType: 'interval', intervalDays: 3, startDate: '2026-05-01' });
    expect(isHealthItemScheduledOnDate(every3, '2026-05-01')).toBe(true);
    expect(isHealthItemScheduledOnDate(every3, '2026-05-02')).toBe(false);
    expect(isHealthItemScheduledOnDate(every3, '2026-05-04')).toBe(true);

    const prn = makeItem({ scheduleType: 'as_needed' });
    expect(isHealthItemScheduledOnDate(prn, '2026-05-10')).toBe(true);

    const discontinued = makeItem({ status: 'discontinued' });
    expect(isHealthItemScheduledOnDate(discontinued, '2026-05-10')).toBe(false);
  });

  it('computes upcoming, due, missed, taken, and skipped slot states accurately', () => {
    const item = makeItem({ reminderTimes: ['08:00', '10:00', '12:00', '15:00'] });
    const logs = [
      makeLog({ entryDate: '2026-05-10', scheduledTime: '10:00', status: 'taken' }),
      makeLog({ entryDate: '2026-05-10', scheduledTime: '12:00', status: 'skipped' }),
    ];
    // At 12:10 -> 08:00 missed (>60m past), 10:00 taken, 12:00 skipped, 15:00 upcoming
    const slots = getScheduledSlotsForDate([item], logs, '2026-05-10', '2026-05-10', '12:10');
    expect(slots.map((s) => `${s.scheduledTime}:${s.state}`)).toEqual([
      '08:00:missed',
      '10:00:taken',
      '12:00:skipped',
      '15:00:upcoming',
    ]);

    // Due window (-15m to +60m)
    const dueSlots = getScheduledSlotsForDate([item], [], '2026-05-10', '2026-05-10', '07:50');
    expect(dueSlots.find((s) => s.scheduledTime === '08:00')?.state).toBe('due');

    // Past date unlogged slots are missed; future date unlogged slots are upcoming
    const pastSlots = getScheduledSlotsForDate([item], [], '2026-05-09', '2026-05-10', '09:00');
    expect(pastSlots.every((s) => s.state === 'missed')).toBe(true);
    const futureSlots = getScheduledSlotsForDate([item], [], '2026-05-11', '2026-05-10', '09:00');
    expect(futureSlots.every((s) => s.state === 'upcoming')).toBe(true);
  });

  it('handles quiet hours including overnight wraparound and equal start/end', () => {
    expect(isWithinQuietHours('23:00', '22:30', '07:00')).toBe(true);
    expect(isWithinQuietHours('06:59', '22:30', '07:00')).toBe(true);
    expect(isWithinQuietHours('07:00', '22:30', '07:00')).toBe(false);
    expect(isWithinQuietHours('14:00', '22:30', '07:00')).toBe(false);
    expect(isWithinQuietHours('13:30', '13:00', '15:00')).toBe(true);
    expect(isWithinQuietHours('15:01', '13:00', '15:00')).toBe(false);
    expect(isWithinQuietHours('10:00', '10:00', '10:00')).toBe(false);
  });

  it('formats timezone/DST-safe local HH:MM with IANA zones', () => {
    // 2026-07-01T18:15:00Z -> America/New_York (EDT, UTC-4) is 14:15; UTC is 18:15
    const summer = new Date('2026-07-01T18:15:00Z');
    expect(getLocalTimeHHMM(summer, 'UTC')).toBe('18:15');
    expect(getLocalTimeHHMM(summer, 'America/New_York')).toBe('14:15');
    // 2026-01-15T18:15:00Z -> America/New_York (EST, UTC-5) is 13:15
    const winter = new Date('2026-01-15T18:15:00Z');
    expect(getLocalTimeHHMM(winter, 'America/New_York')).toBe('13:15');
    // Midnight should be 00:xx, never 24:xx
    const midnight = new Date('2026-01-15T00:05:00Z');
    expect(getLocalTimeHHMM(midnight, 'UTC')).toBe('00:05');
  });

  it('calculates adherence accurately and returns null when zero doses are scheduled', () => {
    expect(calculateHealthAdherence([], [], '2026-05-10', 7).adherenceRate).toBeNull();

    const item = makeItem({ startDate: '2026-05-09', reminderTimes: ['08:00', '20:00'] });
    const logs = [
      makeLog({ entryDate: '2026-05-09', scheduledTime: '08:00', status: 'taken' }),
      makeLog({ entryDate: '2026-05-09', scheduledTime: '20:00', status: 'taken' }),
      makeLog({ entryDate: '2026-05-10', scheduledTime: '08:00', status: 'skipped' }),
      // 2026-05-10 20:00 missed
    ];
    const summary = calculateHealthAdherence([item], logs, '2026-05-10', 7, '23:59');
    expect(summary.scheduledDoses).toBe(4);
    expect(summary.takenCount).toBe(2);
    expect(summary.skippedCount).toBe(1);
    expect(summary.missedCount).toBe(1);
    expect(summary.adherenceRate).toBe(50);
    expect(summary.activeMedications).toBe(1);
    expect(summary.activeSupplements).toBe(0);
  });

  it('detects duplicate active items with normalized names while ignoring kind mismatch, self, and inactive items', () => {
    const existing = [
      makeItem({ id: 'a', kind: 'medication', name: '  Magnesium   Glycinate ', status: 'active' }),
      makeItem({ id: 'b', kind: 'supplement', name: 'Omega 3', status: 'discontinued' }),
    ];
    expect(detectDuplicateHealthItem(existing, { kind: 'medication', name: 'magnesium glycinate' })?.id).toBe('a');
    expect(detectDuplicateHealthItem(existing, { kind: 'medication', name: 'magnesium glycinate' }, 'a')).toBeNull();
    expect(detectDuplicateHealthItem(existing, { kind: 'supplement', name: 'magnesium glycinate' })).toBeNull();
    expect(detectDuplicateHealthItem(existing, { kind: 'supplement', name: 'omega 3' })).toBeNull();
  });

  it('validates input bounds, reminder time formats, and end date ordering', () => {
    const valid = {
      name: 'Zinc',
      dosage: '15mg',
      instructions: 'With meal',
      notes: '',
      scheduleType: 'daily' as const,
      daysOfWeek: [1] as (0 | 1 | 2 | 3 | 4 | 5 | 6)[],
      intervalDays: null,
      reminderTimes: ['09:00'],
      startDate: '2026-05-01',
      endDate: '2026-05-10',
    };
    expect(validateHealthItemInput(valid)).toBeNull();
    expect(validateHealthItemInput({ ...valid, name: '   ' })).toBeTruthy();
    expect(validateHealthItemInput({ ...valid, name: 'x'.repeat(81) })).toBeTruthy();
    expect(validateHealthItemInput({ ...valid, endDate: '2026-04-30' })).toBeTruthy();
    expect(validateHealthItemInput({ ...valid, reminderTimes: ['25:00'] })).toBeTruthy();
    expect(
      validateHealthItemInput({
        ...valid,
        reminderTimes: ['07:00', '08:00', '09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00'],
      })
    ).toBeTruthy();
    expect(validateHealthItemInput({ ...valid, scheduleType: 'specific_days', daysOfWeek: [] })).toBeTruthy();
    expect(validateHealthItemInput({ ...valid, scheduleType: 'interval', intervalDays: 0 })).toBeTruthy();
  });

  it('exports lock-screen-private RFC 5545 calendar alerts without sensitive fields', () => {
    const item = makeItem({
      name: 'SecretPrescriptionName',
      dosage: '50mg ultra-private',
      instructions: 'Doctor confidential note',
      notes: 'Clinical remark',
      scheduleType: 'specific_days',
      daysOfWeek: [1, 4],
      reminderTimes: ['08:00'],
      endDate: '2026-06-30',
    });
    const ics = buildHealthCalendarIcs(item);
    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('BEGIN:VEVENT');
    expect(ics).toContain('RRULE:FREQ=WEEKLY;BYDAY=MO,TH;UNTIL=20260630T235959Z');
    expect(ics).toContain('BEGIN:VALARM');
    expect(ics).not.toContain('SecretPrescriptionName');
    expect(ics).not.toContain('50mg ultra-private');
    expect(ics).not.toContain('Doctor confidential note');
    expect(ics).not.toContain('Clinical remark');
  });

  it('builds strictly aggregate numeric AI context with zero personal health details', () => {
    const item = makeItem({
      name: 'Metformin',
      dosage: '500mg',
      instructions: 'With dinner',
      notes: 'Blood sugar check',
      startDate: '2026-05-01',
      reminderTimes: ['08:00'],
    });
    const logs = [makeLog({ entryDate: '2026-05-10', scheduledTime: '08:00', status: 'taken' })];
    const ctx = buildHealthContextForAI([item], logs, '2026-05-10', '23:59');
    const serialized = JSON.stringify(ctx);

    expect(Object.keys(ctx).sort()).toEqual([
      'activeMedicationsCount',
      'activeSupplementsCount',
      'adherenceRate30d',
      'adherenceRate7d',
      'missedLast7d',
      'previousAdherenceRate7d',
      'scheduledLast7d',
      'skippedLast7d',
      'takenLast7d',
    ]);
    expect(serialized).not.toContain('Metformin');
    expect(serialized).not.toContain('500mg');
    expect(serialized).not.toContain('dinner');
    expect(serialized).not.toContain('Blood sugar');
  });

  it('formats labels and portable native notification schedules safely', () => {
    const item = makeItem({
      name: 'PrivateMed',
      scheduleType: 'interval',
      intervalDays: 2,
      reminderTimes: ['08:30', '21:15'],
    });
    expect(formatHealthScheduleSummary(item)).toBe('Every 2 days · 08:30, 21:15');
    expect(formatDueTimeLabel('00:05')).toBe('12:05 AM');
    expect(formatDueTimeLabel('13:45')).toBe('1:45 PM');
    expect(formatDueTimeLabel('as_needed')).toBe('As needed');

    const native = getNativeNotificationSchedules([item]);
    expect(native).toHaveLength(2);
    expect(JSON.stringify(native)).not.toContain('PrivateMed');
  });
});
