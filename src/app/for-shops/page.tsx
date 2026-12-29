import { pageMeta } from '@/lib/pageMeta';
import { BadgeCheck, Clock, FileX2, MonitorSmartphone, Usb, Wallet } from 'lucide-react';
import { SupportContact } from '@/components/LegalPage';
import ShopLeadForm from './ShopLeadForm';

export const metadata = pageMeta(
  '/for-shops',
  'দোকানদারদের জন্য',
  'আপনার কম্পিউটার, প্রিন্ট বা স্টুডিও দোকানে SmartPrint চালু করুন। গ্রাহক নিজের ফোন থেকে ফাইল দেবে, আপনি টাকা নিয়ে এক টিকে প্রিন্ট দেবেন।',
);

const BENEFITS = [
  { icon: FileX2, title: 'WhatsApp আর পেনড্রাইভ খুলতে হবে না', body: 'গ্রাহক দোকানের QR স্ক্যান করে নিজেই ফাইল, পৃষ্ঠা আর কপি ঠিক করে দেয়।' },
  { icon: Clock, title: 'ভিড়ের সময় বেশি কাজ', body: 'কয়েকজন একসাথে অর্ডার দিতে পারে। পাসপোর্ট ছবি, CV, আবেদন তারা নিজেরাই বানিয়ে আনে।' },
  { icon: Wallet, title: 'নগদ টাকা আপনার হাতেই', body: '“টাকা পেয়েছি” চাপলেই প্রিন্ট শুরু হয়। কারো অনুমতি লাগে না।' },
  { icon: Usb, title: 'আপনার কম্পিউটার আর প্রিন্টারেই চলে', body: 'নতুন মেশিন কিনতে হয় না। উইন্ডোজ ১০ বা ১১ আর ইন্টারনেট থাকলেই হবে।' },
];
const STEPS = [
  'নিচের ফর্মে দোকানের তথ্য দিন, আমরা ফোন করব।',
  'আপনার কম্পিউটারে সফটওয়্যার বসিয়ে প্রিন্টার ঠিক করে দেওয়া হবে।',
  'দোকানের QR কোড কাউন্টারে লাগান। সেদিন থেকেই অর্ডার নিতে পারবেন।',
];

export default function ForShopsPage() {
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 sm:py-10">
      <div className="grid gap-8 lg:grid-cols-[1.1fr_1fr] lg:items-start">
        <div>
          <p className="inline-flex items-center gap-2 rounded bg-primary/10 px-2 py-1 text-sm font-semibold text-primary-dark">
            <MonitorSmartphone className="h-4 w-4" aria-hidden /> কম্পিউটার, প্রিন্ট ও স্টুডিও দোকানের জন্য
          </p>
          <h1 className="mt-3 text-3xl font-bold leading-snug sm:text-4xl">গ্রাহক ফোন থেকে অর্ডার দেবে, আপনি শুধু প্রিন্ট দেবেন</h1>
          <ul className="mt-6 space-y-5">
            {BENEFITS.map(({ icon: Icon, title, body }) => (
              <li key={title} className="flex gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary-dark"><Icon className="h-5 w-5" aria-hidden /></span>
                <span>
                  <span className="block text-lg font-semibold leading-snug">{title}</span>
                  <span className="mt-0.5 block text-text-dark/75">{body}</span>
                </span>
              </li>
            ))}
          </ul>
          <h2 className="mt-8 text-xl font-semibold">খরচ কত?</h2>
          <p className="mt-1 text-text-dark/75">
            দাম আপনি ঠিক করেন। যে অর্ডারের টাকা পাবেন শুধু তার একটি অংশ কমিশন, অর্ডার না হলে কিছু দিতে হয় না।
            কমিশনের হার চালুর আগে আপনার সাথে কথা বলে ঠিক হবে।
          </p>
          <h2 className="mt-8 text-xl font-semibold">কীভাবে শুরু করবেন</h2>
          <ol className="mt-3 space-y-3">
            {STEPS.map((step) => (
              <li key={step} className="flex gap-3">
                <BadgeCheck className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden /> {step}
              </li>
            ))}
          </ol>
        </div>
        <div className="glass-card p-5 sm:p-6 lg:sticky lg:top-24">
          <h2 className="text-xl font-semibold">দোকান যোগ করতে চাই</h2>
          <p className="mb-4 mt-1 text-sm text-text-dark/75">এখনই কোনো টাকা লাগবে না।</p>
          <ShopLeadForm />
          <div className="mt-5 text-sm"><SupportContact forShops /></div>
        </div>
      </div>
    </div>
  );
}
