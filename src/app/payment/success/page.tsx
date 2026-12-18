'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { CheckCircle2, Clock, XCircle } from 'lucide-react';
import { apiClient } from '@/lib/apiClient';
import type { Order } from '@/lib/types';
import { trackEvent } from '@/lib/analytics';

type State = 'checking' | 'paid' | 'pending' | 'failed';

function SuccessContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const orderId = searchParams.get('orderId') ?? searchParams.get('order_id') ?? '';
  const [state, setState] = useState<State>('checking');

  useEffect(() => {
    if (!orderId) { router.replace('/'); return; }
    let alive = true;
    let tries = 0;
    const check = async () => {
      try {
        const res = await apiClient.get<Order>(`/v1/order/${encodeURIComponent(orderId)}`);
        if (!alive) return;
        if (res.data.paymentStatus === 'COMPLETED') {
          if (alive) trackEvent('payment_success');
          setState('paid'); return;
        }
        if (res.data.paymentStatus === 'FAILED') {
          if (alive) trackEvent('payment_fail', { reason: 'gateway' });
          setState('failed'); return;
        }
      } catch { /* keep polling briefly */ }
      tries += 1;
      if (alive && tries < 10) setTimeout(check, 3000);
      else if (alive) setState('pending');
    };
    check();
    return () => { alive = false; };
  }, [orderId, router]);

  const view = {
    checking: { Icon: Clock, color: 'text-accent-dark', title: 'পেমেন্ট যাচাই হচ্ছে…', body: 'একটু অপেক্ষা করুন। এই পেজ বন্ধ করবেন না, আবার টাকা দেবেন না।' },
    paid: { Icon: CheckCircle2, color: 'text-primary-dark', title: 'পেমেন্ট হয়ে গেছে!', body: 'আপনার অর্ডার প্রিন্টের লাইনে আছে। টোকেন/অবস্থা ট্র্যাক পেজে দেখুন।' },
    pending: { Icon: Clock, color: 'text-accent-dark', title: 'পেমেন্ট এখনো নিশ্চিত হয়নি', body: 'টাকা কেটে থাকলে আবার দেবেন না। কিছুক্ষণ পর অবস্থা দেখুন, বা দোকানের সহায়তা নিন।' },
    failed: { Icon: XCircle, color: 'text-red-600', title: 'পেমেন্ট হয়নি', body: 'আবার চেষ্টা করুন, বা দোকানে নগদে দিন।' },
  }[state];
  const { Icon } = view;

  return (
    <div className="mx-auto w-full max-w-md px-4 py-10 text-center">
      <div className="glass-card p-8">
        <Icon className={`mx-auto h-16 w-16 ${view.color} ${state === 'checking' ? 'animate-pulse' : ''}`} aria-hidden />
        <h1 className="page-title" aria-live="polite">{view.title}</h1>
        <p className="mt-2 font-medium">{view.body}</p>
        {state !== 'checking' && (
          <button type="button" onClick={() => router.push(state === 'failed' ? `/checkout?orderId=${encodeURIComponent(orderId)}` : `/track?orderId=${encodeURIComponent(orderId)}`)}
            className="btn-primary mt-6 min-h-14 w-full">
            {state === 'failed' ? 'আবার পেমেন্ট করুন' : 'অর্ডার দেখুন'}
          </button>
        )}
      </div>
    </div>
  );
}

export default function PaymentSuccessPage() {
  return (
    <Suspense fallback={<p className="p-6 font-bold">লোড হচ্ছে…</p>}>
      <SuccessContent />
    </Suspense>
  );
}
