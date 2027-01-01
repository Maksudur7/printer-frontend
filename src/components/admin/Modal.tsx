'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { btn } from './kit';

/** Accessible modal: Esc / backdrop close, focus moves in, page scroll locked. */
export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'md',
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}) {
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    panel.current?.querySelector<HTMLElement>('input,select,textarea,button')?.focus();
    return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', onKey); };
  }, [open, onClose]);

  if (!open) return null;
  const width = { sm: 'max-w-sm', md: 'max-w-lg', lg: 'max-w-2xl', xl: 'max-w-4xl' }[size];
  return (
    <div className="fixed inset-0 z-[90] flex items-end justify-center p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true">
      <button type="button" aria-label="বন্ধ করুন" onClick={onClose} className="absolute inset-0 h-full w-full cursor-default bg-ink-950/40" />
      <div ref={panel} className={`relative flex max-h-[92vh] w-full ${width} flex-col rounded-t-2xl bg-white shadow-lg sm:rounded-2xl`}>
        <div className="flex items-start justify-between gap-4 border-b border-ink-100 px-6 py-4">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold leading-7 text-text-dark">{title}</h2>
            {description && <p className="mt-0.5 text-sm leading-6 text-ink-500 text-pretty">{description}</p>}
          </div>
          <button type="button" onClick={onClose} aria-label="বন্ধ করুন" className="-mr-2 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-ink-400 hover:bg-ink-50 hover:text-text-dark">
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-ink-100 bg-ink-50/50 px-6 py-3.5 sm:rounded-b-2xl">{footer}</div>}
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  body,
  confirmLabel = 'নিশ্চিত করুন',
  danger,
  busy,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: ReactNode;
  body?: ReactNode;
  confirmLabel?: string;
  danger?: boolean;
  busy?: boolean;
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      size="sm"
      footer={
        <>
          <button type="button" className={btn.secondary} onClick={onClose} disabled={busy}>বাতিল</button>
          <button
            type="button"
            className={danger ? `${btn.primary} !bg-red-600 hover:!bg-red-700` : btn.primary}
            onClick={onConfirm}
            disabled={busy}
          >
            {busy ? 'অপেক্ষা করুন…' : confirmLabel}
          </button>
        </>
      }
    >
      {body && <div className="text-sm leading-6 text-ink-600 text-pretty">{body}</div>}
    </Modal>
  );
}
