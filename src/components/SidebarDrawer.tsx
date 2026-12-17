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
} from 'lucide-react';
import { useDrawerStore } from '@/store/useDrawerStore';
import { useOrderStore } from '@/store/useOrderStore';

export default function SidebarDrawer() {
  const isOpen = useDrawerStore((s) => s.isOpen);
  const closeDrawer = useDrawerStore((s) => s.closeDrawer);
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
        subtitle: 'PDF, Word, যেকোনো ফাইল ও রঙিন/সাদা-কালো প্রিন্ট',
        icon: FileText,
        badge: 'সরাসরি আপলোড',
        accent: 'primary',
      },
      {
        id: 'photo-print',
        href: '/photo-studio',
        title: 'ছবি / AI ফটো স্টুডিও',
        subtitle: 'পাসপোর্ট, স্ট্যাম্প, এনআইডি ও ভিসা সাইজ ছবি প্রিন্ট',
        icon: Camera,
        badge: 'AI দিয়ে তৈরি',
        accent: 'orange',
      },
      {
        id: 'design-studio',
        href: '/design',
        title: 'ডিজাইন স্টুডিও',
        subtitle: 'ভিজিটিং কার্ড, ব্যানার, আইডি কার্ড ও টেমপ্লেট',
        icon: Palette,
        badge: 'রেডিমেড',
        accent: 'primary',
      },
      {
        id: 'cv-documents',
        href: '/documents/cv',
        title: 'সিভি ও লিগ্যাল ডকুমেন্টস',
        subtitle: 'চাকরির বায়োডাটা, চুক্তিপত্র ও স্ট্যাম্প ফরম্যাট',
        icon: FileText,
        badge: 'CV ও দলিল',
        accent: 'primary',
      },
      {
        id: 'search-jobs',
        href: '/search',
        title: 'পুরনো কাজ ও রি-প্রিন্ট',
        subtitle: 'টোকেন বা মোবাইল নম্বর দিয়ে আগের প্রিন্ট খুঁজুন',
        icon: Search,
        badge: 'টোকেন দিয়ে',
        accent: 'orange',
      },
      {
        id: 'track-order',
        href: '/track',
        title: 'অর্ডার ট্র্যাকিং',
        subtitle: 'আপনার প্রিন্ট ও কিউয়ের বর্তমান লাইভ স্ট্যাটাস',
        icon: Activity,
        badge: 'অবস্থা দেখুন',
        accent: 'primary',
      },
      {
        id: 'kiosk-home',
        href: '/',
        title: 'কিয়স্ক হোম পেজ',
        subtitle: 'মূল স্ক্রিন ও সার্ভিসের প্রধান তালিকা',
        icon: Home,
        badge: 'হোম',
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
        <motion.div
          key="drawer-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
          onClick={closeDrawer}
          className="fixed inset-0 z-[99] bg-text-dark/60 backdrop-blur-sm cursor-pointer"
          aria-hidden="true"
        />
      )}

      {isOpen && (
        <motion.aside
          key="drawer-panel"
          initial={{ x: '-100%' }}
          animate={{ x: 0 }}
          exit={{ x: '-100%' }}
          transition={{ type: 'spring', damping: 26, stiffness: 240 }}
          className="fixed top-0 left-0 bottom-0 z-[100] w-80 sm:w-96 max-w-[85vw] flex flex-col shadow-2xl border-r border-white/60 bg-gradient-to-b from-white via-background-soft to-secondary-soft text-text-dark"
          role="dialog" aria-modal="true" aria-label="সার্ভিস মেনু"
        >
          {/* Drawer Header */}
          <div className="p-5 sm:p-6 border-b border-primary/15 flex items-center justify-between bg-white/40">
            <div className="flex items-center gap-3">
              <div
                className="w-11 h-11 rounded-2xl flex items-center justify-center shadow-md bg-primary text-white"
                
              >
                <Printer size={22} className="text-secondary" />
              </div>
              <div>
                <h2 className="text-xl font-black uppercase tracking-tight leading-none text-primary-dark">
                  SmartPrint
                </h2>
                <span className="text-xs font-black uppercase text-text-dark/75">
                  সার্ভিস মেনু
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={closeDrawer}
              aria-label="মেনু বন্ধ করুন"
              className="w-12 h-12 rounded-xl flex items-center justify-center bg-white/70 hover:bg-white text-text-dark border border-white/80 transition-all shadow-sm hover:scale-105 active:scale-95 cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>

          {/* Kiosk Status Banner */}
          <div className="px-5 sm:px-6 py-3 bg-primary/10 border-b border-primary/10 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="relative flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-primary"></span>
              </div>
              <span className="text-xs font-bold text-text-dark/70 uppercase">
                দোকান
              </span>
            </div>
            <span className="text-xs font-mono font-black text-primary-dark bg-white/70 px-2.5 py-0.5 rounded-lg border border-primary/20">
              {currentKiosk || 'QR স্ক্যান করা হয়নি'}
            </span>
          </div>

          {/* Navigation Routes List */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-2.5">
            <p className="text-xs font-black uppercase text-text-dark/75 px-2 pt-1 pb-1">
              সেবাসমূহ
            </p>

            {navItems.map((item) => {
              const isActive = pathname === item.href;

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavigate(item.href)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`w-full text-left p-3.5 rounded-2xl border transition-all duration-200 flex items-start gap-3.5 group relative cursor-pointer ${
                    isActive
                      ? 'bg-primary text-white border-primary shadow-lg shadow-primary/20 scale-[1.01]'
                      : 'bg-white/60 hover:bg-white text-text-dark border-white/80 hover:border-primary/30 shadow-sm'
                  }`}
                >
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-transform group-hover:scale-105 shadow-sm ${
                      isActive
                        ? 'bg-white/20 text-secondary'
                        : item.accent === 'orange'
                        ? 'bg-accent/15 text-accent-dark'
                        : 'bg-primary/10 text-primary-dark'
                    }`}
                  >
                    <item.icon size={20} />
                  </div>

                  <div className="flex-1 min-w-0 pr-1">
                    <div className="flex items-center justify-between gap-1 mb-0.5">
                      <span
                        className={`text-sm font-black tracking-tight truncate ${
                          isActive ? 'text-white' : 'text-text-dark'
                        }`}
                      >
                        {item.title}
                      </span>
                      <span
                        className={`text-xs font-black uppercase px-2 py-0.5 rounded-md shrink-0 ${
                          isActive
                            ? 'bg-white/20 text-white'
                            : item.accent === 'orange'
                            ? 'bg-accent/20 text-accent-dark'
                            : 'bg-primary/15 text-primary-dark'
                        }`}
                      >
                        {item.badge}
                      </span>
                    </div>
                    <p
                      className={`text-xs leading-tight line-clamp-1 font-medium ${
                        isActive ? 'text-white/80' : 'text-text-dark/75'
                      }`}
                    >
                      {item.subtitle}
                    </p>
                  </div>

                  <ChevronRight
                    size={16}
                    className={`shrink-0 self-center transition-transform group-hover:translate-x-0.5 ${
                      isActive ? 'text-white' : 'text-text-dark/75'
                    }`}
                  />
                </button>
              );
            })}
          </div>

          {/* Drawer Footer */}
          <div className="p-4 sm:p-5 border-t border-primary/15 bg-white/40 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-bold text-primary-dark">
              <ShieldCheck size={16} />
              <span>পেমেন্টের আগে দাম দেখে নিন</span>
            </div>
            <p className="text-xs font-medium text-text-dark/75 leading-relaxed">
              যেকোনো সেবা বেছে নিন — দোকানের QR স্ক্যান করা থাকলে প্রিন্ট সেই দোকানেই হবে।
            </p>
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
