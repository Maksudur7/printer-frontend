import { pageMeta } from '@/lib/pageMeta';
import Link from 'next/link';
import { SupportContact } from '@/components/LegalPage';
import { BackLink } from '@/components/ui';

export const metadata = pageMeta(
  '/contact',
  'যোগাযোগ ও আমাদের কথা',
  'SmartPrint কী, আর সাহায্য লাগলে কোথায় যোগাযোগ করবেন।',
);

const HELP = [
  { q: 'প্রিন্ট এখনো পাইনি', a: 'অর্ডারের অবস্থা দেখুন', href: '/track' },
  { q: 'টোকেন আছে, আগের কাজ আবার লাগবে', a: 'পুরনো কাজ খুঁজুন', href: '/search' },
  { q: 'প্রিন্ট খারাপ হয়েছে বা টাকা ফেরত চাই', a: 'নিয়ম দেখুন', href: '/refund' },
  { q: 'আমার দোকানে চালু করতে চাই', a: 'দোকানদারদের পেজ', href: '/for-shops' },
];

export default function ContactPage() {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6">
      <BackLink href="/" />
      <h1 className="mt-4 text-3xl font-semibold">যোগাযোগ</h1>
      <section className="glass-card mt-5 p-5 sm:p-7">
        <h2 className="text-lg font-semibold">সাহায্য লাগবে?</h2>
        <ul className="mt-3 divide-y divide-ink-100">
          {HELP.map((h) => (
            <li key={h.href}>
              <Link href={h.href} className="flex min-h-14 flex-wrap items-center justify-between gap-x-4 py-2">
                <span className="font-medium">{h.q}</span>
                <span className="font-bold text-primary-dark underline underline-offset-2">{h.a}</span>
              </Link>
            </li>
          ))}
        </ul>
        <div className="mt-4 border-t border-ink-100 pt-4"><SupportContact /></div>
      </section>
      <section className="glass-card mt-5 p-5 leading-relaxed sm:p-7">
        <h2 className="text-lg font-semibold">SmartPrint কী</h2>
        <p className="mt-2">পাড়ার কম্পিউটার দোকানে প্রিন্ট করাতে গিয়ে WhatsApp-এ ফাইল পাঠানো, পেনড্রাইভ খোঁজা আর লাইনে দাঁড়ানো কমাতে SmartPrint। দোকানের QR স্ক্যান করে নিজের ফোনেই সব ঠিক করুন, দোকান শুধু প্রিন্ট দেবে।</p>
        <p className="mt-2">আপনার ফাইল নির্দিষ্ট সময় পর মুছে যায়। কতদিন থাকে তা <Link href="/privacy" className="font-bold text-primary-dark underline underline-offset-2">গোপনীয়তা নীতিতে</Link> লেখা আছে।</p>
      </section>
    </div>
  );
}
