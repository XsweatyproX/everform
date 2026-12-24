/**
 * Habimora portable Daily Life, Wellness & Personal Activity domain engine.
 * Zero React, DOM, or browser dependencies — safe to reuse verbatim in React Native / Expo.
 *
 * Covers:
 * - Personal Wellness Profile (age range, activity level, preferences — no exact DOB)
 * - Age-appropriate, customizable wellness guidance (never medical mandates)
 * - Water & Hydration logs (deterministic daily doc, serving presets, weekly stats)
 * - Step Counter & Activity logs (source tracking, duplicate prevention, weekly/monthly trends)
 * - Sleep & Bedtime routine logs (manual vs device source, overnight duration calc)
 * - Curated Everyday Essentials library (water, exercise, sleep, hygiene)
 * - Beginner-friendly Exercise & Movement library + 4 multi-step Guided Activities
 * - Privacy-safe Native Widget Snapshot contract (iOS WidgetKit / Android App Widgets)
 */

import { addDays } from './dates';
import type {
  DailyProgressSummary,
  Habit,
  HabitCategoryId,
  HabitIconName,
  WeekdayNumber,
} from './types';
import type { ScheduledDoseSlot } from './health';

/* ---------- 1. Personal Wellness Profile & Age-Appropriate Guidance ---------- */

export type AgeRange =
  | 'child_6_12'
  | 'teen_13_17'
  | 'young_adult_18_25'
  | 'adult_26_64'
  | 'senior_65_plus'
  | 'prefer_not';

export type ActivityLevel = 'gentle' | 'moderate' | 'active';
export type DailyPeriod = 'morning' | 'afternoon' | 'evening';

export const AGE_RANGE_OPTIONS: Array<{ id: AgeRange; label: string; note: string }> = [
  { id: 'child_6_12', label: 'Child (6–12)', note: 'Focuses on playful movement & simple routines' },
  { id: 'teen_13_17', label: 'Teen (13–17)', note: 'Balanced, varied movement — no intense quotas' },
  { id: 'young_adult_18_25', label: 'Young adult (18–25)', note: 'Flexible daily rhythm & sustainable consistency' },
  { id: 'adult_26_64', label: 'Adult (26–64)', note: 'Customizable movement, hydration & recovery' },
  { id: 'senior_65_plus', label: 'Older adult (65+)', note: 'Gentle mobility, balance, walking & rest' },
  { id: 'prefer_not', label: 'Prefer not to say', note: 'General customizable starting suggestions' },
];

export const ACTIVITY_PREFERENCE_OPTIONS = [
  'Walking',
  'Stretching',
  'Mobility',
  'Beginner bodyweight',
  'Dancing or play',
  'Cycling',
  'Yoga / breathwork',
  'Quiet recovery',
] as const;

export interface WellnessProfile {
  userId: string;
  ageRange: AgeRange;
  activityLevel: ActivityLevel;
  preferredActivities: string[];
  dailyWaterGoalMl: number;
  dailyStepGoal: number;
  stepGoalEnabled: boolean;
  waterGoalEnabled: boolean;
  preferredBedtime: string; // HH:MM
  preferredWakeTime: string; // HH:MM
  accessibilityNote: string;
  updatedAt: string;
}

export function createDefaultWellnessProfile(userId: string): WellnessProfile {
  return {
    userId,
    ageRange: 'prefer_not',
    activityLevel: 'moderate',
    preferredActivities: ['Walking', 'Stretching'],
    dailyWaterGoalMl: 2000,
    dailyStepGoal: 7000,
    stepGoalEnabled: true,
    waterGoalEnabled: true,
    preferredBedtime: '22:30',
    preferredWakeTime: '07:00',
    accessibilityNote: '',
    updatedAt: new Date().toISOString(),
  };
}

export interface WellnessGuidance {
  suggestedStepRange: [number, number];
  suggestedStepGoal: number;
  stepRationale: string;
  suggestedWaterMl: number;
  waterRationale: string;
  suggestedSleepWindow: string;
  movementTone: string;
  recommendedActivityIds: string[];
  isYouth: boolean;
}

import { formatLocaleNumber, type AppLanguage } from './i18n_types';

type GuidanceCopyEntry = {
  stepRationale: string;
  waterRationale: string;
  sleepWindow: string;
  movementTone: string;
};

