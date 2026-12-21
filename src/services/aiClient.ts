import type { AIChatRequest, AIChatResponse, AIReviewRequest, AIReviewResponse } from '../core';
import { auth } from './firebase';

async function getAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Please sign in to use Everform AI.');
  }
  const idToken = await currentUser.getIdToken();
  headers.Authorization = `Bearer ${idToken}`;
  return headers;
}

/**
 * Typed client calling Everform's authenticated server-side AI routes.
 * On React Native / Expo, swap the base URL to your hosted API endpoint.
 */
export async function requestAIReview(req: AIReviewRequest): Promise<AIReviewResponse> {
  const headers = await getAuthHeaders();
  const res = await fetch('/api/ai/review', {
    method: 'POST',
    headers,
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
    body: JSON.stringify(req),
  });
  const data = await res.json().catch(() => ({ error: 'Invalid response from server.' }));
  if (!res.ok) {
    throw new Error(data.error || 'Could not reach Everform AI right now.');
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
    body: JSON.stringify({ query, items }),
  });
  const data = await res.json().catch(() => ({ error: 'Invalid response from server.' }));
  if (!res.ok) {
    throw new Error(data.error || 'AI item search is unavailable right now.');
  }
  return data as SpacesAISearchResponse;
}
