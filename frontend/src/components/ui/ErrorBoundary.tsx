import { Component, type ReactNode } from 'react';
import { ErrorState } from './States';

export default class ErrorBoundary extends Component<{ children: ReactNode }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <section className="max-w-xl mx-auto p-6">
        <ErrorState>Unable to load this page. Check your connection and try again.</ErrorState>
        <button className="btn-primary" onClick={() => window.location.reload()}>
          Reload page
        </button>
      </section>
    );
  }
}
