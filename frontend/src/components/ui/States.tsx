import type { ReactNode } from 'react';
import { RefreshCw } from 'lucide-react';

export function LoadingState({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen flex items-center justify-center" role="status" aria-live="polite">
      <div className="text-center">
        <div className="skeleton mx-auto" aria-hidden="true" />
        <RefreshCw className="w-6 h-6 animate-spin text-[var(--sea)] mx-auto mb-3" aria-hidden="true" />
        <p className="text-sm text-[var(--ink-muted)]">{children}</p>
      </div>
    </div>
  );
}
type StateProps = { children: ReactNode; className?: string };
export function ErrorState({ children, className = 'alert-error mb-6' }: StateProps) {
  return (
    <div role="alert" className={className}>
      {children}
    </div>
  );
}
export function EmptyState({
  children,
  className = 'h-64 flex items-center justify-center text-sm text-[var(--ink-muted)]'
}: StateProps) {
  return <div className={className}>{children}</div>;
}
