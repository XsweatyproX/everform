import React, { useMemo, useRef, useState } from 'react';
import { Camera, MapPin, Pencil, Plus, Search, Shield, Sparkles, Trash2, X } from 'lucide-react';
import { filterSpaceItems, SPACE_CATEGORIES, SPACE_ROOMS, type SpaceItem } from '../core';
import { useApp } from '../context/AppContext';
import { useFeatures } from '../context/FeaturesContext';
import { useI18n } from '../context/I18nContext';
import { useUserDraft } from '../hooks/useUserDraft';
import { trackEvent } from '../services/analytics';
import { requestSpacesAISearch } from '../services/aiClient';
import { ConfirmDialog } from './ConfirmDialog';
import { ErrorCard } from './ErrorCard';
import { SpacesSkeleton } from './Skeleton';

const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_RAW_IMAGE_BYTES = 8 * 1024 * 1024; // 8 MB before compression
const SAFE_DATA_IMAGE_RE = /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/;

function isSafeSpaceImageUrl(url: string | null): url is string {
  return Boolean(url && SAFE_DATA_IMAGE_RE.test(url));
}

async function hasValidImageSignature(file: File): Promise<boolean> {
  const slice = await file.slice(0, 12).arrayBuffer();
  const bytes = new Uint8Array(slice);
  if (bytes.length < 12) return false;
  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return true;
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return true;
  }
  // WEBP: RIFF....WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return true;
  }
  return false;
}

async function compressImageToDataUrl(file: File): Promise<string> {
  if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
    throw new Error('Only JPEG, PNG, or WebP images are allowed.');
  }
  if (file.size > MAX_RAW_IMAGE_BYTES) {
    throw new Error('Image must be 8 MB or smaller.');
  }
  const validMagic = await hasValidImageSignature(file);
  if (!validMagic) {
    throw new Error('File content does not match a valid JPEG, PNG, or WebP image.');
  }
  const bitmap = await createImageBitmap(file);
  const maxDim = 640;
  const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Image processing unavailable.');
  // Drawing onto canvas strips EXIF / GPS metadata automatically
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  let quality = 0.72;
  let dataUrl = canvas.toDataURL('image/jpeg', quality);
  while (dataUrl.length > 210000 && quality > 0.35) {
    quality -= 0.1;
    dataUrl = canvas.toDataURL('image/jpeg', quality);
  }
  if (dataUrl.length > 218000 || !isSafeSpaceImageUrl(dataUrl)) {
    throw new Error('Image could not be safely compressed. Choose a smaller photo.');
  }
  return dataUrl;
}

