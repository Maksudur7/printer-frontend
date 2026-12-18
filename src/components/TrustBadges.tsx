'use client';

import { Banknote, Ruler, ShieldCheck } from 'lucide-react';
import { usePricing } from '@/lib/pricing';

/**
 * Trust signals customers asked for: exact official size, free reprint
 * if the size/print is wrong, cash at the shop. One shared component so
 * home and photo pages can never drift into different promises.
 */
export default function TrustBadges({
  sizeLabel,
  showCash = false,
  className = '',
}: {
  /** Exact size being ordered, e.g. "৩৫×৪৫ মিমি" (photo page). */
  sizeLabel?: string;
  showCash?: boolean;
  className?: string;
}) {
  // Never promise cash at a shop that turned cash off.
  const { paymentMethods } = usePricing();
  const cashActive = !paymentMethods || paymentMethods.includes('CASH');
  const badge =
    'inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-ink-100 bg-white px-3 py-1.5 text-sm font-bold text-primary-dark';
  return (
    <div className={`flex flex-wrap gap-2 ${className}`} aria-label="আমাদের প্রতিশ্রুতি">
      <span className={badge}>
        <ShieldCheck className="h-4 w-4" aria-hidden />
        ভুল হলে ফ্রি আবার প্রিন্ট
      </span>
      <span className={badge}>
        <Ruler className="h-4 w-4" aria-hidden />
        {sizeLabel ? `ঠিক মাপ: ${sizeLabel}` : 'সরকারি ঠিক মাপে ছবি'}
      </span>
      {showCash && cashActive && (
        <span className={badge}>
          <Banknote className="h-4 w-4" aria-hidden />
          দোকানে নগদে টাকা দিন
        </span>
      )}
    </div>
  );
}
