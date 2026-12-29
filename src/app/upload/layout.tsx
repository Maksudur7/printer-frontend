import type { ReactNode } from 'react';
import { pageMeta } from '@/lib/pageMeta';

export const metadata = pageMeta(
  '/upload',
  'ফাইল প্রিন্ট: PDF, Word ও ছবি',
  'ফোন থেকে PDF, Word বা ছবি দিন, পৃষ্ঠা আর কপি বেছে দাম দেখুন, দোকান থেকে প্রিন্ট নিন।',
);

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
