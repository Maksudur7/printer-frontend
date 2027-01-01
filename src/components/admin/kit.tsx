'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { ArrowLeft, Inbox, RefreshCw, type LucideIcon } from 'lucide-react';
import { Alert } from '@/components/feedback/Alert';

/* Admin UI kit — one look for every admin screen (DESIGN_SYSTEM.md):
   white cards, 1px hairline border, radius 10px, 14px body text,
   semibold (not black) weights, brand green only for actions/accents. */

export function AdminPage({
  title,
  description,
  actions,
  back,
  wide = false,
  children,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  back?: { href: string; label: string };
  /** Use the whole content width (image galleries). */
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={`mx-auto w-full space-y-6 ${wide ? '' : 'max-w-7xl'}`}>
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          {back && (
            <Link
              href={back.href}
              className="mb-2 inline-flex items-center gap-1.5 text-sm font-medium text-ink-500 transition hover:text-text-dark"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden />
              {back.label}
            </Link>
          )}
          <h1 className="text-2xl font-bold leading-tight text-text-dark text-balance">{title}</h1>
          {description && <p className="mt-1 max-w-2xl text-sm leading-6 text-ink-500 text-pretty">{description}</p>}
        </div>
        {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
      </header>
      {children}
    </div>
  );
}

export function Card({
  title,
  description,
  actions,
  children,
  className = '',
  padded = true,
}: {
  title?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
  className?: string;
  padded?: boolean;
}) {
  return (
    <section className={`rounded-xl border border-ink-100 bg-white shadow-sm ${className}`}>
      {(title || actions) && (
        <div className="flex items-start justify-between gap-3 border-b border-ink-100 px-5 py-4">
          <div className="min-w-0">
            {title && <h2 className="text-base font-semibold leading-6 text-text-dark">{title}</h2>}
            {description && <p className="mt-0.5 text-sm leading-6 text-ink-500 text-pretty">{description}</p>}
          </div>
          {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
        </div>
      )}
      <div className={padded ? 'p-5' : ''}>{children}</div>
    </section>
  );
}

export function StatCard({
  label,
  value,
  icon: Icon,
  hint,
  tone = 'default',
}: {
  label: ReactNode;
  value: ReactNode;
  icon: LucideIcon;
  hint?: ReactNode;
  tone?: 'default' | 'good' | 'warn' | 'bad';
}) {
  const chip = {
    default: 'bg-primary/10 text-primary-dark',
    good: 'bg-emerald-50 text-emerald-700',
    warn: 'bg-amber-50 text-amber-700',
    bad: 'bg-red-50 text-red-700',
  }[tone];
  return (
    <div className="rounded-xl border border-ink-100 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <p className="truncate text-sm font-medium text-ink-500">{label}</p>
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${chip}`}>
          <Icon className="h-[18px] w-[18px]" aria-hidden />
        </span>
      </div>
      <p className="mt-3 text-2xl font-bold tabular-nums leading-none text-text-dark">{value}</p>
      {hint && <p className="mt-2 text-xs leading-5 text-ink-500">{hint}</p>}
    </div>
  );
}

export function Badge({ tone = 'neutral', children }: { tone?: 'neutral' | 'good' | 'warn' | 'bad' | 'info'; children: ReactNode }) {
  const cls = {
    neutral: 'bg-ink-50 text-ink-700 ring-ink-200',
    good: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    warn: 'bg-amber-50 text-amber-800 ring-amber-200',
    bad: 'bg-red-50 text-red-700 ring-red-200',
    info: 'bg-sky-50 text-sky-700 ring-sky-200',
  }[tone];
  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${cls}`}>
      {children}
    </span>
  );
}

export const btn = {
  primary:
    'inline-flex min-h-10 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-primary px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-primary-dark disabled:cursor-not-allowed disabled:opacity-50',
  secondary:
    'inline-flex min-h-10 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-ink-200 bg-white px-4 text-sm font-semibold text-text-dark transition hover:bg-ink-50 disabled:cursor-not-allowed disabled:opacity-50',
  danger:
    'inline-flex min-h-10 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-red-200 bg-white px-4 text-sm font-semibold text-red-700 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50',
  icon:
    'inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-ink-200 bg-white text-ink-600 transition hover:bg-ink-50 hover:text-text-dark disabled:opacity-50',
};

export const field = {
  label: 'mb-1.5 block text-sm font-medium text-text-dark',
  input:
    'block min-h-10 w-full rounded-lg border border-ink-200 bg-white px-3 text-sm text-text-dark outline-none transition placeholder:text-ink-400 focus:border-primary focus:ring-2 focus:ring-primary/15',
  hint: 'mt-1.5 text-xs leading-5 text-ink-500',
};

export function RefreshButton({ onClick, spinning }: { onClick: () => void; spinning?: boolean }) {
  return (
    <button type="button" onClick={onClick} className={btn.secondary} disabled={spinning}>
      <RefreshCw className={`h-4 w-4 ${spinning ? 'animate-spin' : ''}`} aria-hidden />
      রিফ্রেশ
    </button>
  );
}

export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`animate-pulse rounded-md bg-ink-100/70 ${className}`} aria-hidden />;
}

