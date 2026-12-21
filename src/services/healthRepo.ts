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
import type { HealthAuditLog, HealthItem, HealthVaultMeta, MedicationLog } from '../core';
import { db, handleFirestoreError, OperationType } from './firebase';

function stripUndefined<T extends Record<string, unknown>>(obj: T): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      out[k] =
        v && typeof v === 'object' && !Array.isArray(v)
          ? stripUndefined(v as Record<string, unknown>)
          : v;
    }
  }
  return out as T;
}

/* ---------- Medications & Supplements ---------- */
export async function loadHealthItems(userId: string): Promise<HealthItem[]> {
  const path = `users/${userId}/medications`;
  try {
    const q = query(collection(db, 'users', userId, 'medications'), where('userId', '==', userId), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as HealthItem).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveHealthItem(item: HealthItem): Promise<void> {
  const path = `users/${item.userId}/medications/${item.id}`;
  try {
    await setDoc(
      doc(db, 'users', item.userId, 'medications', item.id),
      stripUndefined(item as unknown as Record<string, unknown>)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteHealthItem(userId: string, itemId: string): Promise<void> {
  const path = `users/${userId}/medications/${itemId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'medications', itemId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/* ---------- Deterministic Dose History Logs ---------- */
export async function loadMedicationLogs(userId: string): Promise<MedicationLog[]> {
  const path = `users/${userId}/medicationLogs`;
  try {
    const q = query(
      collection(db, 'users', userId, 'medicationLogs'),
      where('userId', '==', userId),
      limit(500)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as MedicationLog)
      .sort((a, b) => b.entryDate.localeCompare(a.entryDate))
      .slice(0, 400);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveMedicationLog(log: MedicationLog): Promise<void> {
  const path = `users/${log.userId}/medicationLogs/${log.id}`;
  try {
    await setDoc(
      doc(db, 'users', log.userId, 'medicationLogs', log.id),
      stripUndefined(log as unknown as Record<string, unknown>)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteMedicationLog(userId: string, logId: string): Promise<void> {
  const path = `users/${userId}/medicationLogs/${logId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'medicationLogs', logId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/* ---------- Append-Only Health Audit Logs ---------- */
export async function loadHealthAuditLogs(userId: string): Promise<HealthAuditLog[]> {
  const path = `users/${userId}/healthAuditLogs`;
  try {
    const q = query(
      collection(db, 'users', userId, 'healthAuditLogs'),
      where('userId', '==', userId),
      limit(200)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as HealthAuditLog)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 100);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveHealthAuditLog(entry: HealthAuditLog): Promise<void> {
  const path = `users/${entry.userId}/healthAuditLogs/${entry.id}`;
  try {
    await setDoc(
      doc(db, 'users', entry.userId, 'healthAuditLogs', entry.id),
      stripUndefined(entry as unknown as Record<string, unknown>)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

/* ---------- Health Vault Metadata (Optional E2E Encryption) ---------- */
export async function loadHealthVaultMeta(userId: string): Promise<HealthVaultMeta | null> {
  const path = `users/${userId}/healthSettings/vault`;
  try {
    const snap = await getDoc(doc(db, 'users', userId, 'healthSettings', 'vault'));
    return snap.exists() ? (snap.data() as HealthVaultMeta) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveHealthVaultMeta(meta: HealthVaultMeta): Promise<void> {
  const path = `users/${meta.userId}/healthSettings/vault`;
  try {
    await setDoc(
      doc(db, 'users', meta.userId, 'healthSettings', 'vault'),
      stripUndefined(meta as unknown as Record<string, unknown>)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteHealthVaultMeta(userId: string): Promise<void> {
  const path = `users/${userId}/healthSettings/vault`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'healthSettings', 'vault'));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/* ---------- Full Secure Health Data Wipe ---------- */
export async function deleteAllHealthUserData(userId: string): Promise<void> {
  const subcollections = ['medications', 'medicationLogs', 'healthAuditLogs'] as const;
  try {
    for (const sub of subcollections) {
      let hasMore = true;
      let rounds = 0;
      while (hasMore && rounds < 10) {
        rounds += 1;
        const snap = await getDocs(
          query(collection(db, 'users', userId, sub), where('userId', '==', userId), limit(400))
        );
        if (snap.empty) {
          hasMore = false;
          break;
        }
        const batch = writeBatch(db);
        for (const d of snap.docs) batch.delete(d.ref);
        await batch.commit();
        hasMore = snap.docs.length === 400;
      }
    }
    await deleteDoc(doc(db, 'users', userId, 'healthSettings', 'vault'));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${userId}/medications`);
  }
}