const WELLNESS_GUIDANCE_COPY: Record<AppLanguage, Record<'child_6_12' | 'teen_13_17' | 'senior_65_plus' | 'young_adult_18_25' | 'adult', GuidanceCopyEntry>> = {
  English: {
    child_6_12: {
      stepRationale: 'Children thrive on varied active play rather than rigid step targets. Public-health guidance focuses on joyful daily movement and rest.',
      waterRationale: 'A gentle reminder starting point — actual hydration needs vary with active play, weather, and thirst.',
      sleepWindow: '9–11 hours nightly (consistent wind-down)',
      movementTone: 'Playful, varied, and fun movement with zero pressure.',
    },
    teen_13_17: {
      stepRationale: 'Teen movement works best when it is enjoyable and varied (walking, sports, dancing, stretching) — not measured as a strict quota.',
      waterRationale: 'Optional reference goal — listen to thirst and adjust for sports, heat, and school days.',
      sleepWindow: '8–10 hours nightly (dim screens before bed)',
      movementTone: 'Enjoyable everyday movement and recovery — no extreme challenges.',
    },
    senior_65_plus: {
      stepRationale: 'Research in older adults supports steady, comfortable walking and gentle mobility. Any increase in daily movement is meaningful.',
      waterRationale: 'Gentle hydration cue — needs depend on climate, activity, and personal health guidance from your clinician.',
      sleepWindow: '7–8 hours nightly (steady wake time)',
      movementTone: 'Joint-friendly mobility, balance, walking, and unhurried recovery.',
    },
    young_adult_18_25: {
      stepRationale: 'A realistic, flexible everyday baseline that leaves room for rest days, study, and varied schedules.',
      waterRationale: 'Optional everyday reference — hydration needs change with activity level, temperature, and body size.',
      sleepWindow: '7–9 hours nightly',
      movementTone: 'Sustainable movement, posture breaks, and consistent recovery.',
    },
    adult: {
      stepRationale: 'Moderate, repeatable daily walking and movement breaks offer meaningful benefits without chasing arbitrary 10k quotas.',
      waterRationale: 'Customizable baseline only — adjust freely for climate, exertion, and personal comfort. Drink to thirst.',
      sleepWindow: '7–9 hours nightly',
      movementTone: 'Balanced mobility, walking, light strength, and recovery.',
    },
  },
  Español: {
    child_6_12: {
      stepRationale: 'En la infancia importa el juego activo variado más que metas rígidas de pasos, priorizando movimiento alegre y descanso.',
      waterRationale: 'Punto de partida suave — la hidratación real varía según el juego, el clima y la sed.',
      sleepWindow: '9–11 horas por noche (rutina constante)',
      movementTone: 'Movimiento divertido y variado sin presión.',
    },
    teen_13_17: {
      stepRationale: 'En la adolescencia funciona mejor el movimiento variado y agradable (caminar, deporte, baile, estiramiento) sin cuotas estrictas.',
      waterRationale: 'Meta de referencia opcional — atiende a la sed y ajusta según deporte, calor y estudios.',
      sleepWindow: '8–10 horas por noche (menos pantallas antes de dormir)',
      movementTone: 'Movimiento diario agradable y descanso — sin retos extremos.',
    },
    senior_65_plus: {
      stepRationale: 'Para personas mayores se recomienda caminar con comodidad y movilidad suave. Cada avance diario cuenta.',
      waterRationale: 'Recordatorio suave — tus necesidades dependen del clima, actividad y consejo médico personal.',
      sleepWindow: '7–8 horas por noche (horario fijo al despertar)',
      movementTone: 'Movilidad amable para articulaciones, equilibrio y calma.',
    },
    young_adult_18_25: {
      stepRationale: 'Base diaria realista y flexible que deja espacio para descanso, estudio y agendas variables.',
      waterRationale: 'Referencia opcional — las necesidades cambian según actividad y temperatura.',
      sleepWindow: '7–9 horas por noche',
      movementTone: 'Movimiento sostenible, pausas posturales y recuperación constante.',
    },
    adult: {
      stepRationale: 'Caminatas moderadas y pausas activas constantes aportan grandes beneficios sin perseguir cifras arbitrarias.',
      waterRationale: 'Base personalizable — ajusta según clima y esfuerzo. Bebe cuando tengas sed.',
      sleepWindow: '7–9 horas por noche',
      movementTone: 'Movilidad equilibrada, caminata, fuerza suave y descanso.',
    },
  },
  Français: {
    child_6_12: {
      stepRationale: 'Les enfants s’épanouissent par le jeu actif varié plutôt que par des quotas de pas stricts.',
      waterRationale: 'Point de départ doux — l’hydratation réelle varie selon le jeu, la météo et la soif.',
      sleepWindow: '9–11 heures par nuit (retour au calme régulier)',
      movementTone: 'Mouvement ludique et varié sans pression.',
    },
    teen_13_17: {
      stepRationale: 'À l’adolescence, le mouvement varié et plaisant (marche, sport, danse, étirements) reste le meilleur équilibre.',
      waterRationale: 'Repère optionnel — écoutez votre soif selon le sport, la chaleur et les cours.',
      sleepWindow: '8–10 heures par nuit (réduire les écrans)',
      movementTone: 'Mouvement quotidien agréable et récupération sans excès.',
    },
    senior_65_plus: {
      stepRationale: 'Une marche régulière et une mobilité douce soutiennent durablement le confort articulaire.',
      waterRationale: 'Repère doux — selon le climat, l’activité et l’avis de votre médecin.',
      sleepWindow: '7–8 heures par nuit (réveil régulier)',
      movementTone: 'Mobilité douce, équilibre, marche et récupération tranquille.',
    },
    young_adult_18_25: {
      stepRationale: 'Une base réaliste et flexible qui respecte les jours de repos, les études et les imprévus.',
      waterRationale: 'Repère quotidien optionnel — varie selon l’effort et la chaleur.',
      sleepWindow: '7–9 heures par nuit',
      movementTone: 'Mouvement durable, pauses posture et récupération régulière.',
    },
    adult: {
      stepRationale: 'Des marches modérées et pauses actives régulières suffisent pour de vrais bienfaits, sans quota arbitraire.',
      waterRationale: 'Base ajustable librement selon l’effort et le climat. Buvez à votre soif.',
      sleepWindow: '7–9 heures par nuit',
      movementTone: 'Mobilité équilibrée, marche, renforcement léger et repos.',
    },
  },
  Deutsch: {
    child_6_12: {
      stepRationale: 'Kinder profitieren von abwechslungsreichem aktivem Spiel statt starren Schrittzielen.',
      waterRationale: 'Sanfter Richtwert — der Bedarf hängt von Spiel, Wetter und Durst ab.',
      sleepWindow: '9–11 Stunden pro Nacht (feste Abendruhe)',
      movementTone: 'Spielerische, vielfältige Bewegung ohne Druck.',
    },
    teen_13_17: {
      stepRationale: 'Abwechslungsreiche Bewegung mit Freude (Gehen, Sport, Tanzen, Dehnen) wirkt besser als strenge Vorgaben.',
      waterRationale: 'Optionaler Richtwert — auf Durst achten und bei Sport oder Hitze anpassen.',
      sleepWindow: '8–10 Stunden pro Nacht (abends weniger Bildschirm)',
      movementTone: 'Angenehme Alltagsbewegung ohne extreme Vorgaben.',
    },
    senior_65_plus: {
      stepRationale: 'Regelmäßiges, angenehmes Gehen und sanfte Mobilität fördern Beweglichkeit und Wohlbefinden.',
      waterRationale: 'Sanfte Orientierung — abhängig von Klima, Aktivität und ärztlichem Rat.',
      sleepWindow: '7–8 Stunden pro Nacht (konstante Aufwachzeit)',
      movementTone: 'Gelenkschonende Mobilität, Balance, Gehen und Ruhe.',
    },
    young_adult_18_25: {
      stepRationale: 'Ein realistischer, flexibler Richtwert mit Raum für Ruhetage, Studium und wechselnde Termine.',
      waterRationale: 'Optionaler Alltagsrichtwert — abhängig von Aktivität und Temperatur.',
      sleepWindow: '7–9 Stunden pro Nacht',
      movementTone: 'Nachhaltige Bewegung, Haltungspausen und regelmäßige Erholung.',
    },
    adult: {
      stepRationale: 'Moderates tägliches Gehen und Bewegungspausen bringen spürbare Vorteile ohne starre 10k-Pflicht.',
      waterRationale: 'Frei anpassbarer Richtwert nach Wetter und Belastung. Nach Durst trinken.',
      sleepWindow: '7–9 Stunden pro Nacht',
      movementTone: 'Ausgewogene Mobilität, Gehen, leichte Kraft und Erholung.',
    },
  },
  Hausa: {
    child_6_12: {
      stepRationale: 'Yara suna amfana da wasa mai motsa jiki iri-iri fiye da tsauraran ƙa’idojin taku.',
      waterRationale: 'Farawa mai sauƙi — bukatar ruwa tana bambanta da wasa, zafi da ƙishirwa.',
      sleepWindow: 'Awanni 9–11 a dare (hutawa akai-akai)',
      movementTone: 'Motsi mai daɗi da nishaɗi ba tare da matsi ba.',
    },
    teen_13_17: {
      stepRationale: 'Motsa jiki mai daɗi da bambanci (tafiya, wasanni, miƙewa) ya fi dacewa da matasa.',
      waterRationale: 'Manufar tunatarwa — sha ruwa idan kana jin ƙishirwa ko bayan wasa.',
      sleepWindow: 'Awanni 8–10 a dare (rage waya kafin barci)',
      movementTone: 'Motsi na yau da kullum mai daɗi da hutu.',
    },
    senior_65_plus: {
      stepRationale: 'Tafiya cikin nutsuwa da motsa gaɓoɓi a hankali na taimakawa lafiya sosai.',
      waterRationale: 'Tunatarwa mai sauƙi — ya dogara da yanayi da shawarar likita.',
      sleepWindow: 'Awanni 7–8 a dare (daidaitaccen lokacin tashi)',
      movementTone: 'Sassauƙan gaɓoɓi, daidaito, tafiya da hutu.',
    },
    young_adult_18_25: {
      stepRationale: 'Daidaitaccen tsari mai sassauci wanda ke barin sarari don hutu da karatu.',
      waterRationale: 'Ma’aunin yau da kullum — yana canzawa da aiki da yanayin zafi.',
      sleepWindow: 'Awanni 7–9 a dare',
      movementTone: 'Motsi mai ɗorewa, hutun zama da kyawawan dabi’u.',
    },
    adult: {
      stepRationale: 'Tafiya ta yau da kullum da gajerun hutun motsa jiki suna da amfani sosai ba tare da matsi ba.',
      waterRationale: 'Ana iya daidaitawa da yanayi da aiki. Sha ruwa gwargwadon ƙishirwa.',
      sleepWindow: 'Awanni 7–9 a dare',
      movementTone: 'Daidaitaccen motsi, tafiya, ƙarfi mai sauƙi da hutu.',
    },
  },
  العربية: {
    child_6_12: {
      stepRationale: 'يستفيد الأطفال من اللعب النشط المتنوع أكثر من أهداف الخطوات الصارمة، مع التركيز على الحركة الممتعة والراحة.',
      waterRationale: 'نقطة بداية لطيفة — تختلف احتياجات الماء حسب النشاط والطقس والعطش.',
      sleepWindow: '9–11 ساعة ليلاً (روتين استرخاء منتظم)',
      movementTone: 'حركة مرحة ومتنوعة دون أي ضغط.',
    },
    teen_13_17: {
      stepRationale: 'الحركة المتنوعة والممتعة (المشي، الرياضة، الإطالة) هي الأنسب للمراهقين دون قيود صارمة.',
      waterRationale: 'هدف مرجعي اختياري — استمع لعطشك وعدّله حسب الرياضة والطقس.',
      sleepWindow: '8–10 ساعات ليلاً (تقليل الشاشات قبل النوم)',
      movementTone: 'حركة يومية ممتعة واستشفاء متوازن دون مبالغة.',
    },
    senior_65_plus: {
      stepRationale: 'المشي المنتظم والمريح والمرونة اللطيفة تدعم صحة المفاصل والتوازن. كل حركة يومية ذات قيمة.',
      waterRationale: 'تذكير لطيف — تعتمد الاحتياجات على المناخ والنشاط وإرشادات طبيبك.',
      sleepWindow: '7–8 ساعات ليلاً (وقت استيقاظ ثابت)',
      movementTone: 'مرونة مريحة للمفاصل، توازن، مشي واستشفاء هادئ.',
    },
    young_adult_18_25: {
      stepRationale: 'أساس يومي واقعي ومرن يترك مساحة لأيام الراحة والدراسة والجداول المتغيرة.',
      waterRationale: 'مرجع يومي اختياري — يتغير الاحتياج حسب النشاط ودرجة الحرارة.',
      sleepWindow: '7–9 ساعات ليلاً',
      movementTone: 'حركة مستدامة واستراحات للوضعية واستشفاء منتظم.',
    },
    adult: {
      stepRationale: 'المشي اليومي المعتدل واستراحات الحركة المنتظمة تمنح فوائد كبيرة دون مطاردة أرقام عشوائية.',
      waterRationale: 'أساس قابل للتخصيص بحرية حسب الطقس والمجهود. اشرب عند العطش.',
      sleepWindow: '7–9 ساعات ليلاً',
      movementTone: 'مرونة متوازنة، مشي، قوة خفيفة واستشفاء.',
    },
  },
};