export const SpacesView: React.FC = () => {
  const { user } = useApp();
  const { t, tx } = useI18n();
  const {
    loadingFeatures,
    featuresError,
    retryLoadFeatures,
    spaces,
    upsertSpaceItem,
    removeSpaceItem,
    isPending,
  } = useFeatures();
  const [query, setQuery] = useState('');
  const [roomFilter, setRoomFilter] = useUserDraft<string>(user?.uid, 'spaces_room_filter', 'all', 'ui');
  const [lastRoom, setLastRoom] = useUserDraft<string>(user?.uid, 'spaces_last_room', SPACE_ROOMS[0], 'ui');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<SpaceItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SpaceItem | null>(null);

  // Form fields
  const [name, setName] = useState('');
  const [room, setRoom] = useState<string>(lastRoom || SPACE_ROOMS[0]);
  const [location, setLocation] = useState('');
  const [category, setCategory] = useState<string>(SPACE_CATEGORIES[0]);
  const [notes, setNotes] = useState('');
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [formError, setFormError] = useState<unknown>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // AI natural-language search state
  const [aiAnswer, setAiAnswer] = useState<string | null>(null);
  const [aiMatchedIds, setAiMatchedIds] = useState<string[] | null>(null);
  const [aiSearching, setAiSearching] = useState(false);
  const [aiError, setAiError] = useState<unknown>(null);

  const openNew = () => {
    setEditing(null);
    setName('');
    setRoom(lastRoom || SPACE_ROOMS[0]);
    setLocation('');
    setCategory(SPACE_CATEGORIES[0]);
    setNotes('');
    setImageUrl(null);
    setFormError(null);
    setShowForm(true);
  };

  const openEdit = (item: SpaceItem) => {
    setEditing(item);
    setName(item.name);
    setRoom(item.room);
    setLocation(item.location);
    setCategory(item.category);
    setNotes(item.notes);
    setImageUrl(item.imageUrl);
    setFormError(null);
    setShowForm(true);
  };

  const handlePhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFormError(null);
    try {
      const compressed = await compressImageToDataUrl(file);
      setImageUrl(compressed);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not process image.');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !location.trim()) {
      setFormError(tx('c.spaceReqErr'));
      return;
    }
    setFormError(null);
    const ok = await upsertSpaceItem(
      {
        name: name.trim(),
        room,
        location: location.trim(),
        category,
        notes: notes.trim(),
        imageUrl,
      },
      editing?.id
    );
    if (ok) {
      setLastRoom(room);
      setShowForm(false);
      setEditing(null);
    }
  };

  const handleAISearch = async () => {
    if (!query.trim() || spaces.length === 0 || aiSearching) return;
    void trackEvent('search_used', { area: 'spaces_ai' });
    setAiSearching(true);
    setAiError(null);
    setAiAnswer(null);
    try {
      const res = await requestSpacesAISearch(
        query.trim(),
        spaces.map((s) => ({
          id: s.id,
          name: s.name,
          room: s.room,
          location: s.location,
          category: s.category,
          notes: s.notes,
        }))
      );
      setAiAnswer(res.answer || 'No matching items found.');
      setAiMatchedIds(Array.isArray(res.matchedIds) ? res.matchedIds : []);
    } catch (err) {
      setAiError(err);
      setAiMatchedIds(null);
    } finally {
      setAiSearching(false);
    }
  };

  const visibleItems = useMemo(() => {
    if (aiMatchedIds !== null) {
      return spaces.filter((s) => aiMatchedIds.includes(s.id));
    }
    return filterSpaceItems(spaces, query, roomFilter);
  }, [aiMatchedIds, query, roomFilter, spaces]);

  const recentlyAdded = useMemo(() => spaces.slice(0, 3), [spaces]);
  const savingKey = `space_save_${editing?.id ?? 'new'}`;

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-editorial text-[24px] font-semibold leading-tight">{t('spaces.title')}</h2>
          <p className="text-[12px] text-[var(--ef-ink-secondary)] flex items-center gap-1 mt-0.5">
            <Shield className="w-3.5 h-3.5 text-[var(--ef-coral)]" />
            Private item locations — only you can see these.
          </p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="tap-press min-h-[40px] px-3.5 rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-[13px] font-semibold flex items-center gap-1.5 shrink-0"
        >
          <Plus className="w-4 h-4" />
          {t('spaces.addItem')}
        </button>
      </div>

      {/* Search & AI Natural-Language Finder */}
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[var(--ef-ink-muted)] absolute start-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                if (aiMatchedIds !== null) {
                  setAiMatchedIds(null);
                  setAiAnswer(null);
                }
              }}
              placeholder={t('spaces.searchPlaceholder')}
              className="w-full min-h-[44px] rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)] ps-10 pe-3 text-[13px] text-[var(--ef-ink)] placeholder:text-[var(--ef-ink-muted)]"
            />
          </div>
          <button
            type="button"
            disabled={aiSearching || !query.trim() || spaces.length === 0}
            onClick={() => void handleAISearch()}
            title={t('spaces.aiSearch')}
            className="tap-press min-h-[44px] px-3 rounded-2xl border border-[var(--ef-coral)]/50 bg-[var(--ef-surface)] text-[var(--ef-coral)] text-[12px] font-medium flex items-center gap-1 disabled:opacity-40 shrink-0"
          >
            <Sparkles className="w-4 h-4" />
            {aiSearching ? '…' : t('spaces.aiSearch')}
          </button>
        </div>

        {/* Room filter */}
        <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          {['all', ...SPACE_ROOMS].map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => {
                setRoomFilter(r);
                setAiMatchedIds(null);
                setAiAnswer(null);
              }}
              className={`tap-press min-h-[32px] px-3 rounded-full text-[12px] whitespace-nowrap border ${
                roomFilter === r
                  ? 'bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] border-transparent font-medium'
                  : 'border-[var(--ef-border)] text-[var(--ef-ink-secondary)]'
              }`}
            >
              {r === 'all' ? 'All rooms' : r}
            </button>
          ))}
        </div>

        {aiAnswer && (
          <div className="rounded-2xl border border-[var(--ef-coral)]/40 bg-[var(--ef-surface)] px-3.5 py-2.5 text-[13px] flex items-start justify-between gap-2">
            <p className="text-[var(--ef-ink)]">{aiAnswer}</p>
            <button
              type="button"
              onClick={() => {
                setAiAnswer(null);
                setAiMatchedIds(null);
              }}
              aria-label={tx('screens.clearAiSearch')}
              className="text-[var(--ef-ink-muted)] p-1"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
        {Boolean(aiError) && (
          <ErrorCard error={aiError} context="ai" compact onDismiss={() => setAiError(null)} />
        )}
      </div>

      {featuresError && spaces.length === 0 && (
        <ErrorCard error={featuresError} context="load" onRetry={() => void retryLoadFeatures()} />
      )}

      {/* Recently added strip */}
      {!query && roomFilter === 'all' && recentlyAdded.length > 0 && (
        <div className="space-y-2">
          <p className="text-[11px] uppercase tracking-wider text-[var(--ef-ink-muted)]">{tx('screens.recentlyAdded')}</p>
          <div className="grid grid-cols-3 gap-2">
            {recentlyAdded.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => openEdit(item)}
                className="tap-press rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)] p-2.5 text-start"
              >
                <p className="text-[13px] font-medium truncate">{item.name}</p>
                <p className="text-[11px] text-[var(--ef-coral)] truncate mt-0.5">{item.room}</p>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Items list */}
      {loadingFeatures && spaces.length === 0 ? (
        <SpacesSkeleton />
      ) : visibleItems.length === 0 ? (
        <div className="rounded-[24px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-6 text-center space-y-2">
          <MapPin className="w-6 h-6 text-[var(--ef-ink-muted)] mx-auto" />
          <p className="text-[14px] font-medium">
            {spaces.length === 0 ? 'Nothing saved yet' : 'No matching items'}
          </p>
          <p className="text-[12px] text-[var(--ef-ink-secondary)]">
            {spaces.length === 0
              ? 'Record where you keep passports, chargers, keys, or documents so you never have to hunt for them.'
              : 'Try a different keyword, room filter, or clear the search.'}
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {visibleItems.map((item) => (
            <div
              key={item.id}
              className="rounded-[20px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-3.5 flex gap-3 items-start"
            >
              {isSafeSpaceImageUrl(item.imageUrl) ? (
                <img
                  src={item.imageUrl}
                  alt={item.name}
                  className="w-14 h-14 rounded-xl object-cover border border-[var(--ef-border)] shrink-0"
                />
              ) : (
                <div className="w-14 h-14 rounded-xl bg-[var(--ef-elevated)] flex items-center justify-center shrink-0">
                  <MapPin className="w-5 h-5 text-[var(--ef-coral)]" />
                </div>
              )}
              <div className="flex-1 min-w-0">
                <p className="font-editorial text-[17px] font-semibold leading-snug truncate">{item.name}</p>
                <p className="text-[12px] text-[var(--ef-coral)] mt-0.5 truncate">
                  {item.room} · {item.location}
                </p>
                <p className="text-[11px] text-[var(--ef-ink-muted)] mt-0.5">{item.category}</p>
                {item.notes && (
                  <p className="text-[12px] text-[var(--ef-ink-secondary)] mt-1 line-clamp-2">{item.notes}</p>
                )}
              </div>
              <div className="flex flex-col gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => openEdit(item)}
                  aria-label={`Edit ${item.name}`}
                  className="tap-press w-9 h-9 rounded-full border border-[var(--ef-border)] flex items-center justify-center text-[var(--ef-ink-secondary)]"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(item)}
                  aria-label={`Delete ${item.name}`}
                  className="tap-press w-9 h-9 rounded-full border border-[var(--ef-border)] flex items-center justify-center text-[var(--ef-ink-secondary)]"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add / Edit Item Sheet */}
      {showForm && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={(e) => void handleSave(e)}
            className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-t-[28px] sm:rounded-[28px] border border-[var(--ef-border)] bg-[var(--ef-canvas)] p-5 pb-safe space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-editorial text-[22px] font-semibold">
                {editing ? 'Edit item' : 'Save item location'}
              </h3>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="tap-press w-9 h-9 rounded-full border border-[var(--ef-border)] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {Boolean(formError) && (
              <ErrorCard error={formError} context="upload" compact onDismiss={() => setFormError(null)} />
            )}

            <div className="flex items-center gap-3">
              {imageUrl ? (
                <div className="relative">
                  <img src={imageUrl} alt="Preview" className="w-16 h-16 rounded-2xl object-cover border border-[var(--ef-border)]" />
                  <button
                    type="button"
                    onClick={() => setImageUrl(null)}
                    aria-label={tx('f.spaceRemovePhotoAria')}
                    className="absolute -top-1.5 -end-1.5 w-6 h-6 rounded-full bg-[var(--ef-surface)] border border-[var(--ef-border)] flex items-center justify-center"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="tap-press w-16 h-16 rounded-2xl border border-dashed border-[var(--ef-border)] bg-[var(--ef-surface)] flex flex-col items-center justify-center gap-0.5 text-[10px] text-[var(--ef-ink-secondary)]"
                >
                  <Camera className="w-5 h-5" />
                  Photo
                </button>
              )}
              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => void handlePhoto(e)}
              />
              <div className="flex-1">
                <label className="text-[11px] text-[var(--ef-ink-muted)] block mb-1">{tx('screens.itemName')}</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={tx('f.spaceItemPlaceholder')}
                  className="w-full min-h-[42px] rounded-xl border border-[var(--ef-border)] bg-[var(--ef-surface)] px-3 text-[14px]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="block">
                <span className="text-[11px] text-[var(--ef-ink-muted)] block mb-1">{tx('c.spaceRoom')}</span>
                <select
                  value={room}
                  onChange={(e) => setRoom(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-[var(--ef-border)] bg-[var(--ef-surface)] px-2.5 text-[13px]"
                >
                  {SPACE_ROOMS.map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-[11px] text-[var(--ef-ink-muted)] block mb-1">{tx('c.category')}</span>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-[var(--ef-border)] bg-[var(--ef-surface)] px-2.5 text-[13px]"
                >
                  {SPACE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </label>
            </div>

            <label className="block">
              <span className="text-[11px] text-[var(--ef-ink-muted)] block mb-1">{tx('f.spaceExactLocation')}</span>
              <input
                type="text"
                required
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder={tx('f.spaceLocPlaceholder')}
                className="w-full min-h-[42px] rounded-xl border border-[var(--ef-border)] bg-[var(--ef-surface)] px-3 text-[14px]"
              />
            </label>

            <label className="block">
              <span className="text-[11px] text-[var(--ef-ink-muted)] block mb-1">{tx('f.spaceNotesOpt')}</span>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={tx('f.spaceNotesPlaceholder')}
                className="w-full rounded-xl border border-[var(--ef-border)] bg-[var(--ef-surface)] px-3 py-2 text-[13px]"
              />
            </label>

            <button
              type="submit"
              disabled={isPending(savingKey)}
              className="tap-press w-full min-h-[48px] rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-[14px] font-semibold disabled:opacity-50"
            >
              {isPending(savingKey) ? 'Saving…' : editing ? 'Save changes' : 'Save item'}
            </button>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={tx('f.spaceRemoveTitle')}
        description={deleteTarget ? `Delete "${deleteTarget.name}" from My Spaces?` : ''}
        confirmLabel={tx('c.delete')}
        destructive
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) void removeSpaceItem(deleteTarget.id);
          setDeleteTarget(null);
        }}
      />
    </div>
  );
};
