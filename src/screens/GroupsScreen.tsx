import React, { useState } from 'react';
import {
  Copy,
  Flag,
  LogOut,
  Plus,
  Send,
  Trash2,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react';
import type { AccountabilityGroup } from '../core';
import { useApp } from '../context/AppContext';
import { useCelebration } from '../context/CelebrationContext';
import { useFeatures } from '../context/FeaturesContext';
import { useI18n } from '../context/I18nContext';
import { useUserDraft } from '../hooks/useUserDraft';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ConnectionsView } from '../components/ConnectionsView';
import { ErrorCard } from '../components/ErrorCard';

type GroupSubTab = 'groups' | 'discover';

export const GroupsScreen: React.FC<{ onOpenSettings: () => void; embedded?: boolean }> = ({
  onOpenSettings,
  embedded = false,
}) => {
  const { user, profile, showToast } = useApp();
  const { triggerCelebration } = useCelebration();
  const { t, tx } = useI18n();
  const {
    groups,
    groupMessages,
    createGroup,
    joinGroup,
    leaveGroupById,
    deleteGroupById,
    fetchGroupMessages,
    postGroupMessage,
    reportTarget,
    isPending,
  } = useFeatures();

  const [subTab, setSubTab] = useUserDraft<GroupSubTab>(user?.uid, 'groups_subtab', 'groups', 'ui');
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const selectedGroup = groups.find((g) => g.id === selectedGroupId) ?? null;
  const [showCreate, setShowCreate] = useState(false);
  const [inviteInput, setInviteInput] = useState('');
  const [joinError, setJoinError] = useState<unknown>(null);

  // Create group form
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [challengeName, setChallengeName] = useState('7-day consistency');
  const [challengeDays, setChallengeDays] = useState(7);

  // Message draft
  const [messageDraft, setMessageDraft] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<AccountabilityGroup | null>(null);
  const [leaveTarget, setLeaveTarget] = useState<AccountabilityGroup | null>(null);

  const openGroup = async (group: AccountabilityGroup) => {
    setSelectedGroupId(group.id);
    await fetchGroupMessages(group.id);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const created = await createGroup({
      name: name.trim(),
      description: description.trim(),
      challengeName: challengeName.trim() || 'Shared habit challenge',
      challengeDays,
    });
    if (created) {
      setShowCreate(false);
      setName('');
      setDescription('');
      await openGroup(created);
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setJoinError(null);
    try {
      const joined = await joinGroup(inviteInput);
      if (joined) {
        setInviteInput('');
        await openGroup(joined);
      }
    } catch (err) {
      setJoinError(err);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedGroup || !messageDraft.trim()) return;
    const ok = await postGroupMessage(selectedGroup.id, messageDraft.trim());
    if (ok) setMessageDraft('');
  };

  const copyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      showToast(tx('c.grpCopiedCode', { code }));
    } catch {
      showToast(tx('c.grpInviteCodeVal', { code }));
    }
  };

  return (
    <div className={embedded ? 'text-[var(--ef-ink)]' : 'min-h-screen bg-[var(--ef-canvas)] text-[var(--ef-ink)] pb-nav'}>
      {!embedded && (
        <header className="sticky top-0 z-30 bg-[var(--ef-canvas)]/92 backdrop-blur-md pt-safe">
          <div className="max-w-md lg:max-w-4xl mx-auto px-5 h-[56px] flex items-center justify-between">
            <h1 className="font-editorial text-[26px] font-semibold tracking-tight">{t('groups.title')}</h1>
            <button
              type="button"
              onClick={onOpenSettings}
              aria-label={tx('views.settings')}
              className="tap-press w-[38px] h-[38px] rounded-full border border-[var(--ef-border)] bg-[var(--ef-surface)] flex items-center justify-center overflow-hidden text-[var(--ef-ink-secondary)]"
            >
              {profile?.avatarUrl && /^https:\/\//.test(profile.avatarUrl) ? (
                <img src={profile.avatarUrl} alt={profile.displayName} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
              ) : (
                <UserIcon className="w-4 h-4" />
              )}
            </button>
          </div>
        </header>
      )}

      <main className={embedded ? 'space-y-4' : 'max-w-md lg:max-w-4xl mx-auto px-5 pt-2 space-y-5'}>
        <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)]">
          {([
            ['groups', t('groups.myGroups')],
            ['discover', t('groups.discover')],
          ] as Array<[GroupSubTab, string]>).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setSubTab(id);
                setSelectedGroupId(null);
              }}
              className={`tap-press min-h-[38px] rounded-xl text-[13px] font-medium ${
                subTab === id
                  ? 'bg-[var(--ef-elevated)] text-[var(--ef-ink)]'
                  : 'text-[var(--ef-ink-secondary)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {subTab === 'discover' ? (
          <ConnectionsView />
        ) : selectedGroup ? (
          <div className="space-y-4">
            <div className="rounded-[24px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <button
                    type="button"
                    onClick={() => setSelectedGroupId(null)}
                    className="text-[11px] text-[var(--ef-coral)] mb-1"
                  >
                    ← All groups
                  </button>
                  <h2 className="font-editorial text-[22px] font-semibold leading-tight truncate">
                    {selectedGroup.name}
                  </h2>
                  {selectedGroup.description && (
                    <p className="text-[12px] text-[var(--ef-ink-secondary)] mt-0.5">{selectedGroup.description}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => void copyCode(selectedGroup.inviteCode)}
                  className="tap-press min-h-[34px] px-3 rounded-full border border-[var(--ef-border)] text-[11px] font-mono flex items-center gap-1.5 shrink-0"
                >
                  {selectedGroup.inviteCode}
                  <Copy className="w-3 h-3 text-[var(--ef-coral)]" />
                </button>
              </div>

              <div className="rounded-xl bg-[var(--ef-elevated)] px-3.5 py-2.5 flex items-center justify-between gap-2 text-[12px]">
                <div className="min-w-0">
                  <span>Challenge: <strong className="font-medium">{selectedGroup.challengeName}</strong></span>
                  <span className="tabular-nums text-[var(--ef-coral)] ms-2">{selectedGroup.challengeDays} days</span>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    triggerCelebration({
                      trigger: 'weekly_challenge',
                      level: 'standard',
                      element: e.currentTarget,
                      subtitle: selectedGroup.challengeName,
                      dedupeKey: `grp_ch_${selectedGroup.id}`,
                    });
                    void postGroupMessage(selectedGroup.id, `Completed challenge milestone: ${selectedGroup.challengeName}!`);
                  }}
                  className="tap-press px-3 py-1 rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-[11px] font-semibold shrink-0"
                >
                  {tx('c.grpCompleteChallenge')}
                </button>
              </div>

              <div className="flex items-center justify-between text-[11px] text-[var(--ef-ink-muted)] pt-1">
                <span>{selectedGroup.memberIds.length} member(s)</span>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => void reportTarget('group', selectedGroup.id, 'Safety review requested', '')}
                    className="inline-flex items-center gap-1"
                  >
                    <Flag className="w-3 h-3" /> Report
                  </button>
                  {selectedGroup.ownerId === user?.uid ? (
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(selectedGroup)}
                      className="inline-flex items-center gap-1 text-[#E07A6B]"
                    >
                      <Trash2 className="w-3 h-3" /> Delete
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setLeaveTarget(selectedGroup)}
                      className="inline-flex items-center gap-1"
                    >
                      <LogOut className="w-3 h-3" /> Leave
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Encouragement Feed */}
            <div className="rounded-[24px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-4 space-y-3">
              <p className="text-[11px] uppercase tracking-wider text-[var(--ef-ink-muted)]">{tx('c.grpEncouragement')}</p>
              <div className="space-y-2.5 max-h-[280px] overflow-y-auto">
                {(groupMessages[selectedGroup.id] ?? []).length === 0 ? (
                  <p className="text-[13px] text-[var(--ef-ink-secondary)] py-4 text-center">
                    {tx('c.grpNoMessages')}
                  </p>
                ) : (
                  (groupMessages[selectedGroup.id] ?? []).map((m) => (
                    <div key={m.id} className="rounded-2xl bg-[var(--ef-elevated)] p-3 space-y-0.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-semibold text-[var(--ef-coral)]">{m.senderName}</span>
                        <span className="text-[var(--ef-ink-muted)]">{m.createdAt.slice(5, 10)}</span>
                      </div>
                      <p className="text-[13px] leading-snug">{m.content}</p>
                    </div>
                  ))
                )}
              </div>

              <form onSubmit={(e) => void handleSend(e)} className="flex gap-2 pt-2 border-t border-[var(--ef-border)]/60">
                <input
                  type="text"
                  maxLength={500}
                  value={messageDraft}
                  onChange={(e) => setMessageDraft(e.target.value)}
                  placeholder={tx('screens.encouragingNote')}
                  className="flex-1 min-h-[42px] rounded-full border border-[var(--ef-border)] bg-[var(--ef-canvas)] px-4 text-[13px]"
                />
                <button
                  type="submit"
                  disabled={isPending(`group_msg_${selectedGroup.id}`) || !messageDraft.trim()}
                  aria-label={tx('f.sendMessageAria')}
                  className="tap-press w-11 h-11 rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] flex items-center justify-center disabled:opacity-40 shrink-0"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Join by invite code */}
            <form onSubmit={(e) => void handleJoin(e)} className="space-y-2">
              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={10}
                  value={inviteInput}
                  onChange={(e) => setInviteInput(e.target.value.toUpperCase())}
                  placeholder={tx('f.inviteCodePlaceholder')}
                  className="flex-1 min-h-[44px] rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)] px-4 text-[13px] font-mono tracking-widest uppercase"
                />
                <button
                  type="submit"
                  disabled={isPending('group_join') || inviteInput.trim().length < 6}
                  className="tap-press min-h-[44px] px-4 rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)] text-[13px] font-medium disabled:opacity-40"
                >
                  {isPending('group_join') ? '…' : 'Join'}
                </button>
              </div>
              {Boolean(joinError) && (
                <ErrorCard error={joinError} context="group" compact onDismiss={() => setJoinError(null)} />
              )}
            </form>

            <button
              type="button"
              onClick={() => setShowCreate(true)}
              className="tap-press w-full min-h-[48px] rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-[14px] font-semibold flex items-center justify-center gap-2"
            >
              <Plus className="w-4 h-4" />
              {tx('c.grpCreateBtn')}
            </button>

            {groups.length === 0 ? (
              <section className="rounded-[24px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-6 text-center space-y-2">
                <Users className="w-6 h-6 text-[var(--ef-coral)] mx-auto" />
                <h2 className="font-editorial text-[20px] font-semibold">{tx('screens.noGroupsYet')}</h2>
                <p className="text-[12px] text-[var(--ef-ink-secondary)]">
                  Create an invite-only circle for a 7, 14, or 30-day shared challenge. Private habits, journals, and
                  spaces are never shared.
                </p>
              </section>
            ) : (
              <div className="space-y-2.5">
                {groups.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => void openGroup(g)}
                    className="tap-press w-full rounded-[22px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-4 text-start space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-editorial text-[19px] font-semibold truncate">{g.name}</h3>
                      <span className="text-[11px] font-mono text-[var(--ef-coral)]">{g.inviteCode}</span>
                    </div>
                    <p className="text-[12px] text-[var(--ef-ink-secondary)] truncate">
                      {g.challengeName} · {g.challengeDays} days · {g.memberIds.length} member(s)
                    </p>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Create group modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={(e) => void handleCreate(e)}
            className="w-full max-w-md rounded-t-[28px] sm:rounded-[28px] border border-[var(--ef-border)] bg-[var(--ef-canvas)] p-5 pb-safe space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-editorial text-[22px] font-semibold">{tx('f.newPrivateGroup')}</h3>
              <button type="button" onClick={() => setShowCreate(false)} className="p-1">
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              required
              maxLength={60}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={tx('f.groupNamePlaceholder')}
              className="w-full min-h-[44px] rounded-xl border border-[var(--ef-border)] bg-[var(--ef-surface)] px-3.5 text-[14px]"
            />
            <input
              type="text"
              maxLength={200}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={tx('f.groupDescPlaceholder')}
              className="w-full min-h-[42px] rounded-xl border border-[var(--ef-border)] bg-[var(--ef-surface)] px-3.5 text-[13px]"
            />
            <input
              type="text"
              required
              maxLength={80}
              value={challengeName}
              onChange={(e) => setChallengeName(e.target.value)}
              placeholder={tx('f.groupChallengePlaceholder')}
              className="w-full min-h-[42px] rounded-xl border border-[var(--ef-border)] bg-[var(--ef-surface)] px-3.5 text-[13px]"
            />
            <div className="grid grid-cols-3 gap-2">
              {[7, 14, 30].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setChallengeDays(d)}
                  className={`tap-press min-h-[38px] rounded-full border text-[12px] ${
                    challengeDays === d
                      ? 'bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] border-transparent font-medium'
                      : 'border-[var(--ef-border)] text-[var(--ef-ink-secondary)]'
                  }`}
                >
                  {d} days
                </button>
              ))}
            </div>
            <button
              type="submit"
              disabled={isPending('group_create')}
              className="tap-press w-full min-h-[48px] rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-[14px] font-semibold disabled:opacity-50"
            >
              {isPending('group_create') ? 'Creating…' : 'Create group'}
            </button>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={tx('f.groupDeleteTitle')}
        description={deleteTarget ? `Delete "${deleteTarget.name}" and its messages for all members?` : ''}
        confirmLabel={tx('c.delete')}
        destructive
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            void deleteGroupById(deleteTarget);
            setSelectedGroupId(null);
          }
          setDeleteTarget(null);
        }}
      />

      <ConfirmDialog
        open={Boolean(leaveTarget)}
        title={tx('f.groupLeaveTitle')}
        description={leaveTarget ? `Leave "${leaveTarget.name}"? You will need an invite code to rejoin.` : ''}
        confirmLabel={tx('c.leave')}
        destructive
        onCancel={() => setLeaveTarget(null)}
        onConfirm={() => {
          if (leaveTarget) {
            void leaveGroupById(leaveTarget.id);
            setSelectedGroupId(null);
          }
          setLeaveTarget(null);
        }}
      />
    </div>
  );
};
