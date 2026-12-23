/**
 * Resolves same-origin relative API paths ('/api/...').
 * Frontend and backend share the same domain in AI Studio, Cloud Run, and
 * Vercel (via api/index.ts + vercel.json), so no separate base URL env var
 * is needed.
 */
export function apiUrl(path: string): string {
  return path.startsWith('/') ? path : `/${path}`;
}

/**
 * Safely parses a JSON HTTP response. Returns null when the response body
 * is empty or non-JSON (for example, an HTML SPA fallback page returned by
 * a static host when /api/* routes are misconfigured).
 */
export async function safeParseJson<T>(res: Response): Promise<T | null> {
  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  if (!contentType.includes('application/json')) {
    return null;
  }
  try {
    return (await res.json()) as T;
  } catch {
    return null;
  }
}
