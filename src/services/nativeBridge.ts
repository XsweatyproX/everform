/**
 * Cross-platform iOS & Android Native + Mobile Web Runtime Bridge.
 *
 * Works seamlessly across:
 *   - Capacitor iOS (WKWebView) & Android (Android WebView) native shells
 *   - Installed PWAs (iOS Add to Home Screen & Android TWA / Chrome standalone)
 *   - Mobile browsers (iOS Safari & Android Chrome) and Desktop
 */

export type RuntimePlatform =
  | 'ios_native'
  | 'android_native'
  | 'ios_pwa'
  | 'android_pwa'
  | 'ios_web'
  | 'android_web'
  | 'desktop_web';

export type HapticStyle = 'light' | 'medium' | 'success' | 'warning';

interface CapacitorWindow extends Window {
  Capacitor?: {
    isNativePlatform?: () => boolean;
    getPlatform?: () => string;
    Plugins?: {
      Haptics?: {
        impact?: (opts: { style: 'LIGHT' | 'MEDIUM' | 'HEAVY' }) => Promise<void>;
        notification?: (opts: { type: 'SUCCESS' | 'WARNING' | 'ERROR' }) => Promise<void>;
      };
      StatusBar?: {
        setStyle?: (opts: { style: 'DARK' | 'LIGHT' }) => Promise<void>;
        setBackgroundColor?: (opts: { color: string }) => Promise<void>;
      };
      App?: {
        addListener?: (
          eventName: 'backButton',
          cb: (data: { canGoBack?: boolean }) => void
        ) => Promise<{ remove: () => Promise<void> }> | { remove: () => void };
        exitApp?: () => Promise<void>;
      };
    };
  };
}

function getCap() {
  if (typeof window === 'undefined') return undefined;
  return (window as CapacitorWindow).Capacitor;
}

export function isStandaloneApp(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = getCap();
  if (cap?.isNativePlatform?.()) return true;
  const mqStandalone = window.matchMedia?.('(display-mode: standalone)').matches ?? false;
  const iosStandalone = Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone);
  return mqStandalone || iosStandalone;
}

export function detectRuntimePlatform(): RuntimePlatform {
  if (typeof window === 'undefined') return 'desktop_web';

  const cap = getCap();
  if (cap?.isNativePlatform?.()) {
    const p = cap.getPlatform?.();
    if (p === 'ios') return 'ios_native';
    if (p === 'android') return 'android_native';
  }

  const ua = window.navigator.userAgent || '';
  const isIOS =
    /iPad|iPhone|iPod/.test(ua) ||
    (window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1);
  const isAndroid = /Android/i.test(ua);
  const standalone = isStandaloneApp();

  if (isIOS) return standalone ? 'ios_pwa' : 'ios_web';
  if (isAndroid) return standalone ? 'android_pwa' : 'android_web';
  return 'desktop_web';
}

export function isNativeMobileShell(): boolean {
  const platform = detectRuntimePlatform();
  return platform === 'ios_native' || platform === 'android_native';
}

/**
 * Inside native WebViews or iOS Home Screen standalone PWAs, OAuth popups can be
 * blocked or trapped; redirect flow is safer when not embedded inside a preview iframe.
 */
export function shouldPreferRedirectAuth(): boolean {
  if (typeof window === 'undefined') return false;
  const inIframe = (() => {
    try {
      return window.self !== window.top;
    } catch {
      return true;
    }
  })();
  if (inIframe) return false;
  const platform = detectRuntimePlatform();
  return platform === 'ios_native' || platform === 'android_native' || platform === 'ios_pwa';
}

export function triggerHaptic(style: HapticStyle = 'light'): void {
  if (typeof window === 'undefined') return;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

  const haptics = getCap()?.Plugins?.Haptics;
  if (haptics) {
    if (style === 'success' && haptics.notification) {
      void haptics.notification({ type: 'SUCCESS' }).catch(() => {});
      return;
    }
    if (style === 'warning' && haptics.notification) {
      void haptics.notification({ type: 'WARNING' }).catch(() => {});
      return;
    }
    if (haptics.impact) {
      void haptics.impact({ style: style === 'medium' ? 'MEDIUM' : 'LIGHT' }).catch(() => {});
      return;
    }
  }

  // Android Chrome / WebView gentle vibration fallback (iOS Safari ignores navigator.vibrate safely)
  if (typeof window.navigator?.vibrate === 'function') {
    try {
      const pattern =
        style === 'success' ? [12, 35, 18] : style === 'warning' ? [20, 40, 20] : style === 'medium' ? 16 : 8;
      window.navigator.vibrate(pattern);
    } catch {
      // Ignore vibration permission restrictions
    }
  }
}

