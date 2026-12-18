'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Printer,
  MapPin,
  AlertTriangle,
  QrCode,
} from 'lucide-react';
import { apiClient } from '@/lib/apiClient';
import type { Kiosk } from '@/lib/types';
import StatusBadge from '@/components/StatusBadge';
import LoadingSpinner from '@/components/LoadingSpinner';
import { useOrderStore } from '@/store/useOrderStore';
import { SERVICES } from '@/lib/services';
import { useSiteConfig, type ServiceKey } from '@/lib/siteConfig';
import TrustBadges from '@/components/TrustBadges';
import { usePricing, type ShopFeature } from '@/lib/pricing';

// Service list is shared with the drawer: src/lib/services.ts

const SERVICE_FEATURE: Record<string, ShopFeature> = {
  photo: 'photo', design: 'design', document: 'document',
  print: 'upload', templates: 'template',
};

function ServiceGrid({ deviceId }: { deviceId?: string | null }) {
  const { isEnabled } = useSiteConfig();
  const { shopLocked, lockedFeatures } = usePricing();
  // Admin service switches: a service turned off in settings must not
  // be offered here (defaults keep everything on except suit).
  const visible = SERVICES.filter((s) => isEnabled(s.id as ServiceKey));
  if (visible.length === 0) {
    return (
      <p role="status" className="rounded-2xl bg-amber-100 p-4 font-bold text-amber-900">
        এখন সব সার্ভিস বন্ধ আছে। একটু পরে আবার দেখুন, বা দোকানে জিজ্ঞেস করুন।
      </p>
    );
  }
  return (
    <div className="grid grid-cols-2 gap-3 text-left">
      {visible.map((s) => {
        const Icon = s.icon;
        const textClass = s.textClass ?? 'text-white';
        const feature = SERVICE_FEATURE[s.id];
        const locked = shopLocked || (feature ? lockedFeatures.includes(feature) : false);
        const cardClass = `flex min-h-28 flex-col justify-between rounded-2xl bg-gradient-to-br p-4 shadow-sm transition ${s.spanHome ? 'col-span-2' : ''} ${s.color} ${textClass}`;
        const inner = (
          <>
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/20">
              <Icon className="h-5 w-5" aria-hidden />
            </span>
            <div>
              <div className="mt-3 text-[15px] font-extrabold leading-tight">{s.title}</div>
              <div className="mt-0.5 truncate text-xs font-medium opacity-90">
                {locked ? 'এই দোকানে বন্ধ আছে' : s.subtitle}
              </div>
            </div>
          </>
        );
        return locked ? (
          <div key={s.id} aria-disabled="true" className={`${cardClass} opacity-50 grayscale`}>
            {inner}
          </div>
        ) : (
          <Link
            key={s.id}
            href={deviceId ? `${s.href}?kiosk=${encodeURIComponent(deviceId)}` : s.href}
            className={`${cardClass} hover:brightness-[1.03] active:scale-[0.98]`}
          >
            {inner}
          </Link>
        );
      })}
    </div>
  );
}

function HomeBanner() {
  const { config } = useSiteConfig();
  const banner = config.banner;
  if (!banner.enabled || !banner.title.trim()) return null;
  return (
    <section
      aria-label="বিশেষ অফার"
      className="mb-5 rounded-3xl bg-gradient-to-r from-primary via-primary-dark to-primary-dark p-5 text-left text-white shadow-sm"
    >
      <p className="text-xl font-black leading-tight">{banner.title}</p>
      {banner.subtitle && <p className="mt-1 font-medium">{banner.subtitle}</p>}
    </section>
  );
}

