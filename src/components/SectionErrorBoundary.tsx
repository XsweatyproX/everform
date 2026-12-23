import React from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';

interface Props {
  sectionName?: string;
  children: React.ReactNode;
}

interface State {
  hasError: boolean;
  isChunkError: boolean;
}

export class SectionErrorBoundary extends React.Component<Props, State> {
  state: State = { hasError: false, isChunkError: false };

  static getDerivedStateFromError(error: Error): State {
    const msg = String(error?.message || '');
    const isChunkError =
      msg.includes('Failed to fetch dynamically imported module') ||
      msg.includes('Importing a module script failed') ||
      msg.includes('Loading chunk') ||
      error?.name === 'ChunkLoadError';
    return { hasError: true, isChunkError };
  }

  componentDidCatch(error: Error) {
    console.error('Habimora section boundary caught:', this.props.sectionName || 'section', error);
  }

  handleRetry = () => {
    if (this.state.isChunkError) {
      window.location.reload();
      return;
    }
    this.setState({ hasError: false, isChunkError: false });
  };

  render() {
    if (this.state.hasError) {
      const label = this.props.sectionName || 'this section';
      return (
        <div
          role="alert"
          className="rounded-[24px] border border-[var(--ef-border)] bg-[var(--ef-surface)] p-5 space-y-3 text-center"
        >
          <div className="w-10 h-10 rounded-full bg-[var(--ef-coral-soft)] text-[var(--ef-coral)] flex items-center justify-center mx-auto">
            <AlertCircle className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <h2 className="font-editorial text-lg font-semibold text-[var(--ef-ink)]">
              Could not load {label}
            </h2>
            <p className="text-sm text-[var(--ef-ink-secondary)] leading-relaxed">
              {this.state.isChunkError
                ? 'A newer version of Habimora may be available. Reload to continue — your saved habits are safe.'
                : 'Something went wrong while opening this screen. Your habit data is safe.'}
            </p>
          </div>
          <div className="flex items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={this.handleRetry}
              className="tap-press min-h-[42px] px-5 rounded-full bg-[var(--ef-check-bg)] text-[var(--ef-check-fg)] text-sm font-semibold inline-flex items-center gap-1.5"
            >
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
              {this.state.isChunkError ? 'Reload Habimora' : 'Try again'}
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
