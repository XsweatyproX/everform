/**
 * Firestore repository for strictly owner-only Daily Life & Wellness data:
 * - /users/{userId}/wellnessSettings/profile
 * - /users/{userId}/waterLogs/{YYYY-MM-DD}
 * - /users/{userId}/stepLogs/{YYYY-MM-DD}
 * - /users/{userId}/sleepLogs/{YYYY-MM-DD}
 */

import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { SleepLog, StepLog, WaterLog, WellnessProfile } from '../core';
import { db, handleFirestoreError, OperationType } from './firebase';

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out;
}

export async function loadWellnessProfile(userId: string): Promise<WellnessProfile | null> {
  try {
    const snap = await getDoc(doc(db, 'users', userId, 'wellnessSettings', 'profile'));
    return snap.exists() ? (snap.data() as WellnessProfile) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${userId}/wellnessSettings/profile`);
    throw err;
  }
}

export async function saveWellnessProfile(profile: WellnessProfile): Promise<void> {
  try {
    await setDoc(
      doc(db, 'users', profile.userId, 'wellnessSettings', 'profile'),
      stripUndefined(profile as unknown as Record<string, unknown>)
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${profile.userId}/wellnessSettings/profile`);
    throw err;
  }
}

export async function loadWaterLogs(userId: string, maxRows = 60): Promise<WaterLog[]> {
  try {
    const q = query(
      collection(db, 'users', userId, 'waterLogs'),
      where('userId', '==', userId),
      limit(Math.max(120, maxRows))
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as WaterLog)
      .sort((a, b) => b.entryDate.localeCompare(a.entryDate))
      .slice(0, maxRows);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `users/${userId}/waterLogs`);
    throw err;
  }
}

export async function saveWaterLog(log: WaterLog): Promise<void> {
  try {
    await setDoc(
      doc(db, 'users', log.userId, 'waterLogs', log.id),
      stripUndefined(log as unknown as Record<string, unknown>)
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${log.userId}/waterLogs/${log.id}`);
    throw err;
  }
}

export async function loadStepLogs(userId: string, maxRows = 60): Promise<StepLog[]> {
  try {
    const q = query(
      collection(db, 'users', userId, 'stepLogs'),
      where('userId', '==', userId),
      limit(Math.max(120, maxRows))
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as StepLog)
      .sort((a, b) => b.entryDate.localeCompare(a.entryDate))
      .slice(0, maxRows);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `users/${userId}/stepLogs`);
    throw err;
  }
}

export async function saveStepLog(log: StepLog): Promise<void> {
  try {
    await setDoc(
      doc(db, 'users', log.userId, 'stepLogs', log.id),
      stripUndefined(log as unknown as Record<string, unknown>)
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${log.userId}/stepLogs/${log.id}`);
    throw err;
  }
}

export async function loadSleepLogs(userId: string, maxRows = 60): Promise<SleepLog[]> {
  try {
    const q = query(
      collection(db, 'users', userId, 'sleepLogs'),
      where('userId', '==', userId),
      limit(Math.max(120, maxRows))
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as SleepLog)
      .sort((a, b) => b.entryDate.localeCompare(a.entryDate))
      .slice(0, maxRows);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `users/${userId}/sleepLogs`);
    throw err;
  }
}

export async function saveSleepLog(log: SleepLog): Promise<void> {
  try {
    await setDoc(
      doc(db, 'users', log.userId, 'sleepLogs', log.id),
      stripUndefined(log as unknown as Record<string, unknown>)
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${log.userId}/sleepLogs/${log.id}`);
    throw err;
  }
}

export async function deleteAllWellnessUserData(userId: string): Promise<void> {
  const cols = ['waterLogs', 'stepLogs', 'sleepLogs'];
  for (const colName of cols) {
    const colRef = collection(db, 'users', userId, colName);
    for (let round = 0; round < 10; round += 1) {
      const snap = await getDocs(query(colRef, where('userId', '==', userId), limit(300)));
      if (snap.empty) break;
      const batch = writeBatch(db);
      snap.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
      if (snap.size < 300) break;
    }
  }
  await deleteDoc(doc(db, 'users', userId, 'wellnessSettings', 'profile'));
}
