import { describe, it, expect } from 'vitest';
import {
  buildWidgetSnapshot,
  calculateSleepConsistency,
  calculateSleepDurationMinutes,
  calculateStepTrends,
  calculateWeeklyWaterSummary,
  estimateDistanceMeters,
  EVERYDAY_ESSENTIALS,
  EXERCISE_LIBRARY,
  formatSleepDuration,
  formatWaterVolume,
  getGuidedActivityTotalMinutes,
  getPersonalizedWellnessGuidance,
  GUIDED_ACTIVITIES,
  inferHabitPeriod,
  mergeStepReading,
  resolveGuidedActivitySteps,
  type Habit,
  type SleepLog,
  type StepLog,
  type WaterLog,
} from '../index';

describe('wellness & daily life domain engine', () => {
  it('provides age-appropriate, gentle wellness guidance without rigid adult quotas for youth', () => {
    const child = getPersonalizedWellnessGuidance({ ageRange: 'child_6_12', activityLevel: 'moderate' });
    const senior = getPersonalizedWellnessGuidance({ ageRange: 'senior_65_plus', activityLevel: 'gentle' });
    const adultLow = getPersonalizedWellnessGuidance({ ageRange: 'adult_26_64', activityLevel: 'moderate' }, 2500);

    expect(child.isYouth).toBe(true);
    expect(child.suggestedWaterMl).toBeLessThan(2000);
    expect(senior.suggestedStepGoal).toBeLessThan(6000);
    // Anchors gently near recent average (2500 -> ~3000) instead of jumping to 7000
    expect(adultLow.suggestedStepGoal).toBeLessThanOrEqual(3500);
    expect(adultLow.stepRationale).toContain('2,500');
  });

  it('prevents duplicate step counting and prioritizes authoritative native sources', () => {
    const manual: StepLog = {
      id: '2026-05-10',
      userId: 'u1',
      entryDate: '2026-05-10',
      steps: 4200,
      goalSteps: 7000,
      distanceMeters: estimateDistanceMeters(4200),
      source: 'manual',
      dedupeKey: 'manual_2026-05-10',
      updatedAt: '2026-05-10T10:00:00.000Z',
    };
    const hk: StepLog = {
      ...manual,
      steps: 5100,
      source: 'healthkit',
      dedupeKey: 'healthkit_2026-05-10',
    };
    // Native replaces manual (never summed to 9300!)
    expect(mergeStepReading(manual, hk).steps).toBe(5100);
    expect(mergeStepReading(manual, hk).source).toBe('healthkit');
    // Stale manual cannot overwrite verified HealthKit
    expect(mergeStepReading(hk, { ...manual, steps: 9000 }).source).toBe('healthkit');
    // Same-source repeat never doubles
    expect(mergeStepReading(hk, { ...hk, steps: 4800 }).steps).toBe(5100);
  });

  it('computes water weekly summaries and formats volumes accurately', () => {
    const logs: WaterLog[] = [
      { id: '2026-05-10', userId: 'u1', entryDate: '2026-05-10', totalMl: 1500, goalMl: 2000, entries: [], updatedAt: '' },
      { id: '2026-05-09', userId: 'u1', entryDate: '2026-05-09', totalMl: 2000, goalMl: 2000, entries: [], updatedAt: '' },
    ];
    const sum = calculateWeeklyWaterSummary(logs, '2026-05-10', 2000);
    expect(sum.loggedDays).toBe(2);
    expect(sum.averageLoggedMl).toBe(1750);
    expect(formatWaterVolume(750)).toBe('750 ml');
    expect(formatWaterVolume(1500)).toBe('1.5 L');
  });

  it('calculates overnight sleep duration and consistency accurately', () => {
    expect(calculateSleepDurationMinutes('23:00', '07:00')).toBe(480);
    expect(calculateSleepDurationMinutes('22:30', '06:45')).toBe(495);
    expect(formatSleepDuration(495)).toBe('8h 15m');

    const logs: SleepLog[] = [
      {
        id: '2026-05-10',
        userId: 'u1',
        entryDate: '2026-05-10',
        bedtime: '23:00',
        wakeTime: '07:00',
        durationMinutes: 480,
        windDownCompleted: true,
        source: 'manual',
        note: '',
        updatedAt: '',
      },
    ];
    const c = calculateSleepConsistency(logs, '2026-05-10', 7);
    expect(c.averageMinutes).toBe(480);
    expect(c.windDownCount).toBe(1);
    expect(c.loggedNights).toBe(1);
  });

  it('computes step weekly and monthly trends accurately', () => {
    const logs: StepLog[] = [
      { id: '2026-05-10', userId: 'u1', entryDate: '2026-05-10', steps: 6000, goalSteps: 7000, distanceMeters: 4560, source: 'manual', dedupeKey: 'm1', updatedAt: '' },
      { id: '2026-05-08', userId: 'u1', entryDate: '2026-05-08', steps: 8000, goalSteps: 7000, distanceMeters: 6080, source: 'manual', dedupeKey: 'm2', updatedAt: '' },
    ];
    const t7 = calculateStepTrends(logs, '2026-05-10', 7000, 7);
    expect(t7.series).toHaveLength(7);
    expect(t7.totalSteps).toBe(14000);
    expect(t7.averageSteps).toBe(7000);
    expect(calculateStepTrends(logs, '2026-05-10', 7000, 30).series).toHaveLength(30);
  });

  it('ships complete Everyday Essentials and valid Guided Activities with zero dangling references', () => {
    const cats = new Set(EVERYDAY_ESSENTIALS.map((e) => e.category));
    expect(cats).toEqual(new Set(['water', 'exercise', 'sleep', 'hygiene']));
    for (const act of GUIDED_ACTIVITIES) {
      const steps = resolveGuidedActivitySteps(act);
      expect(steps.length).toBe(act.exerciseIds.length);
      expect(getGuidedActivityTotalMinutes(act)).toBeGreaterThanOrEqual(1);
    }
    expect(EXERCISE_LIBRARY.every((ex) => ex.safetyGuidance.length > 5 && ex.instructions.length >= 3)).toBe(true);
  });

  it('infers daily routine period and builds privacy-safe native widget snapshot without medication names', () => {
    const h = {
      id: 'h1',
      userId: 'u1',
      name: 'Stretch',
      description: '',
      reason: '',
      categoryId: 'activity',
      icon: 'sun',
      accent: 'coral',
      habitType: 'check',
      targetValue: 1,
      targetUnit: 'done',
      frequencyType: 'daily',
      scheduleConfig: { timeOfDay: 'morning' },
      startDate: '2026-05-01',
      endDate: null,
      status: 'active',
      sortOrder: 0,
      isFavorite: false,
      pausedFrom: null,
      reminderEnabled: true,
      reminderTime: '07:30',
      createdAt: '',
      updatedAt: '',
    } as Habit;
    expect(inferHabitPeriod(h)).toBe('morning');

    const snapshot = buildWidgetSnapshot({
      dateKey: '2026-05-10',
      dailyProgress: { date: '2026-05-10', scheduledCount: 4, completedCount: 2, partialCount: 0, protectedCount: 0, percentage: 50, isRestDay: false },
      currentStreak: 5,
      todayHabits: [{ id: 'h1', name: 'Stretch', completed: true }],
      waterMl: 1000,
      waterGoalMl: 2000,
      stepsCount: 4500,
      stepsGoal: 7000,
      stepsSource: 'manual',
      todayHealthSlots: [
        {
          logId: 'l1',
          item: {
            id: 'med1',
            userId: 'u1',
            kind: 'medication',
            name: 'SecretMedicationNameXYZ',
            dosage: '50mg',
            instructions: 'Private',
            notes: 'Private',
            isEncrypted: false,
            scheduleType: 'daily',
            daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
            intervalDays: null,
            reminderTimes: ['08:00'],
            remindersEnabled: true,
            startDate: '2026-05-01',
            endDate: null,
            status: 'active',
            linkedHabitId: null,
            createdAt: '',
            updatedAt: '',
          },
          entryDate: '2026-05-10',
          scheduledTime: '08:00',
          log: null,
          state: 'due',
        },
      ],
      preferredBedtime: '22:30',
      windDownDone: false,
    });

    const json = JSON.stringify(snapshot);
    expect(snapshot.medication.status).toBe('due');
    expect(snapshot.medication.nextTimeLabel).toBe('08:00');
    expect(json).not.toContain('SecretMedicationNameXYZ');
    expect(json).not.toContain('50mg');
  });
});
