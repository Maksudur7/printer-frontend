'use client';

import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  Printer,
  Copy,
  Check,
  RefreshCw,
  Clock,
  Sparkles,
  FileText,
  Palette,
  Camera,
  Layers,
  CheckCircle2,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { apiClient } from '@/lib/apiClient';
import { interpretReprintResponse } from '@/lib/reprint';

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
  docType?: string;
  fileName?: string;
}

interface JobCardProps {
  job: UnifiedJobItem;
  kioskId?: string | null;
  onReprintSuccess?: (token: string, message: string) => void;
}

export default function JobCard({ job, kioskId, onReprintSuccess }: JobCardProps) {
  const router = useRouter();
  const [reprinting, setReprinting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [reprintCopies, setReprintCopies] = useState<number>(job.copyCount || 1);
  const [showConfig, setShowConfig] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  const apiBase =
    process.env.NEXT_PUBLIC_API_URL ||
    process.env.NEXT_PUBLIC_API ||
    'http://localhost:5000';

  const typeConfig: Record<
    string,
    { icon: React.ReactNode; label: string; bg: string; text: string; border: string }
  > = {
    photo: {
      icon: <Camera className="w-4 h-4 text-[var(--color-primary)]" />,
      label: 'ফটো স্টুডিও',
      bg: 'bg-[var(--color-primary)]/10',
      text: 'text-[var(--color-primary)]',
      border: 'border-[var(--color-primary)]/30',
    },
    design: {
      icon: <Palette className="w-4 h-4 text-[var(--color-accent)]" />,
      label: 'ডিজাইন স্টুডিও',
      bg: 'bg-[var(--color-accent)]/10',
      text: 'text-[var(--color-accent)]',
      border: 'border-[var(--color-accent)]/30',
    },
    document: {
      icon: <FileText className="w-4 h-4 text-[var(--color-primary)]" />,
      label: 'ডকুমেন্ট সার্ভিস',
      bg: 'bg-[var(--color-primary)]/10',
      text: 'text-[var(--color-primary)]',
      border: 'border-[var(--color-primary)]/30',
    },
    print: {
      icon: <Printer className="w-4 h-4 text-[var(--color-text-dark)]" />,
      label: 'ফাইল প্রিন্ট',
      bg: 'bg-[var(--color-text-dark)]/10',
      text: 'text-[var(--color-text-dark)]',
      border: 'border-[var(--color-text-dark)]/20',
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
    setReprinting(true);
    setFeedback(null);
    try {
      const activeKiosk = kioskId || job.kioskId || '';
      const res = await apiClient.post('/v1/search/reprint', {
        token: job.token,
        kioskId: activeKiosk,
        copyCount: reprintCopies,
      });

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
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err.message || '❌ রিব্রিন্ট করতে সমস্যা হয়েছে।',
      });
    } finally {
      setReprinting(false);
      setShowConfig(false);
    }
  };

  const isCompleted =
    job.status === 'COMPLETED' ||
    job.status === 'READY_TO_PRINT' ||
    job.status === 'PRINTED';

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
    <div className="glass-card hover:bg-white/60 p-4 transition-all shadow-md">
      <div className="flex items-start gap-3.5">
        {/* Thumbnail or Fallback Icon */}
        <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-white/50 border border-white/60 flex-shrink-0 overflow-hidden flex items-center justify-center relative shadow-inner">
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
            <div className="flex flex-col items-center justify-center text-[var(--color-primary)]">
              {cfg.icon}
              <span className="text-[10px] mt-1 font-black">{cfg.label.split(' ')[0]}</span>
            </div>
          )}
        </div>

        {/* Content Info */}
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-1.5 mb-1">
            <span
              className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border ${cfg.bg} ${cfg.text} ${cfg.border}`}
            >
              {cfg.icon}
              {cfg.label}
            </span>

            <span
              className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full ${
                isCompleted
                  ? 'bg-[var(--color-secondary)]/30 text-[var(--color-text-dark)] border border-[var(--color-secondary)]/50'
                  : 'bg-[var(--color-accent)]/15 text-[var(--color-accent)] border border-[var(--color-accent)]/30'
              }`}
            >
              {isCompleted ? <CheckCircle2 className="w-3 h-3 text-[var(--color-primary)]" /> : <Clock className="w-3 h-3 text-[var(--color-accent)]" />}
              {isCompleted ? 'সম্পন্ন' : 'প্রক্রিয়াধীন'}
            </span>
          </div>

          {/* Token Header with Copy Button */}
          <div className="flex items-center gap-2 mt-1">
            <span className="text-[var(--color-text-dark)] font-mono font-black text-sm sm:text-base tracking-wider truncate">
              {job.token}
            </span>
            <button
              onClick={handleCopy}
              aria-label="Copy Token"
              className="p-1 rounded-md text-[var(--color-primary)] hover:bg-white/80 transition-colors"
              title="Copy Token"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-green-600" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
          </div>

          {/* Job Details Meta */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--color-text-dark)]/70 mt-1 font-medium">
            <span>📅 {dateStr}</span>
            {job.totalAmount !== undefined && (
              <span className="font-bold text-[var(--color-text-dark)]">৳{job.totalAmount}</span>
            )}
            {job.copyCount && job.copyCount > 1 && (
              <span className="text-[var(--color-text-dark)]/60">({job.copyCount} কপি)</span>
            )}
            {job.reprintCount && job.reprintCount > 0 ? (
              <span className="text-[var(--color-primary)] font-bold inline-flex items-center gap-0.5">
                <RefreshCw className="w-3 h-3" /> {job.reprintCount} বার রিপ্রিন্ট
              </span>
            ) : null}
          </div>
        </div>

        {/* Action Button */}
        <div className="flex flex-col items-end gap-1.5 flex-shrink-0">
          <button
            onClick={() => setShowConfig(!showConfig)}
            className="btn-primary !py-2 !px-3.5 !rounded-xl !text-xs !shadow-sm flex items-center gap-1.5"
          >
            <Printer className="w-4 h-4" />
            <span className="hidden sm:inline">রিপ্রিন্ট</span>
          </button>
        </div>
      </div>

      {/* Expandable Reprint Settings Bar */}
      {showConfig && (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          className="mt-3 pt-3 border-t border-white/60 flex flex-wrap items-center justify-between gap-3 text-xs"
        >
          <div className="flex items-center gap-2 text-[var(--color-text-dark)]">
            <span className="font-bold">কপি সংখ্যা:</span>
            <div className="flex items-center gap-1 bg-white/70 rounded-xl p-1 border border-white/80">
              <button
                onClick={() => setReprintCopies(Math.max(1, reprintCopies - 1))}
                aria-label="Decrease copies"
                className="w-6 h-6 flex items-center justify-center font-bold text-[var(--color-text-dark)] hover:bg-white rounded-lg"
              >
                -
              </button>
              <span className="w-6 text-center font-bold font-mono text-[var(--color-primary)]">
                {reprintCopies}
              </span>
              <button
                onClick={() => setReprintCopies(reprintCopies + 1)}
                aria-label="Increase copies"
                className="w-6 h-6 flex items-center justify-center font-bold text-[var(--color-text-dark)] hover:bg-white rounded-lg"
              >
                +
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowConfig(false)}
              className="px-3 py-1.5 rounded-xl text-xs font-bold text-[var(--color-text-dark)]/70 hover:bg-white/50"
            >
              বাতিল
            </button>
            <button
              onClick={handleReprint}
              disabled={reprinting}
              className="btn-secondary !py-1.5 !px-4 !text-xs !rounded-xl flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${reprinting ? 'animate-spin' : ''}`} />
              <span>{reprinting ? 'প্রিন্ট হচ্ছে...' : 'প্রিন্ট নিশ্চিত করুন'}</span>
            </button>
          </div>
        </motion.div>
      )}

      {/* Inline Feedback Banner */}
      {feedback && (
        <div
          className={`mt-2.5 p-2.5 rounded-xl text-xs font-bold text-center border ${
            feedback.type === 'success'
              ? 'bg-green-100 text-green-800 border-green-200'
              : 'bg-red-100 text-red-800 border-red-200'
          }`}
        >
          {feedback.message}
        </div>
      )}
    </div>
  );
}
