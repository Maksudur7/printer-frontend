'use client';

import { Suspense } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import OfflineBanner from '@/components/OfflineBanner';
import SidebarDrawer from '@/components/SidebarDrawer';
import { ShopLockBanner, ShopLockedScreen, lockedFeatureForPath } from '@/components/ShopLockBanner';
import { usePricing } from '@/lib/pricing';

function AppShellInner({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const isAdmin = pathname?.startsWith('/admin');
  // Operator pro studio is a full-screen workspace: customer navbar/
  // footer/drawer around it are duplicate chrome.
  const isProStudio = pathname === '/photo-studio' && searchParams.get('mode') === 'pro';
  const { shopLocked, lockedFeatures } = usePricing();
  // Admin-locked shop/feature: order pages are replaced by a blocked
  // screen (home/track/search/history stay reachable).
  const routeFeature = lockedFeatureForPath(pathname);
  const orderBlocked = !isAdmin && !isProStudio && routeFeature !== undefined &&
    (shopLocked || (routeFeature !== null && lockedFeatures.includes(routeFeature)));

  if (isAdmin) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-background to-background-soft">
        <OfflineBanner />
        {children}
      </div>
    );
  }

  if (isProStudio) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-background to-secondary-soft">
        <OfflineBanner />
        <main id="main" className="min-w-0">{children}</main>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-br from-background to-secondary-soft">
      <OfflineBanner />
      <Navbar />
      <ShopLockBanner />
      <SidebarDrawer />
      <main id="main" className="flex-1 min-w-0">
        {orderBlocked ? <ShopLockedScreen feature={shopLocked ? null : routeFeature ?? null} /> : children}
      </main>
      <Footer />
    </div>
  );
}

export default function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={null}>
      <AppShellInner>{children}</AppShellInner>
    </Suspense>
  );
}
