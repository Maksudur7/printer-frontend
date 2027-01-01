import type { ReactNode } from 'react';
import { pageMeta } from '@/lib/pageMeta';

export const metadata = pageMeta(
  '/photo-studio',
  'পাসপোর্ট ও NID সাইজ ছবি প্রিন্ট',
  'মোবাইলের ছবি থেকে পাসপোর্ট, NID, চাকরি বা ভিসা সাইজ ছবি। ব্যাকগ্রাউন্ড বদলে ঠিক মাপে প্রিন্ট নিন।',
);

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
