'use client';

import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  Printer,
  Copy,
  Check,
  RefreshCw,
  Clock,
  FileText,
  Palette,
  Camera,
  CheckCircle2,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { apiClient } from '@/lib/apiClient';
import { interpretReprintResponse } from '@/lib/reprint';
import { env } from '@/lib/env';
import { isJobFailed, jobStatusLabel } from '@/lib/jobStatus';
import { usePricing } from '@/lib/pricing';
import { idempotencyHeaders, useOrderAttempt } from '@/lib/idempotency';

export interface UnifiedJobItem {
  id: string;
  token: string;
  type: 'photo' | 'design' | 'document' | 'print';
  serviceType?: string;
  status: string;
  createdAt: string | Date;
  totalAmount?: number;
  reprintCount?: number;
  thumbnailPath?: string | null;
  outputFilePath?: string | null;
  kioskId?: string;
  // Specific fields
  photoType?: string;
  paperType?: string;
  paperSize?: string;
  copyCount?: number;
  templateId?: string;
  /** Design orders: VISITING_CARD, CASH_MEMO… */
  designType?: string;
  docType?: string;
  fileName?: string;
  /** Template-library orders: which template was printed. */
  title?: string;
  /** false hides the reprint buttons (the server would refuse). */
  reprintable?: boolean;
}

/** A template-library order (TP- token) as a history card: it sits with
 *  design or document work, by what kind of template it was. */
export function templateJobItem(j: {
  id?: string;
  token?: string;
  status?: string;
  createdAt?: string;
  totalAmount?: number;
  reprintCount?: number;
  copyCount?: number;
  kioskId?: string;
  templateTitle?: unknown;
  templateCategory?: unknown;
}): UnifiedJobItem {
  const type = j.templateCategory === 'design' ? 'design' : 'document';
  return {
    id: j.id ?? '',
    token: j.token ?? '',
    type,
    serviceType: 'TEMPLATE_STUDIO',
    status: j.status || 'PENDING',
    createdAt: j.createdAt ?? '',
    totalAmount: j.totalAmount,
    reprintCount: j.reprintCount || 0,
    copyCount: j.copyCount,
    kioskId: j.kioskId,
    title: typeof j.templateTitle === 'string' ? j.templateTitle : undefined,
    // Same rule as the server: there is no print file before this.
    reprintable: ['READY', 'PRINTING', 'COMPLETED'].includes(j.status ?? ''),
  };
}

interface JobCardProps {
  job: UnifiedJobItem;
  kioskId?: string | null;
  onReprintSuccess?: (token: string, message: string) => void;
}

