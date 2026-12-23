import type { AIChatRequest, AIChatResponse, AIReviewRequest, AIReviewResponse, AISuggestedAction } from '../core';
import { apiUrl, safeParseJson } from './apiBase';
import { getLocalSessionToken } from './authClient';
import { auth } from './firebase';

async function getAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
  const currentUser = auth.currentUser;
  if (currentUser) {
    const idToken = await currentUser.getIdToken().catch(() => null);
    if (idToken) {
      headers.Authorization = `Bearer ${idToken}`;
      return headers;
    }
  }
  const sessionToken = getLocalSessionToken();
  if (sessionToken) {
    headers['x-habimora-session'] = sessionToken;
    headers.Authorization = `Bearer ${sessionToken}`;
    return headers;
  }
  return headers;
}

function sanitizeSuggestedActions(raw: unknown): AISuggestedAction[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
    .map((item, idx) => ({
      ...(item as unknown as AISuggestedAction),
      id: typeof item.id === 'string' && item.id.trim() ? item.id : `act_${Date.now()}_${idx}`,
      title: typeof item.title === 'string' ? item.title : 'Suggested habit adjustment',
      summary: typeof item.summary === 'string' ? item.summary : '',
      reason: typeof item.reason === 'string' ? item.reason : '',
      proposedChanges:
        item.proposedChanges && typeof item.proposedChanges === 'object'
          ? (item.proposedChanges as AISuggestedAction['proposedChanges'])
          : {},
    }));
}

/**
 * Typed client calling Habimora's authenticated server-side AI routes.
 * Supports both Firebase (Google/Apple) and Habimora username/password sessions.
 */
export async function requestAIReview(req: AIReviewRequest): Promise<AIReviewResponse> {
  const headers = await getAuthHeaders();
  const res = await fetch(apiUrl('/api/ai/review'), {
    method: 'POST',
    headers,
    credentials: 'include',
    body: JSON.stringify(req),
  });
  const data = await safeParseJson<Partial<AIReviewResponse> & { error?: string }>(res);
  if (!res.ok || !data) {
    throw new Error(data?.error || 'Could not generate your review right now.');
  }
  return {
    title: typeof data.title === 'string' && data.title.trim() ? data.title : 'Habimora review',
    summary: typeof data.summary === 'string' ? data.summary : '',
    observations: Array.isArray(data.observations) ? data.observations.map(String) : [],
    recommendations: Array.isArray(data.recommendations) ? data.recommendations.map(String) : [],
    tomorrowFocus: typeof data.tomorrowFocus === 'string' ? data.tomorrowFocus : '',
    suggestedActions: sanitizeSuggestedActions(data.suggestedActions),
    source: 'gemini',
  };
}

export async function requestAIChat(req: AIChatRequest): Promise<AIChatResponse> {
  const headers = await getAuthHeaders();
  const res = await fetch(apiUrl('/api/ai/chat'), {
    method: 'POST',
    headers,
    credentials: 'include',
    body: JSON.stringify(req),
  });
  const data = await safeParseJson<Partial<AIChatResponse> & { error?: string }>(res);
  if (!res.ok || !data) {
    throw new Error(data?.error || 'Could not reach Habimora AI right now.');
  }
  return {
    reply:
      typeof data.reply === 'string' && data.reply.trim()
        ? data.reply
        : 'I received an empty response. Please try asking again.',
    suggestedActions: sanitizeSuggestedActions(data.suggestedActions),
    source: 'gemini',
  };
}

export interface SpacesAISearchResponse {
  matchedIds: string[];
  answer: string;
}

export async function requestSpacesAISearch(
  query: string,
  items: Array<{ id: string; name: string; room: string; location: string; category: string; notes: string }>
): Promise<SpacesAISearchResponse> {
  const headers = await getAuthHeaders();
  const res = await fetch(apiUrl('/api/ai/spaces-search'), {
    method: 'POST',
    headers,
    credentials: 'include',
    body: JSON.stringify({ query, items }),
  });
  const data = await safeParseJson<{ matchedIds?: unknown; answer?: unknown; error?: string }>(res);
  if (!res.ok || !data) {
    throw new Error(data?.error || 'AI item search is unavailable right now.');
  }
  return {
    matchedIds: Array.isArray(data.matchedIds) ? data.matchedIds.filter((id): id is string => typeof id === 'string') : [],
    answer: typeof data.answer === 'string' ? data.answer : '',
  };
}
