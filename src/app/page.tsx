'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Printer,
  MapPin,
  AlertTriangle,
  ArrowRight,
  QrCode,
  Wifi,
  ShieldCheck,
  Sparkles,
  Camera,
  Palette,
  FileText,
  Search,
  Activity,
} from 'lucide-react';
import { apiClient } from '@/lib/apiClient';
import type { Kiosk } from '@/lib/types';
import StatusBadge from '@/components/StatusBadge';
import LoadingSpinner from '@/components/LoadingSpinner';
import { useOrderStore } from '@/store/useOrderStore';

const services = [
  {
    id: 'photo',
    icon: Camera,
    title: 'AI ফটো স্টুডিও',
    subtitle: 'পাসপোর্ট / NID / চাকরির ছবি',
    badge: 'AI দিয়ে তৈরি',
    color: 'from-primary via-primary-dark to-primary-dark',
    shadow: 'shadow-primary/25',
    border: 'border-white/30',
    href: '/photo-studio',
  },
  {
    id: 'design',
    icon: Palette,
    title: 'ডিজাইন স্টুডিও',
    subtitle: 'ভিজিটিং কার্ড / ব্যানার / আইডি',
    badge: 'রেডিমেড ডিজাইন',
    color: 'from-accent via-accent to-accent',
    textClass: 'text-text-dark',
    shadow: 'shadow-accent/25',
    border: 'border-white/30',
    href: '/design',
  },
  {
    id: 'document',
    icon: FileText,
    title: 'ডকুমেন্ট সার্ভিস',
    subtitle: 'CV / বায়োডাটা / লিগ্যাল ডিড',
    badge: 'CV ও দলিল',
    color: 'from-primary via-primary to-primary-dark',
    shadow: 'shadow-primary/25',
    border: 'border-white/30',
    href: '/documents/cv',
  },
  {
    id: 'print',
    icon: Printer,
    title: 'ফাইল প্রিন্ট',
    subtitle: 'PDF / Word / যেকোনো ডকুমেন্ট',
    badge: 'সরাসরি আপলোড',
    color: 'from-text-dark via-primary-dark to-primary-dark',
    shadow: 'shadow-text-dark/25',
    border: 'border-white/30',
    href: '/upload',
  },
  {
    id: 'search',
    icon: Search,
    title: 'পুরনো কাজ খোঁজুন',
    subtitle: 'টোকেন বা মোবাইল নম্বর দিয়ে',
    badge: 'আবার প্রিন্ট',
    color: 'from-primary-dark via-primary to-primary',
    shadow: 'shadow-primary/25',
    border: 'border-white/30',
    href: '/search',
  },
  {
    id: 'track',
    icon: Activity,
    title: 'অর্ডার ট্র্যাক করুন',
    subtitle: 'বর্তমান প্রিন্টের অবস্থা দেখুন',
    badge: 'অবস্থা দেখুন',
    color: 'from-primary-dark via-primary to-primary',
    shadow: 'shadow-accent/25',
    border: 'border-white/30',
    href: '/track',
  },
];

function ServiceGrid({ deviceId }: { deviceId?: string | null }) {
  return (
    <div className="grid grid-cols-2 gap-3 text-left">
      {services.map((s) => {
        const Icon = s.icon;
        const textClass = 'textClass' in s ? s.textClass : 'text-white';
        return (
          <Link
            key={s.id}
            href={deviceId ? `${s.href}?kiosk=${deviceId}` : s.href}
            className={`relative flex min-h-[118px] flex-col justify-between overflow-hidden rounded-2xl border border-white/30 bg-gradient-to-br p-4 shadow-lg transition active:scale-[0.98] ${s.color} ${s.shadow} ${textClass}`}
          >
            <div className="flex items-start justify-between gap-2">
              <Icon className="h-7 w-7 shrink-0" aria-hidden />
              <span className="rounded-full bg-white/25 px-2 py-0.5 text-xs font-bold">{s.badge}</span>
            </div>
            <div>
              <div className="mt-2 text-sm font-extrabold leading-tight sm:text-base">{s.title}</div>
              <div className="mt-0.5 text-xs font-medium opacity-90">{s.subtitle}</div>
            </div>
          </Link>
        );
      })}
    </div>
  );
}

function LandingContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const deviceId = searchParams.get('kiosk') || searchParams.get('deviceId');

  const [kiosk, setKiosk] = useState<Kiosk | null>(null);
  const [loading, setLoading] = useState(!!deviceId);
  const [error, setError] = useState<string | null>(null);

  const { setKioskId, setKioskDeviceId } = useOrderStore();

  useEffect(() => {
    if (!deviceId) return;
    apiClient
      .get<Kiosk>(`/v1/kiosk/${deviceId}`)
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
        className="w-full max-w-xl mx-auto px-4 py-8 sm:py-12"
      >
        <div className="glass-card p-6 sm:p-10 text-center relative overflow-hidden group border-white/80 shadow-2xl shadow-primary/10">
          <div className="absolute -top-24 -right-24 w-48 h-48 bg-secondary/20 rounded-full blur-3xl group-hover:bg-accent/20 transition-colors duration-700 pointer-events-none" />

          <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-[2.5rem] bg-gradient-to-br from-primary to-primary-dark flex items-center justify-center mx-auto mb-6 sm:mb-8 relative shadow-xl shadow-primary/20">
            <QrCode size={52} className="text-white" />
            <motion.div
              animate={{ opacity: [0.2, 0.5, 0.2], scale: [1, 1.2, 1] }}
              transition={{ repeat: Infinity, duration: 3 }}
              className="absolute inset-[-10px] border-2 border-primary/30 rounded-[3rem]"
            />
          </div>

          <h1 className="text-3xl sm:text-5xl font-black mb-3 uppercase tracking-tighter leading-none">
            SmartPrint <br />
            <span className="text-accent-dark">দোকানে সহজ প্রিন্ট</span>
          </h1>

          <p className="text-text-dark opacity-70 text-base sm:text-lg leading-snug mb-8 font-bold max-w-sm mx-auto">
            কিয়স্কের কিউআর কোড স্ক্যান করুন অথবা নিচের যেকোনো সেবা সরাসরি বেছে নিন
          </p>

          {/* Service Grid without kiosk param */}
          <div className="mb-6"><ServiceGrid /></div>

          <div className="grid grid-cols-2 gap-3 mb-4">
            <div className="glass-panel p-3.5 flex flex-col items-center gap-1.5">
              <ShieldCheck size={20} className="text-primary-dark" />
              <span className="text-xs font-black uppercase text-text-dark/75">
                পেমেন্টের আগে দাম দেখুন
              </span>
            </div>
            <div className="glass-panel p-3.5 flex flex-col items-center gap-1.5">
              <Sparkles size={20} className="text-accent-dark" />
              <span className="text-xs font-black uppercase text-text-dark/75">
                টোকেন দিয়ে আবার প্রিন্ট
              </span>
            </div>
          </div>

          <div className="mt-4 flex items-center justify-center gap-2 text-primary-dark font-black text-xs uppercase opacity-70">
            QR স্ক্যান → অর্ডার → দোকানেই প্রিন্ট
          </div>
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
          <h2 className="text-2xl sm:text-3xl font-black mb-3 text-red-700 uppercase tracking-tighter">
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
      <div className="glass-card p-6 sm:p-10 text-center relative group overflow-hidden border-white/80 shadow-2xl">
        <div className="absolute top-0 left-0 w-full h-2 bg-gradient-to-r from-primary via-secondary to-primary" />

        <div className="flex items-center justify-between mb-4">
          <StatusBadge status={kiosk?.status ?? 'OFFLINE'} />
          <span className="text-xs font-mono font-bold bg-white/60 px-3 py-1 rounded-full text-ink-700 border border-ink-300">
            ID: {deviceId}
          </span>
        </div>

        <motion.div
          className="w-24 h-24 sm:w-28 sm:h-28 rounded-[2.5rem] bg-gradient-to-br from-primary to-primary-dark flex items-center justify-center mx-auto mb-6 shadow-2xl shadow-primary/30 relative"
          animate={{ y: [0, -6, 0] }}
          transition={{ repeat: Infinity, duration: 4, ease: 'easeInOut' }}
        >
          <Printer size={52} className="text-white drop-shadow-xl" />
          <div className="absolute -top-2 -right-2 w-8 h-8 bg-white rounded-xl flex items-center justify-center shadow-lg">
            <div className="w-3.5 h-3.5 bg-primary rounded-full animate-ping absolute" />
            <div className="w-3.5 h-3.5 bg-primary rounded-full relative" />
          </div>
        </motion.div>

        <h1 className="text-3xl sm:text-4xl font-black mb-2 uppercase tracking-tighter leading-none">
          প্রিন্টের জন্য <span className="text-primary-dark">প্রস্তুত!</span>
        </h1>

        {kiosk && (
          <div className="mb-6 glass-panel py-3 px-5 inline-block">
            <p className="text-xl font-black text-text-dark mb-0.5 tracking-tight">
              {kiosk.name}
            </p>
            <div className="flex items-center justify-center gap-1.5 text-text-dark opacity-60 text-xs font-bold uppercase">
              <MapPin size={13} /> <span>{kiosk.location}</span>
            </div>
          </div>
        )}

        {kiosk && kiosk.status !== 'ONLINE' && (
          <p role="alert" className="mb-4 rounded-2xl bg-amber-100 p-3 font-bold text-amber-900">
            এই দোকান এখন অফলাইন। অর্ডার জমা থাকতে পারে, প্রিন্ট দেরি হতে পারে — দোকানে জিজ্ঞেস করুন।
          </p>
        )}
        {/* 6-Button Service Menu */}
        <div className="text-left mb-6">
          <h2 className="text-xs font-black uppercase text-ink-700 mb-3 px-1">
            কোন সেবা লাগবে?
          </h2>
          <ServiceGrid deviceId={deviceId} />
        </div>

        {/* Quick Direct Upload Button */}
        <motion.button
          className="btn-primary w-full py-5 text-xl mb-4"
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          onClick={() => {
            router.push(`/upload?kiosk=${deviceId}`);
          }}
        >
          <span>সরাসরি ফাইল আপলোড ও প্রিন্ট</span>
          <ArrowRight size={24} />
        </motion.button>

        <div className="flex items-center justify-center gap-6 opacity-70 text-xs font-bold">
          <span className="flex items-center gap-1.5"><Wifi size={14} /> দোকান সংযুক্ত</span>
          <span className="flex items-center gap-1.5"><ShieldCheck size={14} /> নিরাপদ সংযোগ</span>
        </div>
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
