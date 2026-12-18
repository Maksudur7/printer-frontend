import type { Metadata, Viewport } from 'next';
import { Hind_Siliguri, Outfit } from 'next/font/google';
import './globals.css';
import { Providers } from '@/lib/providers';
import AppShell from '@/components/AppShell';
import { env } from '@/lib/env';

/* Bengali-first: Hind Siliguri covers bengali+latin. Outfit (latin-only)
   stays as a display fallback for latin brand text, never for Bengali. */
const hindSiliguri = Hind_Siliguri({
  subsets: ['bengali', 'latin'],
  weight: ['300', '400', '500', '600', '700'],
  display: 'swap',
  variable: '--font-hind',
});

const outfit = Outfit({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-outfit',
});

// Only set metadataBase when the public URL is configured; a guessed
// localhost base would poison OG/canonical URLs in production.
// env.APP_URL is '' when unset/invalid/localhost-in-production, and
// env.ts warns at build time in production when it is missing.
const appUrl = env.APP_URL;

export const metadata: Metadata = {
  ...(appUrl ? { metadataBase: new URL(appUrl) } : {}),
  title: {
    default: 'SmartPrint — দোকানে সহজ প্রিন্ট',
    template: '%s — SmartPrint',
  },
  description: 'QR স্ক্যান করুন, ছবি/ডকুমেন্ট দিন, পেমেন্ট করুন, দোকানেই প্রিন্ট নিন।',
  keywords: 'printing, kiosk, document, upload, bKash, Nagad, Bangladesh',
  applicationName: 'SmartPrint',
  openGraph: {
    type: 'website',
    locale: 'bn_BD',
    siteName: 'SmartPrint',
    title: 'SmartPrint — দোকানে সহজ প্রিন্ট',
    description: 'QR স্ক্যান করুন, ছবি/ডকুমেন্ট দিন, পেমেন্ট করুন, দোকানেই প্রিন্ট নিন।',
    ...(appUrl ? { url: appUrl } : {}),
  },
  twitter: {
    card: 'summary',
    title: 'SmartPrint — দোকানে সহজ প্রিন্ট',
    description: 'QR স্ক্যান করুন, ছবি/ডকুমেন্ট দিন, পেমেন্ট করুন, দোকানেই প্রিন্ট নিন।',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  // Never disable zoom: elderly/low-vision customers must be able to
  // enlarge prices and tokens.
  maximumScale: 5,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="bn" className={`${hindSiliguri.variable} ${outfit.variable}`} suppressHydrationWarning>
      <body className="antialiased">
        <Providers>
          <AppShell>{children}</AppShell>
        </Providers>
      </body>
    </html>
  );
}
