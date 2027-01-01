import type { ReactNode } from 'react';
import { pageMeta } from '@/lib/pageMeta';

export const metadata = pageMeta(
  '/design',
  'ভিজিটিং কার্ড, আইডি কার্ড ও ব্যানার ডিজাইন',
  'তৈরি ডিজাইনে নিজের নাম আর লেখা বসিয়ে ভিজিটিং কার্ড, আইডি কার্ড ও ব্যানার প্রিন্ট করুন।',
);

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