const RECENT_STEP_RATIONALE: Record<AppLanguage, (avgStr: string) => string> = {
  English: (avg) => `Suggested gently around your recent average (~${avg} steps/day) so it stays realistic and sustainable.`,
  Español: (avg) => `Sugerencia suave basada en tu promedio reciente (~${avg} pasos/día) para mantenerlo realista.`,
  Français: (avg) => `Suggestion douce basée sur votre moyenne récente (~${avg} pas/jour) pour rester réaliste.`,
  Deutsch: (avg) => `Sanft an deinem letzten Schnitt (~${avg} Schritte/Tag) orientiert, damit es realistisch bleibt.`,
  Hausa: (avg) => `An ba da shawara gwargwadon matsakaicinka na baya (~taku ${avg}/rana) don ya zama mai sauƙin cimmawa.`,
  العربية: (avg) => `مقترح بلطف وفق متوسطك الأخير (~${avg} خطوة/يوم) ليبقى واقعياً وقابلاً للاستمرار.`,
};

/**
 * Generates gentle, customizable wellness suggestions informed by age range and
 * recent patterns. Never prescribes medical targets or auto-escalates daily.
 */
export function getPersonalizedWellnessGuidance(
  profile: Pick<WellnessProfile, 'ageRange' | 'activityLevel'>,
  recentAvgSteps: number | null = null,
  lang: AppLanguage = 'English'
): WellnessGuidance {
  const { ageRange, activityLevel } = profile;
  const levelOffset = activityLevel === 'gentle' ? -1200 : activityLevel === 'active' ? 1200 : 0;

  let baseRange: [number, number];
  let baseSteps: number;
  let waterMl: number;
  let recIds: string[];
  let isYouth = false;
  let copyBucket: 'child_6_12' | 'teen_13_17' | 'senior_65_plus' | 'young_adult_18_25' | 'adult' = 'adult';

  switch (ageRange) {
    case 'child_6_12':
      isYouth = true;
      baseRange = [6000, 10000];
      baseSteps = 8000;
      waterMl = 1400;
      recIds = ['act_morning_mobility', 'act_movement_break', 'act_evening_relax'];
      copyBucket = 'child_6_12';
      break;
    case 'teen_13_17':
      isYouth = true;
      baseRange = [6500, 10000];
      baseSteps = 8000;
      waterMl = 1800;
      recIds = ['act_morning_mobility', 'act_beginner_stretch', 'act_movement_break', 'act_evening_relax'];
      copyBucket = 'teen_13_17';
      break;
    case 'senior_65_plus':
      baseRange = [3500, 7000];
      baseSteps = 5000;
      waterMl = 1600;
      recIds = ['act_morning_mobility', 'act_beginner_stretch', 'act_evening_relax'];
      copyBucket = 'senior_65_plus';
      break;
    case 'young_adult_18_25':
      baseRange = [5500, 9000];
      baseSteps = 7500;
      waterMl = 2000;
      recIds = ['act_morning_mobility', 'act_beginner_stretch', 'act_movement_break', 'act_evening_relax'];
      copyBucket = 'young_adult_18_25';
      break;
    case 'adult_26_64':
    case 'prefer_not':
    default:
      baseRange = [5000, 8500];
      baseSteps = 7000;
      waterMl = 2000;
      recIds = ['act_morning_mobility', 'act_beginner_stretch', 'act_movement_break', 'act_evening_relax'];
      copyBucket = 'adult';
      break;
  }

  const copy = (WELLNESS_GUIDANCE_COPY[lang] ?? WELLNESS_GUIDANCE_COPY.English)[copyBucket];
  let stepRationale = copy.stepRationale;
  let suggested = Math.max(2000, baseSteps + levelOffset);

  // Anchor gently near recent actual habit (never force a big jump!)
  if (recentAvgSteps !== null && recentAvgSteps > 0) {
    const gentleNext = Math.round((recentAvgSteps + 500) / 250) * 250;
    if (recentAvgSteps < suggested * 0.6) {
      suggested = Math.max(2000, Math.min(suggested, gentleNext));
      stepRationale = (RECENT_STEP_RATIONALE[lang] ?? RECENT_STEP_RATIONALE.English)(
        formatLocaleNumber(lang, recentAvgSteps)
      );
    }
  }

  return {
    suggestedStepRange: [Math.max(2000, baseRange[0] + levelOffset), Math.max(3500, baseRange[1] + levelOffset)],
    suggestedStepGoal: suggested,
    stepRationale,
    suggestedWaterMl: Math.max(1000, Math.min(3500, waterMl + (activityLevel === 'active' ? 250 : 0))),
    waterRationale: copy.waterRationale,
    suggestedSleepWindow: copy.sleepWindow,
    movementTone: copy.movementTone,
    recommendedActivityIds: recIds,
    isYouth,
  };
}

