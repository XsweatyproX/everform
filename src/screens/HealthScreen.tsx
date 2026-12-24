import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  CalendarPlus,
  Check,
  CloudOff,
  Edit3,
  Link2,
  Lock,
  Plus,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Unlock,
  User as UserIcon,
} from 'lucide-react';
import {
  findMatchingHabitForHealthItem,
  formatDueTimeLabel,
  formatHealthScheduleSummary,
  getShortDateLabel,
  WELLNESS_HABIT_PRESETS,
  type HealthItem,
  type HealthItemKind,
  type ScheduledDoseSlot,
} from '../core';
import { useApp } from '../context/AppContext';
import { useFeatures } from '../context/FeaturesContext';
import { useHealth } from '../context/HealthContext';
import { useI18n } from '../context/I18nContext';
import { useUserDraft } from '../hooks/useUserDraft';
import { trackEvent } from '../services/analytics';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ErrorCard } from '../components/ErrorCard';
import { HealthItemEditorSheet } from '../components/HealthItemEditorSheet';
import { HealthVaultSheet } from '../components/HealthVaultSheet';
import { RemindersSheet } from '../components/RemindersSheet';
import { HealthSkeleton } from '../components/Skeleton';
import { TemplateLibrarySheet } from '../components/TemplateLibrarySheet';
import { WellnessDashboardView } from '../components/WellnessDashboardView';

type HealthSubTab = 'wellness' | 'today' | 'medications' | 'supplements' | 'history';