export function PageSkeleton({ cards = 4, rows = 6 }: { cards?: number; rows?: number }) {
  return (
    <div className="mx-auto w-full max-w-7xl space-y-6" aria-busy="true" aria-label="লোড হচ্ছে">
      <div className="space-y-2">
        <Skeleton className="h-7 w-56" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      {cards > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: cards }).map((_, i) => (
            <div key={i} className="rounded-xl border border-ink-100 bg-white p-5">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="mt-4 h-7 w-20" />
            </div>
          ))}
        </div>
      )}
      <div className="rounded-xl border border-ink-100 bg-white p-5">
        {Array.from({ length: rows }).map((_, i) => (
          <Skeleton key={i} className="mb-3 h-10 w-full last:mb-0" />
        ))}
      </div>
    </div>
  );
}

export function Empty({ title, body, icon: Icon = Inbox, action }: { title: ReactNode; body?: ReactNode; icon?: LucideIcon; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-ink-50 text-ink-400">
        <Icon className="h-5 w-5" aria-hidden />
      </span>
      <p className="mt-3 text-sm font-semibold text-text-dark">{title}</p>
      {body && <p className="mt-1 max-w-sm text-sm leading-6 text-ink-500 text-pretty">{body}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

/** Query error with a retry action — same look on every page. */
export function QueryError({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return (
    <Alert
      tone="error"
      title="তথ্য লোড করা যায়নি"
      action={onRetry ? <button type="button" onClick={onRetry} className="text-sm font-semibold underline underline-offset-2">আবার চেষ্টা করুন</button> : undefined}
    >
      {error instanceof Error ? error.message : undefined}
    </Alert>
  );
}

/** Simple responsive table shell: scrolls horizontally on phones. */
export function Table({ head, children }: { head: ReactNode[]; children: ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead>
          <tr className="border-b border-ink-100 bg-ink-50/60">
            {head.map((h, i) => (
              <th key={i} scope="col" className="whitespace-nowrap px-5 py-3 text-xs font-semibold text-ink-500">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-ink-100">{children}</tbody>
      </table>
    </div>
  );
}

export const td = 'px-5 py-3.5 align-middle text-text-dark';

/** A number staff can tap to call. */
export function Phone({ number }: { number?: string | null }) {
  if (!number) return <span className="text-ink-400">—</span>;
  return <a href={`tel:${number}`} className="whitespace-nowrap font-medium tabular-nums text-primary-dark hover:underline">{number}</a>;
}

export const taka = (n: unknown) => {
  const v = Number(n);
  return Number.isFinite(v) ? `৳${v.toLocaleString('en-IN', { maximumFractionDigits: 2 })}` : '—';
};
