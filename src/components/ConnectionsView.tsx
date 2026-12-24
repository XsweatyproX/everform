import React, { useEffect, useMemo, useState } from 'react';
import { Ban, Check, Flag, RefreshCw, Shield, UserPlus, X } from 'lucide-react';
import { computeConnectionMatches } from '../core';
import { useApp } from '../context/AppContext';
import { useFeatures } from '../context/FeaturesContext';
import { useI18n } from '../context/I18nContext';
import { useWellness } from '../context/WellnessContext';
import { ErrorCard } from './ErrorCard';
import { CommunitySkeleton } from './Skeleton';

export const ConnectionsView: React.FC = () => {
  const { user, profile, habits } = useApp();
  const { tx, formatNumber } = useI18n();
  const { wellnessProfile } = useWellness();
  const {
    featuresError,
    retryLoadFeatures,
    myPublicProfile,
    discoverableProfiles,
    connectionRequests,
    blockedUsers,
    refreshSocialData,
    saveMyPublicProfile,
    removeMyPublicProfile,
    sendConnection,
    respondConnection,
    cancelConnection,
    blockAccount,
    reportTarget,
    isPending,
  } = useFeatures();

  const reportReasons = useMemo(
    () => [
      { value: 'Harassment or unwanted contact', label: tx('conn.reportReasonHarassment') },
      { value: 'Inappropriate or unsafe content', label: tx('conn.reportReasonSpam') },
      { value: 'Spam or impersonation', label: tx('conn.reportReasonImpersonation') },
      { value: 'Underage safety concern', label: tx('conn.reportReasonUnderage') },
      { value: 'Other', label: tx('conn.reportReasonOther') },
    ],
    [tx]
  );

  const activeHabitNames = useMemo(
    () => Array.from(new Set(habits.filter((h) => h.status !== 'archived').map((h) => h.name))),
    [habits]
  );

  const [editingProfile, setEditingProfile] = useState(false);
  const [displayName, setDisplayName] = useState(myPublicProfile?.displayName ?? profile?.displayName ?? '');
  const [bio, setBio] = useState(myPublicProfile?.bio ?? '');
  const [ageGroup, setAgeGroup] = useState<'teen' | 'adult'>(
    myPublicProfile?.ageGroup ??
      (wellnessProfile.ageRange === 'teen_13_17' || wellnessProfile.ageRange === 'child_6_12' ? 'teen' : 'adult')
  );
  const [discoverable, setDiscoverable] = useState(myPublicProfile?.discoverable ?? true);
  const [selectedHabits, setSelectedHabits] = useState<string[]>(
    myPublicProfile?.sharedHabits ?? activeHabitNames.slice(0, 5)
  );

  const [reportModal, setReportModal] = useState<{ userId: string; name: string } | null>(null);
  const [reportReason, setReportReason] = useState('Harassment or unwanted contact');
  const [reportDetails, setReportDetails] = useState('');

  useEffect(() => {
    void refreshSocialData();
  }, [refreshSocialData]);

  useEffect(() => {
    if (myPublicProfile) {
      setDisplayName(myPublicProfile.displayName);
      setBio(myPublicProfile.bio);
      setAgeGroup(myPublicProfile.ageGroup);
      setDiscoverable(myPublicProfile.discoverable);
      setSelectedHabits(myPublicProfile.sharedHabits);
    } else if (profile?.displayName && !displayName) {
      setDisplayName(profile.displayName);
    }
  }, [displayName, myPublicProfile, profile?.displayName]);

  const blockedSet = useMemo(() => new Set(blockedUsers.map((b) => b.blockedUserId)), [blockedUsers]);
  const matches = useMemo(
    () =>
      computeConnectionMatches(
        habits,
        profile?.goals ?? [],
        discoverableProfiles,
        user?.uid ?? '',
        blockedSet
      ),
    [blockedSet, discoverableProfiles, habits, profile?.goals, user?.uid]
  );

  const incomingPending = useMemo(
    () => connectionRequests.filter((r) => r.toUserId === user?.uid && r.status === 'pending'),
    [connectionRequests, user?.uid]
  );

  const statusForUser = (targetId: string) =>
    connectionRequests.find(
      (r) =>
        (r.fromUserId === user?.uid && r.toUserId === targetId) ||
        (r.toUserId === user?.uid && r.fromUserId === targetId)
    );

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveMyPublicProfile({
      displayName: displayName.trim() || profile?.displayName || tx('conn.defaultMemberName'),
      bio: bio.trim(),
      sharedHabits: selectedHabits,
      goals: (profile?.goals ?? []).slice(0, 8),
      ageGroup,
      discoverable,
    });
    setEditingProfile(false);
  };

  const formatAgeShort = (g: 'teen' | 'adult') =>
    g === 'teen' ? tx('conn.ageTeenShort') : tx('conn.ageAdultShort');

  const formatReqStatus = (status: string) => {
    if (status === 'accepted') return tx('conn.connected');
    if (status === 'pending') return tx('conn.requestStatus', { status: tx('conn.statusPending') });
    if (status === 'declined') return tx('conn.requestStatus', { status: tx('conn.statusDeclined') });
    return tx('conn.requestStatus', { status });
  };

  return (
    <div className="space-y-4">
      <div className="rounded-[22px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-4 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-editorial text-[20px] font-semibold leading-tight">{tx('conn.headline')}</h2>
            <p className="text-[12px] text-[var(--ef-ink-secondary)] flex items-center gap-1 mt-0.5">
              <Shield className="w-3.5 h-3.5 text-[var(--ef-coral)] shrink-0" />
              {tx('conn.privacyLine')}
            </p>
          </div>
          <button
            type="button"
            disabled={isPending('social_refresh')}
            onClick={() => void refreshSocialData()}
            aria-label={tx('conn.refreshAria')}
            className="tap-press w-9 h-9 rounded-full border border-[var(--ef-border)] flex items-center justify-center shrink-0"
          >
            <RefreshCw className={`w-4 h-4 ${isPending('social_refresh') ? 'animate-spin' : ''}`} />
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--ef-border)]/60">
          <span className="text-[12px] text-[var(--ef-ink-secondary)]">
            {myPublicProfile
              ? myPublicProfile.discoverable
                ? tx('conn.visibleAs', {
                    name: myPublicProfile.displayName,
                    age: formatAgeShort(myPublicProfile.ageGroup),
                  })
                : tx('conn.hidden')
              : tx('conn.notListed')}
          </span>
          <button
            type="button"
            onClick={() => setEditingProfile((v) => !v)}
            className="tap-press min-h-[36px] px-3.5 rounded-full bg-[var(--ef-elevated)] border border-[var(--ef-border)] text-[12px] font-medium"
          >
            {myPublicProfile ? tx('conn.editProfile') : tx('conn.optIn')}
          </button>
        </div>
      </div>

      {/* Opt-in Public Profile Form */}
      {editingProfile && (
        <form
          onSubmit={(e) => void handleSaveProfile(e)}
          className="rounded-[22px] border border-[var(--ef-coral)]/40 bg-[var(--ef-surface)] p-4 space-y-3.5"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-editorial text-[19px] font-semibold">{tx('conn.publicCardHeading')}</h3>
            <button
              type="button"
              onClick={() => setEditingProfile(false)}
              className="text-[var(--ef-ink-muted)] p-1"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <input
            type="text"
            required
            maxLength={60}
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder={tx('conn.displayNamePlaceholder')}
            className="w-full min-h-[42px] rounded-xl border border-[var(--ef-border)] bg-[var(--ef-canvas)] px-3 text-[13px]"
          />

          <input
            type="text"
            maxLength={160}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder={tx('conn.bioPlaceholder')}
            className="w-full min-h-[42px] rounded-xl border border-[var(--ef-border)] bg-[var(--ef-canvas)] px-3 text-[13px]"
          />

          <div className="grid grid-cols-2 gap-2">
            {(['adult', 'teen'] as const).map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setAgeGroup(g)}
                className={`tap-press min-h-[38px] rounded-full border text-[12px] ${
                  ageGroup === g
                    ? 'bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] border-transparent font-medium'
                    : 'border-[var(--ef-border)] text-[var(--ef-ink-secondary)]'
                }`}
              >
                {g === 'teen' ? tx('conn.teen') : tx('conn.adult')}
              </button>
            ))}
          </div>

          {activeHabitNames.length > 0 && (
            <div className="space-y-1.5">
              <span className="text-[11px] text-[var(--ef-ink-muted)] block">{tx('conn.habitsToShare')}</span>
              <div className="flex flex-wrap gap-1.5">
                {activeHabitNames.map((hn) => {
                  const active = selectedHabits.includes(hn);
                  return (
                    <button
                      key={hn}
                      type="button"
                      onClick={() =>
                        setSelectedHabits((prev) =>
                          prev.includes(hn) ? prev.filter((x) => x !== hn) : [...prev, hn].slice(0, 10)
                        )
                      }
                      className={`tap-press min-h-[30px] px-2.5 rounded-full text-[11px] border ${
                        active
                          ? 'bg-[var(--ef-coral)]/20 border-[var(--ef-coral)] text-[var(--ef-ink)]'
                          : 'border-[var(--ef-border)] text-[var(--ef-ink-secondary)]'
                      }`}
                    >
                      {hn}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <label className="flex items-center justify-between text-[13px]">
            <span>{tx('conn.showDiscovery')}</span>
            <input
              type="checkbox"
              checked={discoverable}
              onChange={(e) => setDiscoverable(e.target.checked)}
              className="w-4 h-4 accent-[var(--ef-coral)]"
            />
          </label>

          <div className="flex gap-2">
            <button
              type="submit"
              disabled={isPending('public_profile_save')}
              className="tap-press flex-1 min-h-[44px] rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-[13px] font-semibold disabled:opacity-50"
            >
              {isPending('public_profile_save') ? tx('ui.saving') : tx('conn.savePublicCard')}
            </button>
            {myPublicProfile && (
              <button
                type="button"
                disabled={isPending('public_profile_del')}
                onClick={() => {
                  void removeMyPublicProfile();
                  setEditingProfile(false);
                }}
                className="tap-press min-h-[44px] px-4 rounded-full border border-[#A64236]/40 text-[#B53D30] dark:text-[#EB8C80] text-[12px]"
              >
                {tx('ui.remove')}
              </button>
            )}
          </div>
        </form>
      )}

      {featuresError && matches.length === 0 && (
        <ErrorCard error={featuresError} context="load" onRetry={() => void retryLoadFeatures()} />
      )}

      {/* Incoming Connection Requests */}
      {incomingPending.length > 0 && (
        <div className="space-y-2">
          <p className="text-[11px] uppercase tracking-wider text-[var(--ef-coral)]">{tx('conn.incomingHeading')}</p>
          {incomingPending.map((r) => (
            <div
              key={r.id}
              className="rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)] p-3.5 flex items-center justify-between gap-2"
            >
              <span className="text-[14px] font-medium truncate">{r.fromDisplayName}</span>
              <div className="flex gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={isPending(`conn_resp_${r.id}`)}
                  onClick={() => void respondConnection(r.id, 'accepted')}
                  className="tap-press min-h-[36px] px-3 rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-[12px] font-semibold flex items-center gap-1"
                >
                  <Check className="w-3.5 h-3.5" /> {tx('conn.accept')}
                </button>
                <button
                  type="button"
                  disabled={isPending(`conn_resp_${r.id}`)}
                  onClick={() => void respondConnection(r.id, 'declined')}
                  className="tap-press min-h-[36px] px-3 rounded-full border border-[var(--ef-border)] text-[12px]"
                >
                  {tx('conn.decline')}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Similar Habit Discovery List */}
      <div className="space-y-2.5">
        <p className="text-[11px] uppercase tracking-wider text-[var(--ef-ink-muted)]">
          {tx('conn.similarHabits', { count: formatNumber(matches.length) })}
        </p>
        {isPending('social_refresh') && matches.length === 0 ? (
          <CommunitySkeleton />
        ) : matches.length === 0 ? (
          <div className="rounded-[22px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-6 text-center space-y-1.5">
            <p className="text-[14px] font-medium">{tx('conn.noMatchesTitle')}</p>
            <p className="text-[12px] text-[var(--ef-ink-secondary)]">
              {tx('conn.noMatchesSub')}
            </p>
          </div>
        ) : (
          matches.map(({ profile: cand, sharedHabitMatches, sharedGoalMatches }) => {
            const existingReq = statusForUser(cand.userId);
            return (
              <div
                key={cand.userId}
                className="rounded-[22px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-4 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-editorial text-[19px] font-semibold leading-tight truncate">
                      {cand.displayName}
                    </p>
                    <p className="text-[11px] text-[var(--ef-ink-muted)]">
                      {tx('conn.communityTag', { age: formatAgeShort(cand.ageGroup) })}
                    </p>
                  </div>
                  <div className="flex gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setReportModal({ userId: cand.userId, name: cand.displayName })}
                      aria-label={tx('conn.reportUserAria', { name: cand.displayName })}
                      className="tap-press w-9 h-9 rounded-full border border-[var(--ef-border)] flex items-center justify-center text-[var(--ef-ink-muted)]"
                    >
                      <Flag className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={isPending(`block_${cand.userId}`)}
                      onClick={() => void blockAccount(cand.userId, cand.displayName)}
                      aria-label={tx('conn.blockUserAria', { name: cand.displayName })}
                      className="tap-press w-9 h-9 rounded-full border border-[var(--ef-border)] flex items-center justify-center text-[var(--ef-ink-muted)]"
                    >
                      <Ban className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {cand.bio && <p className="text-[13px] text-[var(--ef-ink-secondary)]">{cand.bio}</p>}

                {(sharedHabitMatches.length > 0 || sharedGoalMatches.length > 0) && (
                  <p className="text-[12px] text-[var(--ef-coral)]">
                    {tx('conn.shared', { items: [...sharedHabitMatches, ...sharedGoalMatches].join(', ') })}
                  </p>
                )}

                {cand.sharedHabits.length > 0 && (
                  <p className="text-[11px] text-[var(--ef-ink-muted)]">
                    {tx('conn.habitsList', { items: cand.sharedHabits.join(' · ') })}
                  </p>
                )}

                {existingReq ? (
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[12px] text-[var(--ef-coral)]">
                      {formatReqStatus(existingReq.status)}
                    </span>
                    <button
                      type="button"
                      disabled={isPending(`conn_del_${existingReq.id}`)}
                      onClick={() => void cancelConnection(existingReq.id)}
                      className="text-[12px] text-[var(--ef-ink-muted)]"
                    >
                      {tx('ui.remove')}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={isPending(`conn_send_${cand.userId}`)}
                    onClick={() => void sendConnection(cand.userId)}
                    className="tap-press w-full min-h-[40px] rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-[13px] font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    {isPending(`conn_send_${cand.userId}`) ? tx('conn.sending') : tx('conn.connect')}
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Report Modal */}
      {reportModal && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await reportTarget('user', reportModal.userId, reportReason, reportDetails);
              setReportModal(null);
              setReportDetails('');
            }}
            className="w-full max-w-md rounded-t-[28px] sm:rounded-[28px] border border-[var(--ef-border)] bg-[var(--ef-canvas)] p-5 pb-safe space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-editorial text-[20px] font-semibold">
                {tx('conn.reportTitle', { name: reportModal.name })}
              </h3>
              <button type="button" onClick={() => setReportModal(null)} className="p-1">
                <X className="w-4 h-4" />
              </button>
            </div>
            <select
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              className="w-full min-h-[42px] rounded-xl border border-[var(--ef-border)] bg-[var(--ef-surface)] px-3 text-[13px]"
            >
              {reportReasons.map((r) => (
                <option key={r.value} value={r.value}>{r.label}</option>
              ))}
            </select>
            <textarea
              rows={3}
              value={reportDetails}
              onChange={(e) => setReportDetails(e.target.value)}
              placeholder={tx('conn.reportDetailsPlaceholder')}
              className="w-full rounded-xl border border-[var(--ef-border)] bg-[var(--ef-surface)] p-3 text-[13px]"
            />
            <button
              type="submit"
              disabled={isPending(`report_user_${reportModal.userId}`)}
              className="tap-press w-full min-h-[46px] rounded-full bg-[#A64236] text-[#F5F2EA] text-[13px] font-semibold disabled:opacity-50"
            >
              {tx('conn.submitReport')}
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
