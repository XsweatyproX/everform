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

import { formatLocaleNumber, type AppLanguage } from './i18n_types';

const WRAP_HEADLINES: Record<AppLanguage, Record<WeeklyWrapSummary['grade'], string>> = {
  English: {
    S: 'Unstoppable consistency',
    A: 'Strong, balanced momentum',
    B: 'Solid week of showing up',
    C: 'Building back into rhythm',
    D: 'A fresh week starts now',
  },
  Español: {
    S: 'Constancia imparable',
    A: 'Impulso fuerte y equilibrado',
    B: 'Buena semana cumpliendo',
    C: 'Retomando el ritmo',
    D: 'Comienza una nueva semana',
  },
  Français: {
    S: 'Régularité imparable',
    A: 'Élan fort et équilibré',
    B: 'Belle semaine de présence',
    C: 'Reprise du rythme',
    D: 'Une nouvelle semaine commence',
  },
  Deutsch: {
    S: 'Unaufhaltsame Konstanz',
    A: 'Starker, ausgewogener Schwung',
    B: 'Solide Woche des Dranbleibens',
    C: 'Zurück in den Rhythmus',
    D: 'Eine frische Woche startet jetzt',
  },
  Hausa: {
    S: 'Dagewa marar gushewa',
    A: 'Ƙarfi da daidaito mai kyau',
    B: 'Mako mai kyau na himma',
    C: 'Komawa cikin tsari',
    D: 'Sabon mako ya fara yanzu',
  },
  العربية: {
    S: 'استمرارية لا تتوقف',
    A: 'زخم قوي ومتوازن',
    B: 'أسبوع متين من الحضور',
    C: 'العودة التدريجية للإيقاع',
    D: 'أسبوع جديد يبدأ الآن',
  },
};

export function computeWeeklyWrapSummary(
  input: WeeklyWrapInput,
  lang: AppLanguage = 'English'
): WeeklyWrapSummary {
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

  const headline = WRAP_HEADLINES[lang]?.[grade] ?? WRAP_HEADLINES.English[grade];

  const notLoggedMap: Record<AppLanguage, string> = {
    English: 'not logged',
    Español: 'sin registro',
    Français: 'non enregistré',
    Deutsch: 'nicht erfasst',
    Hausa: 'ba a yi rajista ba',
    العربية: 'غير مسجّل',
  };

  const sleepStr =
    input.avgSleepMinutes !== null
      ? `${Math.floor(input.avgSleepMinutes / 60)}h ${input.avgSleepMinutes % 60}m`
      : notLoggedMap[lang] ?? 'not logged';

  const volStr = formatLocaleNumber(lang, Math.round(input.totalVolumeKg));
  const stepsTotalStr = formatLocaleNumber(lang, input.totalSteps);
  const stepsAvgStr = formatLocaleNumber(lang, input.avgStepsPerDay);

  const shareText =
    lang === 'English'
      ? [
          `My Habimora Weekly Wrap — Grade ${grade}`,
          `${headline}`,
          `• Workouts: ${input.workoutsCompleted} (${volStr} kg volume, ${input.prsUnlocked} PRs)`,
          `• Habits: ${input.habitsCompleted} done (${input.habitsRatePct}% consistency, ${input.currentStreak}-day streak)`,
          `• Steps: ${stepsTotalStr} total (${stepsAvgStr}/day)`,
          `• Sleep avg: ${sleepStr}`,
        ].join('\n')
      : lang === 'Español'
      ? [
          `Mi Resumen Semanal Habimora — Nota ${grade}`,
          `${headline}`,
          `• Entrenos: ${input.workoutsCompleted} (${volStr} kg volumen, ${input.prsUnlocked} récords)`,
          `• Hábitos: ${input.habitsCompleted} completados (${input.habitsRatePct}% constancia, racha de ${input.currentStreak}d)`,
          `• Pasos: ${stepsTotalStr} total (${stepsAvgStr}/día)`,
          `• Sueño prom.: ${sleepStr}`,
        ].join('\n')
      : lang === 'Français'
      ? [
          `Mon Bilan Hebdo Habimora — Note ${grade}`,
          `${headline}`,
          `• Séances : ${input.workoutsCompleted} (${volStr} kg, ${input.prsUnlocked} records)`,
          `• Habitudes : ${input.habitsCompleted} validées (${input.habitsRatePct}% régularité, série ${input.currentStreak}j)`,
          `• Pas : ${stepsTotalStr} au total (${stepsAvgStr}/jour)`,
          `• Sommeil moy. : ${sleepStr}`,
        ].join('\n')
      : lang === 'Deutsch'
      ? [
          `Mein Habimora Wochen-Wrap — Note ${grade}`,
          `${headline}`,
          `• Workouts: ${input.workoutsCompleted} (${volStr} kg Volumen, ${input.prsUnlocked} PRs)`,
          `• Gewohnheiten: ${input.habitsCompleted} erledigt (${input.habitsRatePct}% Quote, ${input.currentStreak}T Serie)`,
          `• Schritte: ${stepsTotalStr} gesamt (${stepsAvgStr}/Tag)`,
          `• Schlaf Ø: ${sleepStr}`,
        ].join('\n')
      : lang === 'Hausa'
      ? [
          `Taƙaitaccen Makona na Habimora — Maki ${grade}`,
          `${headline}`,
          `• Motsa jiki: ${input.workoutsCompleted} (${volStr} kg, sabon tarihi ${input.prsUnlocked})`,
          `• Halaye: an cika ${input.habitsCompleted} (${input.habitsRatePct}%, jeri kwanaki ${input.currentStreak})`,
          `• Taku: ${stepsTotalStr} duka (${stepsAvgStr}/rana)`,
          `• Barci: ${sleepStr}`,
        ].join('\n')
      : [
          `ملخصي الأسبوعي من هابيمورا — التقدير ${grade}`,
          `${headline}`,
          `• التمارين: ${input.workoutsCompleted} (${volStr} كجم، ${input.prsUnlocked} أرقام قياسية)`,
          `• العادات: ${input.habitsCompleted} مكتملة (الالتزام ${input.habitsRatePct}%، سلسلة ${input.currentStreak} يوماً)`,
          `• الخطوات: ${stepsTotalStr} إجمالاً (${stepsAvgStr}/يوم)`,
          `• متوسط النوم: ${sleepStr}`,
        ].join('\n');

  return {
    ...input,
    grade,
    headline,
    shareText,
  };
}
