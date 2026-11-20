import type { Metadata } from 'next';
import { Outfit } from 'next/font/google';
import './globals.css';
import { Providers } from '@/lib/providers';
import AppShell from '@/components/AppShell';

const outfit = Outfit({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-outfit',
});

export const metadata: Metadata = {
  title: '🖨️ PrintKiosk — Smart Self-Service Printing',
  description: 'Scan a QR code, upload your document, pay online, and print instantly. The fastest self-service kiosk printing in Bangladesh.',
  keywords: 'printing, kiosk, document, upload, bKash, Nagad, Bangladesh',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={outfit.variable} suppressHydrationWarning>
      <body className="antialiased">
        <Providers>
          <AppShell>{children}</AppShell>
        </Providers>
      </body>
    </html>
  );
}
