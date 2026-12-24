import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  RefreshCw,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import {
  formatRecoveryKey,
  normalizeRecoveryKey,
  validatePasswordStrength,
  validateUsername,
} from '../core';
import { useApp } from '../context/AppContext';
import { useI18n } from '../context/I18nContext';
import { apiCheckUsername } from '../services/authClient';
import { writePreAuthLegalAck } from '../services/consent';
import { ErrorCard } from './ErrorCard';

type AuthMode = 'register' | 'login' | 'recovery';

interface UsernameAuthFormProps {
  termsAccepted: boolean;
  onRequireTerms: () => void;
  onSuccess?: () => void;
}

export const UsernameAuthForm: React.FC<UsernameAuthFormProps> = ({
  termsAccepted,
  onRequireTerms,
  onSuccess,
}) => {
  const {
    signInWithUsernamePassword,
    registerWithUsernamePassword,
    resetPasswordWithRecovery,
    authError,
    clearAuthError,
  } = useApp();
  const { t, tx } = useI18n();

  const [mode, setMode] = useState<AuthMode>('register');

  // Register state
  const [registerStep, setRegisterStep] = useState<1 | 2 | 3>(1);
  const [username, setUsername] = useState('');
  const [checkingUsername, setCheckingUsername] = useState(false);
  const [usernameRetryTick, setUsernameRetryTick] = useState(0);
  const [usernameFeedback, setUsernameFeedback] = useState<{
    status: 'idle' | 'valid' | 'invalid' | 'taken' | 'network_error';
    message: string;
  }>({ status: 'idle', message: '' });

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [createdRecoveryKey, setCreatedRecoveryKey] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);

  // Login state
  const [loginUsername, setLoginUsername] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);

  // Recovery state
  const [recoveryUsername, setRecoveryUsername] = useState('');
  const [recoveryKeyInput, setRecoveryKeyInput] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [recoverySuccessKey, setRecoverySuccessKey] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [shakeTick, setShakeTick] = useState(0);

  const debounceTimerRef = useRef<number | null>(null);
  const checkSeqRef = useRef(0);
  const retryImmediateRef = useRef(false);
  const triggerShake = () => setShakeTick((n) => n + 1);

  // Live debounced username check with stale-request cancellation
  useEffect(() => {
    if (debounceTimerRef.current) window.clearTimeout(debounceTimerRef.current);

    const trimmed = username.trim();
    if (!trimmed) {
      setUsernameFeedback({ status: 'idle', message: '' });
      setCheckingUsername(false);
      retryImmediateRef.current = false;
      return;
    }

    const localVal = validateUsername(trimmed);
    if (!localVal.valid) {
      setUsernameFeedback({
        status: 'invalid',
        message: localVal.message ? `${t('auth.usernameInvalid')} — ${localVal.message}` : t('auth.usernameInvalid'),
      });
      setCheckingUsername(false);
      retryImmediateRef.current = false;
      return;
    }

    const seq = ++checkSeqRef.current;
    const controller = new AbortController();
    const isRetry = retryImmediateRef.current;
    retryImmediateRef.current = false;
    setCheckingUsername(true);
    setUsernameFeedback({ status: 'idle', message: t('auth.checkingUsername') });

    debounceTimerRef.current = window.setTimeout(async () => {
      try {
        const res = await apiCheckUsername(trimmed, controller.signal);
        if (checkSeqRef.current !== seq) return;
        if (res.networkError) {
          setUsernameFeedback({
            status: 'network_error',
            message: res.message || 'Could not reach server to check username. Tap retry.',
          });
        } else if (res.available) {
          setUsernameFeedback({ status: 'valid', message: '✓ Username available' });
        } else if (
          res.error === 'too_short' ||
          res.error === 'too_long' ||
          res.error === 'invalid_characters' ||
          res.error === 'reserved'
        ) {
          setUsernameFeedback({
            status: 'invalid',
            message: res.message ? `Username is invalid — ${res.message}` : 'Username is invalid',
          });
        } else {
          setUsernameFeedback({
            status: 'taken',
            message: '✗ Username already taken',
          });
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (checkSeqRef.current !== seq) return;
        setUsernameFeedback({
          status: 'network_error',
          message: 'Could not reach server to check username. Tap retry.',
        });
      } finally {
        if (checkSeqRef.current === seq) {
          setCheckingUsername(false);
        }
      }
    }, isRetry ? 0 : 320);

    return () => {
      controller.abort();
      if (debounceTimerRef.current) window.clearTimeout(debounceTimerRef.current);
    };
  }, [username, usernameRetryTick]);

  const passwordStrength = useMemo(() => validatePasswordStrength(password), [password]);
  const newPasswordStrength = useMemo(() => validatePasswordStrength(newPassword), [newPassword]);

  const handleNextToPassword = (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    clearAuthError();

    if (!termsAccepted) {
      onRequireTerms();
      return;
    }

    if (usernameFeedback.status !== 'valid') {
      setLocalError(usernameFeedback.message || 'Please choose an available username first.');
      return;
    }

    setRegisterStep(2);
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    clearAuthError();

    if (!termsAccepted) {
      onRequireTerms();
      return;
    }

    if (!passwordStrength.valid) {
      setLocalError(passwordStrength.feedback[0] || 'Password does not meet minimum strength.');
      return;
    }

    if (password !== confirmPassword) {
      setLocalError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      writePreAuthLegalAck();
      const res = await registerWithUsernamePassword(username, password);
      setCreatedRecoveryKey(res.recoveryKey);
      setRegisterStep(3);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Registration failed.';
      setLocalError(msg);
      triggerShake();
    } finally {
      setSubmitting(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    clearAuthError();

    if (!termsAccepted) {
      onRequireTerms();
      triggerShake();
      return;
    }

    if (!loginUsername.trim() || !loginPassword) {
      setLocalError('Please enter both your username and password.');
      triggerShake();
      return;
    }

    setSubmitting(true);
    try {
      writePreAuthLegalAck();
      await signInWithUsernamePassword(loginUsername.trim(), loginPassword);
      onSuccess?.();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Invalid credentials.';
      setLocalError(msg);
      triggerShake();
    } finally {
      setSubmitting(false);
    }
  };

  const handleRecoverySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    clearAuthError();

    if (!recoveryUsername.trim()) {
      setLocalError('Please enter your username.');
      triggerShake();
      return;
    }

    if (!recoveryKeyInput.trim()) {
      setLocalError('Please enter your 16-character recovery key.');
      triggerShake();
      return;
    }

    if (!newPasswordStrength.valid) {
      setLocalError(newPasswordStrength.feedback[0] || 'Password does not meet minimum strength.');
      triggerShake();
      return;
    }

    if (newPassword !== confirmNewPassword) {
      setLocalError('New passwords do not match.');
      triggerShake();
      return;
    }

    setSubmitting(true);
    try {
      const res = await resetPasswordWithRecovery(
        recoveryUsername.trim(),
        normalizeRecoveryKey(recoveryKeyInput),
        newPassword
      );
      setRecoverySuccessKey(res.newRecoveryKey);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Invalid recovery key or username.';
      setLocalError(msg);
      triggerShake();
    } finally {
      setSubmitting(false);
    }
  };

  const copyRecoveryKey = (key: string) => {
    try {
      navigator.clipboard.writeText(key);
      setCopiedKey(true);
      setTimeout(() => setCopiedKey(false), 2400);
    } catch {
      // Ignore clipboard error
    }
  };

  // --- Registration Step 3: Show Recovery Key ---
  if (registerStep === 3 && createdRecoveryKey) {
    return (
      <div className="rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)] p-4 sm:p-5 space-y-4">
        <div className="flex items-center gap-2.5 text-[var(--ef-sage)]">
          <ShieldCheck className="w-5 h-5 shrink-0" />
          <h2 className="text-[16px] font-semibold text-[var(--ef-ink)] font-editorial">
            Account Created Successfully
          </h2>
        </div>

        <p className="text-[13px] text-[var(--ef-ink-secondary)] leading-relaxed">
          Here is your unique <strong>{tx('f.authRecoveryKeyLabel')}</strong>. Save it in a safe place. If you ever forget your password, this key is the only way to recover your account without an email.
        </p>

        <div className="p-3.5 rounded-xl border border-[var(--ef-border)] bg-[var(--ef-elevated)] flex items-center justify-between gap-3">
          <code className="font-mono text-[14px] sm:text-[15px] font-bold text-[var(--ef-coral)] tracking-wider select-all">
            {createdRecoveryKey}
          </code>
          <button
            type="button"
            onClick={() => copyRecoveryKey(createdRecoveryKey)}
            className="tap-press inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--ef-border)] bg-[var(--ef-surface)] text-[12px] font-medium text-[var(--ef-ink)] hover:text-[var(--ef-coral)]"
          >
            {copiedKey ? <Check className="w-3.5 h-3.5 text-[var(--ef-sage)]" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedKey ? 'Copied' : 'Copy'}
          </button>
        </div>

        <button
          type="button"
          onClick={() => onSuccess?.()}
          className="tap-press w-full min-h-[44px] rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-[14px] font-semibold flex items-center justify-center"
        >
          {tx('c.authSavedKeyContinue')}
        </button>
      </div>
    );
  }

  // --- Password Reset Success Screen ---
  if (recoverySuccessKey) {
    return (
      <div className="rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)] p-4 sm:p-5 space-y-4">
        <div className="flex items-center gap-2.5 text-[var(--ef-sage)]">
          <ShieldCheck className="w-5 h-5 shrink-0" />
          <h2 className="text-[16px] font-semibold text-[var(--ef-ink)] font-editorial">
            Password Reset Successful
          </h2>
        </div>

        <p className="text-[13px] text-[var(--ef-ink-secondary)] leading-relaxed">
          Your password has been securely updated. A fresh <strong>{tx('f.authRecoveryKeyShort')}</strong> has been generated for you:
        </p>

        <div className="p-3.5 rounded-xl border border-[var(--ef-border)] bg-[var(--ef-elevated)] flex items-center justify-between gap-3">
          <code className="font-mono text-[14px] sm:text-[15px] font-bold text-[var(--ef-coral)] tracking-wider select-all">
            {recoverySuccessKey}
          </code>
          <button
            type="button"
            onClick={() => copyRecoveryKey(recoverySuccessKey)}
            className="tap-press inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--ef-border)] bg-[var(--ef-surface)] text-[12px] font-medium text-[var(--ef-ink)] hover:text-[var(--ef-coral)]"
          >
            {copiedKey ? <Check className="w-3.5 h-3.5 text-[var(--ef-sage)]" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedKey ? 'Copied' : 'Copy'}
          </button>
        </div>

        <button
          type="button"
          onClick={() => onSuccess?.()}
          className="tap-press w-full min-h-[44px] rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-[14px] font-semibold flex items-center justify-center"
        >
          {tx('c.authEnterApp')}
        </button>
      </div>
    );
  }

  return (
    <div
      key={`form-${shakeTick > 0 ? shakeTick : 0}`}
      className={`rounded-[22px] hm-squircle border border-[var(--ef-border)] bg-[var(--ef-surface)]/95 p-4 sm:p-5 space-y-4 ${
        shakeTick > 0 ? 'hm-shake' : ''
      }`}
    >
      {/* Mode Switcher Tabs */}
      <div className="grid grid-cols-2 p-1 rounded-xl bg-[var(--ef-elevated)] border border-[var(--ef-border)]/60 text-[13px] font-medium">
        <button
          type="button"
          onClick={() => {
            setMode('register');
            setRegisterStep(1);
            setLocalError(null);
            clearAuthError();
          }}
          className={`min-h-[40px] rounded-lg transition-all text-center ${
            mode === 'register'
              ? 'bg-[var(--ef-surface)] text-[var(--ef-ink)] font-semibold shadow-xs'
              : 'text-[var(--ef-ink-secondary)] hover:text-[var(--ef-ink)]'
          }`}
        >
          Create account
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('login');
            setLocalError(null);
            clearAuthError();
          }}
          className={`min-h-[40px] rounded-lg transition-all text-center ${
            mode === 'login'
              ? 'bg-[var(--ef-surface)] text-[var(--ef-ink)] font-semibold shadow-xs'
              : 'text-[var(--ef-ink-secondary)] hover:text-[var(--ef-ink)]'
          }`}
        >
          Log in
        </button>
      </div>

      {(localError || authError) && (
        <ErrorCard
          error={localError || authError || ''}
          context="auth"
          compact
          onDismiss={() => {
            setLocalError(null);
            clearAuthError();
          }}
        />
      )}

      {/* ================= REGISTER VIEW ================= */}
      {mode === 'register' && (
        <form onSubmit={registerStep === 1 ? handleNextToPassword : handleRegisterSubmit} className="space-y-3.5">
          {registerStep === 1 ? (
            <div className="space-y-3">
              <div>
                <label className="block text-[12px] font-medium text-[var(--ef-ink-secondary)] mb-1.5">
                  {tx('c.authChooseUser')}
                </label>
                <div className="relative">
                  <span className="absolute start-3.5 top-1/2 -translate-y-1/2 text-[14px] text-[var(--ef-ink-muted)]">
                    @
                  </span>
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => {
                      setUsername(e.target.value);
                      if (localError) setLocalError(null);
                      if (authError) clearAuthError();
                    }}
                    placeholder={tx('f.authUserExample')}
                    autoCapitalize="none"
                    autoCorrect="off"
                    autoComplete="username"
                    enterKeyHint="next"
                    spellCheck="false"
                    maxLength={20}
                    className="w-full min-h-[46px] rounded-xl border border-[var(--ef-border)] bg-[var(--ef-elevated)] ps-8 pe-10 text-[14px] text-[var(--ef-ink)] placeholder:text-[var(--ef-ink-muted)] focus:outline-hidden focus:border-[var(--ef-coral)]"
                  />
                  <div className="absolute end-3 top-1/2 -translate-y-1/2 flex items-center">
                    {checkingUsername && <RefreshCw className="w-3.5 h-3.5 text-[var(--ef-coral)] animate-spin" />}
                    {!checkingUsername && usernameFeedback.status === 'valid' && (
                      <Check className="w-4 h-4 text-[var(--ef-sage)]" />
                    )}
                    {!checkingUsername && (usernameFeedback.status === 'invalid' || usernameFeedback.status === 'taken' || usernameFeedback.status === 'network_error') && (
                      <X className="w-4 h-4 text-[var(--ef-coral)]" />
                    )}
                  </div>
                </div>

                {/* Live Feedback */}
                {(checkingUsername || usernameFeedback.message) && (
                  <div className="mt-1.5 flex items-center justify-between gap-2 min-h-[24px]" aria-live="polite">
                    <p
                      className={`text-[12px] font-medium flex items-center gap-1.5 ${
                        checkingUsername
                          ? 'text-[var(--ef-ink-secondary)]'
                          : usernameFeedback.status === 'valid'
                          ? 'text-[var(--ef-sage)]'
                          : usernameFeedback.status === 'idle'
                          ? 'text-[var(--ef-ink-secondary)]'
                          : 'text-[var(--ef-coral)]'
                      }`}
                    >
                      {checkingUsername && (
                        <RefreshCw className="w-3 h-3 text-[var(--ef-coral)] animate-spin shrink-0" />
                      )}
                      <span>{checkingUsername ? 'Checking availability...' : usernameFeedback.message}</span>
                    </p>
                    {!checkingUsername && usernameFeedback.status === 'network_error' && (
                      <button
                        type="button"
                        onClick={() => {
                          setLocalError(null);
                          clearAuthError();
                          retryImmediateRef.current = true;
                          setUsernameRetryTick((t) => t + 1);
                        }}
                        className="tap-press shrink-0 inline-flex items-center gap-1 min-h-[30px] px-2.5 rounded-full border border-[var(--ef-coral)]/50 bg-[var(--ef-coral-soft)] text-[11px] font-semibold text-[var(--ef-coral)] hover:opacity-90"
                      >
                        <RefreshCw className="w-3 h-3" />
                        Retry
                      </button>
                    )}
                  </div>
                )}
                <p className="mt-1 text-[11px] text-[var(--ef-ink-muted)]">
                  3–20 characters. Letters, numbers, and underscores. Case-insensitive and globally unique.
                </p>
              </div>

              <button
                type="submit"
                disabled={checkingUsername || usernameFeedback.status !== 'valid'}
                className="tap-press w-full min-h-[46px] rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-[14px] font-semibold flex items-center justify-center disabled:opacity-50"
              >
                {checkingUsername ? 'Checking username…' : 'Continue to Password'}
              </button>
              {!checkingUsername && usernameFeedback.status !== 'valid' && (
                <p className="text-center text-[11px] text-[var(--ef-ink-muted)]">
                  {username.trim()
                    ? 'Pick an available 3–20 character username to continue.'
                    : 'Enter a username above to check availability.'}
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-[12px] text-[var(--ef-ink-secondary)]">
                <span>
                  Username: <strong className="text-[var(--ef-ink)]">@{username.trim()}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => setRegisterStep(1)}
                  className="text-[var(--ef-coral)] hover:underline font-medium"
                >
                  Change
                </button>
              </div>

              <div>
                <label className="block text-[12px] font-medium text-[var(--ef-ink-secondary)] mb-1.5">
                  Create a password
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={tx('f.authPassMin8')}
                    className="w-full min-h-[44px] rounded-xl border border-[var(--ef-border)] bg-[var(--ef-elevated)] ps-3.5 pe-10 text-[14px] text-[var(--ef-ink)] placeholder:text-[var(--ef-ink-muted)] focus:outline-hidden focus:border-[var(--ef-coral)]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute end-3 top-1/2 -translate-y-1/2 text-[var(--ef-ink-secondary)] hover:text-[var(--ef-ink)]"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-[12px] font-medium text-[var(--ef-ink-secondary)] mb-1.5">
                  {tx('c.confirmPassword')}
                </label>
                <div className="relative">
                  <input
                    type={showConfirmPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder={tx('f.authReenterPass')}
                    className="w-full min-h-[44px] rounded-xl border border-[var(--ef-border)] bg-[var(--ef-elevated)] ps-3.5 pe-10 text-[14px] text-[var(--ef-ink)] placeholder:text-[var(--ef-ink-muted)] focus:outline-hidden focus:border-[var(--ef-coral)]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((v) => !v)}
                    aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                    className="absolute end-3 top-1/2 -translate-y-1/2 text-[var(--ef-ink-secondary)] hover:text-[var(--ef-ink)]"
                  >
                    {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Password strength indicator */}
              {password && (
                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-[var(--ef-ink-muted)]">{tx('c.strength')}</span>
                    <span
                      className={`font-medium ${
                        passwordStrength.score >= 3
                          ? 'text-[var(--ef-sage)]'
                          : passwordStrength.score === 2
                          ? 'text-[var(--ef-amber)]'
                          : 'text-[var(--ef-coral)]'
                      }`}
                    >
                      {passwordStrength.label}
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {[1, 2, 3, 4].map((level) => (
                      <span
                        key={level}
                        className={`h-1 rounded-full transition-colors ${
                          passwordStrength.score >= level
                            ? passwordStrength.score >= 3
                              ? 'bg-[var(--ef-sage)]'
                              : 'bg-[var(--ef-coral)]'
                            : 'bg-[var(--ef-border)]'
                        }`}
                      />
                    ))}
                  </div>
                  {passwordStrength.feedback.length > 0 && (
                    <p className="text-[11px] text-[var(--ef-coral)] leading-tight">
                      {passwordStrength.feedback[0]}
                    </p>
                  )}
                  {confirmPassword && password !== confirmPassword && (
                    <p className="text-[11px] text-[var(--ef-coral)] leading-tight">Passwords do not match.</p>
                  )}
                  {confirmPassword && password === confirmPassword && (
                    <p className="text-[11px] text-[var(--ef-sage)] leading-tight">Passwords match ✓</p>
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || !passwordStrength.valid || password !== confirmPassword}
                className="tap-press w-full min-h-[44px] rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-[14px] font-semibold flex items-center justify-center disabled:opacity-50"
              >
                {submitting ? 'Creating account…' : 'Create Habimora Account'}
              </button>
            </div>
          )}
        </form>
      )}

      {/* ================= LOGIN VIEW ================= */}
      {mode === 'login' && (
        <form onSubmit={handleLoginSubmit} className="space-y-3.5">
          <div>
            <label className="block text-[12px] font-medium text-[var(--ef-ink-secondary)] mb-1.5">
              {tx('c.username')}
            </label>
            <div className="relative">
              <span className="absolute start-3.5 top-1/2 -translate-y-1/2 text-[14px] text-[var(--ef-ink-muted)]">
                @
              </span>
              <input
                type="text"
                value={loginUsername}
                onChange={(e) => setLoginUsername(e.target.value)}
                placeholder={tx('f.authYourUsername')}
                autoCapitalize="none"
                autoCorrect="off"
                autoComplete="username"
                enterKeyHint="next"
                spellCheck="false"
                className="w-full min-h-[46px] rounded-xl border border-[var(--ef-border)] bg-[var(--ef-elevated)] ps-8 pe-3.5 text-[14px] text-[var(--ef-ink)] placeholder:text-[var(--ef-ink-muted)] focus:outline-hidden focus:border-[var(--ef-coral)]"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-[12px] font-medium text-[var(--ef-ink-secondary)]">{tx('c.password')}</label>
              <button
                type="button"
                onClick={() => {
                  setMode('recovery');
                  setLocalError(null);
                  clearAuthError();
                }}
                className="text-[11px] text-[var(--ef-coral)] hover:underline font-medium"
              >
                Forgot password?
              </button>
            </div>
            <div className="relative">
              <input
                type={showLoginPassword ? 'text' : 'password'}
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="••••••••"
                autoComplete="current-password"
                enterKeyHint="go"
                className="w-full min-h-[46px] rounded-xl border border-[var(--ef-border)] bg-[var(--ef-elevated)] ps-3.5 pe-10 text-[14px] text-[var(--ef-ink)] placeholder:text-[var(--ef-ink-muted)] focus:outline-hidden focus:border-[var(--ef-coral)]"
              />
              <button
                type="button"
                onClick={() => setShowLoginPassword((v) => !v)}
                aria-label={showLoginPassword ? 'Hide password' : 'Show password'}
                className="absolute end-3 top-1/2 -translate-y-1/2 text-[var(--ef-ink-secondary)] hover:text-[var(--ef-ink)]"
              >
                {showLoginPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || !loginUsername.trim() || !loginPassword}
            className="tap-press w-full min-h-[46px] rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-[14px] font-semibold flex items-center justify-center disabled:opacity-50"
          >
            {submitting ? 'Signing in…' : 'Sign in with Password'}
          </button>
          {!submitting && (!loginUsername.trim() || !loginPassword) && (
            <p className="text-center text-[11px] text-[var(--ef-ink-muted)]">
              {tx('c.authSignInPrompt')}
            </p>
          )}
        </form>
      )}

      {/* ================= RECOVERY VIEW ================= */}
      {mode === 'recovery' && (
        <form onSubmit={handleRecoverySubmit} className="space-y-3.5">
          <div className="flex items-center justify-between border-b border-[var(--ef-border)] pb-2">
            <span className="text-[13px] font-medium text-[var(--ef-ink)]">{tx('screens.accountRecovery')}</span>
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setLocalError(null);
              }}
              className="text-[11px] text-[var(--ef-coral)] hover:underline"
            >
              Back to login
            </button>
          </div>

          <div>
            <label className="block text-[12px] font-medium text-[var(--ef-ink-secondary)] mb-1.5">
              Username
            </label>
            <input
              type="text"
              value={recoveryUsername}
              onChange={(e) => setRecoveryUsername(e.target.value)}
              placeholder={tx('f.authUsername')}
              autoCapitalize="none"
              className="w-full min-h-[40px] rounded-xl border border-[var(--ef-border)] bg-[var(--ef-elevated)] px-3 text-[13px] text-[var(--ef-ink)] focus:outline-hidden focus:border-[var(--ef-coral)]"
            />
          </div>

          <div>
            <label className="block text-[12px] font-medium text-[var(--ef-ink-secondary)] mb-1.5">
              16-Character Recovery Key
            </label>
            <input
              type="text"
              value={recoveryKeyInput}
              onChange={(e) => setRecoveryKeyInput(e.target.value)}
              placeholder={tx('f.authRecoveryPlaceholder')}
              className="w-full min-h-[40px] rounded-xl border border-[var(--ef-border)] bg-[var(--ef-elevated)] px-3 font-mono text-[13px] text-[var(--ef-coral)] focus:outline-hidden focus:border-[var(--ef-coral)]"
            />
          </div>

          <div>
            <label className="block text-[12px] font-medium text-[var(--ef-ink-secondary)] mb-1.5">
              {tx('c.newPassword')}
            </label>
            <div className="relative">
              <input
                type={showNewPassword ? 'text' : 'password'}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder={tx('f.authNewPassMin8')}
                className="w-full min-h-[40px] rounded-xl border border-[var(--ef-border)] bg-[var(--ef-elevated)] ps-3 pe-10 text-[13px] text-[var(--ef-ink)] focus:outline-hidden focus:border-[var(--ef-coral)]"
              />
              <button
                type="button"
                onClick={() => setShowNewPassword((v) => !v)}
                className="absolute end-3 top-1/2 -translate-y-1/2 text-[var(--ef-ink-secondary)]"
              >
                {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div>
            <label className="block text-[12px] font-medium text-[var(--ef-ink-secondary)] mb-1.5">
              {tx('c.confirmNewPassword')}
            </label>
            <input
              type="password"
              value={confirmNewPassword}
              onChange={(e) => setConfirmNewPassword(e.target.value)}
              placeholder={tx('f.authConfirmNewPass')}
              className="w-full min-h-[40px] rounded-xl border border-[var(--ef-border)] bg-[var(--ef-elevated)] px-3 text-[13px] text-[var(--ef-ink)] focus:outline-hidden focus:border-[var(--ef-coral)]"
            />
          </div>

          <button
            type="submit"
            disabled={submitting || !recoveryUsername.trim() || !recoveryKeyInput.trim() || !newPasswordStrength.valid}
            className="tap-press w-full min-h-[44px] rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-[14px] font-semibold flex items-center justify-center disabled:opacity-50"
          >
            {submitting ? 'Resetting password…' : 'Reset Password & Sign In'}
          </button>
        </form>
      )}
    </div>
  );
};
