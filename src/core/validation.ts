/**
 * Validation constants synced verbatim with firebase-blueprint.json & firestore.rules.
 * Used by both frontend form hooks and backend sanitization.
 */

export const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;
export const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
export const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

export const LIMITS = {
  DISPLAY_NAME_MAX: 80,
  HABIT_NAME_MIN: 1,
  HABIT_NAME_MAX: 80,
  HABIT_DESC_MAX: 320,
  HABIT_REASON_MAX: 240,
  TARGET_UNIT_MAX: 24,
  TARGET_VALUE_MIN: 1,
  TARGET_VALUE_MAX: 10000,
  NOTE_MAX: 500,
  MAX_GOALS: 12,
  SORT_ORDER_MAX: 10000,
  AI_REVIEW_TEXT_MAX: 1200,
  CHAT_MESSAGE_MAX: 2000,
  WORKOUT_NAME_MAX: 80,
  WORKOUT_DESC_MAX: 300,
  WORKOUT_EXERCISES_MAX: 40,
  WORKOUT_SETS_MAX: 30,
  WORKOUT_WEIGHT_KG_MAX: 1000,
  WORKOUT_REPS_MAX: 2000,
  WORKOUT_DURATION_SEC_MAX: 43200,
  WORKOUT_DISTANCE_KM_MAX: 500,
} as const;

export function sanitizeText(input: string, maxLength: number): string {
  return input.trim().slice(0, maxLength);
}

export function isValidEntityId(id: string): boolean {
  return typeof id === 'string' && id.length > 0 && id.length <= 128 && ID_PATTERN.test(id);
}

export function validateHabitInput(data: {
  name: string;
  targetValue: number;
  targetUnit: string;
  description?: string;
  reason?: string;
  reminderTime?: string | null;
}): string | null {
  const name = data.name.trim();
  if (name.length < LIMITS.HABIT_NAME_MIN) return 'Please enter a habit name.';
  if (name.length > LIMITS.HABIT_NAME_MAX) return `Habit name must be under ${LIMITS.HABIT_NAME_MAX} characters.`;
  if (!Number.isFinite(data.targetValue) || data.targetValue < LIMITS.TARGET_VALUE_MIN || data.targetValue > LIMITS.TARGET_VALUE_MAX) {
    return `Target must be between ${LIMITS.TARGET_VALUE_MIN} and ${LIMITS.TARGET_VALUE_MAX}.`;
  }
  if (data.targetUnit.trim().length > LIMITS.TARGET_UNIT_MAX) {
    return `Unit must be under ${LIMITS.TARGET_UNIT_MAX} characters.`;
  }
  if ((data.description ?? '').trim().length > LIMITS.HABIT_DESC_MAX) {
    return `Description must be under ${LIMITS.HABIT_DESC_MAX} characters.`;
  }
  if ((data.reason ?? '').trim().length > LIMITS.HABIT_REASON_MAX) {
    return `Personal reason must be under ${LIMITS.HABIT_REASON_MAX} characters.`;
  }
  if (data.reminderTime && !TIME_PATTERN.test(data.reminderTime)) {
    return 'Please choose a valid reminder time (HH:MM).';
  }
  return null;
}

export function generateSafeId(prefix = 'id'): string {
  const safePrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '') || 'id';
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === 'function') {
    return `${safePrefix}_${c.randomUUID().replace(/-/g, '')}`;
  }
  const rand = Math.random().toString(36).slice(2, 10);
  const time = Date.now().toString(36);
  return `${safePrefix}_${time}_${rand}`;
}
