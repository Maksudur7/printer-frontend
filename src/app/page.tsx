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
  Leaf,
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
    emoji: '📸',
    title: 'AI ফটো স্টুডিও',
    subtitle: 'পাসপোর্ট / NID / চাকরির ছবি',
    badge: 'AI Powered',
    color: 'from-[#468432] via-[#376e25] to-[#254f17]',
    shadow: 'shadow-[#468432]/25',
    border: 'border-white/30',
    href: '/photo-studio',
  },
  {
    id: 'design',
    icon: Palette,
    emoji: '🎨',
    title: 'ডিজাইন স্টুডিও',
    subtitle: 'ভিজিটিং কার্ড / ব্যানার / আইডি',
    badge: 'Templates',
    color: 'from-[#FFA02E] via-[#f58f1a] to-[#d97706]',
    shadow: 'shadow-[#FFA02E]/25',
    border: 'border-white/30',
    href: '/design',
  },
  {
    id: 'document',
    icon: FileText,
    emoji: '📄',
    title: 'ডকুমেন্ট সার্ভিস',
    subtitle: 'CV / বায়োডাটা / লিগ্যাল ডিড',
    badge: 'Legal & CV',
    color: 'from-[#468432] via-[#569d3a] to-[#366824]',
    shadow: 'shadow-[#468432]/25',
    border: 'border-white/30',
    href: '/documents/cv',
  },
  {
    id: 'print',
    icon: Printer,
    emoji: '🖨️',
    title: 'ফাইল প্রিন্ট',
    subtitle: 'PDF / Word / যেকোনো ডকুমেন্ট',
    badge: 'Direct Upload',
    color: 'from-[#1A2E0D] via-[#243e13] to-[#345a1c]',
    shadow: 'shadow-[#1A2E0D]/25',
    border: 'border-white/30',
    href: '/upload',
  },
  {
    id: 'search',
    icon: Search,
    emoji: '🔍',
    title: 'পুরনো কাজ খোঁজুন',
    subtitle: 'Token বা মোবাইল নম্বর দিয়ে',
    badge: '1-Click Reprint',
    color: 'from-[#326121] via-[#468432] to-[#67a74d]',
    shadow: 'shadow-[#468432]/25',
    border: 'border-white/30',
    href: '/search',
  },
  {
    id: 'track',
    icon: Activity,
    emoji: '📊',
    title: 'অর্ডার ট্র্যাক করুন',
    subtitle: 'বর্তমান প্রিন্টের অবস্থা দেখুন',
    badge: 'Live Status',
    color: 'from-[#FFA02E] via-[#e28318] to-[#468432]',
    shadow: 'shadow-[#FFA02E]/25',
    border: 'border-white/30',
    href: '/track',
  },
];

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
        <div className="glass-card p-6 sm:p-10 text-center relative overflow-hidden group border-white/80 shadow-2xl shadow-green-900/10">
          <div className="absolute -top-24 -right-24 w-48 h-48 bg-[var(--color-secondary)]/20 rounded-full blur-3xl group-hover:bg-[var(--color-accent)]/20 transition-colors duration-700 pointer-events-none" />

          <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-[2.5rem] bg-gradient-to-br from-[var(--color-primary)] to-[var(--color-secondary)] flex items-center justify-center mx-auto mb-6 sm:mb-8 relative shadow-xl shadow-green-900/20">
            <QrCode size={52} className="text-white" />
            <motion.div
              animate={{ opacity: [0.2, 0.5, 0.2], scale: [1, 1.2, 1] }}
              transition={{ repeat: Infinity, duration: 3 }}
              className="absolute inset-[-10px] border-2 border-[var(--color-primary)]/30 rounded-[3rem]"
            />
          </div>

          <h1 className="text-3xl sm:text-5xl font-black mb-3 uppercase tracking-tighter leading-none">
            SmartPrint <br />
            <span className="text-[var(--color-accent)]">AI Kiosk Hub</span>
          </h1>

          <p className="text-[var(--color-text-dark)] opacity-70 text-base sm:text-lg leading-snug mb-8 font-bold max-w-sm mx-auto">
            কিয়স্কের কিউআর কোড স্ক্যান করুন অথবা নিচের যেকোনো সেবা সরাসরি বেছে নিন
          </p>

          {/* Service Grid without kiosk param */}
          <div className="grid grid-cols-2 gap-3 mb-6 text-left">
            {services.map((s) => {
              const Icon = s.icon;
              return (
                <Link
                  key={s.id}
                  href={s.href}
                  className={`
                    relative overflow-hidden rounded-2xl p-4
                    bg-gradient-to-br ${s.color}
                    text-white shadow-lg ${s.shadow} border ${s.border}
                    active:scale-95 hover:scale-[1.02] transition-all duration-200 flex flex-col justify-between min-h-[110px]
                  `}
                >
                  <div className="flex items-center justify-between">
                    <Icon className="h-7 w-7" aria-hidden />
                    <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-white/20 backdrop-blur-sm">
                      {s.badge}
                    </span>
                  </div>
                  <div>
                    <div className="font-extrabold text-sm sm:text-base leading-tight mt-2">
                      {s.title}
                    </div>
                    <div className="text-[11px] opacity-80 mt-0.5 line-clamp-1">
                      {s.subtitle}
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>

          <div className="grid grid-cols-2 gap-3 mb-4">
            <div className="glass-panel p-3.5 flex flex-col items-center gap-1.5">
              <ShieldCheck size={20} className="text-[var(--color-primary)]" />
              <span className="text-[10px] font-black uppercase tracking-widest text-[var(--color-text-dark)]/60">
                Secure 30-Day Storage
              </span>
            </div>
            <div className="glass-panel p-3.5 flex flex-col items-center gap-1.5">
              <Sparkles size={20} className="text-[var(--color-accent)]" />
              <span className="text-[10px] font-black uppercase tracking-widest text-[var(--color-text-dark)]/60">
                Token 1-Click Reprint
              </span>
            </div>
          </div>

          <div className="mt-4 flex items-center justify-center gap-2 text-[var(--color-primary)] font-black text-[10px] uppercase tracking-[0.3em] opacity-40">
            <Leaf size={14} /> Eco-Friendly Smart Printing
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
            className="btn-primary w-full py-4 !bg-red-600 !shadow-red-600/30"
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
        <div className="absolute top-0 left-0 w-full h-2 bg-gradient-to-r from-[var(--color-primary)] via-[var(--color-secondary)] to-[var(--color-primary)]" />

        <div className="flex items-center justify-between mb-4">
          <StatusBadge status={kiosk?.status ?? 'OFFLINE'} />
          <span className="text-[11px] font-mono font-bold bg-white/60 px-3 py-1 rounded-full text-gray-700 border border-gray-300">
            ID: {deviceId}
          </span>
        </div>

        <motion.div
          className="w-24 h-24 sm:w-28 sm:h-28 rounded-[2.5rem] bg-gradient-to-br from-[var(--color-primary)] to-[var(--color-secondary)] flex items-center justify-center mx-auto mb-6 shadow-2xl shadow-[var(--color-primary)]/30 relative"
          animate={{ y: [0, -6, 0] }}
          transition={{ repeat: Infinity, duration: 4, ease: 'easeInOut' }}
        >
          <Printer size={52} className="text-white drop-shadow-xl" />
          <div className="absolute -top-2 -right-2 w-8 h-8 bg-white rounded-xl flex items-center justify-center shadow-lg">
            <div className="w-3.5 h-3.5 bg-green-500 rounded-full animate-ping absolute" />
            <div className="w-3.5 h-3.5 bg-green-500 rounded-full relative" />
          </div>
        </motion.div>

        <h1 className="text-3xl sm:text-4xl font-black mb-2 uppercase tracking-tighter leading-none">
          প্রিন্টের জন্য <span className="text-[var(--color-primary)]">প্রস্তুত!</span>
        </h1>

        {kiosk && (
          <div className="mb-6 glass-panel py-3 px-5 inline-block">
            <p className="text-xl font-black text-[var(--color-text-dark)] mb-0.5 tracking-tight">
              {kiosk.name}
            </p>
            <div className="flex items-center justify-center gap-1.5 text-[var(--color-text-dark)] opacity-60 text-xs font-bold uppercase tracking-wider">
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
          <h2 className="text-xs font-black uppercase tracking-widest text-gray-700 mb-3 px-1">
            সেবা নির্বাচন করুন (Choose a Service):
          </h2>
          <div className="grid grid-cols-2 gap-3">
            {services.map((s) => (
              <Link
                key={s.id}
                href={`${s.href}?kiosk=${deviceId}`}
                className={`
                  relative overflow-hidden rounded-2xl p-4
                  bg-gradient-to-br ${s.color}
                  text-white shadow-lg ${s.shadow} border ${s.border}
                  active:scale-95 hover:scale-[1.02] transition-all duration-200 flex flex-col justify-between min-h-[110px]
                `}
              >
                <div className="flex items-center justify-between">
                  <span className="text-2xl">{s.emoji}</span>
                  <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-white/20 backdrop-blur-sm">
                    {s.badge}
                  </span>
                </div>
                <div>
                  <div className="font-extrabold text-sm sm:text-base leading-tight mt-2">
                    {s.title}
                  </div>
                  <div className="text-[11px] opacity-80 mt-0.5 line-clamp-1">
                    {s.subtitle}
                  </div>
                </div>
              </Link>
            ))}
          </div>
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

        <div className="flex items-center justify-center gap-6 opacity-40 text-xs font-bold">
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
