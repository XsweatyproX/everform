import React from 'react';
import { HabimoraMark } from './HabimoraLogo';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    let cleanMsg = 'Something went wrong while loading Habimora. Please try again.';
    try {
      const parsed = JSON.parse(error.message);
      if (parsed && typeof parsed.error === 'string' && parsed.error.includes('permission')) {
        cleanMsg = 'We could not access your private data. Please sign in again.';
      }
    } catch {
      if (error?.message) {
        cleanMsg = 'An unexpected error occurred. Your local habit progress is still saved.';
      }
    }
    return { hasError: true, message: cleanMsg };
  }

  componentDidCatch(error: Error) {
    console.error('Habimora boundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-[var(--ef-canvas)] text-[var(--ef-ink)]">
          <div className="max-w-sm w-full text-center space-y-4">
            <div className="flex justify-center">
              <HabimoraMark size={38} className="text-[var(--ef-ink)]" />
            </div>
            <h1 className="font-editorial text-2xl font-semibold">Habimora ran into an issue</h1>
            <p className="text-sm text-[var(--ef-ink-secondary)] leading-relaxed">{this.state.message}</p>
            <button
              onClick={() => window.location.reload()}
              className="tap-press inline-flex items-center justify-center px-6 py-3 rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-sm font-medium min-h-[44px]"
            >
              Reload Habimora
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
