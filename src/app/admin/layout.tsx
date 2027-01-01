'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, usePathname } from 'next/navigation';
import { Shirt,
  LayoutDashboard, Printer, Users, Settings, LogOut, Menu, X, Database,
  ShieldCheck, Banknote, History, Calculator, Activity, ScrollText,
  Palette, FileText, MessageSquareWarning, Undo2, UserSearch, Store, Wallet, type LucideIcon,
} from 'lucide-react';
import { useAuthStore } from '@/store/useAuthStore';
import { logoutFromServer } from '@/lib/authActions';

type NavItem = { superOnly?: boolean; icon: LucideIcon; label: string; href: string };

const NAV: { group: string; items: NavItem[] }[] = [
  {
    group: 'সারসংক্ষেপ',
    items: [
      { icon: LayoutDashboard, label: 'ড্যাশবোর্ড', href: '/admin/dashboard' },
      { icon: Activity, label: 'দোকান নজরদারি', href: '/admin/monitoring' },
    ],
  },
  {
    group: 'দোকান ও কাজ',
    items: [
      { icon: Printer, label: 'দোকান / মেশিন', href: '/admin/kiosks' },
      { icon: ShieldCheck, label: 'ছবি যাচাই', href: '/admin/review' },
      { icon: Banknote, label: 'নগদ বাকি', href: '/admin/cash' },
      { icon: MessageSquareWarning, label: 'গ্রাহকের সমস্যা', href: '/admin/issues' },
      { icon: Undo2, label: 'টাকা ফেরত', href: '/admin/refunds' },
      { icon: History, label: 'কাজের ইতিহাস', href: '/admin/jobs' },
      { icon: UserSearch, label: 'গ্রাহকের তথ্য', href: '/admin/customers' },
      { icon: Calculator, label: 'দিন ও মাসের হিসাব', href: '/admin/reports' },
      { icon: Wallet, label: 'কমিশন ও দেনা-পাওনা', href: '/admin/accounts' },
      { icon: Store, label: 'নতুন দোকানের আবেদন', href: '/admin/leads' },
    ],
  },
  {
    group: 'টেমপ্লেট',
    items: [
      { icon: Palette, label: 'ডিজাইন টেমপ্লেট', href: '/admin/templates/design' },
      { icon: FileText, label: 'ডকুমেন্ট টেমপ্লেট', href: '/admin/templates/documents' },
      { icon: Shirt, label: 'পোশাক (স্যুট)', href: '/admin/suits' },
    ],
  },
  {
    group: 'সিস্টেম',
    items: [
      { icon: Users, label: 'ব্যবহারকারী', href: '/admin/users', superOnly: true },
      { icon: ScrollText, label: 'অডিট লগ', href: '/admin/audit-log' },
      { icon: Database, label: 'ব্যাকআপ', href: '/admin/backup', superOnly: true },
      { icon: Settings, label: 'সেটিংস', href: '/admin/settings' },
    ],
  },
];

const AUTH_PAGES = ['/admin/login', '/admin/register', '/admin/pending', '/admin/reset-password'];

function Brand() {
  return (
    <Link href="/admin/dashboard" className="flex items-center gap-2.5">
      <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary">
        <Printer className="h-5 w-5 text-white" aria-hidden />
      </span>
      <span className="leading-tight">
        <span className="block text-base font-bold text-text-dark">SmartPrint</span>
        <span className="block text-xs text-ink-500">অ্যাডমিন প্যানেল</span>
      </span>
    </Link>
  );
}

