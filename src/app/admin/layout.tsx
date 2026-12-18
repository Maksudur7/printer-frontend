'use client';

import { useEffect, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import {
  LayoutDashboard, Printer, Users, Settings, LogOut,
  Menu, X, User as UserIcon, Database, ShieldAlert, Banknote, LayoutTemplate,
  History, Calculator, Activity, ScrollText
} from 'lucide-react';
import { useAuthStore } from '@/store/useAuthStore';
import { logoutFromServer } from '@/lib/authActions';

const MENU_ITEMS = [
  { icon: LayoutDashboard, label: 'সারসংক্ষেপ', href: '/admin/dashboard' },
  { icon: Printer, label: 'দোকান / মেশিন', href: '/admin/kiosks' },
  { icon: Activity, label: 'দোকান নজরদারি', href: '/admin/monitoring' },
  { icon: ShieldAlert, label: 'ছবি যাচাই', href: '/admin/review' },
  { icon: Banknote, label: 'নগদ পেমেন্ট', href: '/admin/cash' },
  { icon: History, label: 'কাজের ইতিহাস', href: '/admin/jobs' },
  { icon: Calculator, label: 'দিনের হিসাব', href: '/admin/reports' },
  { icon: LayoutTemplate, label: 'টেমপ্লেট', href: '/admin/templates' },
  { icon: Users, label: 'ব্যবহারকারী', href: '/admin/users' },
  { icon: ScrollText, label: 'অডিট লগ', href: '/admin/audit-log' },
  { icon: Database, label: 'ব্যাকআপ', href: '/admin/backup' },
  { icon: Settings, label: 'সেটিংস', href: '/admin/settings' },
];


function AdminNav({ pathname, onNavigate, onLogout, loggingOut }: {
  pathname: string | null;
  onNavigate: (href: string) => void;
  onLogout: () => void;
  loggingOut?: boolean;
}) {
  return (
    <>
      {MENU_ITEMS.map((item) => {
        const Icon = item.icon;
        const isActive = pathname === item.href || pathname?.startsWith(`${item.href}/`);
        return (
          <button
            key={item.href}
            type="button"
            aria-current={isActive ? 'page' : undefined}
            onClick={() => onNavigate(item.href)}
            className={`flex min-h-12 w-full items-center gap-4 rounded-2xl px-5 py-3 text-base font-bold transition ${
              isActive
                ? 'bg-primary text-white shadow-lg '
                : 'text-text-dark hover:bg-white/50'
            }`}
          >
            <Icon size={20} aria-hidden />
            {item.label}
          </button>
        );
      })}
      <button
        type="button"
        onClick={onLogout}
        disabled={loggingOut}
        className="flex min-h-12 w-full items-center gap-4 rounded-2xl px-5 py-3 text-base font-bold text-red-700 transition hover:bg-red-50 disabled:opacity-50"
      >
        <LogOut size={20} aria-hidden />
        {loggingOut ? 'লগ আউট হচ্ছে…' : 'লগ আউট'}
      </button>
    </>
  );
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user } = useAuthStore();
  const [loggingOut, setLoggingOut] = useState(false);
  const router = useRouter();
  const pathname = usePathname();
  const [mounted, setMounted] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    setMobileNavOpen(false);
  }, [pathname]);

  // Mobile drawer: lock page scroll + close on Escape while open.
  useEffect(() => {
    if (!mobileNavOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setMobileNavOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', onKey); };
  }, [mobileNavOpen]);

  const isAuthPage = pathname?.startsWith('/admin/login') || pathname?.startsWith('/admin/register') || pathname?.startsWith('/admin/pending') || pathname?.startsWith('/admin/reset-password');

  // Server logout revokes all sessions, then local token is cleared.
  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    setMobileNavOpen(false);
    await logoutFromServer();
    router.push('/admin/login');
  };

  useEffect(() => {
    if (!mounted) return;
    if (isAuthPage) return;

    if (!user) {
      router.push('/admin/login');
    } else if (user.role === 'ADMIN' && !user.isApproved && pathname !== '/admin/pending') {
      router.push('/admin/pending');
    }
  }, [user, router, pathname, isAuthPage, mounted]);

  if (!mounted) return null;

  if (isAuthPage) {
    return <>{children}</>;
  }

  if (!user) return null;

  return (
    <div className="min-h-screen flex bg-background-soft/30">
      {/* Sidebar */}
      <aside className="w-72 hidden lg:flex print:!hidden flex-col border-r border-ink-100 glass-card !rounded-none !bg-white sticky top-0 h-screen">
        <div className="p-8 border-b border-ink-100">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-primary rounded-2xl flex items-center justify-center shadow-lg ">
              <Printer className="text-white" size={24} />
            </div>
            <div>
              <h2 className="text-xl font-extrabold tracking-tight leading-none">Smart<span className="text-primary-dark">Print</span></h2>
              <p className="text-[11px] font-black opacity-70">অ্যাডমিন প্যানেল</p>
            </div>
          </div>
        </div>

        <nav aria-label="অ্যাডমিন মেনু" className="flex-1 space-y-2 p-6">
          <AdminNav pathname={pathname} onNavigate={(href) => router.push(href)}
            onLogout={handleLogout} loggingOut={loggingOut} />
        </nav>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col min-w-0">
        {/* Header */}
        {/* this is header function */}
        <header className="min-h-20 print:hidden px-4 sm:px-8 py-3 flex items-center justify-between gap-3 border-b border-ink-100 glass-card !rounded-none !bg-white/10 sticky top-0 z-40">
          <div className="flex items-center gap-4">
            <button
              type="button"
              className="lg:hidden p-3 glass-panel"
              aria-label={mobileNavOpen ? 'মেনু বন্ধ করুন' : 'মেনু খুলুন'}
              aria-expanded={mobileNavOpen}
              onClick={() => setMobileNavOpen((v) => !v)}
            >
              {mobileNavOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>

          <div className="flex items-center gap-6">

            <div className="flex items-center gap-4 pl-6 border-l border-ink-100">
              <div className="text-right hidden sm:block">
                <p className="text-xs font-extrabold tracking-tight leading-none mb-1">{user.name}</p>
                <p className="text-[11px] font-black uppercase text-primary-dark opacity-60">{user.role}</p>
              </div>
              <div className="w-12 h-12 bg-secondary/20 rounded-2xl flex items-center justify-center border border-ink-100">
                <UserIcon size={24} className="text-primary-dark" />
              </div>
            </div>
          </div>
        </header>

        {mobileNavOpen && (
          <div className="fixed inset-0 z-50 lg:hidden print:hidden" role="dialog" aria-modal="true" aria-label="অ্যাডমিন মেনু">
            <button type="button" aria-label="মেনু বন্ধ করুন" onClick={() => setMobileNavOpen(false)}
              className="absolute inset-0 h-full w-full cursor-default bg-black/40" />
            <div className="absolute inset-y-0 left-0 flex w-[85vw] max-w-xs flex-col bg-[#fffdf0] shadow-lg">
              <div className="flex items-center justify-between border-b border-primary/10 p-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-primary shadow-lg ">
                    <Printer className="text-white" size={24} />
                  </div>
                  <div>
                    <p className="text-lg font-extrabold leading-none tracking-tight">Smart<span className="text-primary-dark">Print</span></p>
                    <p className="text-[11px] font-black opacity-70">অ্যাডমিন প্যানেল</p>
                  </div>
                </div>
                <button type="button" aria-label="মেনু বন্ধ করুন" onClick={() => setMobileNavOpen(false)}
                  className="flex min-h-11 min-w-11 items-center justify-center rounded-xl bg-white/70">
                  <X size={20} />
                </button>
              </div>
              <nav aria-label="অ্যাডমিন মেনু" className="flex-1 space-y-1 overflow-y-auto p-3">
                <AdminNav pathname={pathname}
                  onNavigate={(href) => { setMobileNavOpen(false); router.push(href); }}
                  onLogout={handleLogout} loggingOut={loggingOut} />
              </nav>
            </div>
          </div>
        )}

        <div className="p-4 sm:p-8 min-w-0">
          {children}
        </div>
      </main>
    </div>
  );
}
