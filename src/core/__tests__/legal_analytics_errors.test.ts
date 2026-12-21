import { describe, expect, it } from 'vitest';
import {
  DEFAULT_COOKIE_CONSENT,
  LEGAL_DOCUMENTS,
  LEGAL_POLICY_VERSION,
  hasConsentDecision,
  isAnalyticsConsented,
  needsLegalReacceptance,
  normalizeAppError,
  type CookieConsentState,
} from '../index';
import { sanitizeAnalyticsProps } from '../../services/analytics';
import { redeemGroupInviteWithAdmin } from '../../../firebaseAdmin';

describe('Legal policies, cookie consent, error normalization & analytics hygiene', () => {
  it('consolidates Terms of Service and Acceptable Use cleanly and honestly states encryption limits', () => {
    expect(LEGAL_DOCUMENTS.terms.title).toContain('Terms of Service');
    expect(LEGAL_DOCUMENTS.terms.title).toContain('Terms of Use');
    expect(LEGAL_DOCUMENTS.terms.sections.some((s) => s.heading.includes('Acceptable'))).toBe(true);

    const privacyText = JSON.stringify(LEGAL_DOCUMENTS.privacy);
    expect(privacyText).toContain('NDPA');
    expect(privacyText).toContain('do NOT claim');
    expect(privacyText).toContain('AES-256-GCM');

    const cookiesText = JSON.stringify(LEGAL_DOCUMENTS.cookies);
    expect(cookiesText).toContain('IndexedDB');
    expect(cookiesText).toContain('localStorage');
    expect(cookiesText).toContain('HTTP cookies');
  });

  it('enforces versioned consent & explicit analytics opt-out', () => {
    expect(hasConsentDecision(DEFAULT_COOKIE_CONSENT)).toBe(false);
    expect(isAnalyticsConsented(DEFAULT_COOKIE_CONSENT, false)).toBe(false);

    const accepted: CookieConsentState = {
      version: LEGAL_POLICY_VERSION,
      decidedAt: '2026-12-21T00:00:00.000Z',
      essential: true,
      preferences: true,
      analytics: true,
    };
    expect(hasConsentDecision(accepted)).toBe(true);
    expect(isAnalyticsConsented(accepted, false)).toBe(true);
    expect(isAnalyticsConsented(accepted, true)).toBe(false);

    const staleVersion: CookieConsentState = { ...accepted, version: '2025-01-01' };
    expect(hasConsentDecision(staleVersion)).toBe(false);
    expect(isAnalyticsConsented(staleVersion, false)).toBe(false);

    expect(needsLegalReacceptance(null)).toBe(true);
    expect(needsLegalReacceptance('old-v1')).toBe(true);
    expect(needsLegalReacceptance(LEGAL_POLICY_VERSION)).toBe(false);
  });

  it('normalizes technical, auth, group, and billing errors without leaking stack traces', () => {
    const perm = normalizeAppError(new Error('FirebaseError: Missing or insufficient permissions (permission-denied)'), 'save');
    expect(perm.code).toBe('permission_denied');
    expect(perm.message).not.toContain('FirebaseError');

    const rl = normalizeAppError(new Error('HTTP 429 rate limit exceeded'), 'ai');
    expect(rl.code).toBe('rate_limited');
    expect(rl.retryable).toBe(true);

    const grp = normalizeAppError(new Error('HTTP 503 temporarily paused'), 'group');
    expect(grp.code).toBe('service_unavailable');
    expect(grp.title).toContain('paused');

    const bill = normalizeAppError(new Error('HTTP 501 web sandbox'), 'billing');
    expect(bill.code).toBe('billing_sandbox');
    expect(bill.retryable).toBe(false);

    const stackErr = normalizeAppError(new Error('TypeError: foo at /app/server.ts:42:10\n  at processTicks'), 'load');
    expect(stackErr.message).not.toContain('/app/server.ts');
  });

  it('strips PII, health records, medications, and journal fields from analytics props', () => {
    const clean = sanitizeAnalyticsProps({
      tab: 'today',
      durationMs: 412.456,
      email: 'user@example.com',
      medication: 'SecretMed',
      dosage: '100mg',
      instructions: 'With food',
      journal: 'Private reflection',
      note: 'Secret note',
      passphrase: 'secret',
      token: 'jwt',
      nested: undefined,
    });
    expect(clean).toEqual({ tab: 'today', durationMs: 412.46 });
  });

  it('rejects expired group invites, mismatched codes, and groups at the 30-member limit', async () => {
    const makeMockDb = (inviteData: Record<string, unknown>, groupData: Record<string, unknown>) => {
      let updated = false;
      const fakeDb = {
        collection(col: string) {
          return {
            doc(id: string) {
              return { col, id };
            },
          };
        },
        async runTransaction<T>(fn: (tx: { get: (ref: { col: string; id: string }) => Promise<{ exists: boolean; data: () => unknown }>; update: () => void }) => Promise<T>) {
          const tx = {
            async get(ref: { col: string; id: string }) {
              if (ref.col === 'groupInvites') {
                return { exists: true, data: () => inviteData };
              }
              return { exists: true, data: () => groupData };
            },
            update() {
              updated = true;
            },
          };
          return fn(tx);
        },
      };
      return { db: fakeDb as never, wasUpdated: () => updated };
    };

    const expired = makeMockDb(
      { groupId: 'grp_1', inviteCode: 'ABC12345', expiresAt: '2020-01-01T00:00:00.000Z' },
      { name: 'Morning Crew', inviteCode: 'ABC12345', memberIds: ['owner_1'] }
    );
    const expiredRes = await redeemGroupInviteWithAdmin(expired.db, 'ABC12345', 'user_2');
    expect(expiredRes.status).toBe(403);
    expect(expired.wasUpdated()).toBe(false);

    const revoked = makeMockDb(
      { groupId: 'grp_1', inviteCode: 'OLD12345' },
      { name: 'Morning Crew', inviteCode: 'NEW12345', memberIds: ['owner_1'] }
    );
    const revokedRes = await redeemGroupInviteWithAdmin(revoked.db, 'OLD12345', 'user_2');
    expect(revokedRes.status).toBe(403);

    const fullMembers = Array.from({ length: 30 }, (_, i) => `u_${i}`);
    const full = makeMockDb(
      { groupId: 'grp_1', inviteCode: 'ABC12345' },
      { name: 'Full Group', inviteCode: 'ABC12345', memberIds: fullMembers }
    );
    const fullRes = await redeemGroupInviteWithAdmin(full.db, 'ABC12345', 'user_31');
    expect(fullRes.status).toBe(409);

    const valid = makeMockDb(
      { groupId: 'grp_1', inviteCode: 'ABC12345', expiresAt: '2099-01-01T00:00:00.000Z' },
      { name: 'Morning Crew', challengeName: 'Walk', challengeDays: 14, inviteCode: 'ABC12345', memberIds: ['owner_1'] }
    );
    const validRes = await redeemGroupInviteWithAdmin(valid.db, 'ABC12345', 'user_2');
    expect(validRes.status).toBe(200);
    expect(valid.wasUpdated()).toBe(true);
  });
});
