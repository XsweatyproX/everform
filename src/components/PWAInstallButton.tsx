import React, { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { useI18n } from '../context/I18nContext';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export const PWAInstallButton: React.FC = () => {
  const { tx } = useI18n();
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(standalone);
    setIsIOS(/iphone|ipad|ipod/.test(window.navigator.userAgent.toLowerCase()));

    const onPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  if (isInstalled) return null;

  if (deferredPrompt) {
    return (
      <button
        type="button"
        onClick={async () => {
          await deferredPrompt.prompt();
          const { outcome } = await deferredPrompt.userChoice;
          if (outcome === 'accepted') setIsInstalled(true);
          setDeferredPrompt(null);
        }}
        className="tap-press w-full flex items-center justify-center gap-2 rounded-full border border-[var(--ef-border)] bg-[var(--ef-elevated)] text-[var(--ef-ink)] min-h-[46px] text-sm font-medium"
      >
        <Download className="w-4 h-4 text-[var(--ef-coral)]" />
        {tx('pwa.installCta')}
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="tap-press w-full flex items-center justify-center gap-2 rounded-full border border-[var(--ef-border)] bg-[var(--ef-elevated)] text-[var(--ef-ink)] min-h-[46px] text-sm font-medium"
        >
          <Download className="w-4 h-4 text-[var(--ef-coral)]" />
          {tx('pwa.iosCta')}
        </button>
        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              className="w-full max-w-sm rounded-[24px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-6 space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="font-editorial text-xl font-semibold text-[var(--ef-ink)]">{tx('pwa.iosTitle')}</h3>
              <p className="text-sm text-[var(--ef-ink-secondary)] leading-relaxed">
                {tx('pwa.iosIntro')}<br />
                {tx('pwa.iosStep1')}<br />
                {tx('pwa.iosStep2')}<br />
                {tx('pwa.iosStep3')}
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="tap-press w-full min-h-[44px] rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-sm font-semibold"
              >
                {tx('pwa.gotIt')}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
