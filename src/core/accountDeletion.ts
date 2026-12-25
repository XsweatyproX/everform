/**
 * Pure, testable helper for deleting a Google-authenticated Firebase Auth identity.
 *
 * Ensures:
 *  - Actual identity deletion (`deleteUser`) is attempted instead of `signOut`.
 *  - `auth/requires-recent-login` triggers a single explicit re-authentication step
 *    before retrying `deleteUser`.
 *  - Cancellation or failed re-authentication NEVER reports deletion as complete.
 */

export type GoogleDeletionStatus =
  | 'deleted'
  | 'requires_recent_login'
  | 'cancelled'
  | 'reauth_failed'
  | 'failed';

export interface GoogleDeletionOutcome {
  status: GoogleDeletionStatus;
  errorCode: string | null;
  reauthenticated: boolean;
  userMessage: string;
}

export interface GoogleIdentityDeletionDeps<TUser> {
  deleteUser: (user: TUser) => Promise<void>;
  reauthenticate?: (user: TUser) => Promise<void>;
}

const CANCEL_CODES = new Set([
  'auth/popup-closed-by-user',
  'auth/cancelled-popup-request',
  'auth/user-cancelled',
]);

function extractAuthErrorCode(err: unknown): string {
  if (err && typeof err === 'object' && 'code' in err) {
    const code = (err as { code?: unknown }).code;
    if (typeof code === 'string' && code.length > 0) return code;
  }
  return 'unknown';
}

export async function executeGoogleIdentityDeletion<TUser>(
  currentUser: TUser,
  deps: GoogleIdentityDeletionDeps<TUser>
): Promise<GoogleDeletionOutcome> {
  try {
    await deps.deleteUser(currentUser);
    return {
      status: 'deleted',
      errorCode: null,
      reauthenticated: false,
      userMessage: 'Your account has been permanently deleted.',
    };
  } catch (err) {
    const code = extractAuthErrorCode(err);
    if (code !== 'auth/requires-recent-login') {
      return {
        status: 'failed',
        errorCode: code,
        reauthenticated: false,
        userMessage:
          'We could not finish deleting your Google sign-in identity. Your account remains locked for retry—please sign in again and retry deletion.',
      };
    }

    if (!deps.reauthenticate) {
      return {
        status: 'requires_recent_login',
        errorCode: code,
        reauthenticated: false,
        userMessage:
          'Please re-authenticate with Google to confirm permanent account deletion. Your account has not been deleted yet.',
      };
    }

    try {
      await deps.reauthenticate(currentUser);
    } catch (reauthErr) {
      const reauthCode = extractAuthErrorCode(reauthErr);
      if (CANCEL_CODES.has(reauthCode)) {
        return {
          status: 'cancelled',
          errorCode: reauthCode,
          reauthenticated: false,
          userMessage:
            'Re-authentication was cancelled. Your account deletion is incomplete—please retry to finish removing your Google sign-in.',
        };
      }
      return {
        status: 'reauth_failed',
        errorCode: reauthCode,
        reauthenticated: false,
        userMessage:
          'Google re-authentication failed. Your account deletion is incomplete—please try again.',
      };
    }

    try {
      await deps.deleteUser(currentUser);
      return {
        status: 'deleted',
        errorCode: null,
        reauthenticated: true,
        userMessage: 'Your account has been permanently deleted.',
      };
    } catch (retryErr) {
      const retryCode = extractAuthErrorCode(retryErr);
      return {
        status: 'failed',
        errorCode: retryCode,
        reauthenticated: true,
        userMessage:
          'Re-authentication succeeded, but removing your Google sign-in identity failed. Please retry account deletion.',
      };
    }
  }
}