function AdminNav({ pathname, onNavigate }: { pathname: string | null; onNavigate?: () => void }) {
  const isSuper = useAuthStore((s) => s.user?.role === 'SUPER_ADMIN');
  return (
    <div className="space-y-6">
      {NAV.map((section) => (
        <div key={section.group}>
          <p className="mb-1.5 px-3 text-xs font-medium text-ink-400">{section.group}</p>
          <ul className="space-y-0.5">
            {section.items.filter((item) => !item.superOnly || isSuper).map((item) => {
              const active = pathname === item.href || pathname?.startsWith(`${item.href}/`);
              const Icon = item.icon;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={active ? 'page' : undefined}
                    className={`flex min-h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium transition ${
                      active
                        ? 'bg-primary/10 text-primary-dark'
                        : 'text-ink-600 hover:bg-ink-50 hover:text-text-dark'
                    }`}
                  >
                    <Icon className={`h-[18px] w-[18px] shrink-0 ${active ? 'text-primary' : 'text-ink-400'}`} aria-hidden />
                    <span className="truncate">{item.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user } = useAuthStore();
  const router = useRouter();
  const pathname = usePathname();
  const [mounted, setMounted] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  // Auth state lives in localStorage: render nothing until mounted so
  // server HTML and the first client render match.
  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!mobileNavOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setMobileNavOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', onKey); };
  }, [mobileNavOpen]);

  const isAuthPage = AUTH_PAGES.some((p) => pathname?.startsWith(p));

  useEffect(() => {
    if (!mounted || isAuthPage) return;
    if (!user) router.replace(`/admin/login?redirect=${encodeURIComponent(pathname || '/admin/dashboard')}`);
    else if (user.role === 'ADMIN' && !user.isApproved) router.replace('/admin/pending');
  }, [user, router, pathname, isAuthPage, mounted]);

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    setMobileNavOpen(false);
    await logoutFromServer();
    router.replace('/admin/login');
  };

  if (!mounted) return null;
  if (isAuthPage) return <>{children}</>;
  if (!user) return null;
  // On the way to the waiting page: a page rendered here would call the
  // server, be refused and sign the applicant out.
  if (user.role === 'ADMIN' && !user.isApproved) return null;

  const initials = (user.name || 'A').trim().slice(0, 1).toUpperCase();

  const footer = (
    <div className="border-t border-ink-100 p-3">
      <div className="flex items-center gap-3 rounded-lg px-2 py-2">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ink-100 text-sm font-semibold text-ink-700">
          {initials}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-text-dark">{user.name}</p>
          <p className="truncate text-xs text-ink-500">{user.role === 'SUPER_ADMIN' ? 'সুপার অ্যাডমিন' : 'অ্যাডমিন'}</p>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          disabled={loggingOut}
          aria-label="লগ আউট"
          title="লগ আউট"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-ink-500 transition hover:bg-red-50 hover:text-red-700 disabled:opacity-50"
        >
          <LogOut className="h-[18px] w-[18px]" aria-hidden />
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-background">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-ink-100 bg-white lg:flex print:!hidden">
        <div className="flex h-16 items-center border-b border-ink-100 px-5"><Brand /></div>
        <nav aria-label="অ্যাডমিন মেনু" className="flex-1 overflow-y-auto px-3 py-5">
          <AdminNav pathname={pathname} />
        </nav>
        {footer}
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-ink-100 bg-white px-4 lg:hidden print:hidden">
          <Brand />
          <button
            type="button"
            className={`${'inline-flex h-10 w-10 items-center justify-center rounded-lg border border-ink-200 text-ink-600'}`}
            aria-label="মেনু খুলুন"
            aria-expanded={mobileNavOpen}
            onClick={() => setMobileNavOpen(true)}
          >
            <Menu className="h-5 w-5" aria-hidden />
          </button>
        </header>

        {mobileNavOpen && (
          <div className="fixed inset-0 z-50 lg:hidden print:hidden" role="dialog" aria-modal="true" aria-label="অ্যাডমিন মেনু">
            <button type="button" aria-label="মেনু বন্ধ করুন" onClick={() => setMobileNavOpen(false)}
              className="absolute inset-0 h-full w-full cursor-default bg-ink-950/40" />
            <div className="absolute inset-y-0 left-0 flex w-[84vw] max-w-xs flex-col bg-white shadow-lg">
              <div className="flex h-14 items-center justify-between border-b border-ink-100 px-4">
                <Brand />
                <button type="button" aria-label="মেনু বন্ধ করুন" onClick={() => setMobileNavOpen(false)}
                  className="flex h-10 w-10 items-center justify-center rounded-lg text-ink-500 hover:bg-ink-50">
                  <X className="h-5 w-5" aria-hidden />
                </button>
              </div>
              <nav aria-label="অ্যাডমিন মেনু" className="flex-1 overflow-y-auto px-3 py-5">
                <AdminNav pathname={pathname} onNavigate={() => setMobileNavOpen(false)} />
              </nav>
              {footer}
            </div>
          </div>
        )}

        <main className="min-w-0 flex-1 px-4 py-6 sm:px-8 sm:py-8">{children}</main>
      </div>
    </div>
  );
}
