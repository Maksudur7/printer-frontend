import type { Metadata } from 'next';
import type { ReactNode } from 'react';

// No canonical here: it would also apply to every single template's page.
export const metadata: Metadata = {
  title: 'CV, আবেদনপত্র ও চিঠির ফরম্যাট',
  description: 'বাংলা ও ইংরেজি CV, আবেদনপত্র, চিঠি ও দলিলের তৈরি ফরম্যাট। তথ্য বসিয়ে দোকান থেকে প্রিন্ট নিন।',
};

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
