import type { AIChatMessage } from '../core';
import { readJson, writeJson } from './webStorage';
import { serverDeleteJson, serverGetJson, serverPostJson } from './serverDataClient';

export interface AIChatThread {
  id: string;
  userId: string;
  title: string;
  messages: AIChatMessage[];
  createdAt: string;
  updatedAt: string;
  pendingSync?: boolean;
}

const MAX_THREADS = 25;
const MAX_MESSAGES_PER_THREAD = 60;

const chatKey = (uid: string) => `habimora_${uid}_ai_chats`;

function sanitizeThread(raw: unknown, uid: string): AIChatThread | null {
  if (!raw || typeof raw !== 'object') return null;
  const t = raw as Partial<AIChatThread>;
  if (typeof t.id !== 'string' || !t.id) return null;
  const messages = Array.isArray(t.messages)
    ? t.messages
        .filter((m): m is AIChatMessage => Boolean(m && typeof m === 'object' && typeof m.content === 'string'))
        .slice(-MAX_MESSAGES_PER_THREAD)
        .map((m) => ({
          id: typeof m.id === 'string' ? m.id : `m_${Date.now()}`,
          role: m.role === 'assistant' ? ('assistant' as const) : ('user' as const),
          content: m.content.slice(0, 4000),
          suggestedActions: Array.isArray(m.suggestedActions) ? m.suggestedActions.slice(0, 5) : undefined,
          createdAt: typeof m.createdAt === 'string' ? m.createdAt : new Date().toISOString(),
        }))
    : [];
  const now = new Date().toISOString();
  return {
    id: t.id,
    userId: uid,
    title: (typeof t.title === 'string' && t.title.trim() ? t.title.trim() : 'New conversation').slice(0, 80),
    messages,
    createdAt: typeof t.createdAt === 'string' ? t.createdAt : now,
    updatedAt: typeof t.updatedAt === 'string' ? t.updatedAt : now,
    ...(t.pendingSync ? { pendingSync: true } : {}),
  };
}

export function loadLocalAIChatThreads(uid: string): AIChatThread[] {
  const raw = readJson<unknown[]>(chatKey(uid), []);
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => sanitizeThread(item, uid))
    .filter((t): t is AIChatThread => Boolean(t))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, MAX_THREADS);
}

export function saveLocalAIChatThreads(uid: string, threads: AIChatThread[]): void {
  const next = threads
    .slice()
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, MAX_THREADS);
  writeJson(chatKey(uid), next);
}

export async function syncAIChatThreadsFromServer(uid: string): Promise<AIChatThread[]> {
  const local = loadLocalAIChatThreads(uid);
  if (!navigator.onLine) return local;
  try {
    const res = await serverGetJson<{ threads?: unknown[] }>('/api/data/ai-chats', 'Unable to load chat history.');
    const remote = Array.isArray(res.threads)
      ? res.threads
          .map((item) => sanitizeThread(item, uid))
          .filter((t): t is AIChatThread => Boolean(t))
      : [];
    const byId = new Map<string, AIChatThread>();
    for (const t of local) byId.set(t.id, t);
    for (const r of remote) {
      const existing = byId.get(r.id);
      if (!existing || (!existing.pendingSync && r.updatedAt >= existing.updatedAt)) {
        byId.set(r.id, { ...r, pendingSync: false });
      }
    }
    const merged = Array.from(byId.values())
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, MAX_THREADS);
    saveLocalAIChatThreads(uid, merged);
    return merged;
  } catch {
    return local;
  }
}

export async function persistAIChatThread(thread: AIChatThread): Promise<{ synced: boolean }> {
  const localDraft: AIChatThread = { ...thread, pendingSync: true };
  const local = loadLocalAIChatThreads(thread.userId);
  const next = [localDraft, ...local.filter((t) => t.id !== thread.id)].slice(0, MAX_THREADS);
  saveLocalAIChatThreads(thread.userId, next);
  if (!navigator.onLine) return { synced: false };
  try {
    const { pendingSync: _omit, ...wireThread } = thread;
    void _omit;
    await serverPostJson('/api/data/ai-chats', wireThread, 'Unable to sync chat thread.');
    const refreshed = loadLocalAIChatThreads(thread.userId).map((t) =>
      t.id === thread.id && t.updatedAt === thread.updatedAt ? { ...t, pendingSync: false } : t
    );
    saveLocalAIChatThreads(thread.userId, refreshed);
    return { synced: true };
  } catch {
    // Preserve draft locally with pendingSync: true so it can retry cleanly
    return { synced: false };
  }
}

export async function deleteAIChatThread(uid: string, threadId: string): Promise<{ synced: boolean }> {
  if (navigator.onLine) {
    try {
      await serverDeleteJson(`/api/data/ai-chats/${encodeURIComponent(threadId)}`, 'Unable to delete chat thread.');
    } catch {
      return { synced: false };
    }
  }
  const local = loadLocalAIChatThreads(uid);
  saveLocalAIChatThreads(
    uid,
    local.filter((t) => t.id !== threadId)
  );
  return { synced: navigator.onLine };
}

export async function clearAllAIChatThreads(uid: string): Promise<{ synced: boolean }> {
  if (navigator.onLine) {
    try {
      await serverDeleteJson('/api/data/ai-chats', 'Unable to clear chat history.');
    } catch {
      return { synced: false };
    }
  }
  saveLocalAIChatThreads(uid, []);
  return { synced: navigator.onLine };
}

export function deriveThreadTitle(messages: AIChatMessage[]): string {
  const firstUser = messages.find((m) => m.role === 'user' && m.content.trim());
  if (!firstUser) return 'New conversation';
  const cleaned = firstUser.content.trim().replace(/\s+/g, ' ');
  return cleaned.length > 48 ? `${cleaned.slice(0, 47)}…` : cleaned;
}
