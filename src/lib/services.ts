import {
  Activity,
  Camera,
  FileText,
  Home,
  LayoutTemplate,
  Palette,
  Printer,
  Search,
  type LucideIcon,
} from 'lucide-react';

/**
 * Single source for the customer service list. The home grid and the
 * sidebar drawer previously each hard-coded these six services with
 * drifting titles, badges, subtitles and icons (e.g. design badge
 * "রেডিমেড ডিজাইন" vs "রেডিমেড", upload icon Printer vs FileText).
 * Presentation-only fields (home gradient, drawer accent/order) live
 * here too so a service can never appear in one menu but not the
 * other, or under two different names.
 */
export interface ServiceItem {
  id: string;
  href: string;
  icon: LucideIcon;
  title: string;
  subtitle: string;
  badge: string;
  /** Home-grid gradient classes. */
  color: string;
  shadow: string;
  textClass?: string;
  /** Drawer icon/badge accent. */
  accent: 'primary' | 'orange';
  /** Drawer order (home grid uses array order). */
  drawerOrder: number;
  /** Home grid: span both columns (keeps the 2-col grid even). */
  spanHome?: boolean;
}

export const SERVICES: ServiceItem[] = [
  {
    id: 'photo',
    href: '/photo-studio',
    icon: Camera,
    title: 'AI ফটো স্টুডিও',
    subtitle: 'পাসপোর্ট / NID / চাকরির ছবি',
    badge: 'AI দিয়ে তৈরি',
    color: 'from-primary via-primary-dark to-primary-dark',
    shadow: 'shadow-primary/25',
    accent: 'orange',
    drawerOrder: 2,
  },
  {
    id: 'design',
    href: '/design',
    icon: Palette,
    title: 'ডিজাইন স্টুডিও',
    subtitle: 'ভিজিটিং কার্ড / ব্যানার / আইডি',
    badge: 'রেডিমেড ডিজাইন',
    color: 'from-accent via-accent to-accent',
    shadow: 'shadow-accent/25',
    textClass: 'text-text-dark',
    accent: 'primary',
    drawerOrder: 3,
  },
  {
    id: 'document',
    href: '/documents/cv',
    icon: FileText,
    title: 'ডকুমেন্ট সার্ভিস',
    subtitle: 'CV / বায়োডাটা / লিগ্যাল ডিড',
    badge: 'CV ও দলিল',
    color: 'from-primary via-primary to-primary-dark',
    shadow: 'shadow-primary/25',
    accent: 'primary',
    drawerOrder: 4,
  },
  {
    id: 'print',
    href: '/upload',
    icon: Printer,
    title: 'ফাইল প্রিন্ট',
    subtitle: 'PDF / ছবি ডকুমেন্ট',
    badge: 'সরাসরি আপলোড',
    color: 'from-text-dark via-primary-dark to-primary-dark',
    shadow: 'shadow-text-dark/25',
    accent: 'primary',
    drawerOrder: 1,
  },
  {
    id: 'templates',
    href: '/templates',
    icon: LayoutTemplate,
    title: 'টেমপ্লেট লাইব্রেরি',
    subtitle: 'আবেদন / চিঠি / দলিলের রেডিমেড ফরম্যাট',
    badge: 'তথ্য বসালেই তৈরি',
    color: 'from-accent via-accent to-secondary',
    shadow: 'shadow-accent/25',
    textClass: 'text-text-dark',
    accent: 'primary',
    drawerOrder: 5,
    spanHome: true,
  },
  {
    id: 'search',
    href: '/search',
    icon: Search,
    title: 'পুরনো কাজ খোঁজুন',
    subtitle: 'টোকেন বা মোবাইল নম্বর দিয়ে',
    badge: 'আবার প্রিন্ট',
    color: 'from-primary-dark via-primary to-primary',
    shadow: 'shadow-primary/25',
    accent: 'orange',
    drawerOrder: 6,
  },
  {
    id: 'track',
    href: '/track',
    icon: Activity,
    title: 'অর্ডার ট্র্যাক করুন',
    subtitle: 'বর্তমান প্রিন্টের অবস্থা দেখুন',
    badge: 'অবস্থা দেখুন',
    color: 'from-primary-dark via-primary to-primary',
    shadow: 'shadow-accent/25',
    accent: 'primary',
    drawerOrder: 7,
  },
];

/** Drawer list: same services in drawer order, plus home. */
export const DRAWER_SERVICES: ServiceItem[] = [
  ...[...SERVICES].sort((a, b) => a.drawerOrder - b.drawerOrder),
  {
    id: 'home',
    href: '/',
    icon: Home,
    title: 'হোম পেজ',
    subtitle: 'মূল স্ক্রিন ও সেবার তালিকা',
    badge: 'হোম',
    color: '',
    shadow: '',
    accent: 'primary',
    drawerOrder: 8,
  },
];
