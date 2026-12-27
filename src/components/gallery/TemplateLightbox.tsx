'use client';

import { useEffect, useLayoutEffect, useRef, type TouchEvent } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { PreviewSurface, useTemplatePreview } from '@/components/TemplateThumbnail';
import type { Template } from '@/lib/templates';
import type { GalleryView } from './TemplateCollection';

function Sheet({ t, admin }: { t: Template; admin: boolean }) {
  const preview = useTemplatePreview(t, admin, true);
  const { ratio } = preview;
  return (
    <div
      className="overflow-hidden rounded-sm bg-white shadow-lg"
      // Largest box of this ratio that fits the stage.
      style={{ aspectRatio: ratio, width: `min(100cqw, 100cqh * ${ratio})` }}
    >
      <PreviewSurface {...preview} />
    </div>
  );
}

/** Full-screen preview: Esc / ✕ close, ← → or swipe to move. */
export function TemplateLightbox({
  items,
  index,
  view,
  onIndex,
  onClose,
}: {
  items: Template[];
  index: number;
  view: GalleryView;
  onIndex: (i: number) => void;
  onClose: () => void;
}) {
  const t = items[index];
  const dialog = useRef<HTMLDivElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const touchX = useRef<number | null>(null);
  const hasPrev = index > 0;
  const hasNext = index < items.length - 1;

  // The key listener is added once (so it runs before any dialog opened
  // later) and reads the latest props from here.
  const latest = useRef({ index, hasPrev, hasNext, onIndex, onClose, suspended: view.suspended });
  useLayoutEffect(() => {
    latest.current = { index, hasPrev, hasNext, onIndex, onClose, suspended: view.suspended };
  });

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeButton.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      const s = latest.current;
      if (s.suspended) return;
      if (e.key === 'Escape') s.onClose();
      else if (e.key === 'ArrowLeft' && s.hasPrev) s.onIndex(s.index - 1);
      else if (e.key === 'ArrowRight' && s.hasNext) s.onIndex(s.index + 1);
      else if (e.key === 'Tab' && dialog.current) {
        const focusable = dialog.current.querySelectorAll<HTMLElement>('a[href],button:not(:disabled)');
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        const inside = dialog.current.contains(document.activeElement);
        if (e.shiftKey && (!inside || document.activeElement === first)) { e.preventDefault(); last?.focus(); }
        else if (!e.shiftKey && (!inside || document.activeElement === last)) { e.preventDefault(); first?.focus(); }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
      opener?.focus({ preventScroll: true });
    };
  }, []);

  const swipeEnd = (e: TouchEvent) => {
    if (touchX.current === null) return;
    const dx = e.changedTouches[0].clientX - touchX.current;
    touchX.current = null;
    if (dx > 60 && hasPrev) onIndex(index - 1);
    else if (dx < -60 && hasNext) onIndex(index + 1);
  };

  const nav =
    'absolute top-1/2 z-10 flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full bg-white text-text-dark shadow-lg transition hover:bg-ink-50 disabled:pointer-events-none disabled:opacity-0';
  const round = 'flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-white hover:bg-white/10';

  return createPortal(
    <div
      ref={dialog}
      role="dialog"
      aria-modal="true"
      aria-label={t.title}
      className="fixed inset-0 z-[80] flex h-[100dvh] flex-col bg-ink-950 print:hidden"
    >
      <div className="flex items-start gap-3 px-4 py-3 sm:px-6">
        <div className="min-w-0 flex-1">
          <h2 className="line-clamp-2 text-base font-semibold text-white sm:text-lg">{t.title}</h2>
          <p className="truncate text-xs text-white/70 sm:text-sm">
            {view.meta(t)} · {(index + 1).toLocaleString('bn-BD')} / {items.length.toLocaleString('bn-BD')}
          </p>
        </div>
        <button ref={closeButton} type="button" onClick={onClose} aria-label="বন্ধ করুন" className={round}>
          <X className="h-6 w-6" aria-hidden />
        </button>
      </div>

      <div
        className="relative min-h-0 flex-1 px-3 py-2 sm:px-20"
        onTouchStart={(e) => { touchX.current = e.touches[0].clientX; }}
        onTouchEnd={swipeEnd}
      >
        <div
          className="flex h-full w-full items-center justify-center [container-type:size]"
          onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
        >
          <Sheet key={t.id} t={t} admin={view.admin ?? false} />
        </div>
        <button type="button" className={`${nav} left-2 sm:left-4`} disabled={!hasPrev} onClick={() => onIndex(index - 1)} aria-label="আগেরটি">
          <ChevronLeft className="h-6 w-6" aria-hidden />
        </button>
        <button type="button" className={`${nav} right-2 sm:right-4`} disabled={!hasNext} onClick={() => onIndex(index + 1)} aria-label="পরেরটি">
          <ChevronRight className="h-6 w-6" aria-hidden />
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2 bg-white px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
        {view.actions(t)}
      </div>
    </div>,
    document.body,
  );
}
