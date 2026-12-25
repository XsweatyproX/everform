import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { AIReviewRecord, AISuggestedAction, DataRepository, Habit, HabitEntry, UserProfile } from '../core';
import { db, handleFirestoreError, OperationType } from './firebase';

function stripUndefined<T extends Record<string, unknown>>(obj: T): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      out[k] = v && typeof v === 'object' && !Array.isArray(v) ? stripUndefined(v as Record<string, unknown>) : v;
    }
  }
  return out as T;
}

async function deleteSubcollectionBatched(userId: string, subcollection: string): Promise<void> {
  const colRef = collection(db, 'users', userId, subcollection);
  for (let round = 0; round < 20; round += 1) {
    const snap = await getDocs(query(colRef, where('userId', '==', userId), limit(400)));
    if (snap.empty) break;
    const batch = writeBatch(db);
    for (const d of snap.docs) batch.delete(d.ref);
    await batch.commit();
    if (snap.docs.length < 400) break;
  }
}

export const firestoreRepository: DataRepository = {
  async loadProfile(userId: string): Promise<UserProfile | null> {
    const path = `users/${userId}`;
    try {
      const snap = await getDoc(doc(db, 'users', userId));
      if (!snap.exists()) return null;
      return snap.data() as UserProfile;
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, path);
    }
  },

  async saveProfile(profile: UserProfile): Promise<void> {
    const path = `users/${profile.userId}`;
    try {
      await setDoc(doc(db, 'users', profile.userId), stripUndefined(profile as unknown as Record<string, unknown>));
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  async loadHabits(userId: string): Promise<Habit[]> {
    const path = `users/${userId}/habits`;
    try {
      const q = query(
        collection(db, 'users', userId, 'habits'),
        where('userId', '==', userId),
        limit(200)
      );
      const snap = await getDocs(q);
      const items = snap.docs.map((d) => d.data() as Habit);
      items.sort((a, b) => a.sortOrder - b.sortOrder);
      return items;
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  },

  async saveHabit(habit: Habit): Promise<void> {
    const path = `users/${habit.userId}/habits/${habit.id}`;
    try {
      await setDoc(
        doc(db, 'users', habit.userId, 'habits', habit.id),
        stripUndefined(habit as unknown as Record<string, unknown>)
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  async deleteHabit(userId: string, habitId: string): Promise<void> {
    const path = `users/${userId}/habits/${habitId}`;
    try {
      await deleteDoc(doc(db, 'users', userId, 'habits', habitId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  },

  async loadEntries(userId: string): Promise<HabitEntry[]> {
    const path = `users/${userId}/entries`;
    try {
      const q = query(
        collection(db, 'users', userId, 'entries'),
        where('userId', '==', userId),
        limit(1000)
      );
      const snap = await getDocs(q);
      return snap.docs.map((d) => d.data() as HabitEntry);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  },

  async saveEntry(entry: HabitEntry): Promise<void> {
    const path = `users/${entry.userId}/entries/${entry.id}`;
    try {
      await setDoc(
        doc(db, 'users', entry.userId, 'entries', entry.id),
        stripUndefined(entry as unknown as Record<string, unknown>)
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  async deleteEntry(userId: string, entryId: string): Promise<void> {
    const path = `users/${userId}/entries/${entryId}`;
    try {
      await deleteDoc(doc(db, 'users', userId, 'entries', entryId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  },

  async batchReorderHabits(
    userId: string,
    updates: Array<{ id: string; sortOrder: number }>
  ): Promise<void> {
    const path = `users/${userId}/habits`;
    try {
      const now = new Date().toISOString();
      for (let i = 0; i < updates.length; i += 400) {
        const chunk = updates.slice(i, i + 400);
        const batch = writeBatch(db);
        for (const u of chunk) {
          const ref = doc(db, 'users', userId, 'habits', u.id);
          batch.update(ref, { sortOrder: u.sortOrder, updatedAt: now });
        }
        await batch.commit();
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  },

  async deleteAllUserData(userId: string): Promise<void> {
    const habitsPath = `users/${userId}/habits`;
    try {
      for (const sub of ['habits', 'entries', 'aiReviews', 'aiChats']) {
        await deleteSubcollectionBatched(userId, sub);
      }
      await deleteDoc(doc(db, 'users', userId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, habitsPath);
    }
  },
};

export async function loadAIReviews(userId: string): Promise<AIReviewRecord[]> {
  const path = `users/${userId}/aiReviews`;
  try {
    const q = query(
      collection(db, 'users', userId, 'aiReviews'),
      where('userId', '==', userId),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const raw = d.data() as AIReviewRecord;
        return {
          ...raw,
          suggestedActions: Array.isArray(raw.suggestedActions) ? raw.suggestedActions : [],
        };
      })
      .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
      .slice(0, 20);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveAIReview(review: AIReviewRecord): Promise<void> {
  const path = `users/${review.userId}/aiReviews/${review.id}`;
  try {
    await setDoc(
      doc(db, 'users', review.userId, 'aiReviews', review.id),
      stripUndefined(review as unknown as Record<string, unknown>)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateAIReviewActions(
  userId: string,
  reviewId: string,
  suggestedActions: AISuggestedAction[]
): Promise<void> {
  const path = `users/${userId}/aiReviews/${reviewId}`;
  try {
    await updateDoc(doc(db, 'users', userId, 'aiReviews', reviewId), {
      suggestedActions: suggestedActions.map((a) => stripUndefined(a as unknown as Record<string, unknown>)),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
