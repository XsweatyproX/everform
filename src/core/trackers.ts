export interface StepDetectorState {
  avgMagnitude: number;
  lastStepAtMs: number;
  aboveThreshold: boolean;
}

export function createStepDetectorState(): StepDetectorState {
  return {
    avgMagnitude: 9.81,
    lastStepAtMs: 0,
    aboveThreshold: false,
  };
}

/**
 * Lightweight accelerometer step peak detector for Web DeviceMotionEvent.
 * Uses a low-pass baseline filter + hysteresis threshold + minimum step interval debounce.
 */
export function processAccelerationSample(
  state: StepDetectorState,
  x: number,
  y: number,
  z: number,
  timestampMs: number,
  options?: { threshold?: number; minIntervalMs?: number }
): { state: StepDetectorState; detectedStep: boolean } {
  const threshold = options?.threshold ?? 1.45;
  const minIntervalMs = options?.minIntervalMs ?? 280;

  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
    return { state, detectedStep: false };
  }

  const magnitude = Math.sqrt(x * x + y * y + z * z);
  // Smooth baseline gravity estimate
  const alpha = 0.9;
  const nextAvg = alpha * state.avgMagnitude + (1 - alpha) * magnitude;
  const delta = magnitude - nextAvg;

  if (delta > threshold && !state.aboveThreshold) {
    const canCount = timestampMs - state.lastStepAtMs >= minIntervalMs;
    if (canCount) {
      return {
        detectedStep: true,
        state: {
          avgMagnitude: nextAvg,
          lastStepAtMs: timestampMs,
          aboveThreshold: true,
        },
      };
    }
    return {
      detectedStep: false,
      state: {
        ...state,
        avgMagnitude: nextAvg,
        aboveThreshold: true,
      },
    };
  }

  if (delta < threshold * 0.4 && state.aboveThreshold) {
    return {
      detectedStep: false,
      state: {
        ...state,
        avgMagnitude: nextAvg,
        aboveThreshold: false,
      },
    };
  }

  return {
    detectedStep: false,
    state: {
      ...state,
      avgMagnitude: nextAvg,
    },
  };
}

export function formatHHMMFromMs(timestampMs: number): string {
  const d = new Date(timestampMs);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export interface ComputedSleepSession {
  durationMinutes: number;
  durationHoursDecimal: number;
  bedtime: string;
  wakeTime: string;
  formattedElapsed: string;
  formattedHoursMinutes: string;
}

export function computeSleepSessionStats(startedAtMs: number, endedAtMs: number): ComputedSleepSession {
  const clampedStart = Number.isFinite(startedAtMs) ? startedAtMs : endedAtMs;
  const elapsedMs = Math.max(0, endedAtMs - clampedStart);
  const totalSeconds = Math.floor(elapsedMs / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const durationMinutes = Math.max(1, Math.min(18 * 60, Math.round(elapsedMs / 60000)));
  const durationHoursDecimal = Math.round((elapsedMs / 3_600_000) * 100) / 100;

  return {
    durationMinutes,
    durationHoursDecimal,
    bedtime: formatHHMMFromMs(clampedStart),
    wakeTime: formatHHMMFromMs(endedAtMs),
    formattedElapsed: `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`,
    formattedHoursMinutes: `${hours}h ${minutes}m`,
  };
}

export interface WeeklyWrapInput {
  workoutsCompleted: number;
  totalVolumeKg: number;
  totalSets: number;
  workoutMinutes: number;
  prsUnlocked: number;
  totalSteps: number;
  avgStepsPerDay: number;
  avgSleepMinutes: number | null;
  avgWaterMl: number | null;
  habitsCompleted: number;
  habitsRatePct: number;
  currentStreak: number;
}

export interface WeeklyWrapSummary extends WeeklyWrapInput {
  grade: 'S' | 'A' | 'B' | 'C' | 'D';
  headline: string;
  shareText: string;
}

export function computeWeeklyWrapSummary(input: WeeklyWrapInput): WeeklyWrapSummary {
  let score = 0;
  if (input.workoutsCompleted >= 4) score += 30;
  else if (input.workoutsCompleted >= 2) score += 20;
  else if (input.workoutsCompleted >= 1) score += 10;

  score += Math.min(35, Math.round(input.habitsRatePct * 0.35));

  if (input.avgStepsPerDay >= 8000) score += 20;
  else if (input.avgStepsPerDay >= 4500) score += 12;
  else if (input.avgStepsPerDay > 0) score += 6;

  if (input.avgSleepMinutes !== null && input.avgSleepMinutes >= 420) score += 15;
  else if (input.avgSleepMinutes !== null && input.avgSleepMinutes >= 360) score += 9;
  else if (input.avgSleepMinutes !== null) score += 4;

  const grade: WeeklyWrapSummary['grade'] =
    score >= 88 ? 'S' : score >= 72 ? 'A' : score >= 52 ? 'B' : score >= 30 ? 'C' : 'D';

  const headline =
    grade === 'S'
      ? 'Unstoppable consistency'
      : grade === 'A'
      ? 'Strong, balanced momentum'
      : grade === 'B'
      ? 'Solid week of showing up'
      : grade === 'C'
      ? 'Building back into rhythm'
      : 'A fresh week starts now';

  const sleepStr =
    input.avgSleepMinutes !== null
      ? `${Math.floor(input.avgSleepMinutes / 60)}h ${input.avgSleepMinutes % 60}m`
      : 'not logged';

  const shareText = [
    `My Habimora Weekly Wrap — Grade ${grade}`,
    `${headline}`,
    `• Workouts: ${input.workoutsCompleted} (${Math.round(input.totalVolumeKg).toLocaleString()} kg volume, ${input.prsUnlocked} PRs)`,
    `• Habits: ${input.habitsCompleted} done (${input.habitsRatePct}% consistency, ${input.currentStreak}-day streak)`,
    `• Steps: ${input.totalSteps.toLocaleString()} total (${input.avgStepsPerDay.toLocaleString()}/day)`,
    `• Sleep avg: ${sleepStr}`,
  ].join('\n');

  return {
    ...input,
    grade,
    headline,
    shareText,
  };
}
