import Link from 'next/link';
import { ArrowLeft, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Alert } from './feedback/Alert';

/** Shared customer-screen patterns. One place for the back link, page
 *  header, empty/error states and price rows that were copy-pasted
 *  (with drifting sizes/contrast) across routes. */

export function BackLink({ href, label = 'হোম' }: { href: string; label?: string }) {
  return (
    <Link
      href={href}
      className="inline-flex min-h-12 items-center gap-2 rounded-2xl border border-ink-200 bg-white px-4 text-sm font-bold text-primary-dark shadow-sm transition hover:bg-white"
    >
      <ArrowLeft className="h-4 w-4" aria-hidden />
      <span>{label}</span>
    </Link>
  );
}

export function PageHeader({
  icon: Icon,
  title,
  subtitle,
}: {
  icon: LucideIcon;
  title: ReactNode;
  subtitle?: ReactNode;
}) {
  return (
    <div className="pt-2 pb-6 text-center">
      <div className="mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-xl bg-primary shadow-lg">
        <Icon className="h-10 w-10 text-white" aria-hidden />
      </div>
      <h1 className="page-title mb-2">{title}</h1>
      {subtitle && (
        <p className="mx-auto max-w-md text-sm font-bold text-text-dark/75">{subtitle}</p>
      )}
    </div>
  );
}

export function EmptyState({
  title,
  body,
  children,
}: {
  title: ReactNode;
  body?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="empty-state">
      <p className="text-base font-semibold text-text-dark">{title}</p>
      {body && <p className="mt-1 text-sm font-medium text-text-dark/75">{body}</p>}
      {children}
    </div>
  );
}

export function ErrorNotice({ children, onRetry }: { children: ReactNode; onRetry?: () => void }) {
  return (
    <Alert
      tone="error"
      action={onRetry ? (
        <button type="button" onClick={onRetry} className="text-sm font-semibold underline underline-offset-2">
          আবার চেষ্টা করুন
        </button>
      ) : undefined}
    >
      {children}
    </Alert>
  );
}

/** Why the primary button is disabled — never leave it unexplained. */
export function DisabledHint({ children }: { children: ReactNode }) {
  return (
    <p className="mt-2 text-center text-sm font-bold text-text-dark/75" aria-live="polite">
      {children}
    </p>
  );
}

