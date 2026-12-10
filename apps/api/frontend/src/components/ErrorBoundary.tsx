import { Component, lazy, type ComponentType, type ErrorInfo, type ReactNode } from 'react';

/**
 * Error isolation for the React shell.
 *
 * Without a boundary, any error thrown while rendering — including a lazy chunk that
 * fails to download or parse — unmounts the whole tree and leaves a blank page
 * (this is what happened in V35/V36). Each lazily loaded feature gets its own
 * boundary so a failure stays inside that feature; the root boundary is the last
 * line of defence and shows a recovery screen instead of an empty page.
 */

export type BoundaryMode = 'toast' | 'silent' | 'app';

type Props = {
  /** Human-readable feature name shown to the user and in logs. */
  name: string;
  children: ReactNode;
  /** toast: small dismissible card; silent: render nothing; app: full-screen recovery. */
  mode?: BoundaryMode;
  onError?: (error: Error) => void;
  /** Called before a retry re-renders the children (e.g. to reset a lazy component). */
  onRetry?: () => void;
};

type State = { error: Error | null; dismissed: boolean };

type ErrorLogEntry = { name: string; message: string; time: number };
declare global {
  interface Window { __AEW_COMPONENT_ERRORS__?: ErrorLogEntry[] }
}

export function reportComponentError(name: string, error: Error, info?: ErrorInfo) {
  console.error(`[${name}] failed:`, error, info?.componentStack ?? '');
  try {
    const log = (window.__AEW_COMPONENT_ERRORS__ ??= []);
    log.push({ name, message: error.message, time: Date.now() });
    if (log.length > 20) log.shift();
  } catch { /* logging must never throw */ }
  window.dispatchEvent(new CustomEvent('aew:component-error', {
    detail: { name, message: error.message, stack: error.stack, componentStack: info?.componentStack },
  }));
}

function details(name: string, error: Error) {
  return `${name}: ${error.message}\n\n${error.stack ?? ''}\n\n${navigator.userAgent}`;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null, dismissed: false };

  static getDerivedStateFromError(error: unknown): Partial<State> {
    return { error: error instanceof Error ? error : new Error(String(error)), dismissed: false };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    reportComponentError(this.props.name, error, info);
    this.props.onError?.(error);
  }

  retry = () => {
    this.props.onRetry?.();
    this.setState({ error: null, dismissed: false });
  };

  copy = () => {
    const { error } = this.state;
    if (error) void navigator.clipboard?.writeText(details(this.props.name, error)).catch(() => undefined);
  };

  render() {
    const { error, dismissed } = this.state;
    if (!error) return this.props.children;
    const mode = this.props.mode ?? 'toast';
    if (mode === 'silent' || dismissed) return null;
    if (mode === 'app') {
      return (
        <div className="aew-crash" role="alert">
          <div className="aew-crash-card">
            <h1>The workspace hit an unexpected error</h1>
            <p>Your saved requests are not affected. Reloading usually fixes this.</p>
            <pre>{error.message}</pre>
            <div className="aew-crash-actions">
              <button type="button" className="btn primary" onClick={() => window.location.reload()}>Reload</button>
              <button type="button" className="btn" onClick={this.copy}>Copy details</button>
            </div>
          </div>
        </div>
      );
    }
    return (
      <div className="aew-feature-error" role="alert" data-feature={this.props.name}>
        <b>{this.props.name} could not load</b>
        <span>{error.message}</span>
        <div>
          <button type="button" className="mini" onClick={this.retry}>Retry</button>
          <button type="button" className="mini" onClick={() => window.location.reload()}>Reload app</button>
          <button type="button" className="mini" onClick={this.copy}>Copy details</button>
          <button type="button" className="mini" aria-label="Dismiss" onClick={() => this.setState({ dismissed: true })}>×</button>
        </div>
      </div>
    );
  }
}

/**
 * React.lazy caches a rejected import forever, and browsers also cache a failed
 * module fetch for the same URL. This wrapper can be reset so that "Retry" in a
 * boundary really re-runs the factory; the factory receives the attempt number.
 *
 * Note: the production bundle (frontend-dist, V40) appends `?retry=<n>` to the chunk
 * URL on attempts > 0 so a transient network failure can recover without a reload.
 * Vite cannot express that for source imports, so after an `npm run build` Retry
 * re-renders and re-imports, and "Reload app" remains the fallback for fetch errors.
 */
export function lazyWithRetry<P extends object = Record<string, never>>(factory: (attempt: number) => Promise<{ default: ComponentType<P> }>) {
  let attempt = 0;
  let Current = lazy(() => factory(0));
  const Wrapped = (props: P) => <Current {...props} />;
  Wrapped.reset = () => { const n = ++attempt; Current = lazy(() => factory(n)); };
  return Wrapped;
}

/** Used by the Monaco boundary: switch Code Laboratory to the built-in viewer (see ui-fixes.js). */
export function markMonacoUnavailable(reason: string) {
  const w = window as Window & { __AEW_MONACO_OFFLINE__?: boolean };
  if (w.__AEW_MONACO_OFFLINE__) return;
  w.__AEW_MONACO_OFFLINE__ = true;
  document.documentElement.classList.add('aew-monaco-offline');
  window.dispatchEvent(new CustomEvent('aew:monaco-offline', { detail: { reason } }));
}
