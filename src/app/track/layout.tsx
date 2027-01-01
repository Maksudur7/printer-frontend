import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'অর্ডারের অবস্থা',
  description: 'আপনার প্রিন্ট কোন ধাপে আছে দেখুন।',
  robots: { index: false, follow: false },
};

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