export function syncNativeStatusBar(resolvedTheme: 'dark' | 'light'): void {
  if (typeof window === 'undefined') return;
  const bgColor = resolvedTheme === 'dark' ? '#11120F' : '#F5F2EA';

  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', bgColor);

  const statusBar = getCap()?.Plugins?.StatusBar;
  if (statusBar) {
    void statusBar.setStyle?.({ style: resolvedTheme === 'dark' ? 'DARK' : 'LIGHT' }).catch(() => {});
    void statusBar.setBackgroundColor?.({ color: bgColor }).catch(() => {});
  }
}

export function registerAndroidBackHandler(onBack: () => boolean): () => void {
  if (typeof window === 'undefined') return () => {};
  const capApp = getCap()?.Plugins?.App;
  if (!capApp?.addListener) return () => {};

  let handle: { remove: () => Promise<void> | void } | null = null;
  let disposed = false;

  const maybePromise = capApp.addListener('backButton', ({ canGoBack }) => {
    const handled = onBack();
    if (handled) return;
    if (canGoBack && window.history.length > 1) {
      window.history.back();
      return;
    }
    void capApp.exitApp?.();
  });

  if (maybePromise && typeof (maybePromise as Promise<{ remove: () => Promise<void> }>).then === 'function') {
    void (maybePromise as Promise<{ remove: () => Promise<void> }>).then((resolved) => {
      if (disposed) void resolved.remove();
      else handle = resolved;
    });
  } else {
    handle = maybePromise as { remove: () => void };
  }

  return () => {
    disposed = true;
    if (handle) {
      void handle.remove();
      handle = null;
    }
  };
}

function isTextEditableElement(el: Element | null): boolean {
  if (!el) return false;
  const tag = el.tagName;
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (tag === 'INPUT') {
    const type = (el as HTMLInputElement).type;
    return !['checkbox', 'radio', 'range', 'button', 'submit', 'reset', 'file'].includes(type);
  }
  return (el as HTMLElement).isContentEditable === true;
}

/**
 * Tracks mobile soft keyboard state via VisualViewport so floating bottom docks
 * hide cleanly while typing and modals keep proper clearance above the keyboard.
 */
export function setupMobileViewportGuards(): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return () => {};

  const root = document.documentElement;
  root.dataset.platform = detectRuntimePlatform();

  let baselineHeight = window.innerHeight;

  const updateViewportState = () => {
    const vv = window.visualViewport;
    const currentHeight = vv ? vv.height : window.innerHeight;
    if (currentHeight > baselineHeight) {
      baselineHeight = currentHeight;
    }
    const diff = Math.max(0, baselineHeight - currentHeight);
    const activeEditable = isTextEditableElement(document.activeElement);
    const keyboardOpen = diff > 130 && activeEditable;

    if (keyboardOpen) {
      root.setAttribute('data-keyboard-open', 'true');
      root.style.setProperty('--hm-kb-offset', `${Math.round(diff)}px`);
    } else {
      root.removeAttribute('data-keyboard-open');
      root.style.setProperty('--hm-kb-offset', '0px');
    }
  };

  const onOrientationOrResize = () => {
    if (!isTextEditableElement(document.activeElement)) {
      baselineHeight = window.innerHeight;
    }
    updateViewportState();
  };

  const vv = window.visualViewport;
  vv?.addEventListener('resize', updateViewportState);
  vv?.addEventListener('scroll', updateViewportState);
  window.addEventListener('resize', onOrientationOrResize);
  document.addEventListener('focusin', updateViewportState);
  document.addEventListener('focusout', () => {
    window.setTimeout(updateViewportState, 60);
  });

  updateViewportState();

  return () => {
    vv?.removeEventListener('resize', updateViewportState);
    vv?.removeEventListener('scroll', updateViewportState);
    window.removeEventListener('resize', onOrientationOrResize);
    document.removeEventListener('focusin', updateViewportState);
  };
}
