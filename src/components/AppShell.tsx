'use client';

import { Suspense } from 'react';
import { usePathname } from 'next/navigation';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import OfflineBanner from '@/components/OfflineBanner';
import SidebarDrawer from '@/components/SidebarDrawer';

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isAdmin = pathname?.startsWith('/admin');

  if (isAdmin) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-background to-background-soft">
        <OfflineBanner />
        {children}
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-br from-background to-secondary-soft">
      <OfflineBanner />
      <Navbar />
      <Suspense fallback={null}>
        <SidebarDrawer />
      </Suspense>
      <main id="main" className="flex-1 min-w-0">{children}</main>
      <Footer />
    </div>
  );
}