function LandingContent() {
  const searchParams = useSearchParams();
  const deviceId = searchParams.get('kiosk') || searchParams.get('deviceId');

  const [kiosk, setKiosk] = useState<Kiosk | null>(null);
  const [loading, setLoading] = useState(!!deviceId);
  const [error, setError] = useState<string | null>(null);

  const { setKioskId, setKioskDeviceId } = useOrderStore();

  useEffect(() => {
    if (!deviceId) return;
    apiClient
      .get<Kiosk>(`/v1/kiosk/${encodeURIComponent(deviceId)}`)
      .then((res) => {
        setKiosk(res.data);
        setKioskId(res.data.id);
        setKioskDeviceId(res.data.deviceId);
      })
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }, [deviceId, setKioskId, setKioskDeviceId]);

  /* ── No QR param (General Landing) ──────────────────────────────────────── */
  if (!deviceId) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="mx-auto w-full max-w-xl px-4 py-6 sm:py-10"
      >
        <div className="glass-card p-5 sm:p-8">

          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">দোকানে সহজ প্রিন্ট</h1>

          <p className="mb-5 mt-1 text-sm font-medium text-text-dark/70">QR স্ক্যান করুন, অথবা সেবা বেছে নিন</p>

          <HomeBanner />
          <TrustBadges showCash className="mb-5" />

          {/* Service Grid without kiosk param */}
          <ServiceGrid />

        </div>
      </motion.div>
    );
  }

  /* ── Loading ───────────────────────────────────────────── */
  if (loading) return <LoadingSpinner fullPage message="দোকানের সাথে যোগাযোগ হচ্ছে…" />;

  /* ── API Error ─────────────────────────────────────────── */
  if (error) {
    return (
      <motion.div
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        className="w-full max-w-md mx-auto px-6 py-12"
      >
        <div className="glass-card p-10 text-center border-red-200/60 shadow-red-500/10">
          <div className="w-20 h-20 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-6 shadow-inner">
            <AlertTriangle size={40} className="text-red-600" />
          </div>
          <h2 className="page-title">
            দোকানে যোগাযোগ হয়নি
          </h2>
          <p className="text-sm text-red-600/80 mb-8 leading-relaxed font-bold">
            দোকানের মেশিন বন্ধ থাকতে পারে, বা ইন্টারনেট নেই। দোকানে বলুন, অথবা আবার চেষ্টা করুন।
          </p>
          <button
            className="btn-primary w-full !bg-red-700"
            onClick={() => window.location.reload()}
          >
            আবার চেষ্টা করুন
          </button>
        </div>
      </motion.div>
    );
  }

  /* ── Kiosk ONLINE ──────────────────────────────────────── */
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      className="w-full max-w-xl mx-auto px-4 py-6 sm:py-10"
    >
      <div className="glass-card overflow-hidden p-5 sm:p-8">
        <div className="absolute top-0 left-0 w-full h-2 bg-gradient-to-r from-primary via-secondary to-primary" />

        <div className="flex items-center justify-between mb-4">
          <StatusBadge status={kiosk?.status ?? 'OFFLINE'} />
          <span className="text-xs font-mono font-bold bg-white/60 px-3 py-1 rounded-full text-ink-700 border border-ink-300">
            ID: {deviceId}
          </span>
        </div>


        <h1 className="mb-4 text-2xl font-extrabold tracking-tight sm:text-3xl">প্রিন্টের জন্য প্রস্তুত</h1>

        {kiosk && (
          <div className="mb-5 flex items-center justify-between rounded-2xl bg-white/60 px-4 py-3 text-left">
            <p className="text-base font-extrabold text-text-dark">
              {kiosk.name}
            </p>
            <div className="flex items-center gap-1 text-xs font-medium text-text-dark/60">
              <MapPin size={13} /> <span>{kiosk.location}</span>
            </div>
          </div>
        )}

        {kiosk && kiosk.status !== 'ONLINE' && (
          <p role="alert" className="mb-4 rounded-2xl bg-amber-100 p-3 font-bold text-amber-900">
            এই দোকান এখন অফলাইন। অর্ডার জমা থাকতে পারে, প্রিন্ট দেরি হতে পারে — দোকানে জিজ্ঞেস করুন।
          </p>
        )}
        <HomeBanner />
        <TrustBadges showCash className="mb-5" />

        {/* Service Menu (admin-disabled services are hidden) */}
        <ServiceGrid deviceId={deviceId} />

      </div>
    </motion.div>
  );
}

export default function LandingPage() {
  return (
    <Suspense fallback={<LoadingSpinner fullPage />}>
      <AnimatePresence mode="wait">
        <LandingContent />
      </AnimatePresence>
    </Suspense>
  );
}
