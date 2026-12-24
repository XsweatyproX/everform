import React from 'react';
import {
  detectDeviceLanguage,
  isSupportedLanguage,
  LANG_STORAGE_KEY,
  translate,
  type AppLanguage,
} from '../core/i18n';
import { HabimoraMark } from './HabimoraLogo';

interface State {
  hasError: boolean;
  kind: 'generic' | 'permission' | 'unexpected';
}

function resolveBoundaryLanguage(): AppLanguage {
  if (typeof window === 'undefined') return 'English';
  try {
    const raw = window.localStorage.getItem(LANG_STORAGE_KEY);
    if (isSupportedLanguage(raw)) return raw;
  } catch {
    // Ignore storage error
  }
  return detectDeviceLanguage();
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, kind: 'generic' };

  static getDerivedStateFromError(error: Error): State {
    try {
      const parsed = JSON.parse(error.message);
      if (parsed && typeof parsed.error === 'string' && parsed.error.includes('permission')) {
        return { hasError: true, kind: 'permission' };
      }
    } catch {
      if (error?.message) {
        return { hasError: true, kind: 'unexpected' };
      }
    }
    return { hasError: true, kind: 'generic' };
  }

  componentDidCatch(error: Error) {
    console.error('Habimora boundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      const lang = resolveBoundaryLanguage();
      const bodyKey =
        this.state.kind === 'permission'
          ? 'error.boundaryPermission'
          : this.state.kind === 'unexpected'
            ? 'error.boundaryUnexpected'
            : 'error.boundaryBody';
      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-[var(--ef-canvas)] text-[var(--ef-ink)]">
          <div className="max-w-sm w-full text-center space-y-4">
            <div className="flex justify-center">
              <HabimoraMark size={38} className="text-[var(--ef-ink)]" />
            </div>
            <h1 className="font-editorial text-2xl font-semibold">{translate(lang, 'error.boundaryTitle')}</h1>
            <p className="text-sm text-[var(--ef-ink-secondary)] leading-relaxed">{translate(lang, bodyKey)}</p>
            <button
              onClick={() => window.location.reload()}
              className="tap-press inline-flex items-center justify-center px-6 py-3 rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-sm font-medium min-h-[44px]"
            >
              {translate(lang, 'error.reloadApp')}
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
