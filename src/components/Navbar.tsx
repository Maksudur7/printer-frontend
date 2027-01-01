'use client';

import { useSyncExternalStore } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { motion } from 'framer-motion';
import { Printer, Menu } from 'lucide-react';
import { useDrawerStore } from '@/store/useDrawerStore';
import { useOrderStore } from '@/store/useOrderStore';

export default function Navbar() {
  const toggleDrawer = useDrawerStore((s) => s.toggleDrawer);
  // Keep the shop binding: navbar links used to drop ?kiosk=, silently
  // unbinding the customer from the shop whose QR they scanned.
  const searchParams = useSearchParams();
  // Checkout and tracking addresses carry no ?kiosk=: use the shop saved
  // when the QR was scanned. After mount only, to match the server HTML.
  const savedKiosk = useOrderStore((s) => s.kioskDeviceId);
  const mounted = useSyncExternalStore(() => () => {}, () => true, () => false);
  const kiosk = searchParams.get('kiosk') || searchParams.get('deviceId') ||
    (mounted ? savedKiosk : '') || '';
  const withKiosk = (path: string) =>
    kiosk ? `${path}?kiosk=${encodeURIComponent(kiosk)}` : path;

  return (
    <nav aria-label="প্রধান" className="sticky top-0 z-40 w-full bg-primary">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 min-h-16 sm:min-h-20 flex items-center justify-between">
        <div className="flex items-center gap-3">
          {/* Drawer Menu Button */}
          <button
            type="button"
            onClick={toggleDrawer}
            aria-label="সার্ভিস ড্রয়ার খুলুন"
            className="flex min-h-12 items-center gap-2 px-3 rounded-lg bg-white/15 hover:bg-white/25 active:scale-95 text-white transition-all text-sm font-bold border border-white/20 shadow-inner cursor-pointer"
          >
            <Menu size={20} className="text-secondary" />
            <span className="hidden sm:inline font-bold">সার্ভিস মেনু</span>
          </button>

          <Link href={withKiosk('/')}>
            <motion.div
              className="flex items-center gap-3 cursor-pointer"
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.97 }}
            >
              <div className="w-10 h-10 rounded-lg bg-white/20 flex items-center justify-center shadow-inner">
                <Printer size={22} className="text-secondary" />
              </div>
              <span
                className="text-white text-2xl font-semibold tracking-tighter"
                style={{ fontFamily: 'var(--font-outfit)' }}
              >
                SmartPrint
              </span>
            </motion.div>
          </Link>
        </div>

        {/* No live kiosk status here: the navbar has no shop data, so it
            must not claim "Active". Real status is on the home/track pages. */}
        <div className="hidden md:flex items-center gap-2 text-base font-bold text-white">
          <Link href={withKiosk('/')} className="flex min-h-12 items-center rounded-lg px-3 hover:bg-white/15 transition-colors">হোম</Link>
          <Link href={withKiosk('/track')} className="flex min-h-12 items-center rounded-lg px-3 hover:bg-white/15 transition-colors">অর্ডার দেখুন</Link>
          <Link href={withKiosk('/search')} className="flex min-h-12 items-center rounded-lg px-3 hover:bg-white/15 transition-colors">পুরনো কাজ খুঁজুন</Link>
        </div>
      </div>
    </nav>
  );
}
