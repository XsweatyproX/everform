import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Pencil, Plus, Search, Shield, Trash2, X } from 'lucide-react';
import { JOURNAL_PROMPTS, type JournalEntry } from '../core';
import { useApp } from '../context/AppContext';
import { useFeatures } from '../context/FeaturesContext';
import { useI18n } from '../context/I18nContext';
import { useUserDraft } from '../hooks/useUserDraft';
import { trackEvent } from '../services/analytics';
import { ConfirmDialog } from './ConfirmDialog';
import { ErrorCard } from './ErrorCard';
import { JournalSkeleton } from './Skeleton';

const MOOD_LABEL_KEYS = [
  'journal.moodHeavy',
  'journal.moodLow',
  'journal.moodSteady',
  'journal.moodGood',
  'journal.moodBright',
] as const;

interface NewJournalDraft {
  draftActive: boolean;
  mood: 1 | 2 | 3 | 4 | 5;
  energy: 1 | 2 | 3 | 4 | 5;
  prompt: string;
  content: string;
}

const DEFAULT_JOURNAL_DRAFT: NewJournalDraft = {
  draftActive: false,
  mood: 3,
  energy: 3,
  prompt: JOURNAL_PROMPTS[0],
  content: '',
};

export const JournalView: React.FC = () => {
  const { user, todayKey } = useApp();
  const { t, tx, formatDate, formatNumber } = useI18n();
  const MOOD_LABELS = MOOD_LABEL_KEYS.map((k) => t(k));
  const {
    loadingFeatures,
    featuresError,
    retryLoadFeatures,
    journalEntries,
    upsertJournalEntry,
    removeJournalEntry,
    isPending,
  } = useFeatures();

  const [query, setQuery] = useState('');
  const [showEditor, setShowEditor] = useState(false);
  const [editing, setEditing] = useState<JournalEntry | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<JournalEntry | null>(null);
  const [saveError, setSaveError] = useState<unknown>(null);

  const [newDraft, setNewDraft, clearNewDraft] = useUserDraft<NewJournalDraft>(
    user?.uid,
    'journal_new_entry',
    DEFAULT_JOURNAL_DRAFT,
    'draft'
  );

  // Separate ephemeral edit buffer so editing an existing entry never overwrites an unfinished new draft
  const [editMood, setEditMood] = useState<1 | 2 | 3 | 4 | 5>(3);
  const [editEnergy, setEditEnergy] = useState<1 | 2 | 3 | 4 | 5>(3);
  const [editPrompt, setEditPrompt] = useState<string>(JOURNAL_PROMPTS[0]);
  const [editContent, setEditContent] = useState('');

  const searchTrackedRef = useRef(false);
  useEffect(() => {
    void trackEvent('journal_opened');
  }, []);

  useEffect(() => {
    if (query.trim().length >= 2 && !searchTrackedRef.current) {
      searchTrackedRef.current = true;
      void trackEvent('search_used', { area: 'journal' });
    }
  }, [query]);

  const activeMood = editing ? editMood : newDraft.mood;
  const activeEnergy = editing ? editEnergy : newDraft.energy;
  const activePrompt = editing ? editPrompt : newDraft.prompt;
  const activeContent = editing ? editContent : newDraft.content;

  const setActiveMood = (m: 1 | 2 | 3 | 4 | 5) => {
    if (editing) setEditMood(m);
    else setNewDraft((prev) => ({ ...prev, draftActive: true, mood: m }));
  };
  const setActiveEnergy = (en: 1 | 2 | 3 | 4 | 5) => {
    if (editing) setEditEnergy(en);
    else setNewDraft((prev) => ({ ...prev, draftActive: true, energy: en }));
  };
  const setActivePrompt = (p: string) => {
    if (editing) setEditPrompt(p);
    else setNewDraft((prev) => ({ ...prev, draftActive: true, prompt: p }));
  };
  const setActiveContent = (c: string) => {
    if (editing) setEditContent(c);
    else setNewDraft((prev) => ({ ...prev, draftActive: true, content: c }));
  };

  const openNew = () => {
    setEditing(null);
    setSaveError(null);
    if (!newDraft.draftActive && !newDraft.content.trim()) {
      setNewDraft({
        draftActive: true,
        mood: 3,
        energy: 3,
        prompt: JOURNAL_PROMPTS[Math.floor(Math.random() * JOURNAL_PROMPTS.length)],
        content: '',
      });
    }
    setShowEditor(true);
  };

  const openEdit = (entry: JournalEntry) => {
    setEditing(entry);
    setSaveError(null);
    setEditMood(entry.mood);
    setEditEnergy(entry.energy);
    setEditPrompt(entry.prompt);
    setEditContent(entry.content);
    setShowEditor(true);
  };

  const closeEditor = () => {
    if (!editing && newDraft.content.trim().length > 0) {
      void trackEvent('journal_draft_saved');
    }
    setShowEditor(false);
    setSaveError(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeContent.trim()) return;
    setSaveError(null);
    try {
      const ok = await upsertJournalEntry(
        {
          entryDate: editing?.entryDate ?? todayKey,
          mood: activeMood,
          energy: activeEnergy,
          prompt: activePrompt,
          content: activeContent.trim(),
        },
        editing?.id
      );
      if (ok) {
        if (!editing) clearNewDraft();
        setShowEditor(false);
        setEditing(null);
      } else {
        setSaveError('Could not save this reflection right now. Your text is preserved above.');
      }
    } catch (err) {
      setSaveError(err);
    }
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return journalEntries;
    return journalEntries.filter(
      (j) =>
        j.content.toLowerCase().includes(q) ||
        j.prompt.toLowerCase().includes(q) ||
        j.entryDate.includes(q)
    );
  }, [journalEntries, query]);

  const saveKey = `journal_save_${editing?.id ?? 'new'}`;

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-editorial text-[24px] font-semibold leading-tight">{tx('c.jrnTitle')}</h2>
          <p className="text-[12px] text-[var(--ef-ink-secondary)] flex items-center gap-1 mt-0.5">
            <Shield className="w-3.5 h-3.5 text-[var(--ef-coral)]" />
            Strictly private — never shared publicly.
          </p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="tap-press min-h-[40px] px-3.5 rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-[13px] font-semibold flex items-center gap-1.5 shrink-0"
        >
          <Plus className="w-4 h-4" />
          {newDraft.content.trim() ? 'Resume draft' : 'Write'}
        </button>
      </div>

      {featuresError && journalEntries.length === 0 && (
        <ErrorCard error={featuresError} context="load" onRetry={() => void retryLoadFeatures()} />
      )}

      {journalEntries.length > 0 && (
        <div className="relative">
          <Search className="w-4 h-4 text-[var(--ef-ink-muted)] absolute start-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={tx('journalUI.searchPlaceholder')}
            className="w-full min-h-[42px] rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)] ps-10 pe-3 text-[13px]"
          />
        </div>
      )}

      {loadingFeatures && journalEntries.length === 0 ? (
        <JournalSkeleton />
      ) : filtered.length === 0 ? (
        <div className="rounded-[24px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-6 text-center space-y-2">
          <BookOpen className="w-6 h-6 text-[var(--ef-ink-muted)] mx-auto" />
          <p className="text-[14px] font-medium">
            {journalEntries.length === 0 ? tx('journalUI.emptyTitle') : tx('journalUI.noMatches')}
          </p>
          <p className="text-[12px] text-[var(--ef-ink-secondary)]">
            {tx('journalUI.emptyDesc')}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((entry) => (
            <article
              key={entry.id}
              className="rounded-[22px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-4 space-y-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[12px] tabular-nums text-[var(--ef-coral)]">{formatDate(entry.entryDate)}</p>
                  <p className="text-[11px] text-[var(--ef-ink-muted)]">
                    {tx('journalUI.moodLabel')}: {MOOD_LABELS[entry.mood - 1]} ({formatNumber(entry.mood)}/5) · {tx('journalUI.energyLabel')}: {formatNumber(entry.energy)}/5
                  </p>
                </div>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => openEdit(entry)}
                    aria-label={tx('journalUI.editEntryAria')}
                    className="tap-press w-9 h-9 rounded-full border border-[var(--ef-border)] flex items-center justify-center text-[var(--ef-ink-secondary)]"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(entry)}
                    aria-label={tx('journalUI.deleteEntryAria')}
                    className="tap-press w-9 h-9 rounded-full border border-[var(--ef-border)] flex items-center justify-center text-[var(--ef-ink-secondary)]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              {entry.prompt && (
                <p className="text-[12px] italic text-[var(--ef-ink-secondary)]">{entry.prompt}</p>
              )}
              <p className="text-[14px] leading-relaxed whitespace-pre-wrap text-[var(--ef-ink)]">{entry.content}</p>
            </article>
          ))}
        </div>
      )}

      {showEditor && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={(e) => void handleSave(e)}
            className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-t-[28px] sm:rounded-[28px] border border-[var(--ef-border)] bg-[var(--ef-canvas)] p-5 pb-safe space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-editorial text-[22px] font-semibold">
                {editing ? tx('journalUI.editReflection') : tx('journalUI.dailyReflection')}
              </h3>
              <button
                type="button"
                onClick={closeEditor}
                aria-label={tx('journalUI.closeEditorAria')}
                className="tap-press w-9 h-9 rounded-full border border-[var(--ef-border)] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {Boolean(saveError) && (
              <ErrorCard error={saveError} context="save" compact onDismiss={() => setSaveError(null)} />
            )}

            <div className="space-y-1.5">
              <span className="text-[11px] text-[var(--ef-ink-muted)] block">
                {tx('journalUI.moodLabel')} ({MOOD_LABELS[activeMood - 1]})
              </span>
              <div className="grid grid-cols-5 gap-1.5">
                {([1, 2, 3, 4, 5] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setActiveMood(v)}
                    className={`tap-press min-h-[38px] rounded-xl border text-[13px] tabular-nums ${
                      activeMood === v
                        ? 'bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] border-transparent font-semibold'
                        : 'border-[var(--ef-border)] text-[var(--ef-ink-secondary)]'
                    }`}
                  >
                    {formatNumber(v)}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-[11px] text-[var(--ef-ink-muted)] block">{tx('journalUI.energyLevel')}</span>
              <div className="grid grid-cols-5 gap-1.5">
                {([1, 2, 3, 4, 5] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setActiveEnergy(v)}
                    className={`tap-press min-h-[38px] rounded-xl border text-[13px] tabular-nums ${
                      activeEnergy === v
                        ? 'bg-[var(--ef-coral)] text-[#11120F] border-transparent font-semibold'
                        : 'border-[var(--ef-border)] text-[var(--ef-ink-secondary)]'
                    }`}
                  >
                    {v}
                  </button>
                ))}
              </div>
            </div>

            <label className="block">
              <span className="text-[11px] text-[var(--ef-ink-muted)] block mb-1">{tx('c.jrnPrompt')}</span>
              <select
                value={activePrompt}
                onChange={(e) => setActivePrompt(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-[var(--ef-border)] bg-[var(--ef-surface)] px-3 text-[13px]"
              >
                {JOURNAL_PROMPTS.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </label>

            <textarea
              rows={5}
              required
              value={activeContent}
              onChange={(e) => setActiveContent(e.target.value)}
              placeholder={tx('f.journalWritePlaceholder')}
              className="w-full rounded-xl border border-[var(--ef-border)] bg-[var(--ef-surface)] p-3 text-[14px] leading-relaxed"
            />

            <button
              type="submit"
              disabled={isPending(saveKey)}
              className="tap-press w-full min-h-[48px] rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-[14px] font-semibold disabled:opacity-50"
            >
              {isPending(saveKey) ? 'Saving…' : 'Save entry'}
            </button>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={tx('f.journalDeleteTitle')}
        description={tx('c.jrnDeleteDesc')}
        confirmLabel={tx('c.delete')}
        destructive
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) void removeJournalEntry(deleteTarget.id);
          setDeleteTarget(null);
        }}
      />
    </div>
  );
};
