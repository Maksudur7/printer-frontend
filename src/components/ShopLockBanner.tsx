'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Lock } from 'lucide-react';
import { SHOP_FEATURE_LABELS, usePricing, type ShopFeature } from '@/lib/pricing';

/**
 * Admin-locked shop / feature: clear Bengali banner + blocked order UI.
 * Lock state rides on GET /v1/pricing?kiosk= (shop.locked /
 * shop.lockedFeatures); unknown state never blocks — backend still
 * enforces on order create.
 */

/** Order routes -> feature they belong to (null = any order). */
const ROUTE_FEATURE: [string, ShopFeature | null][] = [
  ['/photo-studio', 'photo'],
  ['/upload', 'upload'],
  ['/design', 'design'],
  ['/documents', 'document'],
  ['/templates', 'template'],
  ['/checkout', null],
];

export function lockedFeatureForPath(pathname: string | null): ShopFeature | null | undefined {
  if (!pathname) return undefined;
  for (const [prefix, feature] of ROUTE_FEATURE) {
    if (pathname === prefix || pathname.startsWith(`${prefix}/`)) return feature;
  }
  return undefined;
}

export function ShopLockBanner() {
  const { shop, shopLocked, retry } = usePricing();
  const offline = !!shop && !shop.online;
  // Look again while the notice is up, so it goes away by itself when the
  // shop's computer is back. Each answer renders again and sets the next.
  useEffect(() => {
    if (!offline) return;
    const timer = setTimeout(retry, 20_000);
    return () => clearTimeout(timer);
  }, [offline, retry]);
  // The home page already says so under the shop's name.
  const onHome = usePathname() === '/';
  if (!shopLocked && offline && !onHome) {
    return (
      <p role="status" className="bg-amber-100 px-4 py-3 text-center text-sm font-semibold text-amber-900 sm:text-base">
        দোকানের কম্পিউটার এখন সংযুক্ত নেই — প্রিন্ট হতে দেরি হতে পারে। দোকানে জিজ্ঞেস করুন।
      </p>
    );
  }
  if (!shopLocked) return null;
  return (
    <p
      role="alert"
      className="flex items-center justify-center gap-2 bg-red-700 px-4 py-3 text-center text-sm font-semibold text-white sm:text-base"
    >
      <Lock size={18} aria-hidden className="shrink-0" />
      {shop?.name ? `${shop.name} ` : 'এই দোকান '}এখন বন্ধ আছে — অর্ডার নেওয়া হচ্ছে না।
    </p>
  );
}

/** Full blocked screen replacing an order page when locked. */
export function ShopLockedScreen({ feature }: { feature: ShopFeature | null }) {
  const { shop } = usePricing();
  return (
    <div className="mx-auto w-full max-w-md px-4 py-12 text-center">
      <div className="glass-card p-8">
        <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-red-100 text-red-700">
          <Lock size={30} aria-hidden />
        </span>
        <h1 className="mt-4 text-2xl font-semibold">
          {feature ? `${SHOP_FEATURE_LABELS[feature]} সেবা বন্ধ আছে` : 'দোকান বন্ধ আছে'}
        </h1>
        <p className="mt-2 font-medium">
          {shop?.name ? `${shop.name}-এ ` : 'এই দোকানে '}
          {feature ? 'এই সেবায় এখন অর্ডার নেওয়া হচ্ছে না।' : 'এখন অর্ডার নেওয়া হচ্ছে না।'}
          {' '}দোকানে জিজ্ঞেস করুন, বা পরে আবার দেখুন।
        </p>
        <Link href="/track" className="btn-primary mt-6 flex min-h-14 w-full items-center justify-center">
          আগের অর্ডার দেখুন
        </Link>
      </div>
    </div>
  );
}
