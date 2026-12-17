'use client';
import { Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { Clock } from 'lucide-react';
function Pending() {
  const p = useSearchParams(); const router = useRouter();
  const orderId = p.get('orderId') ?? p.get('order_id') ?? '';
  return (
    <div className="mx-auto w-full max-w-md px-4 py-10 text-center">
      <div className="glass-card p-8">
        <Clock className="mx-auto h-14 w-14 text-accent-dark" aria-hidden />
        <h1 className="mt-4 text-2xl font-black">পেমেন্ট যাচাই হচ্ছে</h1>
        <p className="mt-2 font-medium">টাকা কেটে থাকলে আবার দেবেন না। কিছুক্ষণ পর অর্ডারের অবস্থা দেখুন, বা দোকানের সহায়তা নিন।</p>
        <button type="button" disabled={!orderId} onClick={() => router.push(`/track?orderId=${encodeURIComponent(orderId)}`)} className="btn-primary mt-6 min-h-14 w-full">অর্ডারের অবস্থা দেখুন</button>
        {!orderId && <p className="mt-2 font-medium">অর্ডারের তথ্য পাওয়া যায়নি। টোকেন দিয়ে খুঁজুন, বা দোকানের সহায়তা নিন।</p>}
        <button type="button" onClick={() => router.replace('/search')} className="btn-ghost mt-3 w-full">টোকেন দিয়ে খুঁজুন</button>
      </div>
    </div>
  );
}
export default function Page() { return <Suspense fallback={<p className="p-6 font-bold">লোড হচ্ছে…</p>}><Pending /></Suspense>; }
