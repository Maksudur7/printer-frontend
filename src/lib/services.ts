import type { ServiceKey } from './siteConfig';
import type { ShopFeature } from './pricing';
import {
  Activity,
  Camera,
  FileText,
  Home,
  Palette,
  Printer,
  Search,
  type LucideIcon,
} from 'lucide-react';

/**
 * Single source for the customer service list. The home grid and the
 * sidebar drawer previously each hard-coded these six services with
 * drifting titles, badges, subtitles and icons (e.g. design badge
 * "ডিজাইন" vs "রেডিমেড", upload icon Printer vs FileText).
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
  /** Home-grid icon-chip tint classes (soft tint, no gradient fill). */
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
    subtitle: 'পাসপোর্ট · NID',
    badge: 'AI দিয়ে তৈরি',
    color: 'bg-primary/10 text-primary-dark',
    shadow: 'shadow-primary/25',
    accent: 'orange',
    drawerOrder: 2,
  },
  {
    id: 'design',
    href: '/design',
    icon: Palette,
    title: 'ডিজাইন স্টুডিও',
    subtitle: 'কার্ড · ব্যানার · আইডি',
    badge: 'ডিজাইন',
    color: 'bg-accent/15 text-accent-dark',
    shadow: 'shadow-accent/25',
    textClass: 'text-text-dark',
    accent: 'primary',
    drawerOrder: 3,
  },
  {
    id: 'document',
    href: '/templates',
    icon: FileText,
    title: 'ডকুমেন্ট',
    subtitle: 'CV · আবেদন · চিঠি · দলিল',
    badge: 'ফর্ম পূরণেই তৈরি',
    color: 'bg-primary/10 text-primary-dark',
    shadow: 'shadow-primary/25',
    accent: 'primary',
    drawerOrder: 4,
  },
  {
    id: 'print',
    href: '/upload',
    icon: Printer,
    title: 'ফাইল প্রিন্ট',
    subtitle: 'PDF · Word · ছবি',
    badge: 'সরাসরি আপলোড',
    color: 'bg-ink-100 text-ink-800',
    shadow: 'shadow-text-dark/25',
    accent: 'primary',
    drawerOrder: 1,
  },
  {
    id: 'search',
    href: '/search',
    icon: Search,
    title: 'পুরনো কাজ খুঁজুন',
    subtitle: 'টোকেন / মোবাইল',
    badge: 'আবার প্রিন্ট',
    color: 'bg-primary/10 text-primary-dark',
    shadow: 'shadow-primary/25',
    accent: 'orange',
    drawerOrder: 6,
  },
  {
    id: 'track',
    href: '/track',
    icon: Activity,
    title: 'অর্ডার দেখুন',
    subtitle: 'প্রিন্টের অবস্থা',
    badge: 'অবস্থা দেখুন',
    color: 'bg-primary/10 text-primary-dark',
    shadow: 'shadow-accent/25',
    accent: 'primary',
    drawerOrder: 7,
  },
];

/** Which shop lock closes which menu entry. */
export const SERVICE_FEATURE: Record<string, ShopFeature> = {
  photo: 'photo', design: 'design', document: 'document',
  print: 'upload', templates: 'template',
};

/** Drawer list: same services in drawer order, plus home. */
export const DRAWER_SERVICES: ServiceItem[] = [
  ...[...SERVICES].sort((a, b) => a.drawerOrder - b.drawerOrder),
  {
    id: 'home',
    href: '/',
    icon: Home,
    title: 'হোম পেজ',
    subtitle: 'সব সেবা',
    badge: 'হোম',
    color: '',
    shadow: '',
    accent: 'primary',
    drawerOrder: 8,
  },
];

/** "document" now covers the merged template library: it shows while
 *  either admin switch (document / templates) is on. */
export const serviceEnabled = (id: string, isEnabled: (k: ServiceKey) => boolean) =>
  id === 'document' ? isEnabled('document') || isEnabled('templates') : isEnabled(id as ServiceKey);
