import type { Metadata } from 'next';
import { Hind_Siliguri, Outfit } from 'next/font/google';
import './globals.css';
import { Providers } from '@/lib/providers';
import AppShell from '@/components/AppShell';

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

export const metadata: Metadata = {
  title: 'SmartPrint — দোকানে সহজ প্রিন্ট',
  description: 'QR স্ক্যান করুন, ছবি/ডকুমেন্ট দিন, পেমেন্ট করুন, দোকানেই প্রিন্ট নিন।',
  keywords: 'printing, kiosk, document, upload, bKash, Nagad, Bangladesh',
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
