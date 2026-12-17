'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Check, Loader2, RefreshCw, ShieldAlert, Wand2, X } from 'lucide-react';
import { apiClient } from '@/lib/apiClient';
import { formatBdt } from '@/lib/pricing';

interface ReviewJob {
  id: string;
  token: string;
  status: string;
  kioskId: string;
  preset: string;
  copyCount: number;
  totalAmount: number;
  customerName: string | null;
  customerPhone: string | null;
  orderNumber: number | null;
  paymentStatus: string | null;
  previewUrl: string | null;
  processedUrl: string | null;
  originalUrl: string | null;
  createdAt: string;
}

const PRESET_LABELS: Record<string, string> = {
  passport: 'পাসপোর্ট',
  nid: 'NID / ই-পাসপোর্ট',
  stamp: 'স্ট্যাম্প',
  job: 'চাকরি / CV',
  us_visa: 'US ভিসা',
  '4r': 'সাধারণ ছবি 4R',
  family_4r: 'ফ্যামিলি ছবি',
  frame_8x10: 'ফ্রেমের ছবি',
};

/**
 * Operator review queue: AI-flagged (NEEDS_REVIEW) photos never print
 * until an operator approves them here. Approve dispatches the print
 * exactly once (server-side idempotent); reject is terminal.
 */
