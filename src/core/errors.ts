/**
 * Normalized user-facing error translator.
 * Converts technical Firebase, HTTP, AI, and network errors into calm,
 * actionable guidance without exposing stack traces or server internals.
 */

export interface NormalizedAppError {
  title: string;
  message: string;
  nextAction: string;
  retryable: boolean;
  code: string;
}

export function normalizeAppError(
  error: unknown,
  context: 'auth' | 'sync' | 'load' | 'save' | 'ai' | 'group' | 'billing' | 'upload' | 'general' = 'general'
): NormalizedAppError {
  const raw =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
      ? error
      : 'An unexpected error occurred.';
  const lower = raw.toLowerCase();

  // Check if offline first (explicit false check for Node/SSR compatibility)
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      title: 'You appear to be offline',
      message: 'Your saved data is safe on this device, and pending changes will stay queued until you reconnect.',
      nextAction: 'Reconnect to the internet and tap Retry or Sync.',
      retryable: true,
      code: 'offline',
    };
  }

  // Firebase Auth specific user-friendly messages
  if (lower.includes('auth/popup-closed-by-user') || lower.includes('auth/cancelled-popup-request')) {
    return {
      title: 'Sign-in was canceled',
      message: 'The sign-in window closed before completing authentication.',
      nextAction: 'Try signing in again when ready.',
      retryable: true,
      code: 'auth_canceled',
    };
  }
  if (lower.includes('auth/popup-blocked')) {
    return {
      title: 'Pop-up was blocked',
      message: 'Your browser prevented the sign-in window from opening.',
      nextAction: 'Allow pop-ups for Habimora in browser settings and try again.',
      retryable: true,
      code: 'auth_popup_blocked',
    };
  }
  if (lower.includes('auth/account-exists-with-different-credential')) {
    return {
      title: 'Account already registered',
      message: 'This email is already linked with another sign-in provider.',
      nextAction: 'Sign in with your original provider (Google or Apple).',
      retryable: false,
      code: 'auth_account_conflict',
    };
  }
  if (lower.includes('auth/operation-not-allowed')) {
    return {
      title: 'Sign-in method unavailable',
      message: 'This sign-in provider is not yet active for this environment.',
      nextAction: 'Use an available sign-in option such as Google Sign-In.',
      retryable: false,
      code: 'auth_provider_disabled',
    };
  }
  if (lower.includes('session expired') || lower.includes('id token') || lower.includes('401') || lower.includes('authentication required')) {
    return {
      title: 'Session expired',
      message: 'Your authentication session expired or could not be verified.',
      nextAction: 'Sign out and sign back in to refresh your session.',
      retryable: false,
      code: 'auth_expired',
    };
  }

  // Permission / Firestore security denials
  if (lower.includes('permission-denied') || lower.includes('permission denied') || lower.includes('403')) {
    return {
      title: 'Access unavailable',
      message: 'Unable to complete this action with your current account permissions.',
      nextAction: 'Ensure your account email is verified and check your connection.',
      retryable: false,
      code: 'permission_denied',
    };
  }

  // Rate limiting
  if (lower.includes('too many') || lower.includes('rate limit') || lower.includes('429')) {
    return {
      title: 'Too many requests',
      message: 'You reached the temporary request limit for this action.',
      nextAction: 'Wait about a minute before trying again.',
      retryable: true,
      code: 'rate_limited',
    };
  }

  // Payload size / Upload validation
  if (lower.includes('413') || lower.includes('too large') || lower.includes('8 mb') || lower.includes('compressed')) {
    return {
      title: 'File or input is too large',
      message: 'The submitted image or data exceeds Habimora’s safe size limit.',
      nextAction: 'Choose a smaller image (JPEG, PNG, or WebP) or shorten your entry.',
      retryable: false,
      code: 'payload_too_large',
    };
  }

  // Service unavailable / Sandbox / Admin SDK pause
  if (lower.includes('503') || lower.includes('temporarily paused') || lower.includes('not configured')) {
    return {
      title: context === 'group' ? 'Invite joining temporarily paused' : 'Service temporarily unavailable',
      message:
        context === 'group'
          ? 'Group invite redemption is paused in this single-instance beta environment until server credentials are configured.'
          : 'This optional backend service is not configured in this environment.',
      nextAction:
        context === 'group'
          ? 'You can still create and manage your own private groups.'
          : 'Continue using local tracking features or try again later.',
      retryable: false,
      code: 'service_unavailable',
    };
  }

  if (lower.includes('501') || lower.includes('web sandbox')) {
    return {
      title: 'Live billing disabled in preview',
      message: 'Payment checkout is disabled in web sandbox mode so no card is charged.',
      nextAction: 'Use preview plans or configure a billing provider for live purchases.',
      retryable: false,
      code: 'billing_sandbox',
    };
  }

  // Network / timeout / 5xx
  if (
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('timeout') ||
    lower.includes('timed out') ||
    lower.includes('unavailable') ||
    lower.includes('the client is offline') ||
    lower.includes('500') ||
    lower.includes('502')
  ) {
    return {
      title: 'Connection hiccup',
      message:
        context === 'load'
          ? 'Something went wrong while loading this section. Your saved information has not been cleared.'
          : 'Unable to reach the server right now. Any unsaved draft text has been preserved.',
      nextAction: 'Check your internet connection and tap Retry.',
      retryable: true,
      code: 'network_or_server',
    };
  }

  // Safe validation message pass-through ONLY when short & clean (no technical stack/JSON)
  const looksTechnical =
    raw.includes('{') ||
    raw.includes('FirebaseError') ||
    raw.includes('at ') ||
    raw.includes('Error:') ||
    raw.length > 180;

  if (!looksTechnical && raw.trim().length > 0) {
    return {
      title:
        context === 'save'
          ? 'Could not save changes'
          : context === 'load'
          ? 'Unable to load content'
          : context === 'ai'
          ? 'AI request could not finish'
          : 'Something went wrong',
      message: raw.trim(),
      nextAction: 'Review your entry and try again.',
      retryable: context !== 'billing',
      code: `${context}_error`,
    };
  }

  return {
    title: 'Unable to complete request',
    message: 'Something unexpected happened. Your drafts and saved progress remain intact.',
    nextAction: 'Please try again in a moment.',
    retryable: true,
    code: `${context}_unknown`,
  };
}
