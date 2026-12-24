import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  buildHealthContextForAI,
  buildHealthCalendarIcs,
  calculateHealthAdherence,
  detectDuplicateHealthItem,
  formatMedicationLogId,
  generateSafeId,
  getCurrentStoredLanguage,
  getLocalTimeHHMM,
  getScheduledSlotsForDate,
  normalizeAppError,
  sanitizeText,
  tr,
  translate,
  HEALTH_LIMITS,
  type DoseLogStatus,
  type HealthAdherenceSummary,
  type HealthAuditAction,
  type HealthAuditLog,
  type HealthItem,
  type HealthItemKind,
  type HealthItemStatus,
  type HealthVaultMeta,
  type MedicationLog,
  type NormalizedAppError,
  type ScheduledDoseSlot,
  type WeekdayNumber,
} from '../core';
import {
  createVaultCredentials,
  decryptField,
  encryptField,
  isEncryptedEnvelope,
  unlockVaultWithPassphrase,
} from '../services/healthCrypto';
import {
  deleteAllHealthUserData,
  deleteHealthItem,
  deleteHealthVaultMeta,
  deleteMedicationLog,
  loadHealthAuditLogs,
  loadHealthItems,
  loadHealthVaultMeta,
  loadMedicationLogs,
  saveHealthAuditLog,
  saveHealthItem,
  saveHealthVaultMeta,
  saveMedicationLog,
} from '../services/healthRepo';
import { checkAndFireDueHealthReminders, clearFiredReminderHistory } from '../services/healthReminders';
import { auth } from '../services/firebase';
import { readJson, webStorage, writeJson } from '../services/webStorage';
import { useActionGuard } from '../hooks/useActionGuard';
import { useApp } from './AppContext';
import { useFeatures } from './FeaturesContext';

const hKey = (uid: string, name: string) => `habimora_${uid}_${name}`;

type HealthSyncOp =
  | { opId: string; type: 'save_item'; item: HealthItem }
  | { opId: string; type: 'delete_item'; itemId: string }
  | { opId: string; type: 'save_log'; log: MedicationLog }
  | { opId: string; type: 'delete_log'; logId: string }
  | { opId: string; type: 'save_audit'; audit: HealthAuditLog };

export interface SaveHealthItemInput {
  kind: HealthItemKind;
  name: string;
  dosage: string;
  instructions: string;
  notes: string;
  scheduleType: HealthItem['scheduleType'];
  daysOfWeek: WeekdayNumber[];
  intervalDays: number | null;
  reminderTimes: string[];
  remindersEnabled: boolean;
  startDate: string;
  endDate: string | null;
  status: HealthItemStatus;
  linkedHabitId?: string | null;
}

interface HealthContextValue {
  loadingHealth: boolean;
  healthError: NormalizedAppError | null;
  retryLoadHealth: () => Promise<void>;
  /** Raw stored items (may have encrypted fields if vault locked) */
  rawItems: HealthItem[];
  /** Decrypted view items when vault is disabled or unlocked */
  items: HealthItem[];
  logs: MedicationLog[];
  auditLogs: HealthAuditLog[];
  vaultMeta: HealthVaultMeta | null;
  vaultUnlocked: boolean;
  vaultLockedHasData: boolean;
  pendingHealthSync: number;
  todaySlots: ScheduledDoseSlot[];
  adherence7d: HealthAdherenceSummary;
  healthAIContext: ReturnType<typeof buildHealthContextForAI>;
  currentTimeHHMM: string;
  isPending: (lockKey: string) => boolean;

  upsertHealthItem: (input: SaveHealthItemInput, existingId?: string) => Promise<{ ok: boolean; error?: string; item?: HealthItem }>;
  setHealthItemStatus: (itemId: string, status: HealthItemStatus) => Promise<void>;
  removeHealthItem: (itemId: string) => Promise<void>;
  logDose: (item: HealthItem, entryDate: string, scheduledTime: string, status: DoseLogStatus, note?: string) => Promise<void>;
  clearDoseLog: (item: HealthItem, entryDate: string, scheduledTime: string) => Promise<void>;
  linkHealthItemToHabit: (itemId: string, habitId: string | null) => Promise<void>;
  createLinkedHabitFromHealthItem: (item: HealthItem) => Promise<void>;
  recordExportAudit: () => Promise<void>;
  exportItemCalendarIcs: (item: HealthItem) => void;
  wipeAllHealthRecords: () => Promise<void>;

  enableHealthVault: (passphrase: string) => Promise<{ ok: boolean; error?: string }>;
  unlockHealthVault: (passphrase: string) => Promise<{ ok: boolean; error?: string }>;
  lockHealthVault: () => void;
  disableHealthVault: () => Promise<{ ok: boolean; error?: string }>;
}

const HealthContext = createContext<HealthContextValue | null>(null);