export default function AdminReviewPage() {
  const [jobs, setJobs] = useState<ReviewJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmRejectId, setConfirmRejectId] = useState<string | null>(null);
  const [showOriginalId, setShowOriginalId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiClient.get<{ jobs: ReviewJob[] }>('/v1/photo-studio/review');
      setJobs(res.data.jobs ?? []);
    } catch (err) {
      setError(
        (err instanceof Error ? err.message : '') ||
          'যাচাইয়ের তালিকা লোড করা যাচ্ছে না। আবার চেষ্টা করুন।',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const act = async (job: ReviewJob, action: 'approve' | 'reject' | 'reprocess') => {
    if (busyId) return;
    setBusyId(job.id);
    setError('');
    setNotice('');
    try {
      if (action === 'reprocess') {
        await apiClient.post(`/v1/photo-studio/process/${job.id}`);
        setJobs((prev) => prev.filter((j) => j.id !== job.id));
        setNotice(`${job.token}: আবার AI প্রসেসিং শুরু হয়েছে। তৈরি হলে প্রয়োজনে আবার এই তালিকায় আসবে।`);
        return;
      }
      const res = await apiClient.post(`/v1/photo-studio/review/${job.id}/${action}`);
      setJobs((prev) => prev.filter((j) => j.id !== job.id));
      setConfirmRejectId(null);
      if (action === 'approve') {
        setNotice(
          res.data.alreadyApproved
            ? `${job.token}: আগেই অনুমোদিত ছিল — দ্বিতীয়বার প্রিন্ট পাঠানো হয়নি।`
            : res.data.dispatched
              ? `${job.token}: অনুমোদিত, প্রিন্ট পাঠানো হয়েছে।`
              : res.data.awaitingPayment
                ? `${job.token}: অনুমোদিত। পেমেন্ট হলেই প্রিন্ট হবে।`
                : `${job.token}: অনুমোদিত, প্রিন্ট কিউতে আছে (কিয়স্ক অফলাইন থাকলে অনলাইন হলেই ছাপা হবে)।`,
        );
      } else {
        setNotice(
          res.data.refundRequired
            ? `${job.token}: বাতিল করা হয়েছে। পেমেন্ট হয়ে গেছে — কাস্টমারকে টাকা ফেরত দিন।`
            : `${job.token}: বাতিল করা হয়েছে, প্রিন্ট হবে না।`,
        );
      }
    } catch (err) {
      setError(
        (err instanceof Error ? err.message : '') ||
          'কাজটি করা যায়নি। তালিকা রিফ্রেশ করে আবার চেষ্টা করুন।',
      );
      load();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="mx-auto w-full max-w-5xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-2xl font-black">
            <ShieldAlert className="h-7 w-7 text-amber-600" aria-hidden />
            ছবি যাচাই (অপারেটর রিভিউ)
          </h2>
          <p className="mt-1 font-medium opacity-70">
            AI যেসব ছবিতে সমস্যা পেয়েছে সেগুলো এখানে আটকে আছে — অনুমোদন না দিলে প্রিন্ট হবে না।
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          disabled={loading}
          className="flex min-h-12 items-center gap-2 rounded-2xl bg-white/70 px-4 font-black disabled:opacity-50"
        >
          <RefreshCw className={`h-5 w-5 ${loading ? 'animate-spin' : ''}`} aria-hidden />
          রিফ্রেশ
        </button>
      </div>

      {notice && (
        <p role="status" className="mt-4 rounded-2xl bg-emerald-100 p-4 font-bold text-emerald-900">
          {notice}
        </p>
      )}
      {error && (
        <div role="alert" className="mt-4 rounded-2xl bg-red-100 p-4 font-bold text-red-800">
          {error}
          <button type="button" onClick={load} className="ml-2 min-h-11 rounded-xl bg-white px-4 font-black underline">
            আবার চেষ্টা করুন
          </button>
        </div>
      )}

      {loading ? (
        <p role="status" className="mt-8 flex items-center gap-2 font-bold">
          <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> যাচাইয়ের ছবি লোড হচ্ছে…
        </p>
      ) : jobs.length === 0 && !error ? (
        <div className="glass-card mt-8 p-8 text-center">
          <Check className="mx-auto h-12 w-12 text-[var(--color-primary)]" aria-hidden />
          <p className="mt-2 text-lg font-black">যাচাইয়ের অপেক্ষায় কোনো ছবি নেই</p>
          <p className="font-medium opacity-70">সব ছবি ঠিকঠাক প্রসেস হয়েছে।</p>
        </div>
      ) : (
        <ul className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
          {jobs.map((job) => {
            const busy = busyId === job.id;
            const paid = job.paymentStatus === 'COMPLETED';
            const imgUrl =
              showOriginalId === job.id
                ? job.originalUrl || job.previewUrl
                : job.previewUrl;
            return (
              <li key={job.id} className="glass-card overflow-hidden">
                <div className="bg-white/60">
                  {imgUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={imgUrl}
                      alt={`${job.token} ${showOriginalId === job.id ? 'আসল ছবি' : 'তৈরি ছবির প্রিভিউ'}`}
                      className="mx-auto max-h-80 w-full object-contain"
                    />
                  ) : (
                    <p className="p-8 text-center font-bold opacity-60">
                      প্রিভিউ পাওয়া যাচ্ছে না — টোকেন দিয়ে খুঁজুন: {job.token}
                    </p>
                  )}
                </div>
                <div className="space-y-2 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-lg font-black tracking-widest">{job.token}</span>
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-black ${
                        paid ? 'bg-emerald-100 text-emerald-900' : 'bg-amber-100 text-amber-900'
                      }`}
                    >
                      {paid ? 'পেমেন্ট হয়ে গেছে' : 'পেমেন্ট বাকি'}
                    </span>
                  </div>
                  <p className="font-medium">
                    {PRESET_LABELS[job.preset] || job.preset} · {job.copyCount} কপি ·{' '}
                    {formatBdt(Number(job.totalAmount) || 0)}
                    {job.orderNumber ? ` · অর্ডার #${job.orderNumber}` : ''}
                  </p>
                  <p className="text-sm font-medium opacity-70">
                    কিয়স্ক: {job.kioskId}
                    {job.customerName ? ` · ${job.customerName}` : ''}
                    {job.customerPhone ? ` · ${job.customerPhone}` : ''}
                    {' · '}
                    {new Date(job.createdAt).toLocaleString('bn-BD')}
                  </p>

                  <div className="flex flex-wrap gap-2 pt-1">
                    {job.originalUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          setShowOriginalId(showOriginalId === job.id ? null : job.id)
                        }
                        className="min-h-11 rounded-xl bg-white/80 px-3 text-sm font-black"
                      >
                        {showOriginalId === job.id ? 'তৈরি ছবি দেখুন' : 'আসল ছবি দেখুন'}
                      </button>
                    )}
                    <Link
                      href={`/photo-studio?mode=pro&kiosk=${encodeURIComponent(job.kioskId)}`}
                      className="flex min-h-11 items-center gap-1.5 rounded-xl bg-white/80 px-3 text-sm font-black"
                    >
                      <Wand2 className="h-4 w-4" aria-hidden /> টাচ-আপ (প্রো স্টুডিও)
                    </Link>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => act(job, 'reprocess')}
                      className="min-h-11 rounded-xl bg-white/80 px-3 text-sm font-black disabled:opacity-50"
                    >
                      আবার প্রসেস করুন
                    </button>
                  </div>

                  {confirmRejectId === job.id ? (
                    <div className="rounded-2xl bg-red-50 p-3">
                      <p className="font-bold text-red-800">
                        নিশ্চিত? এই ছবি আর প্রিন্ট হবে না।
                        {paid ? ' পেমেন্ট হয়ে গেছে — টাকা ফেরত দিতে হবে।' : ''}
                      </p>
                      <div className="mt-2 flex gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => act(job, 'reject')}
                          className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-red-600 font-black text-white disabled:opacity-50"
                        >
                          {busy && <Loader2 className="h-5 w-5 animate-spin" aria-hidden />}
                          হ্যাঁ, বাতিল করুন
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setConfirmRejectId(null)}
                          className="min-h-12 flex-1 rounded-xl bg-white font-black disabled:opacity-50"
                        >
                          ফিরে যান
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex gap-2 pt-1">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => act(job, 'approve')}
                        className="flex min-h-14 flex-1 items-center justify-center gap-2 rounded-2xl bg-[var(--color-primary)] text-base font-black text-white disabled:opacity-50"
                      >
                        {busy ? (
                          <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
                        ) : (
                          <Check className="h-5 w-5" aria-hidden />
                        )}
                        অনুমোদন ও প্রিন্ট
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setConfirmRejectId(job.id)}
                        className="flex min-h-14 flex-1 items-center justify-center gap-2 rounded-2xl bg-red-100 text-base font-black text-red-800 disabled:opacity-50"
                      >
                        <X className="h-5 w-5" aria-hidden /> বাতিল করুন
                      </button>
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
