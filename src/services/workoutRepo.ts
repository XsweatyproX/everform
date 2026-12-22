import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type {
  ExerciseDefinition,
  WorkoutRoutine,
  WorkoutScheduleEntry,
  WorkoutSession,
} from '../core';
import { getLocalSessionToken } from './authClient';
import { auth, db, handleFirestoreError, OperationType } from './firebase';

function stripUndefined<T extends Record<string, unknown>>(obj: T): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      if (Array.isArray(v)) {
        out[k] = v.map((item) =>
          item && typeof item === 'object' && !Array.isArray(item)
            ? stripUndefined(item as Record<string, unknown>)
            : item
        );
      } else if (v && typeof v === 'object') {
        out[k] = stripUndefined(v as Record<string, unknown>);
      } else {
        out[k] = v;
      }
    }
  }
  return out as T;
}

function shouldUseServerBackend(userId: string): boolean {
  return auth.currentUser?.uid !== userId;
}

async function serverHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const token = getLocalSessionToken();
  if (token) {
    headers['x-habimora-session'] = token;
    headers['Authorization'] = `Bearer ${token}`;
  } else if (auth.currentUser) {
    const idToken = await auth.currentUser.getIdToken().catch(() => null);
    if (idToken) headers['Authorization'] = `Bearer ${idToken}`;
  }
  return headers;
}

export interface LoadedWorkoutsBundle {
  routines: WorkoutRoutine[];
  customExercises: ExerciseDefinition[];
  sessions: WorkoutSession[];
  schedules: WorkoutScheduleEntry[];
}

