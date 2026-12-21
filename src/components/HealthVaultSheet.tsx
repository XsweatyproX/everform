import React, { useState } from 'react';
import { Lock, ShieldCheck, Unlock, X } from 'lucide-react';
import { useHealth } from '../context/HealthContext';
import { isWebCryptoAvailable } from '../services/healthCrypto';

export const HealthVaultSheet: React.FC<{ open: boolean; onClose: () => void }> = ({ open, onClose }) => {
  const { vaultMeta, vaultUnlocked, enableHealthVault, unlockHealthVault, lockHealthVault, disableHealthVault } = useHealth();
  const [passphrase, setPassphrase] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const enabled = Boolean(vaultMeta?.enabled);
  const cryptoOk = isWebCryptoAvailable();

  const handleEnable = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (passphrase.length < 8) {
      setError('Choose a passphrase of at least 8 characters.');
      return;
    }
    if (passphrase !== confirm) {
      setError('Passphrases do not match.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await enableHealthVault(passphrase);
      if (!res.ok) setError(res.error || 'Could not enable vault.');
      else {
        setPassphrase('');
        setConfirm('');
        onClose();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await unlockHealthVault(passphrase);
      if (!res.ok) setError(res.error || 'Incorrect passphrase.');
      else {
        setPassphrase('');
        onClose();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDisable = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await disableHealthVault();
      if (!res.ok) setError(res.error || 'Could not disable vault.');
      else onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full max-w-md rounded-t-[28px] sm:rounded-[28px] border border-[var(--ef-border)] bg-[var(--ef-canvas)] p-5 pb-safe space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {enabled ? (
              <Lock className="w-4 h-4 text-[var(--ef-coral)]" />
            ) : (
              <ShieldCheck className="w-4 h-4 text-[var(--ef-coral)]" />
            )}
            <h2 className="font-editorial text-[22px] font-semibold">Health Privacy Vault</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close vault"
            className="tap-press w-9 h-9 rounded-full border border-[var(--ef-border)] flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-[12px] text-[var(--ef-ink-secondary)] leading-relaxed">
          All health records are already protected by HTTPS, strict owner-only Firestore rules, and cloud storage encryption. Enabling the optional Health Vault adds client-side{' '}
          <strong className="text-[var(--ef-ink)] font-medium">AES-256-GCM encryption</strong> for dosage, instructions, and private notes using a passphrase kept only in memory while unlocked.
        </p>

        {!cryptoOk && (
          <div className="rounded-xl border border-[#A64236]/40 bg-[#A64236]/15 px-3 py-2 text-xs">
            Web Crypto encryption is unavailable in this browser environment.
          </div>
        )}

        {cryptoOk && !enabled && (
          <form onSubmit={(e) => void handleEnable(e)} className="space-y-3">
            <input
              type="password"
              value={passphrase}
              onChange={(e) => setPassphrase(e.target.value)}
              placeholder="New passphrase (min 8 characters)"
              autoComplete="new-password"
              className="w-full min-h-[44px] rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)] px-3.5 text-sm"
            />
            <input
              type="password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              placeholder="Confirm passphrase"
              autoComplete="new-password"
              className="w-full min-h-[44px] rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)] px-3.5 text-sm"
            />
            <p className="text-[11px] text-[var(--ef-ink-muted)]">
              Habimora never stores your passphrase. If forgotten, encrypted fields cannot be recovered.
            </p>
            {error && <div className="text-xs text-[#D9776A]">{error}</div>}
            <button
              type="submit"
              disabled={busy}
              className="tap-press w-full min-h-[46px] rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-sm font-semibold disabled:opacity-50"
            >
              {busy ? 'Encrypting…' : 'Enable AES-256 encryption'}
            </button>
          </form>
        )}

        {cryptoOk && enabled && !vaultUnlocked && (
          <form onSubmit={(e) => void handleUnlock(e)} className="space-y-3">
            <input
              type="password"
              value={passphrase}
              onChange={(e) => setPassphrase(e.target.value)}
              placeholder="Enter vault passphrase"
              autoComplete="current-password"
              className="w-full min-h-[44px] rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)] px-3.5 text-sm"
            />
            {error && <div className="text-xs text-[#D9776A]">{error}</div>}
            <button
              type="submit"
              disabled={busy}
              className="tap-press w-full min-h-[46px] rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <Unlock className="w-4 h-4" />
              {busy ? 'Unlocking…' : 'Unlock for this session'}
            </button>
          </form>
        )}

        {cryptoOk && enabled && vaultUnlocked && (
          <div className="space-y-2.5">
            <div className="rounded-2xl border border-[var(--ef-border)] bg-[var(--ef-surface)] p-3.5 text-xs text-[var(--ef-ink-secondary)]">
              Vault is currently <strong className="text-[var(--ef-ink)] font-medium">unlocked</strong> in memory for this session. Closing or reloading the tab locks it automatically.
            </div>
            {error && <div className="text-xs text-[#D9776A]">{error}</div>}
            <button
              type="button"
              onClick={() => {
                lockHealthVault();
                onClose();
              }}
              className="tap-press w-full min-h-[44px] rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-sm font-semibold"
            >
              Lock now
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleDisable()}
              className="tap-press w-full min-h-[42px] rounded-full border border-[var(--ef-border)] text-xs text-[var(--ef-ink-secondary)] disabled:opacity-50"
            >
              {busy ? 'Decrypting…' : 'Turn off vault encryption'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