export const HealthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, profile, habits, todayKey, isOnline, showToast, createHabit, toggleHabitCompletion, entries } = useApp();
  const { reminderSettings } = useFeatures();
  const { runGuarded, isPending } = useActionGuard();

  const [loadingHealth, setLoadingHealth] = useState(false);
  const [healthError, setHealthError] = useState<NormalizedAppError | null>(null);
  const [rawItems, setRawItems] = useState<HealthItem[]>([]);
  const [decryptedItems, setDecryptedItems] = useState<HealthItem[]>([]);
  const [rawLogs, setRawLogs] = useState<MedicationLog[]>([]);
  const [decryptedLogs, setDecryptedLogs] = useState<MedicationLog[]>([]);
  const [auditLogs, setAuditLogs] = useState<HealthAuditLog[]>([]);
  const [vaultMeta, setVaultMeta] = useState<HealthVaultMeta | null>(null);
  const [vaultKey, setVaultKey] = useState<CryptoKey | null>(null);
  const [syncQueue, setSyncQueue] = useState<HealthSyncOp[]>([]);
  const [currentTimeHHMM, setCurrentTimeHHMM] = useState(() => getLocalTimeHHMM(new Date(), profile?.timezone));

  const flushingRef = useRef(false);
  const activeUidRef = useRef<string | null>(null);
  const rawItemsRef = useRef<HealthItem[]>([]);
  const rawLogsRef = useRef<MedicationLog[]>([]);
  activeUidRef.current = user?.uid ?? null;
  rawItemsRef.current = rawItems;
  rawLogsRef.current = rawLogs;

  // Tick local clock every 30s (timezone & DST aware) and check due reminders
  useEffect(() => {
    const updateClock = () => {
      setCurrentTimeHHMM(getLocalTimeHHMM(new Date(), profile?.timezone));
    };
    updateClock();
    const timer = window.setInterval(updateClock, 30_000);
    return () => window.clearInterval(timer);
  }, [profile?.timezone]);

  const flushHealthQueue = useCallback(async (uid: string, override?: HealthSyncOp[]) => {
    if (flushingRef.current || !navigator.onLine || activeUidRef.current !== uid) return;
    const queue = override ?? readJson<HealthSyncOp[]>(hKey(uid, 'health_queue'), []);
    if (queue.length === 0) return;
    flushingRef.current = true;
    const succeededIds = new Set<string>();
    try {
      for (const op of queue) {
        if (activeUidRef.current !== uid) break;
        try {
          if (op.type === 'save_item') await saveHealthItem(op.item);
          else if (op.type === 'delete_item') await deleteHealthItem(uid, op.itemId);
          else if (op.type === 'save_log') await saveMedicationLog(op.log);
          else if (op.type === 'delete_log') await deleteMedicationLog(uid, op.logId);
          else if (op.type === 'save_audit') await saveHealthAuditLog(op.audit);
          succeededIds.add(op.opId);
        } catch {
          // Retain failed op for retry
        }
      }
      if (activeUidRef.current === uid && succeededIds.size > 0) {
        const latest = readJson<HealthSyncOp[]>(hKey(uid, 'health_queue'), []);
        const nextRemaining = latest.filter((op) => !succeededIds.has(op.opId));
        writeJson(hKey(uid, 'health_queue'), nextRemaining);
        setSyncQueue(nextRemaining);
      }
    } finally {
      flushingRef.current = false;
    }
  }, []);

  const queueHealthOp = useCallback(
    (uid: string, op: HealthSyncOp) => {
      if (activeUidRef.current !== uid) return;
      const current = readJson<HealthSyncOp[]>(hKey(uid, 'health_queue'), []);
      // Coalesce duplicate writes to the same entity/log
      const next = current.filter((existing) => {
        if (op.type === 'save_item' && existing.type === 'save_item') return existing.item.id !== op.item.id;
        if (op.type === 'save_log' && existing.type === 'save_log') return existing.log.id !== op.log.id;
        return true;
      });
      next.push(op);
      writeJson(hKey(uid, 'health_queue'), next);
      setSyncQueue(next);
      if (navigator.onLine) void flushHealthQueue(uid, next);
    },
    [flushHealthQueue]
  );

  const appendAudit = useCallback(
    (uid: string, action: HealthAuditAction, targetId: string | null, summary: string) => {
      const audit: HealthAuditLog = {
        id: generateSafeId('haud'),
        userId: uid,
        action,
        targetId,
        summary: sanitizeText(summary, HEALTH_LIMITS.AUDIT_SUMMARY_MAX),
        createdAt: new Date().toISOString(),
      };
      setAuditLogs((prev) => {
        const next = [audit, ...prev].slice(0, 100);
        writeJson(hKey(uid, 'health_audit'), next);
        return next;
      });
      queueHealthOp(uid, { opId: generateSafeId('hop'), type: 'save_audit', audit });
    },
    [queueHealthOp]
  );

  const loadRemoteHealth = useCallback(
    async (uid: string, shouldCancel?: () => boolean) => {
      if (!navigator.onLine || activeUidRef.current !== uid) return;
      setLoadingHealth(true);
      setHealthError(null);
      try {
        const cachedQueue = readJson<HealthSyncOp[]>(hKey(uid, 'health_queue'), []);
        if (cachedQueue.length > 0) {
          await flushHealthQueue(uid, cachedQueue);
        }
        const results = await Promise.allSettled([
          loadHealthItems(uid),
          loadMedicationLogs(uid),
          loadHealthAuditLogs(uid),
          loadHealthVaultMeta(uid),
        ]);
        if (shouldCancel?.() || activeUidRef.current !== uid) return;

        const remaining = readJson<HealthSyncOp[]>(hKey(uid, 'health_queue'), []);
        if (remaining.length === 0) {
          if (results[0].status === 'fulfilled') {
            rawItemsRef.current = results[0].value;
            setRawItems(results[0].value);
            writeJson(hKey(uid, 'health_items'), results[0].value);
          }
          if (results[1].status === 'fulfilled') {
            rawLogsRef.current = results[1].value;
            setRawLogs(results[1].value);
            writeJson(hKey(uid, 'health_logs'), results[1].value);
          }
        }
        if (results[2].status === 'fulfilled') {
          setAuditLogs(results[2].value);
          writeJson(hKey(uid, 'health_audit'), results[2].value);
        }
        if (results[3].status === 'fulfilled') {
          setVaultMeta(results[3].value);
          writeJson(hKey(uid, 'health_vault'), results[3].value);
        }
        const failed = results.find((r): r is PromiseRejectedResult => r.status === 'rejected');
        if (failed) {
          setHealthError(normalizeAppError(failed.reason, 'load'));
        }
      } catch (err) {
        if (!shouldCancel?.() && activeUidRef.current === uid) {
          setHealthError(normalizeAppError(err, 'load'));
        }
      } finally {
        if (!shouldCancel?.()) setLoadingHealth(false);
      }
    },
    [flushHealthQueue]
  );

  // Hydrate cache immediately & sync remotely when signed in
  useEffect(() => {
    if (!user) {
      rawItemsRef.current = [];
      rawLogsRef.current = [];
      setRawItems([]);
      setDecryptedItems([]);
      setRawLogs([]);
      setDecryptedLogs([]);
      setAuditLogs([]);
      setVaultMeta(null);
      setVaultKey(null);
      setSyncQueue([]);
      setHealthError(null);
      return;
    }

    const uid = user.uid;
    const cachedItems = readJson<HealthItem[]>(hKey(uid, 'health_items'), []);
    const cachedLogs = readJson<MedicationLog[]>(hKey(uid, 'health_logs'), []);
    const cachedAudit = readJson<HealthAuditLog[]>(hKey(uid, 'health_audit'), []);
    const cachedVault = readJson<HealthVaultMeta | null>(hKey(uid, 'health_vault'), null);
    const cachedQueue = readJson<HealthSyncOp[]>(hKey(uid, 'health_queue'), []);

    rawItemsRef.current = cachedItems;
    rawLogsRef.current = cachedLogs;
    setRawItems(cachedItems);
    setRawLogs(cachedLogs);
    setAuditLogs(cachedAudit);
    setVaultMeta(cachedVault);
    setSyncQueue(cachedQueue);

    if (!navigator.onLine) return;

    let cancelled = false;
    void loadRemoteHealth(uid, () => cancelled);

    return () => {
      cancelled = true;
    };
  }, [user, isOnline, loadRemoteHealth]);

  const retryLoadHealth = useCallback(async () => {
    if (!user) return;
    await loadRemoteHealth(user.uid);
  }, [loadRemoteHealth, user]);

  // Decrypt view items & logs whenever raw state or vaultKey changes
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const nextItems: HealthItem[] = [];
      for (const item of rawItems) {
        if (item.isEncrypted && vaultKey) {
          nextItems.push({
            ...item,
            dosage: await decryptField(item.dosage, vaultKey),
            instructions: await decryptField(item.instructions, vaultKey),
            notes: await decryptField(item.notes, vaultKey),
          });
        } else if (item.isEncrypted && !vaultKey) {
          nextItems.push({
            ...item,
            dosage: isEncryptedEnvelope(item.dosage) ? '' : item.dosage,
            instructions: isEncryptedEnvelope(item.instructions) ? '' : item.instructions,
            notes: isEncryptedEnvelope(item.notes) ? '' : item.notes,
          });
        } else {
          nextItems.push(item);
        }
      }

      const nextLogs: MedicationLog[] = [];
      for (const log of rawLogs) {
        if (log.isEncrypted && vaultKey) {
          nextLogs.push({
            ...log,
            note: log.note ? await decryptField(log.note, vaultKey) : '',
          });
        } else if (log.isEncrypted && !vaultKey) {
          nextLogs.push({
            ...log,
            note: isEncryptedEnvelope(log.note) ? '' : log.note,
          });
        } else {
          nextLogs.push(log);
        }
      }

      if (!cancelled) {
        setDecryptedItems(nextItems);
        setDecryptedLogs(nextLogs);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [rawItems, rawLogs, vaultKey]);

  // Check & fire due medication reminders on clock tick, visibility return, or reconnect
  useEffect(() => {
    if (!user || decryptedItems.length === 0) return;
    const runCheck = () => {
      void checkAndFireDueHealthReminders({
        userId: user.uid,
        items: decryptedItems,
        logs: decryptedLogs,
        timeZone: profile?.timezone,
        reminderSettings,
      });
    };
    runCheck();
    const onVisible = () => {
      if (document.visibilityState === 'visible') runCheck();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [user, decryptedItems, decryptedLogs, profile?.timezone, reminderSettings, currentTimeHHMM, isOnline]);

  const vaultEnabled = Boolean(vaultMeta?.enabled);
  const vaultUnlocked = !vaultEnabled || Boolean(vaultKey);
  const vaultLockedHasData =
    vaultEnabled &&
    !vaultKey &&
    (rawItems.some((i) => i.isEncrypted) || rawLogs.some((l) => l.isEncrypted));

  const todaySlots = useMemo(
    () => getScheduledSlotsForDate(decryptedItems, decryptedLogs, todayKey, todayKey, currentTimeHHMM),
    [decryptedItems, decryptedLogs, todayKey, currentTimeHHMM]
  );

  const adherence7d = useMemo(
    () => calculateHealthAdherence(decryptedItems, decryptedLogs, todayKey, 7, currentTimeHHMM),
    [decryptedItems, decryptedLogs, todayKey, currentTimeHHMM]
  );

  const healthAIContext = useMemo(
    () => buildHealthContextForAI(decryptedItems, decryptedLogs, todayKey, currentTimeHHMM),
    [decryptedItems, decryptedLogs, todayKey, currentTimeHHMM]
  );

  const upsertHealthItem = useCallback(
    async (input: SaveHealthItemInput, existingId?: string) => {
      const lang = getCurrentStoredLanguage();
      if (!user) return { ok: false, error: tr(lang, 'ctx.healthSignInFirst') };
      if (vaultEnabled && !vaultKey) {
        return { ok: false, error: tr(lang, 'ctx.healthUnlockSave') };
      }

      const duplicate = detectDuplicateHealthItem(rawItemsRef.current, { kind: input.kind, name: input.name }, existingId);
      if (duplicate && input.status === 'active') {
        return {
          ok: false,
          error: tr(lang, 'ctx.healthDuplicate', { name: duplicate.name }),
        };
      }

      const res = await runGuarded(`health_save_${existingId ?? 'new'}`, async () => {
        const now = new Date().toISOString();
        const currentItems = rawItemsRef.current;
        const prev = existingId ? currentItems.find((i) => i.id === existingId) : undefined;
        const cleanTimes = Array.from(new Set(input.reminderTimes.filter(Boolean))).sort().slice(0, HEALTH_LIMITS.MAX_REMINDER_TIMES);

        const encryptIfActive = Boolean(vaultEnabled && vaultKey);
        const dosageVal = sanitizeText(input.dosage, HEALTH_LIMITS.DOSAGE_PLAIN_MAX);
        const instructionsVal = sanitizeText(input.instructions, HEALTH_LIMITS.INSTRUCTIONS_PLAIN_MAX);
        const notesVal = sanitizeText(input.notes, HEALTH_LIMITS.NOTES_PLAIN_MAX);

        const item: HealthItem = {
          id: existingId ?? generateSafeId(input.kind === 'medication' ? 'med' : 'sup'),
          userId: user.uid,
          kind: input.kind,
          name: sanitizeText(input.name, HEALTH_LIMITS.NAME_MAX),
          dosage: encryptIfActive ? await encryptField(dosageVal, vaultKey!) : dosageVal,
          instructions: encryptIfActive ? await encryptField(instructionsVal, vaultKey!) : instructionsVal,
          notes: encryptIfActive ? await encryptField(notesVal, vaultKey!) : notesVal,
          isEncrypted: encryptIfActive,
          scheduleType: input.scheduleType,
          daysOfWeek: input.scheduleType === 'specific_days' ? Array.from(new Set(input.daysOfWeek)).sort() : [],
          intervalDays: input.scheduleType === 'interval' ? Math.max(1, Math.min(HEALTH_LIMITS.MAX_INTERVAL_DAYS, input.intervalDays ?? 2)) : null,
          reminderTimes: input.scheduleType === 'as_needed' ? [] : cleanTimes,
          remindersEnabled: input.scheduleType === 'as_needed' ? false : input.remindersEnabled,
          startDate: input.startDate,
          endDate: input.endDate || null,
          status: input.status,
          linkedHabitId: input.linkedHabitId !== undefined ? input.linkedHabitId : (prev?.linkedHabitId ?? null),
          createdAt: prev?.createdAt ?? now,
          updatedAt: now,
        };

        if (navigator.onLine) {
          try {
            await saveHealthItem(item);
          } catch (err) {
            const norm = normalizeAppError(err, 'save');
            return { ok: false, error: norm.message };
          }
        } else {
          queueHealthOp(user.uid, { opId: generateSafeId('hop'), type: 'save_item', item });
        }

        const nextRaw = prev
          ? currentItems.map((r) => (r.id === item.id ? item : r))
          : [item, ...currentItems];
        rawItemsRef.current = nextRaw;
        setRawItems(nextRaw);
        writeJson(hKey(user.uid, 'health_items'), nextRaw);

        const auditAction: HealthAuditAction = prev
          ? item.kind === 'medication'
            ? 'med_updated'
            : 'supp_updated'
          : item.kind === 'medication'
            ? 'med_created'
            : 'supp_created';
        appendAudit(
          user.uid,
          auditAction,
          item.id,
          `${prev ? 'Updated' : 'Added'} ${item.kind} schedule (${item.scheduleType})`
        );
        showToast(
          navigator.onLine
            ? translate(lang, prev ? 'toastx.habitUpdated' : 'toastx.habitAdded', { name: item.name })
            : tr(lang, 'ctx.healthSavedOffline', { name: item.name })
        );
        return { ok: true, item };
      });

      if (!res.executed) return { ok: false, error: tr(lang, 'ctx.healthAlreadySaving') };
      return res.value ?? { ok: false, error: tr(lang, 'ctx.healthCouldNotSave') };
    },
    [appendAudit, queueHealthOp, runGuarded, showToast, user, vaultEnabled, vaultKey]
  );

  const setHealthItemStatus = useCallback(
    async (itemId: string, status: HealthItemStatus) => {
      if (!user) return;
      await runGuarded(`health_status_${itemId}`, async () => {
        const currentItems = rawItemsRef.current;
        const prev = currentItems.find((i) => i.id === itemId);
        if (!prev) return;
        const updated: HealthItem = {
          ...prev,
          status,
          remindersEnabled: status === 'active' ? prev.remindersEnabled : false,
          updatedAt: new Date().toISOString(),
        };
        if (navigator.onLine) {
          try {
            await saveHealthItem(updated);
          } catch (err) {
            const norm = normalizeAppError(err, 'save');
            showToast(norm.message);
            return;
          }
        } else {
          queueHealthOp(user.uid, { opId: generateSafeId('hop'), type: 'save_item', item: updated });
        }
        const nextRaw = currentItems.map((r) => (r.id === itemId ? updated : r));
        rawItemsRef.current = nextRaw;
        setRawItems(nextRaw);
        writeJson(hKey(user.uid, 'health_items'), nextRaw);
        appendAudit(
          user.uid,
          status === 'discontinued' ? 'med_discontinued' : prev.kind === 'medication' ? 'med_updated' : 'supp_updated',
          itemId,
          `Marked ${prev.kind} as ${status}`
        );
        const lang = getCurrentStoredLanguage();
        showToast(
          navigator.onLine
            ? tr(
                lang,
                status === 'active'
                  ? 'ctx.healthStatusActive'
                  : status === 'completed'
                    ? 'ctx.healthStatusCompleted'
                    : 'ctx.healthStatusDiscontinued'
              )
            : tr(lang, 'ctx.healthSavedOfflineGeneric')
        );
      });
    },
    [appendAudit, queueHealthOp, runGuarded, showToast, user]
  );

  const removeHealthItem = useCallback(
    async (itemId: string) => {
      if (!user) return;
      await runGuarded(`health_del_${itemId}`, async () => {
        const currentItems = rawItemsRef.current;
        const currentLogs = rawLogsRef.current;
        const target = currentItems.find((i) => i.id === itemId);
        const relatedLogs = currentLogs.filter((l) => l.itemId === itemId);

        if (navigator.onLine) {
          try {
            await deleteHealthItem(user.uid, itemId);
            for (const l of relatedLogs) {
              await deleteMedicationLog(user.uid, l.id);
            }
          } catch (err) {
            const norm = normalizeAppError(err, 'save');
            showToast(norm.message);
            return;
          }
        } else {
          queueHealthOp(user.uid, { opId: generateSafeId('hop'), type: 'delete_item', itemId });
          for (const l of relatedLogs) {
            queueHealthOp(user.uid, { opId: generateSafeId('hop'), type: 'delete_log', logId: l.id });
          }
        }

        const nextRaw = currentItems.filter((i) => i.id !== itemId);
        const nextLogs = currentLogs.filter((l) => l.itemId !== itemId);

        rawItemsRef.current = nextRaw;
        rawLogsRef.current = nextLogs;
        setRawItems(nextRaw);
        setRawLogs(nextLogs);
        writeJson(hKey(user.uid, 'health_items'), nextRaw);
        writeJson(hKey(user.uid, 'health_logs'), nextLogs);

        appendAudit(
          user.uid,
          target?.kind === 'supplement' ? 'supp_deleted' : 'med_deleted',
          itemId,
          `Deleted ${target?.kind ?? 'health'} record and ${relatedLogs.length} log(s)`
        );
        const lang = getCurrentStoredLanguage();
        showToast(
          tr(lang, navigator.onLine ? 'ctx.healthDeletedPerm' : 'ctx.healthDeleteQueued')
        );
      });
    },
    [appendAudit, queueHealthOp, runGuarded, showToast, user]
  );

  const logDose = useCallback(
    async (item: HealthItem, entryDate: string, scheduledTime: string, status: DoseLogStatus, note = '') => {
      if (!user) return;
      const logId = formatMedicationLogId(item.id, entryDate, scheduledTime);
      await runGuarded(`dose_${logId}`, async () => {
        const now = new Date().toISOString();
        const encryptIfActive = Boolean(vaultEnabled && vaultKey);
        const cleanNote = sanitizeText(note, HEALTH_LIMITS.LOG_NOTE_PLAIN_MAX);
        const log: MedicationLog = {
          id: logId,
          userId: user.uid,
          itemId: item.id,
          kind: item.kind,
          entryDate,
          scheduledTime,
          status,
          takenAt: status === 'taken' ? now : null,
          note: encryptIfActive && cleanNote ? await encryptField(cleanNote, vaultKey!) : cleanNote,
          isEncrypted: Boolean(encryptIfActive && cleanNote),
          updatedAt: now,
        };

        if (navigator.onLine) {
          try {
            await saveMedicationLog(log);
          } catch (err) {
            const norm = normalizeAppError(err, 'save');
            showToast(norm.message);
            return;
          }
        } else {
          queueHealthOp(user.uid, { opId: generateSafeId('hop'), type: 'save_log', log });
        }

        const currentLogs = rawLogsRef.current;
        const exists = currentLogs.some((l) => l.id === logId);
        const nextLogs = exists ? currentLogs.map((l) => (l.id === logId ? log : l)) : [log, ...currentLogs];
        rawLogsRef.current = nextLogs;
        setRawLogs(nextLogs);
        writeJson(hKey(user.uid, 'health_logs'), nextLogs);

        const action: HealthAuditAction =
          status === 'taken' ? 'dose_taken' : status === 'skipped' ? 'dose_skipped' : 'dose_missed';
        appendAudit(user.uid, action, item.id, `Logged ${item.kind} dose as ${status} (${entryDate} ${scheduledTime})`);

        // Optional clean 1-way sync to linked habit when ALL scheduled doses for today are taken
        if (status === 'taken' && item.linkedHabitId && entryDate === todayKey) {
          const allTimes = item.scheduleType === 'as_needed' ? [scheduledTime] : item.reminderTimes;
          const allTaken = allTimes.every((t) => {
            if (t === scheduledTime) return true;
            const id = formatMedicationLogId(item.id, entryDate, t);
            return nextLogs.some((l) => l.id === id && l.status === 'taken');
          });
          const linkedHabit = habits.find((h) => h.id === item.linkedHabitId && h.status === 'active');
          const alreadyDone = entries.some((e) => e.id === `${item.linkedHabitId}_${entryDate}` && e.completionStatus === 'completed');
          if (allTaken && linkedHabit && !alreadyDone) {
            await toggleHabitCompletion(linkedHabit.id, entryDate);
          }
        }

        if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
          try { navigator.vibrate(10); } catch { /* noop */ }
        }
        const lang = getCurrentStoredLanguage();
        showToast(
          navigator.onLine
            ? tr(
                lang,
                status === 'taken'
                  ? 'ctx.healthDoseTaken'
                  : status === 'skipped'
                    ? 'ctx.healthDoseSkipped'
                    : 'ctx.healthDoseMissed'
              )
            : tr(lang, 'ctx.healthSavedOfflineGeneric')
        );
      });
    },
    [appendAudit, entries, habits, queueHealthOp, runGuarded, showToast, todayKey, toggleHabitCompletion, user, vaultEnabled, vaultKey]
  );

  const clearDoseLog = useCallback(
    async (item: HealthItem, entryDate: string, scheduledTime: string) => {
      if (!user) return;
      const logId = formatMedicationLogId(item.id, entryDate, scheduledTime);
      await runGuarded(`dose_clear_${logId}`, async () => {
        if (navigator.onLine) {
          try {
            await deleteMedicationLog(user.uid, logId);
          } catch (err) {
            const norm = normalizeAppError(err, 'save');
            showToast(norm.message);
            return;
          }
        } else {
          queueHealthOp(user.uid, { opId: generateSafeId('hop'), type: 'delete_log', logId });
        }
        const nextLogs = rawLogsRef.current.filter((l) => l.id !== logId);
        rawLogsRef.current = nextLogs;
        setRawLogs(nextLogs);
        writeJson(hKey(user.uid, 'health_logs'), nextLogs);
        appendAudit(user.uid, 'dose_cleared', item.id, `Cleared ${item.kind} dose log (${entryDate} ${scheduledTime})`);
        showToast(translate(getCurrentStoredLanguage(), 'toastx.doseCleared'));
      });
    },
    [appendAudit, queueHealthOp, runGuarded, showToast, user]
  );

  const linkHealthItemToHabit = useCallback(
    async (itemId: string, habitId: string | null) => {
      if (!user) return;
      const currentItems = rawItemsRef.current;
      const prev = currentItems.find((i) => i.id === itemId);
      if (!prev) return;
      const updated: HealthItem = { ...prev, linkedHabitId: habitId, updatedAt: new Date().toISOString() };
      const nextRaw = currentItems.map((r) => (r.id === itemId ? updated : r));
      rawItemsRef.current = nextRaw;
      setRawItems(nextRaw);
      writeJson(hKey(user.uid, 'health_items'), nextRaw);
      queueHealthOp(user.uid, { opId: generateSafeId('hop'), type: 'save_item', item: updated });
      appendAudit(user.uid, 'habit_linked', itemId, habitId ? 'Linked health routine to habit' : 'Unlinked habit');
      showToast(tr(getCurrentStoredLanguage(), habitId ? 'ctx.healthLinked' : 'ctx.healthUnlinked'));
    },
    [appendAudit, queueHealthOp, showToast, user]
  );

  const createLinkedHabitFromHealthItem = useCallback(
    async (item: HealthItem) => {
      if (!user) return;
      await runGuarded(`link_create_${item.id}`, async () => {
        const existingMatch = habits.find(
          (h) => h.status !== 'archived' && h.name.trim().toLowerCase() === item.name.trim().toLowerCase()
        );
        if (existingMatch) {
          await linkHealthItemToHabit(item.id, existingMatch.id);
          return;
        }
        const created = await createHabit({
          name: item.name.toLowerCase(),
          description: item.kind === 'medication' ? 'Linked to Health medication schedule' : 'Linked to Health supplement schedule',
          reason: '',
          categoryId: 'custom',
          icon: item.kind === 'medication' ? 'heart' : 'leaf',
          accent: 'sage',
          habitType: 'check',
          targetValue: 1,
          targetUnit: 'routine',
          frequencyType: item.scheduleType === 'specific_days' ? 'specific_days' : item.scheduleType === 'interval' ? 'interval' : 'daily',
          scheduleConfig: {
            daysOfWeek: item.scheduleType === 'specific_days' ? item.daysOfWeek : undefined,
            intervalDays: item.scheduleType === 'interval' ? (item.intervalDays ?? 2) : undefined,
            reminderTime: item.reminderTimes[0] ?? null,
          },
          startDate: item.startDate,
          endDate: item.endDate,
          status: 'active',
          isFavorite: false,
          reminderEnabled: false,
          reminderTime: null,
        });
        if (created) {
          await linkHealthItemToHabit(item.id, created.id);
        }
      });
    },
    [createHabit, habits, linkHealthItemToHabit, runGuarded, user]
  );

  const recordExportAudit = useCallback(async () => {
    if (!user) return;
    appendAudit(user.uid, 'health_exported', null, 'Exported account data including health records');
  }, [appendAudit, user]);

  const exportItemCalendarIcs = useCallback(
    (item: HealthItem) => {
      const ics = buildHealthCalendarIcs(item);
      const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `habimora-${item.kind}-reminder.ics`;
      a.click();
      URL.revokeObjectURL(url);
      showToast(translate(getCurrentStoredLanguage(), 'toastx.icsDownloaded'));
    },
    [showToast]
  );

  const wipeAllHealthRecords = useCallback(async () => {
    if (!user) return;
    await runGuarded('health_wipe_all', async () => {
      const uid = user.uid;
      if (navigator.onLine) {
        await deleteAllHealthUserData(uid);
      }
      rawItemsRef.current = [];
      rawLogsRef.current = [];
      setRawItems([]);
      setDecryptedItems([]);
      setRawLogs([]);
      setDecryptedLogs([]);
      setAuditLogs([]);
      setVaultMeta(null);
      setVaultKey(null);
      setSyncQueue([]);
      clearFiredReminderHistory(uid);
      for (const k of ['health_items', 'health_logs', 'health_audit', 'health_vault', 'health_queue']) {
        webStorage.removeItem(hKey(uid, k));
      }
      showToast(translate(getCurrentStoredLanguage(), 'toastx.healthCleared'));
    });
  }, [runGuarded, showToast, user]);

  /* ---- Optional AES-256-GCM Health Vault ---- */
  const enableHealthVault = useCallback(
    async (passphrase: string) => {
      const lang = getCurrentStoredLanguage();
      if (!user) return { ok: false, error: tr(lang, 'ctx.healthSignInFirst') };
      if (passphrase.trim().length < 8) return { ok: false, error: tr(lang, 'ctx.healthPassTooShort') };
      try {
        const creds = await createVaultCredentials(passphrase);
        const meta: HealthVaultMeta = {
          userId: user.uid,
          enabled: true,
          saltB64: creds.saltB64,
          verifier: creds.verifier,
          iterations: creds.iterations,
          updatedAt: new Date().toISOString(),
        };
        if (navigator.onLine) await saveHealthVaultMeta(meta);
        setVaultMeta(meta);
        setVaultKey(creds.key);
        writeJson(hKey(user.uid, 'health_vault'), meta);

        // Encrypt existing sensitive fields in place
        const updatedRaw: HealthItem[] = [];
        for (const item of rawItemsRef.current) {
          const encItem: HealthItem = {
            ...item,
            dosage: await encryptField(item.dosage, creds.key),
            instructions: await encryptField(item.instructions, creds.key),
            notes: await encryptField(item.notes, creds.key),
            isEncrypted: true,
            updatedAt: new Date().toISOString(),
          };
          updatedRaw.push(encItem);
          queueHealthOp(user.uid, { opId: generateSafeId('hop'), type: 'save_item', item: encItem });
        }
        rawItemsRef.current = updatedRaw;
        setRawItems(updatedRaw);
        writeJson(hKey(user.uid, 'health_items'), updatedRaw);

        const updatedLogs: MedicationLog[] = [];
        for (const log of rawLogsRef.current) {
          const hasPlainNote = Boolean(log.note && !isEncryptedEnvelope(log.note));
          const encLog: MedicationLog = hasPlainNote
            ? {
                ...log,
                note: await encryptField(log.note, creds.key),
                isEncrypted: true,
                updatedAt: new Date().toISOString(),
              }
            : log;
          updatedLogs.push(encLog);
          if (hasPlainNote) {
            queueHealthOp(user.uid, { opId: generateSafeId('hop'), type: 'save_log', log: encLog });
          }
        }
        rawLogsRef.current = updatedLogs;
        setRawLogs(updatedLogs);
        writeJson(hKey(user.uid, 'health_logs'), updatedLogs);

        appendAudit(user.uid, 'health_vault_enabled', null, 'Enabled client-side AES-256-GCM health vault');
        showToast(translate(lang, 'toastx.vaultEnabled'));
        return { ok: true };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : tr(lang, 'ctx.healthVaultEncryptFail') };
      }
    },
    [appendAudit, queueHealthOp, showToast, user]
  );

  const unlockHealthVault = useCallback(
    async (passphrase: string) => {
      const lang = getCurrentStoredLanguage();
      if (!vaultMeta?.saltB64 || !vaultMeta?.verifier) {
        return { ok: false, error: tr(lang, 'ctx.healthVaultMissing') };
      }
      const key = await unlockVaultWithPassphrase(
        passphrase,
        vaultMeta.saltB64,
        vaultMeta.verifier,
        vaultMeta.iterations ?? 210_000
      );
      if (!key) return { ok: false, error: tr(lang, 'ctx.healthVaultIncorrect') };
      setVaultKey(key);
      showToast(translate(lang, 'toastx.vaultUnlocked'));
      return { ok: true };
    },
    [showToast, vaultMeta]
  );

  const lockHealthVault = useCallback(() => {
    setVaultKey(null);
    showToast(translate(getCurrentStoredLanguage(), 'toastx.vaultLocked'));
  }, [showToast]);

  const disableHealthVault = useCallback(async () => {
    const lang = getCurrentStoredLanguage();
    if (!user) return { ok: false, error: tr(lang, 'ctx.healthSignInFirst') };
    if (
      !vaultKey &&
      (rawItemsRef.current.some((i) => i.isEncrypted) || rawLogsRef.current.some((l) => l.isEncrypted))
    ) {
      return { ok: false, error: tr(lang, 'ctx.healthVaultUnlockFirst') };
    }
    const updatedRaw: HealthItem[] = [];
    for (const item of rawItemsRef.current) {
      const decItem: HealthItem = {
        ...item,
        dosage: vaultKey ? await decryptField(item.dosage, vaultKey) : item.dosage,
        instructions: vaultKey ? await decryptField(item.instructions, vaultKey) : item.instructions,
        notes: vaultKey ? await decryptField(item.notes, vaultKey) : item.notes,
        isEncrypted: false,
        updatedAt: new Date().toISOString(),
      };
      updatedRaw.push(decItem);
      queueHealthOp(user.uid, { opId: generateSafeId('hop'), type: 'save_item', item: decItem });
    }
    rawItemsRef.current = updatedRaw;
    setRawItems(updatedRaw);
    writeJson(hKey(user.uid, 'health_items'), updatedRaw);

    const updatedLogs: MedicationLog[] = [];
    for (const log of rawLogsRef.current) {
      const wasEnc = log.isEncrypted;
      const decLog: MedicationLog = wasEnc
        ? {
            ...log,
            note: vaultKey && log.note ? await decryptField(log.note, vaultKey) : log.note,
            isEncrypted: false,
            updatedAt: new Date().toISOString(),
          }
        : log;
      updatedLogs.push(decLog);
      if (wasEnc) {
        queueHealthOp(user.uid, { opId: generateSafeId('hop'), type: 'save_log', log: decLog });
      }
    }
    rawLogsRef.current = updatedLogs;
    setRawLogs(updatedLogs);
    writeJson(hKey(user.uid, 'health_logs'), updatedLogs);

    if (navigator.onLine) await deleteHealthVaultMeta(user.uid).catch(() => {});
    setVaultMeta(null);
    setVaultKey(null);
    webStorage.removeItem(hKey(user.uid, 'health_vault'));
    appendAudit(user.uid, 'health_vault_disabled', null, 'Disabled client-side health vault encryption');
    showToast(translate(lang, 'toastx.vaultDisabled'));
    return { ok: true };
  }, [appendAudit, queueHealthOp, showToast, user, vaultKey]);

  return (
    <HealthContext.Provider
      value={{
        loadingHealth,
        healthError,
        retryLoadHealth,
        rawItems,
        items: decryptedItems,
        logs: decryptedLogs,
        auditLogs,
        vaultMeta,
        vaultUnlocked,
        vaultLockedHasData,
        pendingHealthSync: syncQueue.length,
        todaySlots,
        adherence7d,
        healthAIContext,
        currentTimeHHMM,
        isPending,
        upsertHealthItem,
        setHealthItemStatus,
        removeHealthItem,
        logDose,
        clearDoseLog,
        linkHealthItemToHabit,
        createLinkedHabitFromHealthItem,
        recordExportAudit,
        exportItemCalendarIcs,
        wipeAllHealthRecords,
        enableHealthVault,
        unlockHealthVault,
        lockHealthVault,
        disableHealthVault,
      }}
    >
      {children}
    </HealthContext.Provider>
  );
};

export function useHealth() {
  const ctx = useContext(HealthContext);
  if (!ctx) throw new Error('useHealth must be used inside HealthProvider');
  return ctx;
}
