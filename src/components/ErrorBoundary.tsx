import { Component, type ErrorInfo, type ReactNode } from 'react';
import { t } from '../i18n';

interface State {
  failed: boolean;
}

/**
 * Catches a page that fails to load (for example its code file can't be fetched while
 * offline) and shows a short message with "Try again" instead of a blank screen.
 */
export class ErrorBoundary extends Component<{ children: ReactNode; resetKey?: string }, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    // Kept to the console for debugging; no personal data is involved.
    console.error('Page failed to render', error, info.componentStack);
  }

  componentDidUpdate(prev: Readonly<{ resetKey?: string }>): void {
    // Navigating to another page clears the error.
    if (this.state.failed && prev.resetKey !== this.props.resetKey) this.setState({ failed: false });
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="card mx-auto mt-10 max-w-md p-6 text-center">
        <h1 className="text-base font-medium text-ink">{t('error.title')}</h1>
        <p className="mt-2 text-[13px] text-muted">{navigator.onLine ? t('error.body') : t('error.offline')}</p>
        <button type="button" className="btn btn-primary mt-4" onClick={() => window.location.reload()}>
          {t('error.retry')}
        </button>
      </div>
    );
  }
}
