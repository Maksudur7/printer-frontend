'use client';

import { useEffect } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Printer, ChevronRight, ShieldCheck } from 'lucide-react';
import { useDrawerStore } from '@/store/useDrawerStore';
import { useOrderStore } from '@/store/useOrderStore';
import { DRAWER_SERVICES, SERVICE_FEATURE, serviceEnabled } from '@/lib/services';
import { usePricing } from '@/lib/pricing';
import { useSiteConfig, type ServiceKey } from '@/lib/siteConfig';
import { trackEvent } from '@/lib/analytics';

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

  // Same service list as the home grid: src/lib/services.ts.
  // Admin-disabled services are hidden here too (home always shows).
  const { isEnabled } = useSiteConfig();
  // ...and so are services this shop has locked.
  const { shopLocked, lockedFeatures } = usePricing(currentKiosk || null);
  const lockedHere = (id: string) => {
    const feature = SERVICE_FEATURE[id];
    return !!feature && (shopLocked || lockedFeatures.includes(feature));
  };
  const navItems = DRAWER_SERVICES.filter(
    (item) => item.id === 'home' || (serviceEnabled(item.id, isEnabled) && !lockedHere(item.id)),
  );

  const handleNavigate = (path: string, serviceId?: string) => {
    if (serviceId && serviceId !== 'home') {
      trackEvent('service_select', { service: serviceId });
    }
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
          className="fixed inset-0 z-[99] bg-text-dark/60 cursor-pointer"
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
          className="fixed top-0 left-0 bottom-0 z-[100] w-80 sm:w-96 max-w-[85vw] flex flex-col shadow-lg border-r border-ink-100 bg-white text-text-dark"
          role="dialog" aria-modal="true" aria-label="সার্ভিস মেনু"
        >
          {/* Drawer Header */}
          <div className="p-5 sm:p-6 border-b border-primary/15 flex items-center justify-between bg-white">
            <div className="flex items-center gap-3">
              <div
                className="w-11 h-11 rounded-2xl flex items-center justify-center shadow-md bg-primary text-white"
                
              >
                <Printer size={22} className="text-secondary" />
              </div>
              <div>
                <h2 className="text-xl font-semibold tracking-tight leading-none text-primary-dark">
                  SmartPrint
                </h2>
                <span className="text-xs font-semibold text-text-dark/75">
                  সার্ভিস মেনু
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={closeDrawer}
              aria-label="মেনু বন্ধ করুন"
              className="w-12 h-12 rounded-xl flex items-center justify-center bg-white hover:bg-white text-text-dark border border-ink-200 transition-all shadow-sm active:scale-95 cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>

          {/* Kiosk Status Banner */}
          <div className="px-5 sm:px-6 py-3 bg-primary/10 border-b border-primary/10 flex items-center justify-between">
            <div className="flex items-center gap-2">
              {/* No live-status claim: the drawer only knows whether a
                  shop QR was scanned, not whether the machine is up. */}
              <span
                aria-hidden
                className={`h-2.5 w-2.5 rounded-full ${currentKiosk ? 'bg-primary' : 'bg-ink-300'}`}
              />
              <span className="text-xs font-bold text-text-dark/70">
                দোকান
              </span>
            </div>
            <span className="text-xs font-mono font-semibold text-primary-dark bg-white px-2.5 py-0.5 rounded-lg border border-primary/20">
              {currentKiosk || 'QR স্ক্যান করা হয়নি'}
            </span>
          </div>

          {/* Navigation Routes List */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-2.5">
            <p className="text-xs font-semibold text-text-dark/75 px-2 pt-1 pb-1">
              সেবাসমূহ
            </p>

            {navItems.map((item) => {
              const isActive = pathname === item.href;

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavigate(item.href, item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`w-full text-left p-3.5 rounded-2xl border transition-all duration-200 flex items-start gap-3.5 group relative cursor-pointer ${
                    isActive
                      ? 'bg-primary text-white border-primary shadow-lg  scale-[1.01]'
                      : 'bg-white hover:bg-white text-text-dark border-ink-200 hover:border-primary/30 shadow-sm'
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
                        className={`text-sm font-semibold tracking-tight leading-snug ${
                          isActive ? 'text-white' : 'text-text-dark'
                        }`}
                      >
                        {item.title}
                      </span>
                      <span
                        className={`text-xs font-semibold  px-2 py-0.5 rounded-md shrink-0 ${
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
                      className={`text-xs leading-snug font-medium ${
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
          <div className="p-4 sm:p-5 border-t border-primary/15 bg-white space-y-2.5">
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
