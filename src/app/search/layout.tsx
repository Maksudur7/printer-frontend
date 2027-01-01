import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'পুরনো কাজ খুঁজুন',
  description: 'টোকেন বা মোবাইল নম্বর দিয়ে আগের কাজ খুঁজে আবার প্রিন্ট নিন।',
  robots: { index: false, follow: false },
};

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