export default function JobCard({ job, kioskId, onReprintSuccess }: JobCardProps) {
  const router = useRouter();
  const [reprinting, setReprinting] = useState(false);
  const attempt = useOrderAttempt();
  const [copied, setCopied] = useState(false);
  const [reprintCopies, setReprintCopies] = useState<number>(job.copyCount || 1);
  const [showConfig, setShowConfig] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );
  const { isFeatureLocked, pricing } = usePricing();
  // The server refuses fewer than the service's minimum; an older order with
  // fewer copies may still be repeated as it was.
  const minCopies = job.type === 'design' && job.serviceType !== 'TEMPLATE_STUDIO'
    ? Math.min(pricing?.design?.[job.designType ?? '']?.minQuantity ?? 1, job.copyCount || 1)
    : 1;
  const reprintLocked = isFeatureLocked('reprint');

  const apiBase = env.API_URL;

  const typeConfig: Record<
    string,
    { icon: React.ReactNode; label: string; bg: string; text: string; border: string }
  > = {
    photo: {
      icon: <Camera className="w-4 h-4 text-primary-dark" />,
      label: 'ফটো স্টুডিও',
      bg: 'bg-primary/10',
      text: 'text-primary-dark',
      border: 'border-primary/30',
    },
    design: {
      icon: <Palette className="w-4 h-4 text-accent-dark" />,
      label: 'ডিজাইন স্টুডিও',
      bg: 'bg-accent/10',
      text: 'text-accent-dark',
      border: 'border-accent/30',
    },
    document: {
      icon: <FileText className="w-4 h-4 text-primary-dark" />,
      label: 'ডকুমেন্ট সার্ভিস',
      bg: 'bg-primary/10',
      text: 'text-primary-dark',
      border: 'border-primary/30',
    },
    print: {
      icon: <Printer className="w-4 h-4 text-text-dark" />,
      label: 'ফাইল প্রিন্ট',
      bg: 'bg-text-dark/10',
      text: 'text-text-dark',
      border: 'border-text-dark/20',
    },
  };

  const cfg = typeConfig[job.type] || typeConfig.print;

  const handleCopy = () => {
    if (!job.token) return;
    navigator.clipboard.writeText(job.token);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleReprint = async () => {
    if (!attempt.lock()) return; // double-tap guard
    setReprinting(true);
    setFeedback(null);
    try {
      const activeKiosk = kioskId || job.kioskId || '';
      const clientRequestId = attempt.keyFor(`${job.token}:${activeKiosk}:${reprintCopies}`);
      const res = await apiClient.post('/v1/search/reprint', {
        token: job.token,
        kioskId: activeKiosk,
        copyCount: reprintCopies,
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
      if (onReprintSuccess && outcome.feedback.type === 'success') {
        onReprintSuccess(job.token, outcome.feedback.message);
      }
      setTimeout(() => setFeedback(null), 4000);
    } catch (err) {
      setFeedback({
        type: 'error',
        message: (err instanceof Error ? err.message : '') || 'আবার প্রিন্ট করতে সমস্যা হয়েছে।',
      });
    } finally {
      attempt.unlock();
      setReprinting(false);
      setShowConfig(false);
    }
  };

  const isCompleted = job.status === 'COMPLETED' || job.status === 'READY';
  const failed = isJobFailed(job.status);
  const canReprint = Boolean(job.token) && job.reprintable !== false;

  const dateStr = new Date(job.createdAt).toLocaleDateString('bn-BD', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  const thumbnailSrc = job.thumbnailPath
    ? job.thumbnailPath.startsWith('http')
      ? job.thumbnailPath
      : `${apiBase}/uploads/${job.thumbnailPath.replace(/^[/\\]+/, '')}`
    : null;

  return (
    <div className="glass-card hover:bg-ink-50 p-4 transition-all shadow-md">
      {/* On phones the buttons take their own row; beside the details
          they squeezed the token and title to a few letters wide. */}
      <div className="flex flex-wrap items-start gap-3.5 sm:flex-nowrap">
        {/* Thumbnail or Fallback Icon */}
        <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-white border border-ink-100 flex-shrink-0 overflow-hidden flex items-center justify-center relative shadow-inner">
          {thumbnailSrc ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={thumbnailSrc}
              alt={job.token}
              className="w-full h-full object-cover"
              onError={(e) => {
                // If broken image, fallback to icon
                (e.target as HTMLElement).style.display = 'none';
              }}
            />
          ) : (
            <div className="flex flex-col items-center justify-center text-primary-dark">
              {cfg.icon}
              <span className="text-xs mt-1 font-semibold">{cfg.label.split(' ')[0]}</span>
            </div>
          )}
        </div>

        {/* Content Info */}
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-1.5 mb-1">
            <span
              className={`inline-flex items-center gap-1 text-xs font-bold px-2 py-0.5 rounded-full border ${cfg.bg} ${cfg.text} ${cfg.border}`}
            >
              {cfg.icon}
              {cfg.label}
            </span>

            <span
              className={`inline-flex items-center gap-1 text-xs font-bold px-2 py-0.5 rounded-full ${
                failed
                  ? 'bg-red-100 text-red-800 border border-red-200'
                  : isCompleted
                    ? 'bg-secondary/30 text-text-dark border border-secondary/50'
                    : 'bg-accent/15 text-accent-dark border border-accent/30'
              }`}
            >
              {isCompleted ? <CheckCircle2 className="w-3 h-3 text-primary-dark" /> : <Clock className="w-3 h-3 text-accent-dark" />}
              {jobStatusLabel(job.status)}
            </span>
          </div>

          {/* Token Header with Copy Button */}
          <div className="flex items-center gap-2 mt-1">
            <span className="text-text-dark font-mono font-semibold text-sm sm:text-base truncate">
              {job.token || job.fileName || 'ফাইল প্রিন্ট'}
            </span>
            {job.token && (
            <button
              onClick={handleCopy}
              aria-label="টোকেন কপি করুন"
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-primary-dark hover:bg-ink-50 transition-colors"
              title="টোকেন কপি করুন"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-primary-dark" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
            )}
          </div>

          {job.title && (
            <p className="text-sm font-bold text-text-dark">{job.title}</p>
          )}

          {/* Job Details Meta */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-text-dark/75 mt-1 font-medium">
            <span>📅 {dateStr}</span>
            {job.totalAmount !== undefined && (
              <span className="font-bold text-text-dark">৳{job.totalAmount}</span>
            )}
            {job.copyCount && job.copyCount > 1 && (
              <span className="text-text-dark/75">({job.copyCount} কপি)</span>
            )}
            {job.reprintCount && job.reprintCount > 0 ? (
              <span className="text-primary-dark font-bold inline-flex items-center gap-0.5">
                <RefreshCw className="w-3 h-3" /> {job.reprintCount} বার আবার প্রিন্ট হয়েছে
              </span>
            ) : null}
          </div>
        </div>

        {/* Action Button */}
        {canReprint && (
        <div className="flex w-full flex-wrap items-center justify-between gap-1.5 sm:w-auto sm:flex-shrink-0 sm:flex-col sm:items-end">
          {/* One click = repeat this exact order (same copies); the
              copy changer below is only for changing the quantity. */}
          <button
            onClick={handleReprint}
            disabled={reprinting || reprintLocked}
            className="btn-primary min-h-12 px-4 text-sm disabled:opacity-60"
          >
            <RefreshCw className={`w-4 h-4 ${reprinting ? 'animate-spin' : ''}`} />
            <span>{reprintLocked ? 'আবার প্রিন্ট বন্ধ আছে' : reprinting ? 'পাঠানো হচ্ছে…' : 'এক ক্লিকে আবার প্রিন্ট'}</span>
          </button>
          <button
            onClick={() => setShowConfig(!showConfig)}
            className="min-h-12 px-3 text-sm font-bold text-primary-dark underline underline-offset-2"
            aria-expanded={showConfig}
          >
            কপি বদলান
          </button>
        </div>
        )}
      </div>

      {/* Expandable Reprint Settings Bar */}
      {showConfig && (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          className="mt-3 pt-3 border-t border-ink-100 flex flex-wrap items-center justify-between gap-3 text-xs"
        >
          <div className="flex items-center gap-2 text-text-dark">
            <span className="font-bold">কপি:</span>
            <div className="flex items-center gap-1 bg-white rounded-xl p-1 border border-ink-200">
              <button
                onClick={() => setReprintCopies(Math.max(minCopies, reprintCopies - 1))}
                aria-label="কপি কমান"
                className="flex h-12 w-12 items-center justify-center text-lg font-bold text-text-dark hover:bg-white rounded-lg"
              >
                -
              </button>
              <span className="min-w-6 px-1 text-center font-bold font-mono text-primary-dark">
                {reprintCopies}
              </span>
              <button
                onClick={() => setReprintCopies(Math.min(1000, reprintCopies + 1))}
                aria-label="কপি বাড়ান"
                className="flex h-12 w-12 items-center justify-center text-lg font-bold text-text-dark hover:bg-white rounded-lg"
              >
                +
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowConfig(false)}
              className="btn-ghost min-h-12 px-4 text-sm"
            >
              বাতিল
            </button>
            <button
              onClick={handleReprint}
              disabled={reprinting || reprintLocked}
              className="btn-secondary min-h-12 px-4 text-sm disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${reprinting ? 'animate-spin' : ''}`} />
              <span>{reprinting ? 'পাঠানো হচ্ছে…' : 'আবার প্রিন্ট করুন'}</span>
            </button>
          </div>
        </motion.div>
      )}

      {/* Inline Feedback Banner */}
      {feedback && (
        <div
          role="status"
          className={`mt-2.5 p-3 rounded-xl text-sm font-bold text-center border ${
            feedback.type === 'success'
              ? 'bg-secondary/30 text-primary-dark border-secondary/60'
              : 'bg-red-100 text-red-800 border-red-200'
          }`}
        >
          {feedback.message}
        </div>
      )}
    </div>
  );
}
