import { describe, expect, it } from 'vitest';
import {
  computeSleepSessionStats,
  computeWeeklyWrapSummary,
  createStepDetectorState,
  processAccelerationSample,
} from '../trackers';

describe('step peak detector', () => {
  it('detects a clear walking acceleration spike and debounces double-counts', () => {
    let state = createStepDetectorState();
    // Baseline stillness
    const r0 = processAccelerationSample(state, 0, 9.81, 0, 1000);
    expect(r0.detectedStep).toBe(false);
    state = r0.state;

    // Clear peak
    const r1 = processAccelerationSample(state, 0, 12.2, 0, 1400);
    expect(r1.detectedStep).toBe(true);
    state = r1.state;

    // Immediate echo within debounce window should NOT double count
    const r2 = processAccelerationSample(state, 0, 12.5, 0, 1500);
    expect(r2.detectedStep).toBe(false);
    state = r2.state;

    // Return below hysteresis
    const r3 = processAccelerationSample(state, 0, 9.8, 0, 1650);
    expect(r3.detectedStep).toBe(false);
    state = r3.state;

    // Second real step after min interval
    const r4 = processAccelerationSample(state, 0, 12.4, 0, 1950);
    expect(r4.detectedStep).toBe(true);
  });

  it('ignores non-finite sensor values safely', () => {
    const state = createStepDetectorState();
    const res = processAccelerationSample(state, Number.NaN, 9.8, 0, 1000);
    expect(res.detectedStep).toBe(false);
  });
});

describe('sleep session stats', () => {
  it('calculates exact hours, minutes, and formatted elapsed duration', () => {
    const start = new Date('2026-12-21T23:15:00Z').getTime();
    const end = new Date('2026-12-22T06:45:00Z').getTime();
    const stats = computeSleepSessionStats(start, end);
    expect(stats.durationMinutes).toBe(450);
    expect(stats.durationHoursDecimal).toBe(7.5);
    expect(stats.formattedElapsed).toBe('07:30:00');
    expect(stats.formattedHoursMinutes).toBe('7h 30m');
  });

  it('handles very short accidental wakeup safely with >= 1 minute duration', () => {
    const start = 100000;
    const end = 105000;
    const stats = computeSleepSessionStats(start, end);
    expect(stats.durationMinutes).toBe(1);
  });
});

describe('weekly fitness wrap summary', () => {
  it('assigns S grade for a highly consistent week and generates share text', () => {
    const wrap = computeWeeklyWrapSummary({
      workoutsCompleted: 5,
      totalVolumeKg: 14200,
      totalSets: 72,
      workoutMinutes: 260,
      prsUnlocked: 3,
      totalSteps: 63000,
      avgStepsPerDay: 9000,
      avgSleepMinutes: 460,
      avgWaterMl: 2400,
      habitsCompleted: 32,
      habitsRatePct: 92,
      currentStreak: 14,
    });
    expect(wrap.grade).toBe('S');
    expect(wrap.shareText).toContain('Grade S');
    expect(wrap.shareText).toContain('Workouts: 5');
  });

  it('assigns a lower encouraging grade when little activity is logged', () => {
    const wrap = computeWeeklyWrapSummary({
      workoutsCompleted: 0,
      totalVolumeKg: 0,
      totalSets: 0,
      workoutMinutes: 0,
      prsUnlocked: 0,
      totalSteps: 0,
      avgStepsPerDay: 0,
      avgSleepMinutes: null,
      avgWaterMl: null,
      habitsCompleted: 0,
      habitsRatePct: 0,
      currentStreak: 0,
    });
    expect(wrap.grade).toBe('D');
    expect(wrap.shareText).toContain('not logged');
  });
});
