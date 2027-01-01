'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { useToastStore } from '@/lib/toast';

const STYLE = {
  error: { Icon: AlertCircle, bar: 'bg-red-500', icon: 'text-red-600' },
  warning: { Icon: AlertTriangle, bar: 'bg-amber-500', icon: 'text-amber-600' },
  success: { Icon: CheckCircle2, bar: 'bg-emerald-500', icon: 'text-emerald-600' },
  info: { Icon: Info, bar: 'bg-sky-500', icon: 'text-sky-600' },
} as const;

/** Top-centre on phones, bottom-right on desktop. Never covers the
 *  sticky checkout bar; each toast has a coloured edge + icon so the
 *  meaning is clear without reading. */
export function Toaster() {
  const { toasts, dismiss } = useToastStore();
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-3 z-[100] flex flex-col items-center gap-2 px-3 sm:inset-x-auto sm:bottom-5 sm:right-5 sm:top-auto sm:items-end"
    >
      <AnimatePresence initial={false}>
        {toasts.map((t) => {
          const s = STYLE[t.tone];
          return (
            <motion.div
              key={t.id}
              layout
              initial={{ opacity: 0, y: -8, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, scale: 0.98, transition: { duration: 0.15 } }}
              role={t.tone === 'error' ? 'alert' : 'status'}
              className="pointer-events-auto relative flex w-full max-w-sm items-start gap-3 overflow-hidden rounded-xl border border-ink-100 bg-white py-3 pl-4 pr-2 shadow-lg"
            >
              <span className={`absolute inset-y-0 left-0 w-1 ${s.bar}`} aria-hidden />
              <s.Icon className={`mt-0.5 h-5 w-5 shrink-0 ${s.icon}`} aria-hidden />
              <div className="min-w-0 flex-1 text-pretty">
                <p className="text-sm font-semibold leading-6 text-text-dark">{t.title}</p>
                {t.message && <p className="text-sm leading-6 text-ink-600">{t.message}</p>}
              </div>
              <button
                type="button"
                onClick={() => dismiss(t.id)}
                aria-label="বন্ধ করুন"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-ink-400 transition hover:bg-ink-50 hover:text-text-dark"
              >
                <X className="h-4 w-4" aria-hidden />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
