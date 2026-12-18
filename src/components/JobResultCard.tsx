'use client';

import { useState } from 'react';
import { Camera, Check, CheckCircle2, Copy, Palette, RefreshCw, User } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { apiClient } from '@/lib/apiClient';
import { interpretReprintResponse } from '@/lib/reprint';
import { env } from '@/lib/env';
import { jobStatusLabel } from '@/lib/jobStatus';
import { idempotencyHeaders, useOrderAttempt } from '@/lib/idempotency';

/** One card for photo + design job results (previously two ~240-line
 *  near-identical components). PhotoJobResult/DesignJobResult are thin
 *  wrappers over this, so call sites and behaviour are unchanged. */
export interface JobResultProps {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  job: any;
  kioskId?: string | null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  customer?: any;
}

export default function JobResultCard({
  variant,
  job,
  kioskId,
  customer,
}: JobResultProps & { variant: 'photo' | 'design' }) {
  const router = useRouter();
  const [copied, setCopied] = useState(false);
  const [reprinting, setReprinting] = useState(false);
  const attempt = useOrderAttempt();
  const [copyCount, setCopyCount] = useState<number>(job.copyCount || 1);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const apiBase = env.API_URL;

  const handleCopy = () => {
    navigator.clipboard.writeText(job.token);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleReprint = async () => {
    if (!attempt.lock()) return; // double-tap guard
    setReprinting(true);
    setFeedback(null);
    try {
      const clientRequestId = attempt.keyFor(
        `${job.token}:${kioskId || job.kioskId || ''}:${copyCount}`,
      );
      const res = await apiClient.post('/v1/search/reprint', {
        token: job.token,
        kioskId: kioskId || job.kioskId || '',
        copyCount,
        clientRequestId,
      }, { headers: idempotencyHeaders(clientRequestId) });
      // Backend creates an unpaid reprint order: route to checkout
      // instead of claiming it queued (nothing prints before payment).
      const outcome = interpretReprintResponse(res.data, job.token);
      setFeedback(outcome.feedback);
      if (outcome.checkoutPath) {
        router.push(outcome.checkoutPath);
        return;
      }
    } catch {
      setFeedback({ type: 'error', message: 'আবার প্রিন্ট করা যায়নি। ইন্টারনেট দেখে আবার চেষ্টা করুন।' });
    } finally {
      attempt.unlock();
      setReprinting(false);
    }
  };

  const rawPreview =
    job.thumbnailPath || (variant === 'photo' ? job.outputFilePath : null);
  const previewImg = rawPreview
    ? rawPreview.startsWith('http')
      ? rawPreview
      : `${apiBase}/uploads/${rawPreview.replace(/^[/\\]+/, '')}`
    : null;

  const Icon = variant === 'photo' ? Camera : Palette;
  const specs: [string, string][] = [
    variant === 'photo'
      ? ['ছবির ধরন', job.photoType || '—']
      : ['ডিজাইনের ধরন', job.serviceType || job.templateId || '—'],
    ['কাগজ', job.paperType || '—'],
    ['মোট', job.totalAmount != null ? `৳${job.totalAmount}` : '—'],
    ['তারিখ', job.createdAt ? new Date(job.createdAt).toLocaleDateString('bn-BD') : '—'],
    ['আগে আবার প্রিন্ট', `${job.reprintCount || 0} বার`],
    ['দোকান', job.kioskId || kioskId || '—'],
  ];

  return (
    <div className="glass-card border-white/80 p-5 shadow-glass sm:p-6">
      <div className="flex items-center justify-between gap-3 border-b border-ink-100 pb-4">
        <div className="flex items-center gap-2">
          <Icon className="h-6 w-6 text-primary-dark" aria-hidden />
          <span className="text-base font-black text-text-dark">
            {variant === 'photo' ? 'ছবির কাজ' : 'ডিজাইনের কাজ'}
          </span>
        </div>
        <span className="badge">
          <CheckCircle2 className="h-4 w-4 text-primary-dark" aria-hidden />
          {jobStatusLabel(job.status)}
        </span>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-6 md:grid-cols-3">
        <div className="flex flex-col items-center justify-center">
          <div className="relative flex h-56 w-48 max-w-full items-center justify-center overflow-hidden rounded-2xl border-2 border-white/80 bg-white/50 shadow-inner">
            {previewImg ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={previewImg}
                alt={variant === 'photo' ? 'ছবির প্রিভিউ' : 'ডিজাইনের প্রিভিউ'}
                className={variant === 'photo' ? 'h-full w-full object-cover' : 'h-full w-full object-contain p-2'}
              />
            ) : (
              <div className="p-4 text-center text-text-dark/75">
                <Icon className="mx-auto mb-2 h-12 w-12 text-accent-dark" aria-hidden />
                <span className="text-sm font-bold">প্রিভিউ পাওয়া যায়নি</span>
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-col justify-between space-y-4 md:col-span-2">
          <div className="rounded-2xl border border-ink-100 bg-primary p-4 text-white shadow-md">
            <span className="mb-1 block text-sm font-bold text-white/90">টোকেন নম্বর</span>
            <div className="flex items-center justify-between gap-3">
              <span className="min-w-0 break-all font-mono text-2xl font-black select-all sm:text-3xl">
                {job.token}
              </span>
              <button
                type="button"
                onClick={handleCopy}
                aria-label="টোকেন কপি করুন"
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-ink-100 bg-white/20 text-white hover:bg-white/30 active:scale-95"
              >
                {copied ? <Check className="h-5 w-5 text-secondary" aria-hidden /> : <Copy className="h-5 w-5" aria-hidden />}
              </button>
            </div>
            {copied && <p className="mt-1 text-sm font-bold" aria-live="polite">কপি হয়েছে</p>}
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {specs.map(([label, value]) => (
              <div key={label} className="rounded-xl border border-ink-100 bg-white/50 p-3">
                <span className="block text-xs font-bold text-text-dark/75">{label}</span>
                <span className="mt-0.5 block truncate text-sm font-black text-text-dark">{value}</span>
              </div>
            ))}
          </div>

          {customer && (
            <div className="flex items-center gap-2 rounded-xl border border-ink-100 bg-white/50 px-3 py-2 text-sm text-text-dark">
              <User className="h-4 w-4 text-accent-dark" aria-hidden />
              <span className="font-bold">{customer.name || 'কাস্টমার'}:</span>
              <span className="font-mono font-bold text-primary-dark">
                {customer.maskedPhone || customer.phone}
              </span>
            </div>
          )}

          <div className="flex flex-col items-center gap-3 pt-2 sm:flex-row">
            <div className="flex w-full items-center justify-between gap-2 rounded-xl border border-white/80 bg-white/70 px-3 py-1 sm:w-auto">
              <span className="text-sm font-bold text-text-dark">কপি:</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label="কপি কমান"
                  onClick={() => setCopyCount(Math.max(1, copyCount - 1))}
                  className="flex h-12 w-12 items-center justify-center rounded-lg border border-white/80 bg-white text-lg font-bold text-text-dark"
                >
                  −
                </button>
                <span className="w-8 text-center font-mono text-base font-bold text-primary-dark" aria-live="polite">
                  {copyCount}
                </span>
                <button
                  type="button"
                  aria-label="কপি বাড়ান"
                  onClick={() => setCopyCount(Math.min(100, copyCount + 1))}
                  className="flex h-12 w-12 items-center justify-center rounded-lg border border-white/80 bg-white text-lg font-bold text-text-dark"
                >
                  +
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={handleReprint}
              disabled={reprinting}
              className="btn-primary min-h-14 w-full flex-1"
            >
              <RefreshCw className={`h-5 w-5 ${reprinting ? 'animate-spin' : ''}`} aria-hidden />
              <span>{reprinting ? 'পাঠানো হচ্ছে…' : 'আবার প্রিন্ট করুন'}</span>
            </button>
          </div>
          <p className="text-sm font-medium text-text-dark/75">
            আবার প্রিন্টের দাম পরের পেজে দেখে পেমেন্ট করবেন।
          </p>

          {feedback && (
            <div
              role="status"
              className={`rounded-xl border p-3 text-center text-sm font-bold ${
                feedback.type === 'success'
                  ? 'border-secondary/60 bg-secondary/30 text-primary-dark'
                  : 'border-red-200 bg-red-100 text-red-800'
              }`}
            >
              {feedback.message}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