async function listWorkoutSubcollection<T>(userId: string, subcollection: string, maxRows: number): Promise<T[]> {
  const path = `users/${userId}/${subcollection}`;
  try {
    const snap = await getDocs(
      query(collection(db, 'users', userId, subcollection), where('userId', '==', userId), limit(maxRows))
    );
    return snap.docs.map((d) => d.data() as T);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function loadAllWorkoutData(userId: string): Promise<LoadedWorkoutsBundle> {
  if (shouldUseServerBackend(userId)) {
    const res = await fetch('/api/data/workouts', {
      headers: await serverHeaders(),
      credentials: 'include',
    });
    if (!res.ok) throw new Error('Unable to load workouts from server.');
    const data = (await res.json()) as {
      workoutRoutines?: WorkoutRoutine[];
      customExercises?: ExerciseDefinition[];
      workoutSessions?: WorkoutSession[];
      workoutSchedules?: WorkoutScheduleEntry[];
    };
    return {
      routines: (data.workoutRoutines ?? []).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
      customExercises: (data.customExercises ?? []).sort((a, b) => a.name.localeCompare(b.name)),
      sessions: (data.workoutSessions ?? []).sort((a, b) => b.startedAt.localeCompare(a.startedAt)),
      schedules: data.workoutSchedules ?? [],
    };
  }

  const [routines, customExercises, sessions, schedules] = await Promise.all([
    listWorkoutSubcollection<WorkoutRoutine>(userId, 'workoutRoutines', 150),
    listWorkoutSubcollection<ExerciseDefinition>(userId, 'customExercises', 250),
    listWorkoutSubcollection<WorkoutSession>(userId, 'workoutSessions', 400),
    listWorkoutSubcollection<WorkoutScheduleEntry>(userId, 'workoutSchedules', 365),
  ]);

  return {
    routines: routines.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    customExercises: customExercises.sort((a, b) => a.name.localeCompare(b.name)),
    sessions: sessions.sort((a, b) => b.startedAt.localeCompare(a.startedAt)),
    schedules,
  };
}

export async function saveWorkoutRoutine(routine: WorkoutRoutine): Promise<void> {
  const payload = stripUndefined(routine as unknown as Record<string, unknown>);
  if (shouldUseServerBackend(routine.userId)) {
    const res = await fetch('/api/data/workouts/workoutRoutines', {
      method: 'POST',
      headers: await serverHeaders(),
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error('Unable to save routine.');
    return;
  }
  const path = `users/${routine.userId}/workoutRoutines/${routine.id}`;
  try {
    await setDoc(doc(db, 'users', routine.userId, 'workoutRoutines', routine.id), payload, { merge: false });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteWorkoutRoutine(userId: string, routineId: string): Promise<void> {
  if (shouldUseServerBackend(userId)) {
    const res = await fetch(`/api/data/workouts/workoutRoutines/${encodeURIComponent(routineId)}`, {
      method: 'DELETE',
      headers: await serverHeaders(),
      credentials: 'include',
    });
    if (!res.ok) throw new Error('Unable to delete routine.');
    return;
  }
  const path = `users/${userId}/workoutRoutines/${routineId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'workoutRoutines', routineId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveCustomExercise(userId: string, exercise: ExerciseDefinition): Promise<void> {
  const payload = stripUndefined({ ...exercise, userId, isCustom: true } as unknown as Record<string, unknown>);
  if (shouldUseServerBackend(userId)) {
    const res = await fetch('/api/data/workouts/customExercises', {
      method: 'POST',
      headers: await serverHeaders(),
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error('Unable to save custom exercise.');
    return;
  }
  const path = `users/${userId}/customExercises/${exercise.id}`;
  try {
    await setDoc(doc(db, 'users', userId, 'customExercises', exercise.id), payload, { merge: false });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCustomExercise(userId: string, exerciseId: string): Promise<void> {
  if (shouldUseServerBackend(userId)) {
    const res = await fetch(`/api/data/workouts/customExercises/${encodeURIComponent(exerciseId)}`, {
      method: 'DELETE',
      headers: await serverHeaders(),
      credentials: 'include',
    });
    if (!res.ok) throw new Error('Unable to delete custom exercise.');
    return;
  }
  const path = `users/${userId}/customExercises/${exerciseId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'customExercises', exerciseId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveWorkoutSession(session: WorkoutSession): Promise<void> {
  const payload = stripUndefined(session as unknown as Record<string, unknown>);
  if (shouldUseServerBackend(session.userId)) {
    const res = await fetch('/api/data/workouts/workoutSessions', {
      method: 'POST',
      headers: await serverHeaders(),
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error('Unable to save workout session.');
    return;
  }
  const path = `users/${session.userId}/workoutSessions/${session.id}`;
  try {
    await setDoc(doc(db, 'users', session.userId, 'workoutSessions', session.id), payload, { merge: false });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteWorkoutSession(userId: string, sessionId: string): Promise<void> {
  if (shouldUseServerBackend(userId)) {
    const res = await fetch(`/api/data/workouts/workoutSessions/${encodeURIComponent(sessionId)}`, {
      method: 'DELETE',
      headers: await serverHeaders(),
      credentials: 'include',
    });
    if (!res.ok) throw new Error('Unable to delete workout session.');
    return;
  }
  const path = `users/${userId}/workoutSessions/${sessionId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'workoutSessions', sessionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveWorkoutSchedule(entry: WorkoutScheduleEntry): Promise<void> {
  const payload = stripUndefined(entry as unknown as Record<string, unknown>);
  if (shouldUseServerBackend(entry.userId)) {
    const res = await fetch('/api/data/workouts/workoutSchedules', {
      method: 'POST',
      headers: await serverHeaders(),
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error('Unable to save workout schedule.');
    return;
  }
  const path = `users/${entry.userId}/workoutSchedules/${entry.id}`;
  try {
    await setDoc(doc(db, 'users', entry.userId, 'workoutSchedules', entry.id), payload, { merge: false });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteAllWorkoutUserData(userId: string): Promise<void> {
  if (auth.currentUser?.uid !== userId) {
    // Password user deletion clears entire serverAuth store via /api/data/account
    return;
  }
  const subs = ['workoutRoutines', 'customExercises', 'workoutSessions', 'workoutSchedules'] as const;
  for (const sub of subs) {
    const path = `users/${userId}/${sub}`;
    try {
      for (let round = 0; round < 10; round += 1) {
        const snap = await getDocs(
          query(collection(db, 'users', userId, sub), where('userId', '==', userId), limit(400))
        );
        if (snap.empty) break;
        const batch = writeBatch(db);
        snap.docs.forEach((d) => batch.delete(d.ref));
        await batch.commit();
        if (snap.size < 400) break;
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  }
}
