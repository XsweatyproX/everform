import type { AIChatRequest, AIChatResponse, AIReviewRequest, AIReviewResponse } from '../core';
import { getLocalSessionToken } from './authClient';
import { auth } from './firebase';

async function getAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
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

/**
 * Typed client calling Habimora's authenticated server-side AI routes.
 * Supports both Firebase (Google/Apple) and Habimora username/password sessions.
 */
export async function requestAIReview(req: AIReviewRequest): Promise<AIReviewResponse> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/ai/review', {
    method: 'POST',
    headers,
    credentials: 'include',
    body: JSON.stringify(req),
  });
  const data = await res.json().catch(() => ({ error: 'Invalid response from server.' }));
  if (!res.ok) {
    throw new Error(data.error || 'Could not generate your review right now.');
  }
  return data as AIReviewResponse;
}

export async function requestAIChat(req: AIChatRequest): Promise<AIChatResponse> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/ai/chat', {
    method: 'POST',
    headers,
    credentials: 'include',
    body: JSON.stringify(req),
  });
  const data = await res.json().catch(() => ({ error: 'Invalid response from server.' }));
  if (!res.ok) {
    throw new Error(data.error || 'Could not reach Habimora AI right now.');
  }
  return data as AIChatResponse;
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
  const res = await fetch('/api/ai/spaces-search', {
    method: 'POST',
    headers,
    credentials: 'include',
    body: JSON.stringify({ query, items }),
  });
  const data = await res.json().catch(() => ({ error: 'Invalid response from server.' }));
  if (!res.ok) {
    throw new Error(data.error || 'AI item search is unavailable right now.');
  }
  return data as SpacesAISearchResponse;
}
