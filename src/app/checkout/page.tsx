'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { AlertTriangle, ArrowLeft, CheckCircle2, Loader2, Printer, Ticket } from 'lucide-react';
import { apiClient } from '@/lib/apiClient';
import { startPayment } from '@/lib/payment';
import { formatBdt, usePricing, type ShopPaymentMethod } from '@/lib/pricing';
import type { Order, PaymentMethod } from '@/lib/types';
import PaymentMethodSelect, { toCheckoutMethod } from '@/components/PaymentMethodSelect';
import { useOrderStore } from '@/store/useOrderStore';
import { useOrderAttempt } from '@/lib/idempotency';

function Skeleton() {
  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-8" aria-busy="true" aria-label="অর্ডার লোড হচ্ছে">
      <div className="animate-pulse space-y-4">
        <div className="h-9 w-1/2 rounded-xl bg-white" />
        <div className="h-44 rounded-2xl bg-white" />
        <div className="h-36 rounded-2xl bg-white" />
      </div>
    </div>
  );
}

function CheckoutContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const orderId = searchParams.get('orderId') ?? useOrderStore.getState().orderId ?? '';
  const token = searchParams.get('token') ?? '';
  const gatewayStatus = searchParams.get('status') ?? '';
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<PaymentMethod | null>('CASH');
  const [paying, setPaying] = useState(false);
  const [payError, setPayError] = useState('');
  const [cashPending, setCashPending] = useState(false);
  // One idempotency key per (order, method) payment attempt: retry
  // reuses it, switching method is a new attempt with a fresh key.
  const attempt = useOrderAttempt();
  // Only methods that can take money (cash first). Just cash while the
  // answer is loading; if it fails, show all so paying is never blocked
  // (the server still rejects a dead method with a plain message).
  const { pricing, error: pricingError, paymentMethods } = usePricing();
  const methods: ShopPaymentMethod[] | null = pricing
    ? pricing.availablePaymentMethods ?? paymentMethods
    : pricingError ? null : ['CASH'];

  // If the selected method is not offered, fall to the first that is.
  const allowedMethods = methods?.map(toCheckoutMethod) ?? null;
  const effectiveSelected: PaymentMethod | null = allowedMethods
    ? (selected && allowedMethods.includes(selected) ? selected : allowedMethods[0] ?? null)
    : selected;

  useEffect(() => {
    if (!orderId) { router.replace('/'); return; }
    apiClient.get<Order>(`/v1/order/${encodeURIComponent(orderId)}`)
      .then((res) => {
        // Server total is authoritative; a missing/invalid total must
        // never render as ৳undefined or be payable.
        if (!Number.isFinite(Number(res.data?.totalAmount))) {
          setError('অর্ডারের দাম সার্ভার থেকে যাচাই করা যাচ্ছে না। দোকানের সহায়তা নিন, টাকা দেবেন না।');
          return;
        }
        setOrder(res.data);
      })
      .catch((err: Error & { status?: number }) => setError(err.status === 401
        ? err.message
        : 'অর্ডারটি পাওয়া যাচ্ছে না। টোকেন দিয়ে খুঁজুন, বা দোকানের সহায়তা নিন।'))
      .finally(() => setLoading(false));
  }, [orderId, router]);

  const alreadyPaid = order?.paymentStatus === 'COMPLETED';

  // The shopkeeper ticks "money received" on the shop's PC: move this
  // screen on by itself, so nobody pays twice at an "unpaid" message.
  useEffect(() => {
    if (!cashPending) return;
    const timer = setInterval(() => {
      if (document.hidden) return;
      apiClient.get<Order>(`/v1/order/${encodeURIComponent(orderId)}`)
        .then((res) => {
          if (res.data?.paymentStatus === 'COMPLETED') router.replace(`/track?orderId=${encodeURIComponent(orderId)}`);
        })
        .catch(() => { /* offline: try again on the next turn */ });
    }, 5000);
    return () => clearInterval(timer);
  }, [cashPending, orderId, router]);

  const handlePay = async () => {
    if (!effectiveSelected || paying) return;
    if (!attempt.lock()) return; // double-tap guard (state lags a tick)
    setPaying(true); setPayError('');
    try {
      // Re-fetch the server total right before paying: if it changed
      // since the page loaded, show the new total and make the customer
      // confirm again instead of paying a stale amount.
      const fresh = (await apiClient.get<Order>(`/v1/order/${encodeURIComponent(orderId)}`)).data;
      if (!Number.isFinite(Number(fresh?.totalAmount))) {
        setPayError('দাম যাচাই করা যাচ্ছে না। টাকা দেবেন না — দোকানের সহায়তা নিন।');
        return;
      }
      if (Number(fresh.totalAmount) !== Number(order?.totalAmount)) {
        setOrder(fresh);
        setPayError(`দাম হালনাগাদ হয়েছে: এখন ${formatBdt(Number(fresh.totalAmount))}। ঠিক থাকলে আবার পেমেন্ট বোতাম চাপুন।`);
        return;
      }
      if (fresh.paymentStatus === 'COMPLETED') {
        setOrder(fresh);
        return;
      }
      const result = await startPayment(
        orderId,
        effectiveSelected,
        // Amount in the signature: a changed total is a new attempt.
        attempt.keyFor(`${orderId}:${effectiveSelected}:${Number(fresh.totalAmount)}`),
      );
      if (result.kind === 'redirect') { attempt.rotate(); window.location.href = result.url; return; }
      if (result.kind === 'cash_pending') { attempt.rotate(); setCashPending(true); return; }
      setPayError(result.message);
    } catch {
      setPayError('পেমেন্ট শুরু করা যায়নি। ইন্টারনেট দেখে আবার চেষ্টা করুন।');
    } finally { attempt.unlock(); setPaying(false); }
  };

  if (loading) return <Skeleton />;

  if (error) {
    return (
      <div className="mx-auto w-full max-w-md px-4 py-10 text-center">
        <div className="glass-card p-8">
          <AlertTriangle className="mx-auto h-14 w-14 text-red-600" aria-hidden />
          <h1 className="mt-4 text-2xl font-semibold text-red-700">অর্ডার পাওয়া যায়নি</h1>
          <p role="alert" className="mt-2 font-medium">{error}</p>
          <button type="button" onClick={() => router.replace('/search')} className="btn-primary mt-6 min-h-14 w-full">টোকেন দিয়ে খুঁজুন</button>
        </div>
      </div>
    );
  }

  if (cashPending) {
    return (
      <div className="mx-auto w-full max-w-md px-4 py-10 text-center">
        <div className="glass-card p-8">
          <Ticket className="mx-auto h-14 w-14 text-primary-dark" aria-hidden />
          <h1 className="mt-4 text-2xl font-semibold">দোকানে নগদ দিন</h1>
          <p className="mt-2 font-medium">টাকা এখনো নিশ্চিত হয়নি। দোকানে <strong>{order?.totalAmount !== undefined ? formatBdt(Number(order.totalAmount)) : '—'}</strong> দিয়ে বলুন নিশ্চিত করতে — তারপরই প্রিন্ট শুরু হবে।</p>
          {order?.orderNumber && <p className="mt-4 rounded-2xl bg-white p-3 text-2xl font-semibold">অর্ডার নম্বর: #{order.orderNumber}</p>}
          {token && <p className="mt-4 rounded-2xl bg-white p-3 text-xl font-semibold">টোকেন: {token}</p>}
          <button type="button" onClick={() => router.push(`/track?orderId=${encodeURIComponent(orderId)}`)} className="btn-primary mt-6 min-h-14 w-full">অর্ডার দেখুন</button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-6 pb-32">
      <button type="button" onClick={() => router.back()} className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-white px-3 font-bold text-primary-dark">
        <ArrowLeft className="h-4 w-4" aria-hidden /> ফিরে যান
      </button>
      <h1 className="page-title">পেমেন্ট <span className="text-accent-dark">করুন</span></h1>
      {(gatewayStatus === 'failed' || gatewayStatus === 'cancelled') && !alreadyPaid && (
        <p role="alert" className="mt-3 rounded-2xl bg-amber-100 p-3 font-bold text-amber-900">
          আগের পেমেন্ট সম্পন্ন হয়নি। টাকা কেটে থাকলে আবার দেবেন না — দোকানের সহায়তা নিন। না কাটলে আবার চেষ্টা করুন।
        </p>
      )}

      <section aria-label="অর্ডারের বিবরণ" className="glass-card mt-5 p-5">
        <div className="flex items-center gap-3">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary-dark">
            <Printer className="h-7 w-7" aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="truncate text-lg font-semibold">{order?.fileName || 'আপনার অর্ডার'}</p>
            <p className="font-medium">{order?.pageCount ? `${order.pageCount} পৃষ্ঠা × ` : ''}{order?.copyCount ?? 1} কপি{order?.paperSize ? ` · ${order.paperSize}` : ''}{order?.isColor ? ' · রঙিন' : ' · সাদা-কালো'}</p>
          </div>
        </div>
        {token && <p className="mt-4 rounded-2xl bg-white p-3 font-semibold">টোকেন: {token}</p>}
        <div className="mt-5 flex items-end justify-between border-t border-ink-100 pt-4">
          <span className="text-lg font-semibold">মোট</span>
          <span className="text-4xl font-semibold leading-none text-primary-dark sm:text-5xl" aria-label="মোট দাম">
            {order?.totalAmount !== undefined ? formatBdt(Number(order.totalAmount)) : '—'}
          </span>
        </div>
        <p className="mt-2 font-bold text-primary-dark">ভুল প্রিন্ট হলে ফ্রি আবার প্রিন্ট করে দেওয়া হবে।</p>
      </section>

      {alreadyPaid ? (
        <section className="glass-card mt-4 p-5 text-center">
          <CheckCircle2 className="mx-auto h-12 w-12 text-primary-dark" aria-hidden />
          <h2 className="mt-2 text-xl font-semibold">পেমেন্ট হয়ে গেছে</h2>
          <p className="font-medium">আবার টাকা দিতে হবে না। প্রিন্টের অবস্থা দেখুন।</p>
          <button type="button" onClick={() => router.push(`/track?orderId=${encodeURIComponent(orderId)}`)} className="btn-primary mt-4 min-h-14 w-full">অর্ডার দেখুন</button>
        </section>
      ) : (
        <section aria-label="পেমেন্ট মাধ্যম" className="glass-card mt-4 p-5">
          <h2 className="mb-4 text-lg font-semibold">কীভাবে টাকা দেবেন?</h2>
          <PaymentMethodSelect selected={effectiveSelected} onSelect={setSelected} disabled={paying} methods={methods} />
          {methods?.length === 0 && <p role="alert" className="rounded-2xl bg-amber-100 p-3 font-bold text-amber-900">এই দোকানে এখন পেমেন্ট নেওয়া যাচ্ছে না। দোকানের সহায়তা নিন।</p>}
          {effectiveSelected === 'CASH' && <p className="mt-4 rounded-2xl bg-amber-100 p-3 font-bold text-amber-900">নিচের বোতাম চাপলে অর্ডার জমা থাকবে। দোকানে টাকা দিয়ে নিশ্চিত করলেই প্রিন্ট হবে।</p>}
          {payError && <p role="alert" className="mt-4 rounded-2xl bg-red-100 p-3 font-bold text-red-800">{payError}</p>}
        </section>
      )}

      {!alreadyPaid && (
        <div className="sticky-action-bar">
          <div className="mx-auto flex w-full max-w-2xl items-center gap-3">
            <button type="button" onClick={handlePay} disabled={paying || !effectiveSelected} className="btn-primary min-h-14 flex-1 text-lg">
              {paying && <Loader2 className="h-5 w-5 animate-spin" aria-hidden />}
              {paying ? 'অপেক্ষা করুন…' : effectiveSelected === 'CASH' ? 'নগদে অর্ডার রাখুন' : 'পেমেন্ট করে প্রিন্ট করুন'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function CheckoutPage() {
  return (
    <Suspense fallback={<Skeleton />}>
      <CheckoutContent />
    </Suspense>
  );
}
