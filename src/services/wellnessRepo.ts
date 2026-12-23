/**
 * Repository for strictly owner-only Daily Life & Wellness data:
 * Routes Firebase Auth accounts to Firestore, and username/password accounts
 * to the authenticated Express server API for cross-device parity.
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
import { serverGetJson, serverPostJson, shouldUseServerBackend } from './serverDataClient';

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out;
}

interface ServerWellnessBundle {
  wellnessProfile?: WellnessProfile | null;
  waterLogs?: WaterLog[];
  stepLogs?: StepLog[];
  sleepLogs?: SleepLog[];
}

export async function loadAllServerWellness(): Promise<Required<ServerWellnessBundle>> {
  const data = await serverGetJson<ServerWellnessBundle>('/api/data/wellness', 'Unable to load wellness logs.');
  return {
    wellnessProfile: data.wellnessProfile ?? null,
    waterLogs: (data.waterLogs ?? []).sort((a, b) => b.entryDate.localeCompare(a.entryDate)),
    stepLogs: (data.stepLogs ?? []).sort((a, b) => b.entryDate.localeCompare(a.entryDate)),
    sleepLogs: (data.sleepLogs ?? []).sort((a, b) => b.entryDate.localeCompare(a.entryDate)),
  };
}

export async function loadWellnessProfile(userId: string): Promise<WellnessProfile | null> {
  if (shouldUseServerBackend(userId)) {
    return (await loadAllServerWellness()).wellnessProfile;
  }
  try {
    const snap = await getDoc(doc(db, 'users', userId, 'wellnessSettings', 'profile'));
    return snap.exists() ? (snap.data() as WellnessProfile) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${userId}/wellnessSettings/profile`);
    throw err;
  }
}

export async function saveWellnessProfile(profile: WellnessProfile): Promise<void> {
  const payload = stripUndefined(profile as unknown as Record<string, unknown>);
  if (shouldUseServerBackend(profile.userId)) {
    await serverPostJson('/api/data/wellness/profile', payload, 'Unable to save wellness profile.');
    return;
  }
  try {
    await setDoc(doc(db, 'users', profile.userId, 'wellnessSettings', 'profile'), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${profile.userId}/wellnessSettings/profile`);
    throw err;
  }
}

export async function loadWaterLogs(userId: string, maxRows = 60): Promise<WaterLog[]> {
  if (shouldUseServerBackend(userId)) {
    return (await loadAllServerWellness()).waterLogs.slice(0, maxRows);
  }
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
  const payload = stripUndefined(log as unknown as Record<string, unknown>);
  if (shouldUseServerBackend(log.userId)) {
    await serverPostJson('/api/data/wellness/waterLogs', payload, 'Unable to save water log.');
    return;
  }
  try {
    await setDoc(doc(db, 'users', log.userId, 'waterLogs', log.id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${log.userId}/waterLogs/${log.id}`);
    throw err;
  }
}

export async function loadStepLogs(userId: string, maxRows = 60): Promise<StepLog[]> {
  if (shouldUseServerBackend(userId)) {
    return (await loadAllServerWellness()).stepLogs.slice(0, maxRows);
  }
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
  const payload = stripUndefined(log as unknown as Record<string, unknown>);
  if (shouldUseServerBackend(log.userId)) {
    await serverPostJson('/api/data/wellness/stepLogs', payload, 'Unable to save step log.');
    return;
  }
  try {
    await setDoc(doc(db, 'users', log.userId, 'stepLogs', log.id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${log.userId}/stepLogs/${log.id}`);
    throw err;
  }
}

export async function loadSleepLogs(userId: string, maxRows = 60): Promise<SleepLog[]> {
  if (shouldUseServerBackend(userId)) {
    return (await loadAllServerWellness()).sleepLogs.slice(0, maxRows);
  }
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
  const payload = stripUndefined(log as unknown as Record<string, unknown>);
  if (shouldUseServerBackend(log.userId)) {
    await serverPostJson('/api/data/wellness/sleepLogs', payload, 'Unable to save sleep log.');
    return;
  }
  try {
    await setDoc(doc(db, 'users', log.userId, 'sleepLogs', log.id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${log.userId}/sleepLogs/${log.id}`);
    throw err;
  }
}

export async function deleteAllWellnessUserData(userId: string): Promise<void> {
  if (shouldUseServerBackend(userId)) {
    // Cleared atomically via /api/data/account
    return;
  }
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
