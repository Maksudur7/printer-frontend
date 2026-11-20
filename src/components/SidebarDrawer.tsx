'use client';

import { useEffect, useMemo } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X,
  FileText,
  Camera,
  Palette,
  Search,
  Activity,
  Home,
  Printer,
  ChevronRight,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useDrawerStore } from '@/store/useDrawerStore';
import { useOrderStore } from '@/store/useOrderStore';

export default function SidebarDrawer() {
  const { isOpen, closeDrawer } = useDrawerStore();
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();

  // Find active kiosk device ID
  const storeKioskId = useOrderStore((s) => s.kioskDeviceId || s.kioskId);
  const paramKiosk = searchParams?.get('kiosk') || searchParams?.get('deviceId') || '';
  const currentKiosk = paramKiosk || storeKioskId || '';

  // Close drawer on escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        closeDrawer();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, closeDrawer]);

  // Lock body scroll when drawer is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isOpen]);

  const navItems = useMemo(
    () => [
      {
        id: 'document-print',
        href: '/upload',
        title: 'ডকুমেন্ট প্রিন্ট',
        titleEn: 'Document Print',
        subtitle: 'PDF, Word, যেকোনো ফাইল ও রঙিন/সাদা-কালো প্রিন্ট',
        icon: FileText,
        badge: 'Direct Upload',
        accent: 'primary',
      },
      {
        id: 'photo-print',
        href: '/photo-studio',
        title: 'ছবি / AI ফটো স্টুডিও',
        titleEn: 'Photo Studio',
        subtitle: 'পাসপোর্ট, স্ট্যাম্প, এনআইডি ও ভিসা সাইজ ছবি প্রিন্ট',
        icon: Camera,
        badge: 'AI Powered',
        accent: 'orange',
      },
      {
        id: 'design-studio',
        href: '/design',
        title: 'ডিজাইন স্টুডিও',
        titleEn: 'Design Studio',
        subtitle: 'ভিজিটিং কার্ড, ব্যানার, আইডি কার্ড ও টেমপ্লেট',
        icon: Palette,
        badge: 'Templates',
        accent: 'primary',
      },
      {
        id: 'cv-documents',
        href: '/documents/cv',
        title: 'সিভি ও লিগ্যাল ডকুমেন্টস',
        titleEn: 'CV & Legal Docs',
        subtitle: 'চাকরির বায়োডাটা, চুক্তিপত্র ও স্ট্যাম্প ফরম্যাট',
        icon: FileText,
        badge: 'Legal',
        accent: 'primary',
      },
      {
        id: 'search-jobs',
        href: '/search',
        title: 'পুরনো কাজ ও রি-প্রিন্ট',
        titleEn: 'Search & Reprint',
        subtitle: 'টোকেন বা মোবাইল নম্বর দিয়ে আগের প্রিন্ট খুঁজুন',
        icon: Search,
        badge: 'Instant',
        accent: 'orange',
      },
      {
        id: 'track-order',
        href: '/track',
        title: 'অর্ডার ট্র্যাকিং',
        titleEn: 'Live Tracking',
        subtitle: 'আপনার প্রিন্ট ও কিউয়ের বর্তমান লাইভ স্ট্যাটাস',
        icon: Activity,
        badge: 'Live',
        accent: 'primary',
      },
      {
        id: 'kiosk-home',
        href: '/',
        title: 'কিয়স্ক হোম পেজ',
        titleEn: 'Kiosk Home',
        subtitle: 'মূল স্ক্রিন ও সার্ভিসের প্রধান তালিকা',
        icon: Home,
        badge: 'Main',
        accent: 'primary',
      },
    ],
    []
  );

  const handleNavigate = (path: string) => {
    closeDrawer();
    const destination = currentKiosk ? `${path}?kiosk=${encodeURIComponent(currentKiosk)}` : path;
    router.push(destination);
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            onClick={closeDrawer}
            className="fixed inset-0 z-50 bg-[#1A2E0D]/60 backdrop-blur-sm"
            aria-hidden="true"
          />

          {/* Drawer Panel */}
          <motion.aside
            initial={{ x: '-100%' }}
            animate={{ x: 0 }}
            exit={{ x: '-100%' }}
            transition={{ type: 'spring', damping: 26, stiffness: 240 }}
            className="fixed top-0 left-0 bottom-0 z-50 w-80 sm:w-96 max-w-[85vw] flex flex-col shadow-2xl border-r border-white/60 bg-gradient-to-b from-[#FFFDF0] via-[#FDF8D8] to-[#F5FCDA] text-[#1A2E0D]"
            aria-label="Navigation Drawer"
          >
            {/* Drawer Header */}
            <div className="p-5 sm:p-6 border-b border-[#468432]/15 flex items-center justify-between bg-white/40">
              <div className="flex items-center gap-3">
                <div
                  className="w-11 h-11 rounded-2xl flex items-center justify-center shadow-md text-white"
                  style={{ backgroundColor: 'var(--color-primary)' }}
                >
                  <Printer size={22} className="text-[#9AD872]" />
                </div>
                <div>
                  <h2 className="text-xl font-black uppercase tracking-tight leading-none text-[#468432]">
                    PrintKiosk
                  </h2>
                  <span className="text-[10px] font-black uppercase tracking-widest text-[#1A2E0D]/60">
                    সার্ভিস ড্রয়ার মেনু
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={closeDrawer}
                aria-label="Close drawer"
                className="w-9 h-9 rounded-xl flex items-center justify-center bg-white/70 hover:bg-white text-[#1A2E0D] border border-white/80 transition-all shadow-sm hover:scale-105 active:scale-95"
              >
                <X size={18} />
              </button>
            </div>

            {/* Kiosk Status Banner */}
            <div className="px-5 sm:px-6 py-3 bg-[#468432]/10 border-b border-[#468432]/10 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="relative flex h-2.5 w-2.5">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#468432] opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#468432]"></span>
                </div>
                <span className="text-[11px] font-bold text-[#1A2E0D]/70 uppercase tracking-wider">
                  সংযুক্ত কিয়স্ক
                </span>
              </div>
              <span className="text-xs font-mono font-black text-[#468432] bg-white/70 px-2.5 py-0.5 rounded-lg border border-[#468432]/20">
                {currentKiosk || 'KIOSK-ONLINE'}
              </span>
            </div>

            {/* Navigation Routes List */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-2.5">
              <p className="text-[10px] font-black uppercase tracking-widest text-[#1A2E0D]/50 px-2 pt-1 pb-1">
                প্রিন্টিং সার্ভিসসমূহ (Services)
              </p>

              {navItems.map((item) => {
                const isActive = pathname === item.href;

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavigate(item.href)}
                    className={`w-full text-left p-3.5 rounded-2xl border transition-all duration-200 flex items-start gap-3.5 group relative ${
                      isActive
                        ? 'bg-[#468432] text-white border-[#468432] shadow-lg shadow-[#468432]/20 scale-[1.01]'
                        : 'bg-white/60 hover:bg-white text-[#1A2E0D] border-white/80 hover:border-[#468432]/30 shadow-sm'
                    }`}
                  >
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-transform group-hover:scale-105 shadow-sm ${
                        isActive
                          ? 'bg-white/20 text-[#9AD872]'
                          : item.accent === 'orange'
                          ? 'bg-[#FFA02E]/15 text-[#FFA02E]'
                          : 'bg-[#468432]/10 text-[#468432]'
                      }`}
                    >
                      <item.icon size={20} />
                    </div>

                    <div className="flex-1 min-w-0 pr-1">
                      <div className="flex items-center justify-between gap-1 mb-0.5">
                        <span
                          className={`text-sm font-black tracking-tight truncate ${
                            isActive ? 'text-white' : 'text-[#1A2E0D]'
                          }`}
                        >
                          {item.title}
                        </span>
                        <span
                          className={`text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md shrink-0 ${
                            isActive
                              ? 'bg-white/20 text-white'
                              : item.accent === 'orange'
                              ? 'bg-[#FFA02E]/20 text-[#FFA02E]'
                              : 'bg-[#468432]/15 text-[#468432]'
                          }`}
                        >
                          {item.badge}
                        </span>
                      </div>
                      <p
                        className={`text-[11px] leading-tight line-clamp-1 font-medium ${
                          isActive ? 'text-white/80' : 'text-[#1A2E0D]/60'
                        }`}
                      >
                        {item.subtitle}
                      </p>
                    </div>

                    <ChevronRight
                      size={16}
                      className={`shrink-0 self-center transition-transform group-hover:translate-x-0.5 ${
                        isActive ? 'text-white' : 'text-[#1A2E0D]/30'
                      }`}
                    />
                  </button>
                );
              })}
            </div>

            {/* Drawer Footer */}
            <div className="p-4 sm:p-5 border-t border-[#468432]/15 bg-white/40 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-bold text-[#468432]">
                <ShieldCheck size={16} />
                <span>নিরাপদ ও তাৎক্ষণিক কিয়স্ক প্রিন্টিং</span>
              </div>
              <p className="text-[10px] font-medium text-[#1A2E0D]/50 leading-relaxed">
                সরাসরি ডকুমেন্ট ও ফটো প্রিন্টের জন্য যেকোনো সময় মেনু থেকে রুট পরিবর্তন করতে পারবেন।
              </p>
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
