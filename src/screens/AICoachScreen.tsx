import React, { useMemo, useRef, useState } from 'react';
import { Check, Send, Sparkles, User as UserIcon, X } from 'lucide-react';
import {
  buildAIContextPayload,
  buildFactualLocalSummary,
  type AIChatMessage,
  type AISuggestedAction,
} from '../core';
import { useApp } from '../context/AppContext';
import { useHealth } from '../context/HealthContext';
import { requestAIChat, requestAIReview } from '../services/aiClient';
import { ErrorCard } from '../components/ErrorCard';
import { HabimoraMark } from '../components/HabimoraLogo';

const QUICK_QUESTIONS = [
  'Which habit am I struggling with most?',
  'How consistent was I this week?',
  'What should I focus on tomorrow?',
  'Suggest a simple evening routine.',
];

export const AICoachScreen: React.FC<{ onOpenSettings: () => void; embedded?: boolean }> = ({
  onOpenSettings,
  embedded = false,
}) => {
  const {
    profile,
    habits,
    entries,
    aiReviews,
    todayKey,
    isOnline,
    applyAISuggestion,
    updateAISuggestionStatus,
    saveNewAIReview,
  } = useApp();

  const { healthAIContext } = useHealth();
  const weekStartsOn = profile?.weekStartsOn ?? 1;
  const aiEnabled = profile?.aiCoachingEnabled !== false && profile?.aiAllowHabitContext !== false;
  const allowHealthAI = profile?.aiAllowHealthContext === true;
  const optedHealthContext = allowHealthAI ? healthAIContext : null;

  const context = useMemo(
    () => buildAIContextPayload(habits, entries, todayKey, weekStartsOn),
    [habits, entries, todayKey, weekStartsOn]
  );

  const localSummary = useMemo(
    () => buildFactualLocalSummary(habits, entries, todayKey, weekStartsOn, optedHealthContext),
    [habits, entries, todayKey, weekStartsOn, optedHealthContext]
  );

  const [reviewLoading, setReviewLoading] = useState(false);
  const [reviewError, setReviewError] = useState<unknown>(null);
  const [messages, setMessages] = useState<AIChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState<unknown>(null);
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(new Set());
  const [appliedIds, setAppliedIds] = useState<Set<string>>(new Set());
  const [applyingIds, setApplyingIds] = useState<Set<string>>(new Set());
  const reviewLockRef = useRef(false);
  const sendLockRef = useRef(false);
  const applyingRef = useRef<Set<string>>(new Set());

  const latestReview = aiReviews[0] ?? null;

  const handleGenerateReview = async (kind: 'daily' | 'weekly' | 'monthly') => {
    if (!aiEnabled || reviewLockRef.current) return;
    if (!isOnline) {
      setReviewError('Habimora AI requires an internet connection. Your local stats summary is shown above.');
      return;
    }
    reviewLockRef.current = true;
    setReviewLoading(true);
    setReviewError(null);
    try {
      const res = await requestAIReview({
        reviewType: kind,
        context,
        healthContext: optedHealthContext,
      });
      await saveNewAIReview({
        reviewType: kind,
        periodStart: todayKey,
        periodEnd: todayKey,
        title: res.title,
        summary: res.summary,
        observations: res.observations,
        recommendations: res.recommendations,
        tomorrowFocus: res.tomorrowFocus,
        suggestedActions: res.suggestedActions,
        statsSnapshot: {
          completed: context.totalCompletions,
          scheduled: context.totalActiveHabits,
          rate: context.completionRate7d,
          currentStreak: context.currentDailyStreak,
        },
      });
    } catch (err) {
      setReviewError(err);
    } finally {
      reviewLockRef.current = false;
      setReviewLoading(false);
    }
  };

  const handleSend = async (promptText?: string) => {
    const text = (promptText ?? input).trim();
    if (!text || !aiEnabled || sending || sendLockRef.current) return;
    if (!isOnline) {
      setChatError('Offline mode — Habimora AI needs a connection to reply.');
      return;
    }

    sendLockRef.current = true;
    const userMsg: AIChatMessage = {
      id: `m_${Date.now()}`,
      role: 'user',
      content: text,
      createdAt: new Date().toISOString(),
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setChatError(null);
    setSending(true);
    try {
      const res = await requestAIChat({
        message: text,
        history: nextHistory.map((m) => ({ role: m.role, content: m.content })),
        context,
        healthContext: optedHealthContext,
      });
      setMessages((prev) => [
        ...prev,
        {
          id: `m_${Date.now()}_a`,
          role: 'assistant',
          content: res.reply,
          suggestedActions: res.suggestedActions,
          createdAt: new Date().toISOString(),
        },
      ]);
    } catch (err) {
      setChatError(err);
    } finally {
      sendLockRef.current = false;
      setSending(false);
    }
  };

  const handleApplyAction = async (action: AISuggestedAction, reviewId?: string) => {
    if (applyingRef.current.has(action.id) || appliedIds.has(action.id) || action.status === 'applied') return;
    applyingRef.current.add(action.id);
    setApplyingIds((prev) => new Set(prev).add(action.id));
    try {
      await applyAISuggestion(action);
      setAppliedIds((prev) => new Set(prev).add(action.id));
      if (reviewId) {
        await updateAISuggestionStatus(reviewId, action.id, 'applied');
      }
    } finally {
      applyingRef.current.delete(action.id);
      setApplyingIds((prev) => {
        const next = new Set(prev);
        next.delete(action.id);
        return next;
      });
    }
  };

  const handleDismissAction = (action: AISuggestedAction, reviewId?: string) => {
    setDismissedIds((prev) => new Set(prev).add(action.id));
    if (reviewId) {
      void updateAISuggestionStatus(reviewId, action.id, 'dismissed');
    }
  };

  const renderActionCard = (action: AISuggestedAction, reviewId?: string) => {
    if (dismissedIds.has(action.id) || action.status === 'dismissed') return null;
    const isApplied = appliedIds.has(action.id) || action.status === 'applied';
    return (
      <div
        key={action.id}
        className="rounded-2xl border border-[var(--ef-coral)]/50 bg-[var(--ef-bg)] p-3.5 space-y-2"
      >
        <div className="space-y-0.5">
          <div className="text-[11px] font-medium text-[var(--ef-coral)]">Suggested change</div>
          <div className="font-editorial text-[16px] font-semibold text-[var(--ef-ink)]">{action.title}</div>
          <div className="text-xs text-[var(--ef-ink)]">{action.summary}</div>
          <div className="text-[11px] text-[var(--ef-ink-secondary)]">{action.reason}</div>
        </div>
        {isApplied ? (
          <div className="text-xs text-[var(--ef-coral)] font-medium inline-flex items-center gap-1">
            <Check className="w-3.5 h-3.5" /> Applied to your habits
          </div>
        ) : (
          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              disabled={applyingIds.has(action.id)}
              onClick={() => void handleApplyAction(action, reviewId)}
              className="tap-press min-h-[36px] px-4 rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-xs font-semibold disabled:opacity-50"
            >
              {applyingIds.has(action.id) ? 'Applying…' : 'Apply change'}
            </button>
            <button
              type="button"
              onClick={() => handleDismissAction(action, reviewId)}
              className="tap-press min-h-[36px] px-3 rounded-full border border-[var(--ef-border)] text-xs text-[var(--ef-ink-secondary)] inline-flex items-center gap-1"
            >
              <X className="w-3.5 h-3.5" /> Dismiss
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className={embedded ? 'text-[var(--ef-ink)]' : 'min-h-screen bg-[var(--ef-canvas)] text-[var(--ef-ink)] pb-nav'}>
      {!embedded && (
        <header className="sticky top-0 z-30 bg-[var(--ef-canvas)]/92 backdrop-blur-md pt-safe">
          <div className="max-w-md lg:max-w-4xl mx-auto px-5 h-[56px] flex items-center justify-between">
            <span className="inline-flex items-center gap-2">
              <HabimoraMark size={22} className="text-[var(--ef-coral)]" />
              <h1 className="font-editorial text-[26px] font-semibold tracking-tight">Habimora AI</h1>
            </span>
            <button
              type="button"
              onClick={onOpenSettings}
              aria-label="Settings"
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
        {!aiEnabled && (
          <section className="rounded-[24px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-5 space-y-2">
            <h2 className="font-editorial text-xl font-semibold">AI context is paused</h2>
            <p className="text-sm text-[var(--ef-ink-secondary)]">
              Enable AI coaching and habit context sharing in Settings to generate personalized reviews.
            </p>
          </section>
        )}

        {/* Factual Local Snapshot (always works offline) */}
        <section className="rounded-[24px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-editorial text-xl font-semibold">
              {latestReview ? latestReview.title : localSummary.title}
            </h2>
            <span className="text-[11px] text-[var(--ef-ink-secondary)]">
              {latestReview ? `${latestReview.reviewType} review` : 'computed locally'}
            </span>
          </div>
          <p className="text-sm text-[var(--ef-ink)] leading-relaxed">
            {latestReview ? latestReview.summary : localSummary.summary}
          </p>

          {latestReview && latestReview.tomorrowFocus && (
            <div className="pt-2 border-t border-[var(--ef-border)]/60 space-y-1">
              <div className="text-[11px] font-medium text-[var(--ef-coral)]">Next focus</div>
              <p className="text-sm text-[var(--ef-ink-secondary)]">{latestReview.tomorrowFocus}</p>
            </div>
          )}

          {latestReview && latestReview.suggestedActions?.length > 0 && (
            <div className="space-y-2 pt-1">
              {latestReview.suggestedActions.map((a) => renderActionCard(a, latestReview.id))}
            </div>
          )}

          {Boolean(reviewError) && (
            <ErrorCard
              error={reviewError}
              context="ai"
              compact
              onRetry={() => void handleGenerateReview('daily')}
              onDismiss={() => setReviewError(null)}
            />
          )}

          {aiEnabled && (
            <div className="flex items-center gap-2 pt-1">
              {(['daily', 'weekly', 'monthly'] as const).map((kind) => (
                <button
                  key={kind}
                  type="button"
                  disabled={reviewLoading}
                  onClick={() => void handleGenerateReview(kind)}
                  className="tap-press flex-1 min-h-[44px] rounded-full border border-[var(--ef-border)] bg-[var(--ef-bg)] text-xs font-medium capitalize text-[var(--ef-ink)] hover:border-[var(--ef-coral)] disabled:opacity-50 inline-flex items-center justify-center gap-1"
                >
                  <Sparkles className="w-3 h-3 text-[var(--ef-coral)]" />
                  {reviewLoading ? 'Reviewing…' : kind}
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Conversational Coach */}
        {aiEnabled && (
          <section className="rounded-[24px] hm-squircle border border-[var(--ef-border)] bg-[var(--ef-surface)] p-5 space-y-4">
            <h2 className="font-editorial text-xl font-semibold">Ask your coach</h2>

            {messages.length === 0 && (
              <div className="grid grid-cols-1 gap-2">
                {QUICK_QUESTIONS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => void handleSend(q)}
                    className="tap-press text-left rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-bg)] px-3.5 py-3 min-h-[44px] text-sm text-[var(--ef-ink-secondary)] hover:text-[var(--ef-ink)] hover:border-[var(--ef-coral)]"
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}

            {messages.length > 0 && (
              <div className="space-y-3 max-h-[340px] overflow-y-auto pr-1 hm-scroll">
                {messages.map((m) => (
                  <div
                    key={m.id}
                    className={`space-y-2 ${m.role === 'user' ? 'text-right' : 'text-left'}`}
                  >
                    <div
                      className={`inline-block rounded-2xl px-4 py-2.5 text-sm leading-relaxed max-w-[90%] text-left ${
                        m.role === 'user'
                          ? 'bg-[var(--ef-elevated)] text-[var(--ef-ink)]'
                          : 'border border-[var(--ef-border)] bg-[var(--ef-bg)] text-[var(--ef-ink)]'
                      }`}
                    >
                      {m.content}
                    </div>
                    {m.suggestedActions && m.suggestedActions.length > 0 && (
                      <div className="space-y-2">{m.suggestedActions.map((a) => renderActionCard(a))}</div>
                    )}
                  </div>
                ))}
                {sending && (
                  <div className="space-y-2 max-w-[75%]">
                    <div className="h-3.5 w-full rounded-full hm-shimmer" />
                    <div className="h-3.5 w-2/3 rounded-full hm-shimmer" />
                  </div>
                )}
              </div>
            )}

            {Boolean(chatError) && (
              <ErrorCard
                error={chatError}
                context="ai"
                compact
                onRetry={
                  messages.length > 0
                    ? () => {
                        const lastUser = [...messages].reverse().find((m) => m.role === 'user');
                        if (lastUser) void handleSend(lastUser.content);
                      }
                    : undefined
                }
                onDismiss={() => setChatError(null)}
              />
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSend();
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask about your habits or streaks…"
                className="flex-1 min-h-[44px] rounded-full border border-[var(--ef-border)] bg-[var(--ef-bg)] px-4 text-sm text-[var(--ef-ink)] placeholder:text-[var(--ef-ink-muted)] focus:outline-none focus:border-[var(--ef-coral)]"
              />
              <button
                type="submit"
                disabled={sending || !input.trim()}
                aria-label="Send message"
                className="tap-press w-11 h-11 rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] flex items-center justify-center shrink-0 disabled:opacity-40"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
            <p className="text-[11px] text-[var(--ef-ink-muted)] leading-relaxed">
              Journal entries, medication names, dosages, and private notes are never sent to AI.
              {allowHealthAI
                ? ' Aggregate health adherence counts are shared (changeable in Settings).'
                : ' Health stats sharing is off by default.'}{' '}
              Habimora AI offers general wellness ideas only — never medical diagnoses or advice.
            </p>
          </section>
        )}
      </main>
    </div>
  );
};
