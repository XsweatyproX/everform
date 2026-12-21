import {
  DEFAULT_COOKIE_CONSENT,
  LEGAL_POLICY_VERSION,
  type CookieConsentState,
} from '../core';
import { readJson, webStorage, writeJson } from './webStorage';

const COOKIE_CONSENT_KEY = 'everform_cookie_consent';
const PRE_AUTH_LEGAL_KEY = 'everform_legal_preauth_ack';
const SESSION_HINT_KEY = 'everform_session_hint';

type Listener = (state: CookieConsentState) => void;
const listeners = new Set<Listener>();

export function readCookieConsent(): CookieConsentState {
  const stored = readJson<CookieConsentState | null>(COOKIE_CONSENT_KEY, null);
  if (!stored || stored.version !== LEGAL_POLICY_VERSION) {
    return { ...DEFAULT_COOKIE_CONSENT };
  }
  return {
    version: LEGAL_POLICY_VERSION,
    decidedAt: typeof stored.decidedAt === 'string' ? stored.decidedAt : null,
    essential: true,
    preferences: typeof stored.preferences === 'boolean' ? stored.preferences : true,
    analytics: typeof stored.analytics === 'boolean' ? stored.analytics : false,
  };
}

export function writeCookieConsent(next: { preferences: boolean; analytics: boolean }): CookieConsentState {
  const state: CookieConsentState = {
    version: LEGAL_POLICY_VERSION,
    decidedAt: new Date().toISOString(),
    essential: true,
    preferences: Boolean(next.preferences),
    analytics: Boolean(next.analytics),
  };
  writeJson(COOKIE_CONSENT_KEY, state);
  for (const fn of listeners) {
    try {
      fn(state);
    } catch {
      // Ignore subscriber failure
    }
  }
  return state;
}

export function subscribeCookieConsent(fn: Listener): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export interface PreAuthLegalAck {
  version: string;
  acceptedAt: string;
}

export function readPreAuthLegalAck(): PreAuthLegalAck | null {
  const ack = readJson<PreAuthLegalAck | null>(PRE_AUTH_LEGAL_KEY, null);
  if (!ack || ack.version !== LEGAL_POLICY_VERSION || !ack.acceptedAt) return null;
  return ack;
}

export function writePreAuthLegalAck(): PreAuthLegalAck {
  const ack: PreAuthLegalAck = {
    version: LEGAL_POLICY_VERSION,
    acceptedAt: new Date().toISOString(),
  };
  writeJson(PRE_AUTH_LEGAL_KEY, ack);
  return ack;
}

export function readSessionHint(): boolean {
  return webStorage.getItem(SESSION_HINT_KEY) === '1';
}

export function writeSessionHint(active: boolean): void {
  if (active) {
    webStorage.setItem(SESSION_HINT_KEY, '1');
  } else {
    webStorage.removeItem(SESSION_HINT_KEY);
  }
}