export const HealthScreen: React.FC<{ onOpenSettings: () => void; embedded?: boolean }> = ({
  onOpenSettings,
  embedded = false,
}) => {
  const { user, profile, habits, todayKey, isOnline, createHabit } = useApp();
  const { reminderSettings } = useFeatures();
  const { t } = useI18n();
  const {
    loadingHealth,
    healthError,
    retryLoadHealth,
    items,
    logs,
    auditLogs,
    vaultMeta,
    vaultUnlocked,
    vaultLockedHasData,
    pendingHealthSync,
    todaySlots,
    adherence7d,
    isPending,
    logDose,
    clearDoseLog,
    setHealthItemStatus,
    removeHealthItem,
    createLinkedHabitFromHealthItem,
    exportItemCalendarIcs,
    wipeAllHealthRecords,
  } = useHealth();

  const [subTab, setSubTab] = useUserDraft<HealthSubTab>(user?.uid, 'health_subtab', 'today', 'ui');
  useEffect(() => {
    void trackEvent('health_dashboard_opened');
  }, []);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editorKind, setEditorKind] = useState<HealthItemKind>('medication');
  const [editingItem, setEditingItem] = useState<HealthItem | null>(null);
  const [vaultOpen, setVaultOpen] = useState(false);
  const [remindersOpen, setRemindersOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<HealthItem | null>(null);
  const [confirmWipe, setConfirmWipe] = useState(false);
  const [addingPresetId, setAddingPresetId] = useState<string | null>(null);
  const [templatesOpen, setTemplatesOpen] = useState(false);

  const medications = useMemo(() => items.filter((i) => i.kind === 'medication'), [items]);
  const supplements = useMemo(() => items.filter((i) => i.kind === 'supplement'), [items]);

  const upcomingSlots = useMemo(
    () => todaySlots.filter((s) => s.state === 'due' || s.state === 'upcoming' || s.state === 'as_needed'),
    [todaySlots]
  );
  const missedSlots = useMemo(() => todaySlots.filter((s) => s.state === 'missed'), [todaySlots]);
  const completedSlots = useMemo(
    () => todaySlots.filter((s) => s.state === 'taken' || s.state === 'skipped'),
    [todaySlots]
  );

  const existingHabitNames = useMemo(
    () => new Set(habits.filter((h) => h.status !== 'archived').map((h) => h.name.trim().toLowerCase())),
    [habits]
  );

  const openAdd = (kind: HealthItemKind) => {
    setEditingItem(null);
    setEditorKind(kind);
    setEditorOpen(true);
  };

  const openEdit = (item: HealthItem) => {
    if (item.isEncrypted && !vaultUnlocked) {
      setVaultOpen(true);
      return;
    }
    setEditingItem(item);
    setEditorKind(item.kind);
    setEditorOpen(true);
  };

  const handleAddWellnessPreset = async (preset: (typeof WELLNESS_HABIT_PRESETS)[number]) => {
    if (existingHabitNames.has(preset.name.toLowerCase()) || addingPresetId) return;
    setAddingPresetId(preset.id);
    try {
      await createHabit({
        name: preset.name,
        description: preset.description,
        reason: '',
        categoryId: preset.categoryId,
        icon: preset.icon,
        accent: 'sage',
        habitType: preset.habitType,
        targetValue: preset.targetValue,
        targetUnit: preset.targetUnit,
        frequencyType: 'daily',
        scheduleConfig: { reminderTime: preset.reminderTime },
        startDate: todayKey,
        endDate: null,
        status: 'active',
        isFavorite: false,
        reminderEnabled: Boolean(preset.reminderTime),
        reminderTime: preset.reminderTime,
      });
    } finally {
      setAddingPresetId(null);
    }
  };

  const renderSlotRow = (slot: ScheduledDoseSlot) => {
    const busy = isPending(`dose_${slot.logId}`) || isPending(`dose_clear_${slot.logId}`);
    const isTaken = slot.state === 'taken';
    const isSkipped = slot.state === 'skipped';
    const isMissed = slot.state === 'missed';

    return (
      <div
        key={slot.logId}
        className="px-4 py-3 flex items-center justify-between gap-3"
      >
        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-[11px] font-medium tabular-nums text-[var(--ef-ink-secondary)] shrink-0">
              {formatDueTimeLabel(slot.scheduledTime)}
            </span>
            <span className="text-[10px] uppercase tracking-wider text-[var(--ef-ink-muted)] shrink-0">
              {slot.item.kind === 'medication' ? 'Med' : 'Supp'}
            </span>
          </div>
          <div className="font-editorial text-[16px] font-semibold truncate text-[var(--ef-ink)]">
            {slot.item.name}
          </div>
          {slot.item.dosage && (
            <div className="text-[12px] text-[var(--ef-ink-secondary)] truncate">{slot.item.dosage}</div>
          )}
          {vaultLockedHasData && slot.item.isEncrypted && (
            <div className="text-[11px] text-[var(--ef-coral)] inline-flex items-center gap-1">
              <Lock className="w-3 h-3" /> Unlock vault to view details
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {isTaken || isSkipped ? (
            <>
              <span
                className={`text-[11px] font-medium px-2.5 py-1 rounded-full border ${
                  isTaken
                    ? 'border-[var(--ef-coral)]/40 text-[var(--ef-coral)]'
                    : 'border-[var(--ef-border)] text-[var(--ef-ink-secondary)]'
                }`}
              >
                {isTaken ? 'Taken' : 'Skipped'}
              </span>
              <button
                type="button"
                disabled={busy}
                onClick={() => void clearDoseLog(slot.item, slot.entryDate, slot.scheduledTime)}
                aria-label={`Undo ${slot.item.name}`}
                className="tap-press w-9 h-9 rounded-full border border-[var(--ef-border)] flex items-center justify-center text-[var(--ef-ink-secondary)] disabled:opacity-40"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={() => void logDose(slot.item, slot.entryDate, slot.scheduledTime, 'skipped')}
                className="tap-press min-h-[36px] px-3 rounded-full border border-[var(--ef-border)] text-[11px] font-medium text-[var(--ef-ink-secondary)] disabled:opacity-40"
              >
                Skip
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void logDose(slot.item, slot.entryDate, slot.scheduledTime, 'taken')}
                className={`tap-press min-h-[36px] px-3 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 disabled:opacity-40 ${
                  isMissed
                    ? 'border border-[var(--ef-coral)] text-[var(--ef-coral)] bg-transparent'
                    : 'bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)]'
                }`}
              >
                <Check className="w-3.5 h-3.5" />
                {isMissed ? 'Took late' : 'Taken'}
              </button>
            </>
          )}
        </div>
      </div>
    );
  };

  const renderItemCard = (item: HealthItem) => {
    const matchedHabit = findMatchingHabitForHealthItem(item, habits);
    const active = item.status === 'active';

    return (
      <div
        key={item.id}
        className="rounded-[18px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-4 space-y-2.5"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="flex items-center gap-2 min-w-0">
              <h3 className="font-editorial text-[18px] font-semibold truncate">{item.name}</h3>
              {!active && (
                <span className="text-[10px] uppercase tracking-wider text-[var(--ef-ink-muted)] shrink-0">
                  {item.status}
                </span>
              )}
              {item.isEncrypted && (
                <Lock className="w-3 h-3 text-[var(--ef-coral)] shrink-0" aria-label="Encrypted" />
              )}
            </div>
            {item.dosage && (
              <p className="text-[13px] text-[var(--ef-ink)]">{item.dosage}</p>
            )}
            <p className="text-[12px] text-[var(--ef-ink-secondary)]">
              {formatHealthScheduleSummary(item)}
              {item.endDate ? ` · ends ${getShortDateLabel(item.endDate)}` : ' · ongoing'}
            </p>
            {item.instructions && (
              <p className="text-[12px] text-[var(--ef-ink-muted)] leading-relaxed pt-0.5">{item.instructions}</p>
            )}
            {vaultLockedHasData && item.isEncrypted && (
              <button
                type="button"
                onClick={() => setVaultOpen(true)}
                className="text-[11px] text-[var(--ef-coral)] underline underline-offset-2 pt-0.5"
              >
                Unlock vault to read encrypted dosage & notes
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => openEdit(item)}
              aria-label={`Edit ${item.name}`}
              className="tap-press w-9 h-9 rounded-full border border-[var(--ef-border)] flex items-center justify-center text-[var(--ef-ink-secondary)]"
            >
              <Edit3 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setDeleteTarget(item)}
              aria-label={`Delete ${item.name}`}
              className="tap-press w-9 h-9 rounded-full border border-[#A64236]/40 flex items-center justify-center text-[#B53D30] dark:text-[#EB8C80]"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[var(--ef-border)]/50">
          {matchedHabit ? (
            <span className="inline-flex items-center gap-1 text-[11px] text-[var(--ef-ink-secondary)] px-2.5 py-1 rounded-full bg-[var(--ef-bg)] border border-[var(--ef-border)]/70">
              <Link2 className="w-3 h-3 text-[var(--ef-coral)]" />
              Linked: {matchedHabit.name}
            </span>
          ) : (
            active && (
              <button
                type="button"
                disabled={isPending(`link_create_${item.id}`)}
                onClick={() => void createLinkedHabitFromHealthItem(item)}
                className="tap-press inline-flex items-center gap-1 text-[11px] font-medium text-[var(--ef-ink-secondary)] hover:text-[var(--ef-ink)] px-2.5 py-1 rounded-full border border-[var(--ef-border)]"
              >
                <Link2 className="w-3 h-3 text-[var(--ef-coral)]" />
                Link as habit
              </button>
            )
          )}

          {active && item.scheduleType !== 'as_needed' && (
            <button
              type="button"
              onClick={() => exportItemCalendarIcs(item)}
              className="tap-press inline-flex items-center gap-1 text-[11px] text-[var(--ef-ink-secondary)] hover:text-[var(--ef-ink)] px-2.5 py-1 rounded-full border border-[var(--ef-border)]"
            >
              <CalendarPlus className="w-3 h-3 text-[var(--ef-coral)]" />
              Calendar alert
            </button>
          )}

          {active && (
            <button
              type="button"
              onClick={() => void setHealthItemStatus(item.id, 'discontinued')}
              className="tap-press text-[11px] text-[var(--ef-ink-muted)] hover:text-[var(--ef-ink)] px-2 py-1 ms-auto"
            >
              Discontinue
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className={embedded ? 'text-[var(--ef-ink)]' : 'min-h-[100dvh] bg-[var(--ef-canvas)] text-[var(--ef-ink)] pb-nav'}>
      {!embedded && (
        <header className="sticky top-0 z-30 bg-[var(--ef-canvas)]/95 backdrop-blur-md pt-safe border-b border-[var(--ef-border)]/40">
          <div className="max-w-md lg:max-w-4xl mx-auto px-4 sm:px-5 h-[50px] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <h1 className="font-editorial text-[24px] font-semibold tracking-tight">{t('health.title')}</h1>
              {(!isOnline || pendingHealthSync > 0) && (
                <span className="inline-flex items-center gap-1 text-[11px] text-[var(--ef-coral)]">
                  <CloudOff className="w-3.5 h-3.5" />
                  {isOnline ? `${pendingHealthSync}` : t('common.offline')}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setVaultOpen(true)}
              aria-label="Health privacy vault"
              className="tap-press w-[34px] h-[34px] rounded-full border border-[var(--ef-border)] bg-[var(--ef-surface)] flex items-center justify-center text-[var(--ef-ink-secondary)]"
            >
              {vaultMeta?.enabled ? (
                vaultUnlocked ? <Unlock className="w-4 h-4 text-[var(--ef-coral)]" /> : <Lock className="w-4 h-4 text-[var(--ef-coral)]" />
              ) : (
                <ShieldCheck className="w-4 h-4" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setRemindersOpen(true)}
              aria-label="Reminder settings"
              className="tap-press w-[34px] h-[34px] rounded-full border border-[var(--ef-border)] bg-[var(--ef-surface)] flex items-center justify-center text-[var(--ef-ink-secondary)]"
            >
              <Bell className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => openAdd(subTab === 'supplements' ? 'supplement' : 'medication')}
              aria-label="Add medication or supplement"
              className="tap-press w-[34px] h-[34px] rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] flex items-center justify-center"
            >
              <Plus className="w-[18px] h-[18px]" strokeWidth={2} />
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              aria-label="Settings"
              className="tap-press w-[34px] h-[34px] rounded-full border border-[var(--ef-border)] bg-[var(--ef-surface)] flex items-center justify-center overflow-hidden text-[var(--ef-ink-secondary)]"
            >
              {profile?.avatarUrl && /^https:\/\//.test(profile.avatarUrl) ? (
                <img src={profile.avatarUrl} alt={profile.displayName} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
              ) : (
                <UserIcon className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>
      </header>
      )}

      <main className={embedded ? 'space-y-4' : 'max-w-md lg:max-w-4xl mx-auto px-4 sm:px-5 pt-3 space-y-4'}>
        {embedded && (
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] text-[var(--ef-ink-secondary)]">
              Medications, supplements, vault & wellness targets
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setVaultOpen(true)}
                aria-label="Health privacy vault"
                className="tap-press min-h-[34px] px-3 rounded-full border border-[var(--ef-border)] bg-[var(--ef-surface)] text-[11px] font-medium inline-flex items-center gap-1.5"
              >
                {vaultMeta?.enabled ? (vaultUnlocked ? <Unlock className="w-3.5 h-3.5 text-[var(--ef-coral)]" /> : <Lock className="w-3.5 h-3.5 text-[var(--ef-coral)]" />) : <ShieldCheck className="w-3.5 h-3.5" />}
                <span>Vault</span>
              </button>
              <button
                type="button"
                onClick={() => openAdd(subTab === 'supplements' ? 'supplement' : 'medication')}
                className="tap-press min-h-[34px] px-3 rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-[11px] font-semibold inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </div>
          </div>
        )}
        {/* Sub-tab bar */}
        <div className="flex gap-1 p-1 rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)] overflow-x-auto no-scrollbar">
          {([
            ['today', 'Today'],
            ['wellness', 'Wellness'],
            ['medications', 'Meds'],
            ['supplements', 'Supps'],
            ['history', 'History'],
          ] as Array<[HealthSubTab, string]>).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id)}
              className={`tap-press flex-1 min-w-[56px] min-h-[36px] px-2 rounded-xl text-[12px] font-medium whitespace-nowrap ${
                subTab === id ? 'bg-[var(--ef-elevated)] text-[var(--ef-ink)]' : 'text-[var(--ef-ink-secondary)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {healthError && (
          <ErrorCard error={healthError} context="load" onRetry={() => void retryLoadHealth()} />
        )}

        {loadingHealth && items.length === 0 && subTab !== 'wellness' && <HealthSkeleton />}

        {subTab === 'wellness' && <WellnessDashboardView />}

        {vaultLockedHasData && (
          <button
            type="button"
            onClick={() => setVaultOpen(true)}
            className="tap-press w-full rounded-[16px] border border-[var(--ef-coral)]/50 bg-[var(--ef-coral-soft)] px-4 py-3 flex items-center justify-between text-start text-[12px]"
          >
            <span className="inline-flex items-center gap-2 text-[var(--ef-ink)]">
              <Lock className="w-4 h-4 text-[var(--ef-coral)]" />
              Health Vault is locked — tap to unlock private details.
            </span>
          </button>
        )}

        {!(loadingHealth && items.length === 0) && subTab === 'today' && (
          <div className="space-y-4">
            {/* Compact summary strip */}
            <section className="rounded-[20px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-4 grid grid-cols-3 gap-3 text-center">
              <div>
                <div className="font-editorial text-[24px] font-semibold tabular-nums leading-tight">
                  {adherence7d.adherenceRate !== null ? `${adherence7d.adherenceRate}%` : '—'}
                </div>
                <div className="text-[11px] text-[var(--ef-ink-secondary)]">7-day rate</div>
              </div>
              <div className="border-x border-[var(--ef-border)]/60">
                <div className="font-editorial text-[24px] font-semibold tabular-nums leading-tight">
                  {adherence7d.activeMedications}
                </div>
                <div className="text-[11px] text-[var(--ef-ink-secondary)]">Active meds</div>
              </div>
              <div>
                <div className="font-editorial text-[24px] font-semibold tabular-nums leading-tight">
                  {adherence7d.activeSupplements}
                </div>
                <div className="text-[11px] text-[var(--ef-ink-secondary)]">Supplements</div>
              </div>
            </section>

            {/* Missed today */}
            {missedSlots.length > 0 && (
              <section className="space-y-2">
                <h2 className="font-editorial text-[18px] font-semibold text-[var(--ef-coral)]">Missed earlier</h2>
                <div className="rounded-[18px] border border-[var(--ef-coral)]/40 bg-[var(--ef-surface)] divide-y divide-[var(--ef-border)]/60">
                  {missedSlots.map(renderSlotRow)}
                </div>
              </section>
            )}

            {/* Due & upcoming */}
            <section className="space-y-2">
              <div className="flex items-baseline justify-between">
                <h2 className="font-editorial text-[18px] font-semibold">Today’s schedule</h2>
                <span className="text-[11px] text-[var(--ef-ink-muted)]">
                  {reminderSettings.browserEnabled ? 'Alerts on' : 'Tap bell for alerts'}
                </span>
              </div>
              {upcomingSlots.length === 0 && completedSlots.length === 0 && missedSlots.length === 0 ? (
                <div className="rounded-[18px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-5 text-center space-y-3">
                  <p className="text-sm text-[var(--ef-ink-secondary)]">
                    No medications or supplements scheduled today.
                  </p>
                  <div className="flex items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => openAdd('medication')}
                      className="tap-press min-h-[40px] px-4 rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-xs font-semibold"
                    >
                      Add medication
                    </button>
                    <button
                      type="button"
                      onClick={() => openAdd('supplement')}
                      className="tap-press min-h-[40px] px-4 rounded-full border border-[var(--ef-border)] text-xs font-medium"
                    >
                      Add supplement
                    </button>
                  </div>
                </div>
              ) : upcomingSlots.length > 0 ? (
                <div className="rounded-[18px] border border-[var(--ef-border)] bg-[var(--ef-surface)] divide-y divide-[var(--ef-border)]/60">
                  {upcomingSlots.map(renderSlotRow)}
                </div>
              ) : (
                <div className="rounded-[16px] border border-[var(--ef-border)] bg-[var(--ef-surface)] px-4 py-3 text-xs text-[var(--ef-ink-secondary)]">
                  All scheduled items for today have been logged.
                </div>
              )}
            </section>

            {/* Logged today */}
            {completedSlots.length > 0 && (
              <section className="space-y-2">
                <h2 className="font-editorial text-[18px] font-semibold">Completed today</h2>
                <div className="rounded-[18px] border border-[var(--ef-border)] bg-[var(--ef-surface)] divide-y divide-[var(--ef-border)]/60 opacity-90">
                  {completedSlots.map(renderSlotRow)}
                </div>
              </section>
            )}

            {/* Subtle Wellness Habit Bridges */}
            <section className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-editorial text-[18px] font-semibold">Everyday wellness habits</h2>
                <button
                  type="button"
                  onClick={() => setTemplatesOpen(true)}
                  className="text-xs font-medium text-[var(--ef-coral)] hover:underline"
                >
                  All templates →
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {WELLNESS_HABIT_PRESETS.map((preset) => {
                  const exists = existingHabitNames.has(preset.name.toLowerCase());
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      disabled={exists || addingPresetId === preset.id}
                      onClick={() => void handleAddWellnessPreset(preset)}
                      className="tap-press rounded-[16px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-3 text-start space-y-1 disabled:opacity-60"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-editorial text-[15px] font-semibold capitalize truncate">
                          {preset.name}
                        </span>
                        {exists ? (
                          <Check className="w-3.5 h-3.5 text-[var(--ef-coral)] shrink-0" />
                        ) : (
                          <Plus className="w-3.5 h-3.5 text-[var(--ef-ink-muted)] shrink-0" />
                        )}
                      </div>
                      <span className="text-[11px] text-[var(--ef-ink-secondary)] block">
                        {exists ? 'In your habits' : `${preset.targetValue} ${preset.targetUnit}`}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>
        )}

        {subTab === 'medications' && (
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-editorial text-[18px] font-semibold">Medications</h2>
              <button
                type="button"
                onClick={() => openAdd('medication')}
                className="tap-press min-h-[34px] px-3 rounded-full border border-[var(--ef-border)] text-xs font-medium inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Add
              </button>
            </div>
            {medications.length === 0 ? (
              <div className="rounded-[18px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-5 text-sm text-[var(--ef-ink-secondary)]">
                No medications added yet. Schedules stay strictly private to your account.
              </div>
            ) : (
              medications.map(renderItemCard)
            )}
          </section>
        )}

        {subTab === 'supplements' && (
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-editorial text-[18px] font-semibold">Supplements</h2>
              <button
                type="button"
                onClick={() => openAdd('supplement')}
                className="tap-press min-h-[34px] px-3 rounded-full border border-[var(--ef-border)] text-xs font-medium inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Add
              </button>
            </div>
            {supplements.length === 0 ? (
              <div className="rounded-[18px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-5 text-sm text-[var(--ef-ink-secondary)]">
                Track vitamins and supplements separately from prescribed medications.
              </div>
            ) : (
              supplements.map(renderItemCard)
            )}
          </section>
        )}

        {subTab === 'history' && (
          <div className="space-y-4">
            <section className="space-y-2">
              <h2 className="font-editorial text-[18px] font-semibold">Recent dose log</h2>
              {logs.length === 0 ? (
                <div className="rounded-[18px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-4 text-xs text-[var(--ef-ink-secondary)]">
                  Logged doses will appear here.
                </div>
              ) : (
                <div className="rounded-[18px] border border-[var(--ef-border)] bg-[var(--ef-surface)] divide-y divide-[var(--ef-border)]/60">
                  {logs.slice(0, 30).map((log) => {
                    const matched = items.find((i) => i.id === log.itemId);
                    return (
                      <div key={log.id} className="px-4 py-2.5 flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <div className="font-medium truncate text-[var(--ef-ink)]">
                            {matched?.name ?? (log.kind === 'medication' ? 'Medication' : 'Supplement')}
                          </div>
                          <div className="text-[11px] text-[var(--ef-ink-muted)] tabular-nums">
                            {getShortDateLabel(log.entryDate)} · {formatDueTimeLabel(log.scheduledTime)}
                          </div>
                        </div>
                        <span
                          className={`capitalize font-medium ${
                            log.status === 'taken' ? 'text-[var(--ef-coral)]' : 'text-[var(--ef-ink-secondary)]'
                          }`}
                        >
                          {log.status}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="space-y-2">
              <h2 className="font-editorial text-[18px] font-semibold">Activity audit log</h2>
              {auditLogs.length === 0 ? (
                <div className="rounded-[18px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-4 text-xs text-[var(--ef-ink-secondary)]">
                  Sensitive health actions are recorded here without storing dosages or private notes.
                </div>
              ) : (
                <div className="rounded-[18px] border border-[var(--ef-border)] bg-[var(--ef-surface)] divide-y divide-[var(--ef-border)]/60">
                  {auditLogs.slice(0, 20).map((aud) => (
                    <div key={aud.id} className="px-4 py-2.5 space-y-0.5 text-xs">
                      <div className="text-[var(--ef-ink)]">{aud.summary}</div>
                      <div className="text-[10px] text-[var(--ef-ink-muted)] tabular-nums">
                        {aud.createdAt.slice(0, 16).replace('T', ' ')} UTC
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {(items.length > 0 || logs.length > 0 || auditLogs.length > 0) && (
              <button
                type="button"
                onClick={() => setConfirmWipe(true)}
                className="tap-press w-full min-h-[44px] rounded-full border border-[#A64236]/40 text-xs font-medium text-[#B53D30] dark:text-[#EB8C80]"
              >
                Delete all health records
              </button>
            )}
          </div>
        )}

        <p className="text-[11px] text-[var(--ef-ink-muted)] leading-relaxed pt-1">
          Habimora supports personal organization only and does not provide medical advice, diagnoses, or dosage recommendations. Follow your healthcare professional or official product labels.
        </p>
      </main>

      {editorOpen && (
        <HealthItemEditorSheet
          initialItem={editingItem}
          defaultKind={editorKind}
          onClose={() => {
            setEditorOpen(false);
            setEditingItem(null);
          }}
        />
      )}

      <HealthVaultSheet open={vaultOpen} onClose={() => setVaultOpen(false)} />
      <RemindersSheet open={remindersOpen} onClose={() => setRemindersOpen(false)} />

      {deleteTarget && (
        <ConfirmDialog
          title={`Delete "${deleteTarget.name}"?`}
          description="This permanently removes this schedule and its dose history from your account."
          confirmLabel="Delete"
          destructive
          onCancel={() => setDeleteTarget(null)}
          onConfirm={async () => {
            const id = deleteTarget.id;
            setDeleteTarget(null);
            await removeHealthItem(id);
          }}
        />
      )}

      {confirmWipe && (
        <ConfirmDialog
          title="Delete all health records?"
          description="This permanently erases all medications, supplements, dose logs, audit logs, and vault encryption metadata."
          confirmLabel="Erase health data"
          destructive
          onCancel={() => setConfirmWipe(false)}
          onConfirm={async () => {
            setConfirmWipe(false);
            await wipeAllHealthRecords();
          }}
        />
      )}
      <TemplateLibrarySheet
        open={templatesOpen}
        initialTab="wellness"
        onClose={() => setTemplatesOpen(false)}
      />
    </div>
  );
};