/* ---------- 2. Water & Hydration Logs ---------- */

export const WATER_SERVING_PRESETS = [
  { id: 'sip', label: 'Small glass', ml: 150 },
  { id: 'glass', label: 'Glass', ml: 250 },
  { id: 'mug', label: 'Large cup', ml: 350 },
  { id: 'bottle', label: 'Bottle', ml: 500 },
] as const;

export interface WaterEntryItem {
  id: string;
  amountMl: number;
  loggedAt: string; // ISO
}

export interface WaterLog {
  /** Deterministic ID: entryDate (YYYY-MM-DD) */
  id: string;
  userId: string;
  entryDate: string; // YYYY-MM-DD
  totalMl: number;
  goalMl: number;
  entries: WaterEntryItem[]; // capped <= 40
  updatedAt: string;
}

export function formatWaterVolume(ml: number, unit: 'ml' | 'oz' = 'ml'): string {
  if (unit === 'oz') return `${Math.round(ml / 29.5735)} oz`;
  if (ml >= 1000) return `${(ml / 1000).toFixed(ml % 1000 === 0 ? 1 : 2).replace(/\.?0+$/, '')} L`;
  return `${Math.round(ml)} ml`;
}

export function calculateWeeklyWaterSummary(logs: WaterLog[], todayKey: string, goalMl: number) {
  const map = new Map<string, WaterLog>();
  for (const l of logs) map.set(l.entryDate, l);

  const days: Array<{ date: string; totalMl: number; goalMl: number; pct: number }> = [];
  let sum = 0;
  let loggedDays = 0;
  for (let i = 6; i >= 0; i--) {
    const date = addDays(todayKey, -i);
    const l = map.get(date);
    const total = l?.totalMl ?? 0;
    const target = l?.goalMl || goalMl || 2000;
    days.push({
      date,
      totalMl: total,
      goalMl: target,
      pct: Math.min(100, Math.round((total / Math.max(250, target)) * 100)),
    });
    if (total > 0) {
      sum += total;
      loggedDays += 1;
    }
  }
  return {
    days,
    averageLoggedMl: loggedDays > 0 ? Math.round(sum / loggedDays) : null,
    loggedDays,
  };
}

/* ---------- 3. Step Counter & Personal Activity Logs ---------- */

export type StepDataSource = 'manual' | 'device_motion' | 'healthkit' | 'health_connect';

export interface StepLog {
  /** Deterministic ID: entryDate (YYYY-MM-DD) */
  id: string;
  userId: string;
  entryDate: string; // YYYY-MM-DD
  steps: number;
  goalSteps: number;
  distanceMeters: number;
  source: StepDataSource;
  /** Deduplication key preventing double-counting from overlapping source syncs */
  dedupeKey: string;
  updatedAt: string;
}

export function estimateDistanceMeters(steps: number): number {
  return Math.max(0, Math.round(steps * 0.76));
}

