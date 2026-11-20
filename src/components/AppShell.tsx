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
      <main className="min-h-screen bg-gradient-to-br from-[#FFEF91] to-[#FDF6B2]">
        <OfflineBanner />
        {children}
      </main>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-br from-[#FFEF91] to-[#d4f0a0]">
      <OfflineBanner />
      <Navbar />
      <Suspense fallback={null}>
        <SidebarDrawer />
      </Suspense>
      <main className="flex-1">{children}</main>
      <Footer />
    </div>
  );
}
