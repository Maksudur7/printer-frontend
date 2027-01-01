'use client';
import { Suspense, useEffect, useRef } from 'react';
import { trackEvent } from '@/lib/analytics';
import { useSearchParams, useRouter } from 'next/navigation';
import { XCircle } from 'lucide-react';
function Fail() {
  const p = useSearchParams(); const router = useRouter();
  const orderId = p.get('orderId') ?? p.get('order_id') ?? '';
  const tracked = useRef(false);
  useEffect(() => {
    if (!tracked.current) {
      tracked.current = true;
      trackEvent('payment_fail', { reason: 'gateway_return' });
    }
  }, []);
  return (
    <div className="mx-auto w-full max-w-md px-4 py-10 text-center">
      <div className="glass-card p-8">
        <XCircle className="mx-auto h-14 w-14 text-red-600" aria-hidden />
        <h1 className="mt-4 text-2xl font-semibold text-red-700">পেমেন্ট হয়নি</h1>
        <p className="mt-2 font-medium">টাকা কাটা হয়নি, বা নিশ্চিত হয়নি। আবার চেষ্টা করুন, বা দোকানে নগদে দিন। টাকা কেটে থাকলে দোকানের সহায়তা নিন, আবার দেবেন না।</p>
        <button type="button" onClick={() => router.push(orderId ? `/checkout?orderId=${encodeURIComponent(orderId)}` : '/')} className="btn-primary mt-6 min-h-14 w-full">আবার পেমেন্ট করুন</button>
        <button type="button" onClick={() => router.replace('/')} className="btn-ghost mt-3 w-full">হোম</button>
      </div>
    </div>
  );
}
export default function Page() { return <Suspense fallback={<p className="p-6 font-bold">লোড হচ্ছে…</p>}><Fail /></Suspense>; }
