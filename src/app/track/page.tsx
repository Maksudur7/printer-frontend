'use client';

import { Suspense, useEffect, useRef } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import { useQuery } from '@tanstack/react-query';
import {
  CreditCard, ListOrdered, Printer, CheckCircle2, XCircle, Phone, Loader2, FileText, AlertCircle, Search
} from 'lucide-react';
import { apiClient } from '@/lib/apiClient';
import type { Order, PrintStatus } from '@/lib/types';
import ReportProblem from '@/components/ReportProblem';
import LoadingSpinner from '@/components/LoadingSpinner';
import { useOrderStore } from '@/store/useOrderStore';
import { env } from '@/lib/env';
import { trackEvent } from '@/lib/analytics';

// ─── Step definitions ────────────────────────────────────
interface Step {
  key: PrintStatus | 'WAITING_FOR_PAYMENT';
  label: string;
  icon: React.ReactNode;
}

const STEPS: Step[] = [
  { key: 'WAITING_FOR_PAYMENT', label: 'পেমেন্ট বাকি', icon: <CreditCard size={20} /> },
  { key: 'QUEUED', label: 'লাইনে আছে', icon: <ListOrdered size={20} /> },
  { key: 'PRINTING', label: 'প্রিন্ট হচ্ছে', icon: <Printer size={20} /> },
  { key: 'COMPLETED', label: 'তৈরি!', icon: <CheckCircle2 size={20} /> },
];

const STATUS_STEP_INDEX: Record<string, number> = {
  WAITING_FOR_PAYMENT: 0,
  QUEUED: 1,
  PRINTING: 2,
  COMPLETED: 3,
  FAILED: -1,
};

function TrackContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const orderId = searchParams.get('orderId') ?? '';
  const { kioskId, kioskDeviceId, reset } = useOrderStore();
  // The shop's public code (from the QR link); the home page needs this one.
  const shopCode = searchParams.get('kiosk') || kioskDeviceId;
  const shopQuery = shopCode ? `?kiosk=${encodeURIComponent(shopCode)}` : '';

  const handlePrintAnother = () => {
    const fallbackId = order?.kioskId || kioskId;
    reset();
    // The shop's home page shows which services are switched off.
    if (shopCode) {
      router.replace(`/${shopQuery}`);
    } else if (fallbackId) {
      router.replace(`/upload?kiosk=${encodeURIComponent(fallbackId)}`);
    } else {
      router.replace('/');
    }
  };

  const { data: order, isLoading, isError, error } = useQuery<Order>({
    queryKey: ['order', orderId],
    queryFn: async () => {
      const res = await apiClient.get<Order>(`/v1/order/${encodeURIComponent(orderId)}`);
      return res.data;
    },
    refetchInterval: (query) => {
      const s = (query.state.data as Order | undefined)?.printStatus;
      if (s === 'COMPLETED' || s === 'FAILED') return false;
      return 10000;
    },
    enabled: !!orderId,
  });

  const status = order?.printStatus ?? 'WAITING_FOR_PAYMENT';

  // Exact queue contract: GET /v1/jobs/queue/:orderId
  // -> { position, jobsAhead, estMinutes, queueLength, ... }
  const { data: queue } = useQuery<{
    position: number | null;
    jobsAhead: number;
    estMinutes: number;
  }>({
    queryKey: ['order-queue', orderId],
    queryFn: async () => {
      const res = await apiClient.get(`/v1/jobs/queue/${encodeURIComponent(orderId)}`);
      return res.data;
    },
    refetchInterval: () =>
      status === 'COMPLETED' || status === 'FAILED' ? false : 10000,
    enabled: !!orderId && !!order && status !== 'WAITING_FOR_PAYMENT',
    retry: false,
  });

  // Funnel: customer reached print tracking (once per order view).
  const trackedOrderRef = useRef('');
  useEffect(() => {
    if (order && trackedOrderRef.current !== orderId) {
      trackedOrderRef.current = orderId;
      trackEvent('print_track', { status: order.printStatus ?? 'unknown' });
    }
  }, [order, orderId]);

  if (!orderId) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center w-full max-w-md mx-auto px-6 py-20">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="glass-card w-full p-12 text-center">
          <div className="w-20 h-20 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-6">
            <AlertCircle className="text-primary-dark" size={40} />
          </div>
          <h2 className="text-2xl font-bold tracking-tight mb-2">অর্ডার পাওয়া যায়নি</h2>
          <p className="text-sm font-bold opacity-75 mb-10 leading-relaxed">এখন কোনো চলমান অর্ডার নেই। টোকেন বা মোবাইল নম্বর দিয়ে খুঁজুন, বা নতুন অর্ডার করুন।</p>
          <Link href={`/search${shopQuery}`} className="btn-primary w-full min-h-14 text-lg flex items-center justify-center gap-2">
            <Search size={20} /> অর্ডার খুঁজুন
          </Link>
          <Link href={`/${shopQuery}`} className="btn-ghost mt-3 w-full min-h-14 flex items-center justify-center gap-2">
            <Printer size={20} /> নতুন অর্ডার করুন
          </Link>
        </motion.div>
      </div>
    );
  }

  if (isLoading) return <LoadingSpinner fullPage message="অর্ডার খোঁজা হচ্ছে…" />;

  // 401: this order was placed from another phone or browser.
  const notYours = (error as (Error & { status?: number }) | null)?.status === 401;

  if (isError) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center w-full max-w-md mx-auto px-6 py-20">
        <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="glass-card w-full p-12 text-center border-red-200">
          <div className="w-24 h-24 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-8">
            <XCircle size={56} className="text-red-500" />
          </div>
          <h2 className="page-title">অর্ডার পাওয়া যায়নি</h2>
          <p className="text-base text-red-800 mb-10 leading-relaxed font-bold">{notYours ? error?.message : 'ইন্টারনেট দেখে আবার চেষ্টা করুন। টাকা দিয়ে থাকলে আবার দেবেন না — দোকানের সহায়তা নিন।'}</p>
          <button className="btn-ghost w-full min-h-14" onClick={() => router.back()}>ফিরে যান</button>
        </motion.div>
      </div>
    );
  }


  // Queue minute estimate: backend estMinutes wins; if the queue
  // endpoint is unreachable, a clearly labelled rough estimate from
  // jobs ahead / pages — never fake-precise.
  const queueEstimate = (() => {
    if (!order || status === 'COMPLETED' || status === 'FAILED' ||
        status === 'WAITING_FOR_PAYMENT') return null;
    const backendMinutes =
      queue?.estMinutes ?? order.estimatedMinutes ?? order.etaMinutes;
    if (typeof backendMinutes === 'number' && Number.isFinite(backendMinutes) && backendMinutes >= 0) {
      const wait = backendMinutes <= 1
        ? 'আনুমানিক ১ মিনিটের মধ্যেই তৈরি হবে'
        : `আনুমানিক ${Math.ceil(backendMinutes)} মিনিট লাগতে পারে`;
      if (status !== 'QUEUED' || typeof queue?.jobsAhead !== 'number') return wait;
      return queue.jobsAhead > 0
        ? `আপনার আগে ${queue.jobsAhead}টি কাজ — ${wait}`
        : `আপনিই পরের — ${wait}`;
    }
    const ahead =
      queue?.jobsAhead ??
      order.jobsAhead ??
      (queue?.position != null
        ? Math.max(0, queue.position - 1)
        : order.queuePosition != null
          ? Math.max(0, order.queuePosition - 1)
          : null);
    if (status === 'QUEUED' && typeof ahead === 'number') {
      const minutes = Math.max(2, ahead * 2 + 2);
      return ahead > 0
        ? `আপনার আগে ${ahead}টি কাজ — আনুমানিক ${minutes} মিনিট লাগতে পারে`
        : `আপনিই পরের — আনুমানিক ${minutes} মিনিট লাগতে পারে`;
    }
    if (status === 'PRINTING') {
      const pages = Math.max(1, (order.pageCount || 1) * (order.copyCount || 1));
      return `প্রিন্ট চলছে — আনুমানিক ${Math.max(1, Math.ceil(pages / 10))} মিনিটের মধ্যে তৈরি`;
    }
    return 'লাইনে আছে — আনুমানিক ৫–১০ মিনিট লাগতে পারে';
  })();
  const activeIndex = STATUS_STEP_INDEX[status] ?? 0;
  const isFailed = status === 'FAILED';
  const isCompleted = status === 'COMPLETED';

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
      className="w-full max-w-2xl mx-auto px-4 py-8"
    >
      <div className="text-center mb-10">
        <h1 className="page-title">
          অর্ডারের <span className="text-accent-dark">অবস্থা</span>
        </h1>
        <div className="inline-flex items-center gap-2 glass-panel py-2 px-4">
          <span className="text-sm font-semibold">অর্ডার নম্বর:</span>
          <span className="text-base font-semibold text-primary-dark">
            {order?.orderNumber ? `#${order.orderNumber}` : orderId.slice(-12).toUpperCase()}
          </span>
        </div>
      </div>

      <div className="space-y-6">
        {/* Main Status Area */}
        <div className="glass-card p-5 sm:p-10 relative overflow-hidden group">
          <div className="absolute top-0 right-0 w-32 h-32 bg-primary/5 rounded-full blur-3xl -mr-10 -mt-10 group-hover:bg-accent/10 transition-colors" />

          <AnimatePresence mode="wait">
            {isFailed ? (
              <motion.div key="failed" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="text-center">
                <div className="w-24 h-24 bg-red-100 rounded-2xl flex items-center justify-center mx-auto mb-8 shadow-inner">
                  <XCircle size={56} className="text-red-600" />
                </div>
                <h2 className="page-title">প্রিন্ট হয়নি</h2>
                <p className="text-base text-red-600/70 mb-10 font-bold max-w-sm mx-auto">দোকানের মেশিনে সমস্যা হয়েছে।</p>
                {env.SUPPORT_PHONE ? (
                  <a href={`tel:${env.SUPPORT_PHONE}`} className="btn-primary w-full min-h-14 !bg-red-700">
                    <Phone size={24} /> সহায়তার জন্য কল করুন
                  </a>
                ) : (
                  <p className="font-bold">দোকানের সহায়তা নিন — টাকা ফেরত বা আবার প্রিন্টের ব্যবস্থা হবে।</p>
                )}
              </motion.div>
            ) : isCompleted ? (
              <motion.div key="completed" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="text-center">
                <motion.div
                  animate={{ y: [0, -10, 0] }}
                  transition={{ repeat: Infinity, duration: 3 }}
                  className="w-40 h-40 bg-primary rounded-xl flex items-center justify-center mx-auto mb-10 shadow-sm"
                >
                  <CheckCircle2 size={84} className="text-white drop-shadow-lg" />
                </motion.div>
                <h2 className="page-title">নেওয়ার জন্য তৈরি!</h2>
                <p className="text-lg font-bold mb-12 max-w-sm mx-auto">আপনার প্রিন্ট তৈরি, দোকান থেকে নিন।</p>
                <button onClick={handlePrintAnother} className="btn-primary w-full min-h-14 text-xl">
                  <Printer size={28} /> আরেকটি প্রিন্ট করুন
                </button>
              </motion.div>
            ) : (
              <motion.div key="steps" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-0 relative pl-4">
                {/* Vertical Line Background */}
                <div className="absolute left-[20px] top-6 bottom-6 w-1 bg-white rounded-full" />

                <div className="space-y-12 relative">
                  {STEPS.map((step, idx) => {
                    const isDone = idx < activeIndex;
                    const isActive = idx === activeIndex;

                    return (
                      <div key={step.key} className={`flex gap-8 items-start transition-opacity duration-500 ${!isDone && !isActive ? 'opacity-75' : 'opacity-100'}`}>
                        <div className="relative flex items-center justify-center shrink-0">
                          <motion.div
                            animate={isActive ? {
                              scale: [1, 1.15, 1],
                              boxShadow: ['0 0 0 0px var(--color-primary)', '0 0 0 12px rgba(70,132,50,0.1)', '0 0 0 0px var(--color-primary)']
                            } : {}}
                            transition={{ repeat: Infinity, duration: 2.5 }}
                            className={`w-12 h-12 rounded-2xl flex items-center justify-center z-10 transition-all duration-700 shadow-lg ${isDone ? 'bg-primary text-white ' :
                                isActive ? 'bg-primary text-white ' :
                                  'bg-white text-text-dark/75'
                              }`}
                          >
                            {isDone ? <CheckCircle2 size={24} className="animate-pulse" /> : step.icon}
                          </motion.div>

                          {/* Connection line highlight */}
                          {isDone && (
                            <div className="absolute top-12 left-1/2 -translate-x-1/2 w-1 h-12 bg-primary z-0" />
                          )}
                        </div>

                        <div className="flex-1 pt-1">
                          <h3 className={`text-xl font-semibold tracking-tight mb-1  ${isDone ? 'text-primary-dark' : isActive ? 'text-primary-dark' : 'text-ink-400'}`}>
                            {step.key === 'WAITING_FOR_PAYMENT' && isDone ? 'পেমেন্ট হয়েছে' : step.label}
                          </h3>
                        </div>

                        {isActive && (
                          <div className="flex items-center gap-2 self-center bg-white px-4 py-2 rounded-2xl shadow-sm border border-primary/20">
                            <Loader2 size={16} className="animate-spin text-primary-dark" />
                            <span className="text-xs font-semibold text-primary-dark">চলছে</span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {queueEstimate && (
          <p role="status" className="rounded-2xl bg-secondary/30 p-4 text-center text-lg font-semibold text-primary-dark">
            ⏱ {queueEstimate}
          </p>
        )}

        {status === 'WAITING_FOR_PAYMENT' && (
          <button
            type="button"
            onClick={() => router.push(`/checkout?orderId=${encodeURIComponent(orderId)}`)}
            className="btn-primary w-full min-h-14 text-lg"
          >
            পেমেন্ট করুন
          </button>
        )}

        {order && (
          <ReportProblem orderId={orderId} paid={order.paymentStatus === 'COMPLETED' || order.paymentStatus === 'REFUNDED'} />
        )}

        {/* Polling Indicator */}
        {!isCompleted && !isFailed && (
          <div className="flex items-center justify-center gap-3 py-4 glass-panel border-ink-100">
            <div className="flex items-center gap-1.5">
              <div className="w-2 h-2 rounded-full bg-primary animate-pulse" />
              <div className="w-2 h-2 rounded-full bg-primary animate-pulse delay-75" />
              <div className="w-2 h-2 rounded-full bg-primary animate-pulse delay-150" />
            </div>
            <p className="text-xs font-semibold text-primary-dark text-ink-500">অবস্থা নিজে নিজে হালনাগাদ হচ্ছে</p>
          </div>
        )}

        {/* Order Info Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {order && (
            <div className="glass-card p-6 flex items-center gap-5">
              <div className="w-16 h-16 bg-primary/10 rounded-2xl flex items-center justify-center shrink-0">
                <FileText size={32} className="text-primary-dark" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold mb-1">আপনার ফাইল</p>
                <p className="text-base font-semibold truncate text-text-dark pr-2">{order.fileName}</p>
                <p className="text-xs font-bold text-ink-500">{order.pageCount} পৃষ্ঠা • {order.isColor ? 'রঙিন' : 'সাদা-কালো'}</p>
              </div>
            </div>
          )}

          <div className="glass-card p-6 flex items-center gap-5">
            <div className="w-16 h-16 bg-accent/15 rounded-2xl flex items-center justify-center shrink-0">
              <Phone size={32} className="text-accent-dark" aria-hidden />
            </div>
            <div>
              <p className="text-sm font-semibold mb-1">সাহায্য লাগবে?</p>
              <p className="text-base font-bold leading-tight">দোকানে অর্ডার নম্বরটি বলুন, তারাই দেখে দেবেন।</p>
            </div>
          </div>
        </div>
      </div>
    </motion.div>
  );
}

export default function TrackPage() {
  return (
    <Suspense fallback={<LoadingSpinner fullPage />}>
      <TrackContent />
    </Suspense>
  );
}
