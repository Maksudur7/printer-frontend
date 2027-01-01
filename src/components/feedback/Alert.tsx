'use client';

import type { ReactNode } from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';

export type AlertTone = 'error' | 'warning' | 'success' | 'info';

const TONES: Record<AlertTone, { box: string; icon: string; Icon: typeof Info; role: 'alert' | 'status' }> = {
  error: { box: 'border-red-200 bg-red-50 text-red-900', icon: 'text-red-600', Icon: AlertCircle, role: 'alert' },
  warning: { box: 'border-amber-200 bg-amber-50 text-amber-950', icon: 'text-amber-600', Icon: AlertTriangle, role: 'alert' },
  success: { box: 'border-emerald-200 bg-emerald-50 text-emerald-950', icon: 'text-emerald-600', Icon: CheckCircle2, role: 'status' },
  info: { box: 'border-sky-200 bg-sky-50 text-sky-950', icon: 'text-sky-600', Icon: Info, role: 'status' },
};

/**
 * One inline message style for the whole app. Icon is fixed-size and
 * never shrinks; text column is min-w-0 so long Bengali sentences wrap
 * cleanly beside it instead of breaking the layout.
 */
export function Alert({
  tone = 'error',
  title,
  children,
  action,
  onClose,
  className = '',
}: {
  tone?: AlertTone;
  title?: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
  onClose?: () => void;
  className?: string;
}) {
  const t = TONES[tone];
  return (
    <div role={t.role} className={`flex items-start gap-3 rounded-lg border px-4 py-3 ${t.box} ${className}`}>
      <t.Icon className={`mt-0.5 h-5 w-5 shrink-0 ${t.icon}`} aria-hidden />
      <div className="min-w-0 flex-1 text-pretty">
        {title && <p className="text-sm font-semibold leading-6">{title}</p>}
        {children && <div className={`text-sm leading-6 ${title ? 'opacity-90' : 'font-medium'}`}>{children}</div>}
        {action && <div className="mt-2 flex flex-wrap gap-2">{action}</div>}
      </div>
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="বন্ধ করুন"
          className="-m-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-md opacity-60 transition hover:bg-black/5 hover:opacity-100"
        >
          <X className="h-4 w-4" aria-hidden />
        </button>
      )}
    </div>
  );
}