export function formatDistanceKm(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

/**
 * Prevents duplicate step counting when importing from overlapping sources.
 * Authoritative native sources (healthkit / health_connect) replace manual/motion for the same day.
 * Same-source readings keep the latest higher cumulative total instead of summing twice.
 */
export function mergeStepReading(existing: StepLog | null, incoming: StepLog): StepLog {
  if (!existing) return incoming;
  if (existing.dedupeKey === incoming.dedupeKey && existing.steps === incoming.steps) {
    return existing;
  }
  const priority: Record<StepDataSource, number> = {
    manual: 1,
    device_motion: 2,
    healthkit: 3,
    health_connect: 3,
  };
  const exP = priority[existing.source];
  const inP = priority[incoming.source];

  if (inP > exP) return incoming;
  if (inP < exP) return existing;
  // Same priority: never add overlapping daily totals together
  return incoming.steps >= existing.steps || incoming.source === 'manual' ? incoming : existing;
}

export function calculateStepTrends(logs: StepLog[], todayKey: string, defaultGoal: number, days = 7) {
  const byDate = new Map<string, StepLog>();
  for (const l of logs) byDate.set(l.entryDate, l);

  const series: Array<{ date: string; steps: number; goal: number; source: StepDataSource | null }> = [];
  let total = 0;
  let activeDays = 0;

  for (let i = days - 1; i >= 0; i--) {
    const date = addDays(todayKey, -i);
    const l = byDate.get(date);
    const steps = l?.steps ?? 0;
    series.push({
      date,
      steps,
      goal: l?.goalSteps || defaultGoal,
      source: l?.source ?? null,
    });
    if (steps > 0) {
      total += steps;
      activeDays += 1;
    }
  }

  return {
    series,
    totalSteps: total,
    averageSteps: activeDays > 0 ? Math.round(total / activeDays) : null,
    activeDays,
  };
}

/* ---------- 4. Sleep & Bedtime Routine Logs ---------- */

export type SleepDataSource = 'manual' | 'device';

export interface SleepLog {
  /** Deterministic ID: entryDate (YYYY-MM-DD, date woke up) */
  id: string;
  userId: string;
  entryDate: string;
  bedtime: string; // HH:MM
  wakeTime: string; // HH:MM
  durationMinutes: number;
  windDownCompleted: boolean;
  source: SleepDataSource;
  note: string;
  updatedAt: string;
}

export function calculateSleepDurationMinutes(bedtimeHHMM: string, wakeHHMM: string): number {
  const [bh, bm] = bedtimeHHMM.split(':').map(Number);
  const [wh, wm] = wakeHHMM.split(':').map(Number);
  if (![bh, bm, wh, wm].every(Number.isFinite)) return 0;
  const bMin = bh * 60 + bm;
  let wMin = wh * 60 + wm;
  if (wMin <= bMin) wMin += 24 * 60;
  return Math.max(0, Math.min(18 * 60, wMin - bMin));
}

export function formatSleepDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export function calculateSleepConsistency(logs: SleepLog[], todayKey: string, days = 7) {
  const byDate = new Map<string, SleepLog>();
  for (const l of logs) byDate.set(l.entryDate, l);

  let totalMin = 0;
  let count = 0;
  let windDowns = 0;
  const series: Array<{ date: string; log: SleepLog | null }> = [];
  for (let i = days - 1; i >= 0; i--) {
    const date = addDays(todayKey, -i);
    const l = byDate.get(date) ?? null;
    series.push({ date, log: l });
    if (l) {
      totalMin += l.durationMinutes;
      count += 1;
      if (l.windDownCompleted) windDowns += 1;
    }
  }
  return {
    series,
    averageMinutes: count > 0 ? Math.round(totalMin / count) : null,
    loggedNights: count,
    windDownCount: windDowns,
  };
}

/* ---------- 5. Curated Everyday Essentials Library ---------- */

export type EssentialCategory = 'water' | 'exercise' | 'sleep' | 'hygiene';

export interface EverydayEssential {
  id: string;
  category: EssentialCategory;
  name: string;
  description: string;
  period: DailyPeriod;
  habitCategoryId: HabitCategoryId;
  icon: HabitIconName;
  habitType: 'check' | 'quantity' | 'duration';
  targetValue: number;
  targetUnit: string;
  suggestedReminderTime: string | null;
  linkedActivityId?: string;
}

export const EVERYDAY_ESSENTIALS: EverydayEssential[] = [
  // Water & Hydration
  {
    id: 'ess_water_morning',
    category: 'water',
    name: 'morning glass of water',
    description: 'Start the day with a comfortable glass of water after waking.',
    period: 'morning',
    habitCategoryId: 'hydration',
    icon: 'droplets',
    habitType: 'check',
    targetValue: 1,
    targetUnit: 'glass',
    suggestedReminderTime: '07:30',
  },
  {
    id: 'ess_water_checkin',
    category: 'water',
    name: 'midday hydration check-in',
    description: 'Pause briefly and drink water if you are thirsty.',
    period: 'afternoon',
    habitCategoryId: 'hydration',
    icon: 'droplets',
    habitType: 'check',
    targetValue: 1,
    targetUnit: 'check-in',
    suggestedReminderTime: '14:00',
  },
  {
    id: 'ess_water_daily',
    category: 'water',
    name: 'drink water through the day',
    description: 'Build steady hydration habits aligned with your personal goal.',
    period: 'afternoon',
    habitCategoryId: 'hydration',
    icon: 'droplets',
    habitType: 'quantity',
    targetValue: 8,
    targetUnit: 'glasses',
    suggestedReminderTime: null,
  },

  // Exercise & Movement
  {
    id: 'ess_morning_stretch',
    category: 'exercise',
    name: 'morning mobility & stretch',
    description: 'Gentle 5-minute joint mobility to wake up comfortably.',
    period: 'morning',
    habitCategoryId: 'activity',
    icon: 'sun',
    habitType: 'duration',
    targetValue: 5,
    targetUnit: 'min',
    suggestedReminderTime: '07:45',
    linkedActivityId: 'act_morning_mobility',
  },
  {
    id: 'ess_daily_walk',
    category: 'exercise',
    name: 'daily walk',
    description: 'An unhurried walk outdoors or around your space.',
    period: 'afternoon',
    habitCategoryId: 'activity',
    icon: 'footprints',
    habitType: 'duration',
    targetValue: 20,
    targetUnit: 'min',
    suggestedReminderTime: '13:00',
    linkedActivityId: 'act_movement_break',
  },
  {
    id: 'ess_beginner_strength',
    category: 'exercise',
    name: 'beginner movement session',
    description: 'Easy bodyweight exercises with clear safety guidance.',
    period: 'afternoon',
    habitCategoryId: 'activity',
    icon: 'dumbbell',
    habitType: 'duration',
    targetValue: 15,
    targetUnit: 'min',
    suggestedReminderTime: null,
    linkedActivityId: 'act_beginner_stretch',
  },
  {
    id: 'ess_evening_relax',
    category: 'exercise',
    name: 'evening relaxation stretch',
    description: 'Slow stretching and calm breathing to unwind tension.',
    period: 'evening',
    habitCategoryId: 'mindfulness',
    icon: 'leaf',
    habitType: 'duration',
    targetValue: 6,
    targetUnit: 'min',
    suggestedReminderTime: '21:15',
    linkedActivityId: 'act_evening_relax',
  },

  // Sleep & Bedtime
  {
    id: 'ess_sleep_prepare',
    category: 'sleep',
    name: 'prepare for bed',
    description: 'Tidy your bedside, dim lighting, and settle into quiet mode.',
    period: 'evening',
    habitCategoryId: 'sleep',
    icon: 'moon',
    habitType: 'check',
    targetValue: 1,
    targetUnit: 'routine',
    suggestedReminderTime: '21:45',
  },
  {
    id: 'ess_sleep_screens',
    category: 'sleep',
    name: 'reduce screens before bed',
    description: 'Set devices aside or lower brightness 30–60 minutes before sleep.',
    period: 'evening',
    habitCategoryId: 'digital_wellbeing',
    icon: 'smartphone-off',
    habitType: 'check',
    targetValue: 1,
    targetUnit: 'night',
    suggestedReminderTime: '22:00',
  },
  {
    id: 'ess_tomorrow_priorities',
    category: 'sleep',
    name: 'set tomorrow’s priorities',
    description: 'Write down 1–3 calm priorities so your mind can rest.',
    period: 'evening',
    habitCategoryId: 'productivity',
    icon: 'pen-line',
    habitType: 'check',
    targetValue: 1,
    targetUnit: 'note',
    suggestedReminderTime: '21:30',
  },
  {
    id: 'ess_consistent_sleep',
    category: 'sleep',
    name: 'steady sleep schedule',
    description: 'Aim to head to bed and wake around your preferred window.',
    period: 'evening',
    habitCategoryId: 'sleep',
    icon: 'clock',
    habitType: 'check',
    targetValue: 1,
    targetUnit: 'night',
    suggestedReminderTime: '22:15',
  },

  // Personal Hygiene (age-appropriate, zero appearance pressure)
  {
    id: 'ess_hygiene_am',
    category: 'hygiene',
    name: 'morning hygiene routine',
    description: 'Wash face, freshen up, and feel ready for the day.',
    period: 'morning',
    habitCategoryId: 'mindfulness',
    icon: 'sparkles',
    habitType: 'check',
    targetValue: 1,
    targetUnit: 'routine',
    suggestedReminderTime: '07:15',
  },
  {
    id: 'ess_brush_am',
    category: 'hygiene',
    name: 'brush teeth (morning)',
    description: 'Two gentle minutes for clean, comfortable oral care.',
    period: 'morning',
    habitCategoryId: 'mindfulness',
    icon: 'check-circle',
    habitType: 'duration',
    targetValue: 2,
    targetUnit: 'min',
    suggestedReminderTime: '07:20',
  },
  {
    id: 'ess_brush_pm',
    category: 'hygiene',
    name: 'brush teeth (evening)',
    description: 'Finish the evening with a calm two-minute brush.',
    period: 'evening',
    habitCategoryId: 'mindfulness',
    icon: 'check-circle',
    habitType: 'duration',
    targetValue: 2,
    targetUnit: 'min',
    suggestedReminderTime: '22:00',
  },
  {
    id: 'ess_shower',
    category: 'hygiene',
    name: 'shower & reset',
    description: 'A refreshing wash after activity or before unwinding.',
    period: 'evening',
    habitCategoryId: 'mindfulness',
    icon: 'droplets',
    habitType: 'check',
    targetValue: 1,
    targetUnit: 'routine',
    suggestedReminderTime: null,
  },
  {
    id: 'ess_skincare',
    category: 'hygiene',
    name: 'simple skincare',
    description: 'Gentle cleanse or moisturizer for everyday skin comfort.',
    period: 'evening',
    habitCategoryId: 'mindfulness',
    icon: 'leaf',
    habitType: 'check',
    targetValue: 1,
    targetUnit: 'routine',
    suggestedReminderTime: null,
  },
  {
    id: 'ess_haircare',
    category: 'hygiene',
    name: 'hair care',
    description: 'Brush, detangle, or follow your regular hair routine.',
    period: 'morning',
    habitCategoryId: 'mindfulness',
    icon: 'sparkles',
    habitType: 'check',
    targetValue: 1,
    targetUnit: 'routine',
    suggestedReminderTime: null,
  },
  {
    id: 'ess_handwashing',
    category: 'hygiene',
    name: 'handwashing check-ins',
    description: 'Wash hands thoroughly before meals and after coming home.',
    period: 'afternoon',
    habitCategoryId: 'mindfulness',
    icon: 'check-circle',
    habitType: 'check',
    targetValue: 1,
    targetUnit: 'habit',
    suggestedReminderTime: null,
  },
];

/* ---------- 6. Exercise Library & Guided Activities ---------- */

export type ExerciseCategory =
  | 'morning_stretch'
  | 'beginner_bodyweight'
  | 'walking'
  | 'mobility'
  | 'flexibility'
  | 'core'
  | 'recovery'
  | 'general_fitness';

export type PoseIllustrationKey =
  | 'neck_rolls'
  | 'shoulder_circles'
  | 'cat_cow'
  | 'overhead_reach'
  | 'walking'
  | 'chair_squat'
  | 'wall_pushup'
  | 'hamstring_stretch'
  | 'child_pose'
  | 'breathing';

export interface ExerciseGuide {
  id: string;
  name: string;
  category: ExerciseCategory;
  shortDescription: string;
  instructions: string[];
  difficulty: 'Beginner' | 'Gentle' | 'Moderate';
  durationSec: number;
  repsLabel: string;
  safetyGuidance: string;
  illustration: PoseIllustrationKey;
  youthFriendly: boolean;
  seniorFriendly: boolean;
}

export const EXERCISE_CATEGORY_LABELS: Record<ExerciseCategory, string> = {
  morning_stretch: 'Morning stretches',
  beginner_bodyweight: 'Beginner bodyweight',
  walking: 'Walking',
  mobility: 'Mobility',
  flexibility: 'Flexibility',
  core: 'Core',
  recovery: 'Recovery & relaxation',
  general_fitness: 'General fitness',
};

export const EXERCISE_LIBRARY: ExerciseGuide[] = [
  {
    id: 'ex_neck_release',
    name: 'Slow neck release',
    category: 'morning_stretch',
    shortDescription: 'Gently eases stiffness in the neck and upper shoulders.',
    instructions: [
      'Sit or stand tall with relaxed shoulders away from your ears.',
      'Slowly tilt your right ear toward your right shoulder and hold comfortably.',
      'Return to center, then gently tilt toward the left side.',
      'Keep breathing evenly throughout — never force the stretch.',
    ],
    difficulty: 'Gentle',
    durationSec: 60,
    repsLabel: '20s each side',
    safetyGuidance: 'Stop right away if you feel any pinching or dizziness.',
    illustration: 'neck_rolls',
    youthFriendly: true,
    seniorFriendly: true,
  },
  {
    id: 'ex_shoulder_circles',
    name: 'Shoulder rolls',
    category: 'mobility',
    shortDescription: 'Opens the upper back and resets posture after sitting.',
    instructions: [
      'Let your arms hang loosely beside your body.',
      'Lift both shoulders up slowly, draw them back, and let them drop down.',
      'Repeat in smooth circles backward, then switch directions forward.',
    ],
    difficulty: 'Gentle',
    durationSec: 60,
    repsLabel: '8 rolls each way',
    safetyGuidance: 'Keep circles small if your shoulders feel tight.',
    illustration: 'shoulder_circles',
    youthFriendly: true,
    seniorFriendly: true,
  },
  {
    id: 'ex_overhead_reach',
    name: 'Side reach & lengthen',
    category: 'flexibility',
    shortDescription: 'Stretches the sides of your torso and encourages deep breathing.',
    instructions: [
      'Stand with feet hip-width apart (or sit firmly on a sturdy chair).',
      'Raise one arm gently overhead and lean slightly to the opposite side.',
      'Hold for 2 slow breaths, return tall, and switch sides.',
    ],
    difficulty: 'Beginner',
    durationSec: 60,
    repsLabel: '3 reaches each side',
    safetyGuidance: 'Avoid arching your lower back; keep your ribcage comfortable.',
    illustration: 'overhead_reach',
    youthFriendly: true,
    seniorFriendly: true,
  },
  {
    id: 'ex_cat_cow',
    name: 'Cat-cow spine glide',
    category: 'mobility',
    shortDescription: 'Gentle wave motion through the spine on a mat or seated.',
    instructions: [
      'Start on hands and knees (or seated with hands on knees).',
      'Inhale: soften your belly down slightly and lift your chest forward.',
      'Exhale: gently round your spine and tuck your chin comfortably.',
      'Move slowly at your breathing pace.',
    ],
    difficulty: 'Beginner',
    durationSec: 75,
    repsLabel: '6–8 slow cycles',
    safetyGuidance: 'Place a folded towel under knees if kneeling feels uncomfortable.',
    illustration: 'cat_cow',
    youthFriendly: true,
    seniorFriendly: true,
  },
  {
    id: 'ex_chair_squat',
    name: 'Sit-to-stand squat',
    category: 'beginner_bodyweight',
    shortDescription: 'Builds everyday leg strength using a sturdy chair for support.',
    instructions: [
      'Stand right in front of a sturdy chair with feet shoulder-width apart.',
      'Hinge your hips gently back until you lightly touch the seat.',
      'Press evenly through your feet to stand back up tall.',
    ],
    difficulty: 'Beginner',
    durationSec: 60,
    repsLabel: '8–10 calm reps',
    safetyGuidance: 'Use armrests if needed and skip if knees hurt.',
    illustration: 'chair_squat',
    youthFriendly: true,
    seniorFriendly: true,
  },
  {
    id: 'ex_wall_pushup',
    name: 'Wall push-up',
    category: 'beginner_bodyweight',
    shortDescription: 'Joint-friendly upper body and core activation.',
    instructions: [
      'Stand facing a clear wall and place palms flat at chest height.',
      'Keep your body in a gentle straight line and bend elbows slowly.',
      'Press smoothly back to the starting position.',
    ],
    difficulty: 'Beginner',
    durationSec: 60,
    repsLabel: '8–12 controlled reps',
    safetyGuidance: 'Step closer to the wall for an easier angle.',
    illustration: 'wall_pushup',
    youthFriendly: true,
    seniorFriendly: true,
  },
  {
    id: 'ex_easy_walk',
    name: 'Easy pace walk',
    category: 'walking',
    shortDescription: 'A relaxed reset walk for circulation and mental clarity.',
    instructions: [
      'Choose a comfortable, conversational pace.',
      'Let your shoulders drop and swing your arms naturally.',
      'Notice your footing and enjoy a brief pause from screens.',
    ],
    difficulty: 'Gentle',
    durationSec: 180,
    repsLabel: '3–10 minutes',
    safetyGuidance: 'Wear supportive shoes and stay mindful of uneven surfaces.',
    illustration: 'walking',
    youthFriendly: true,
    seniorFriendly: true,
  },
  {
    id: 'ex_hamstring_stretch',
    name: 'Seated hamstring stretch',
    category: 'flexibility',
    shortDescription: 'Relieves tightness in the back of the legs safely.',
    instructions: [
      'Sit near the front edge of a chair and extend one leg out with heel down.',
      'Keep your back tall and hinge slightly forward from the hips.',
      'Hold until you feel a mild stretch, then switch legs.',
    ],
    difficulty: 'Gentle',
    durationSec: 70,
    repsLabel: '30s each leg',
    safetyGuidance: 'Keep a soft bend in your knee; never bounce.',
    illustration: 'hamstring_stretch',
    youthFriendly: true,
    seniorFriendly: true,
  },
  {
    id: 'ex_core_march',
    name: 'Seated or standing march',
    category: 'core',
    shortDescription: 'Light core engagement and gentle balance rhythm.',
    instructions: [
      'Stand tall beside a counter for support, or sit upright on a chair.',
      'Lift one knee gently toward hip height while bracing softly through your middle.',
      'Lower slowly and alternate legs with steady breathing.',
    ],
    difficulty: 'Beginner',
    durationSec: 60,
    repsLabel: '10 slow lifts per side',
    safetyGuidance: 'Keep a chair or wall within reach if working on balance.',
    illustration: 'walking',
    youthFriendly: true,
    seniorFriendly: true,
  },
  {
    id: 'ex_child_pose',
    name: 'Restful child’s pose',
    category: 'recovery',
    shortDescription: 'Quiet back and shoulder rest to calm the nervous system.',
    instructions: [
      'Kneel softly (or fold forward with forearms resting on a table while seated).',
      'Let your forehead and shoulders relax downward.',
      'Take slow, unhurried breaths into the back of your ribs.',
    ],
    difficulty: 'Gentle',
    durationSec: 90,
    repsLabel: '6–8 slow breaths',
    safetyGuidance: 'Use a pillow under knees or do the seated table variation.',
    illustration: 'child_pose',
    youthFriendly: true,
    seniorFriendly: true,
  },
  {
    id: 'ex_calm_breathing',
    name: '4–4–6 evening breath',
    category: 'recovery',
    shortDescription: 'Slow exhale rhythm that helps signal wind-down time.',
    instructions: [
      'Rest one hand lightly on your belly.',
      'Inhale quietly through your nose for 4 seconds.',
      'Pause comfortably, then exhale slowly for 6 seconds.',
    ],
    difficulty: 'Gentle',
    durationSec: 90,
    repsLabel: '5 calm cycles',
    safetyGuidance: 'Shorten the counts anytime if holding feels strained.',
    illustration: 'breathing',
    youthFriendly: true,
    seniorFriendly: true,
  },
  {
    id: 'ex_balanced_energy',
    name: 'Full-body wake-up flow',
    category: 'general_fitness',
    shortDescription: 'Light combination of reaching, stepping, and posture resets.',
    instructions: [
      'March lightly in place for 30 seconds.',
      'Reach both arms gently up and open wide to the sides.',
      'Roll your shoulders back and settle into a calm standing posture.',
    ],
    difficulty: 'Moderate',
    durationSec: 90,
    repsLabel: '2 easy rounds',
    safetyGuidance: 'Move only through comfortable ranges; rest whenever you like.',
    illustration: 'overhead_reach',
    youthFriendly: true,
    seniorFriendly: false,
  },
];

export interface GuidedActivity {
  id: string;
  title: string;
  subtitle: string;
  period: DailyPeriod;
  difficulty: 'Gentle' | 'Beginner';
  exerciseIds: string[];
  linkedHabitName: string;
}

export const GUIDED_ACTIVITIES: GuidedActivity[] = [
  {
    id: 'act_morning_mobility',
    title: '5-minute morning mobility',
    subtitle: 'Wake up joints gently before the day gets busy.',
    period: 'morning',
    difficulty: 'Gentle',
    exerciseIds: ['ex_neck_release', 'ex_shoulder_circles', 'ex_overhead_reach', 'ex_cat_cow'],
    linkedHabitName: 'morning mobility & stretch',
  },
  {
    id: 'act_beginner_stretch',
    title: 'Beginner stretching routine',
    subtitle: 'Unhurried head-to-toe flexibility for everyday comfort.',
    period: 'afternoon',
    difficulty: 'Beginner',
    exerciseIds: ['ex_shoulder_circles', 'ex_overhead_reach', 'ex_hamstring_stretch', 'ex_child_pose'],
    linkedHabitName: 'beginner movement session',
  },
  {
    id: 'act_movement_break',
    title: 'Simple movement break',
    subtitle: 'Short reset between desk, study, or screen sessions.',
    period: 'afternoon',
    difficulty: 'Gentle',
    exerciseIds: ['ex_neck_release', 'ex_wall_pushup', 'ex_core_march', 'ex_easy_walk'],
    linkedHabitName: 'daily walk',
  },
  {
    id: 'act_evening_relax',
    title: 'Evening relaxation routine',
    subtitle: 'Soft stretches and slow breathing before bed.',
    period: 'evening',
    difficulty: 'Gentle',
    exerciseIds: ['ex_cat_cow', 'ex_hamstring_stretch', 'ex_child_pose', 'ex_calm_breathing'],
    linkedHabitName: 'evening relaxation stretch',
  },
];

export function resolveGuidedActivitySteps(activity: GuidedActivity): ExerciseGuide[] {
  return activity.exerciseIds
    .map((id) => EXERCISE_LIBRARY.find((e) => e.id === id))
    .filter((e): e is ExerciseGuide => Boolean(e));
}

export function getGuidedActivityTotalMinutes(activity: GuidedActivity): number {
  const sec = resolveGuidedActivitySteps(activity).reduce((sum, s) => sum + s.durationSec, 0);
  return Math.max(1, Math.round(sec / 60));
}

/* ---------- 7. Daily Routine Builder Period Bucketing ---------- */

export function inferHabitPeriod(habit: Habit): DailyPeriod {
  if (habit.scheduleConfig.timeOfDay === 'morning') return 'morning';
  if (habit.scheduleConfig.timeOfDay === 'afternoon') return 'afternoon';
  if (habit.scheduleConfig.timeOfDay === 'evening') return 'evening';
  const t = habit.reminderTime ?? habit.scheduleConfig.reminderTime;
  if (t && /^\d{2}:\d{2}$/.test(t)) {
    const h = Number(t.slice(0, 2));
    if (h < 12) return 'morning';
    if (h < 17) return 'afternoon';
    return 'evening';
  }
  if (habit.categoryId === 'sleep') return 'evening';
  return 'morning';
}

/* ---------- 8. Shared Native Widget Snapshot Contract ---------- */

export interface HabimoraWidgetSnapshot {
  schemaVersion: 1;
  generatedAt: string;
  dateKey: string;
  dailyProgress: {
    completed: number;
    total: number;
    percentage: number | null;
    currentStreak: number;
  };
  nextHabits: Array<{
    id: string;
    name: string;
    completed: boolean;
    deepLink: string;
  }>;
  water: {
    loggedMl: number;
    goalMl: number;
    pct: number;
    deepLink: string;
  };
  steps: {
    count: number;
    goal: number;
    source: StepDataSource | 'unavailable';
    pct: number;
    deepLink: string;
  };
  /** Strictly privacy-safe: never includes medication names or dosages on lock screen */
  medication: {
    hasUpcomingOrDue: boolean;
    status: 'none' | 'upcoming' | 'due' | 'done';
    nextTimeLabel: string | null;
    countPending: number;
    deepLink: string;
  };
  sleep: {
    targetBedtime: string;
    windDownDone: boolean;
    deepLink: string;
  };
}

export function buildWidgetSnapshot(params: {
  dateKey: string;
  dailyProgress: DailyProgressSummary;
  currentStreak: number;
  todayHabits: Array<{ id: string; name: string; completed: boolean }>;
  waterMl: number;
  waterGoalMl: number;
  stepsCount: number;
  stepsGoal: number;
  stepsSource: StepDataSource | 'unavailable';
  todayHealthSlots: ScheduledDoseSlot[];
  preferredBedtime: string;
  windDownDone: boolean;
}): HabimoraWidgetSnapshot {
  const pendingSlots = params.todayHealthSlots.filter(
    (s) => s.state === 'due' || s.state === 'upcoming'
  );
  const hasDue = pendingSlots.some((s) => s.state === 'due');
  const nextSlot = pendingSlots.find((s) => s.state === 'due') ?? pendingSlots[0] ?? null;
  const allHealthDone =
    params.todayHealthSlots.length > 0 &&
    pendingSlots.length === 0 &&
    params.todayHealthSlots.every((s) => s.state === 'taken' || s.state === 'skipped');

  return {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    dateKey: params.dateKey,
    dailyProgress: {
      completed: params.dailyProgress.completedCount,
      total: params.dailyProgress.scheduledCount,
      percentage: params.dailyProgress.percentage,
      currentStreak: params.currentStreak,
    },
    nextHabits: params.todayHabits.slice(0, 4).map((h) => ({
      id: h.id,
      name: h.name,
      completed: h.completed,
      deepLink: `habimora://today?habit=${encodeURIComponent(h.id)}`,
    })),
    water: {
      loggedMl: params.waterMl,
      goalMl: params.waterGoalMl,
      pct: Math.min(100, Math.round((params.waterMl / Math.max(250, params.waterGoalMl)) * 100)),
      deepLink: 'habimora://health?tab=hydration',
    },
    steps: {
      count: params.stepsCount,
      goal: params.stepsGoal,
      source: params.stepsSource,
      pct: Math.min(100, Math.round((params.stepsCount / Math.max(500, params.stepsGoal)) * 100)),
      deepLink: 'habimora://health?tab=activity',
    },
    medication: {
      hasUpcomingOrDue: pendingSlots.length > 0,
      status: hasDue ? 'due' : pendingSlots.length > 0 ? 'upcoming' : allHealthDone ? 'done' : 'none',
      nextTimeLabel: nextSlot?.scheduledTime === 'as_needed' ? 'As needed' : nextSlot?.scheduledTime ?? null,
      countPending: pendingSlots.length,
      deepLink: 'habimora://health?tab=meds',
    },
    sleep: {
      targetBedtime: params.preferredBedtime,
      windDownDone: params.windDownDone,
      deepLink: 'habimora://health?tab=sleep',
    },
  };
}
