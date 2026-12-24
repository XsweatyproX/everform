/**
 * Platform-agnostic storage interfaces.
 * Web implements these with localStorage + Firestore.
 * Future React Native / Expo implements them with MMKV/AsyncStorage + Supabase or Firebase RN SDK.
 */

import type { Habit, HabitEntry, UserProfile } from './types';

export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface DataRepository {
  loadProfile(userId: string): Promise<UserProfile | null>;
  saveProfile(profile: UserProfile): Promise<void>;
  loadHabits(userId: string): Promise<Habit[]>;
  saveHabit(habit: Habit): Promise<void>;
  deleteHabit(userId: string, habitId: string): Promise<void>;
  loadEntries(userId: string): Promise<HabitEntry[]>;
  saveEntry(entry: HabitEntry): Promise<void>;
  deleteEntry(userId: string, entryId: string): Promise<void>;
  batchReorderHabits(userId: string, updates: Array<{ id: string; sortOrder: number }>): Promise<void>;
  deleteAllUserData(
    userId: string,
    options?: { phase?: 'complete' | 'firebase_failed'; error?: string }
  ): Promise<void>;
}
