'use client';

import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  Printer,
  Copy,
  Check,
  RefreshCw,
  QrCode,
  Calendar,
  Layers,
  Sparkles,
  Phone,
  User,
  CheckCircle2,
  FileDown,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { apiClient } from '@/lib/apiClient';
import { interpretReprintResponse } from '@/lib/reprint';

interface PhotoJobResultProps {
  job: any;
  kioskId?: string | null;
  customer?: any;
}

export default function PhotoJobResult({ job, kioskId, customer }: PhotoJobResultProps) {
  const router = useRouter();
  const [copied, setCopied] = useState(false);
  const [reprinting, setReprinting] = useState(false);
  const [copyCount, setCopyCount] = useState<number>(job.copyCount || 1);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  const apiBase =
    process.env.NEXT_PUBLIC_API_URL ||
    process.env.NEXT_PUBLIC_API ||
    'http://localhost:5000';

  const handleCopy = () => {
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
        copyCount,
      });
      // Backend creates an unpaid reprint order: route to checkout
      // instead of claiming it queued (nothing prints before payment).
      const outcome = interpretReprintResponse(res.data, job.token);
      setFeedback(outcome.feedback);
      if (outcome.checkoutPath) {
        router.push(outcome.checkoutPath);
        return;
      }
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err.message || '❌ রিব্রিন্ট করতে সমস্যা হয়েছে।',
      });
    } finally {
      setReprinting(false);
    }
  };

  const qrUrl = `${apiBase}/v1/qr?text=${encodeURIComponent(job.token)}`;
  const previewImg = job.thumbnailPath
    ? job.thumbnailPath.startsWith('http')
      ? job.thumbnailPath
      : `${apiBase}/uploads/${job.thumbnailPath.replace(/^[/\\]+/, '')}`
    : job.outputFilePath
      ? `${apiBase}/uploads/${job.outputFilePath.replace(/^[/\\]+/, '')}`
      : null;

  return (
    <div className="glass-card p-6 border-white/80 shadow-glass">
      {/* Header status */}
      <div className="flex items-center justify-between pb-4 border-b border-white/60">
        <div className="flex items-center gap-2">
          <span className="text-xl">📸</span>
          <span className="font-black text-[var(--color-text-dark)] text-base">AI Photo Studio Record</span>
        </div>
        <span className="px-3 py-1 rounded-full text-xs font-bold bg-[var(--color-secondary)]/30 text-[var(--color-text-dark)] border border-[var(--color-secondary)]/50 flex items-center gap-1">
          <CheckCircle2 className="w-3.5 h-3.5 text-[var(--color-primary)]" />
          <span>{job.status === 'COMPLETED' ? 'সম্পন্ন' : job.status}</span>
        </span>
      </div>

      <div className="mt-5 grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Photo Preview */}
        <div className="flex flex-col items-center justify-center">
          <div className="w-48 h-56 rounded-2xl bg-white/50 border-2 border-white/80 overflow-hidden shadow-inner flex items-center justify-center relative">
            {previewImg ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={previewImg}
                alt="Photo Preview"
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="text-[var(--color-text-dark)]/60 text-center p-4">
                <span className="text-4xl block mb-2">👤</span>
                <span className="text-xs font-bold">প্রিভিউ পাওয়া যায়নি</span>
              </div>
            )}
          </div>
          <span className="text-[11px] text-[var(--color-text-dark)]/60 mt-2 font-bold">ফটো আউটপুট প্রিভিউ</span>
        </div>

        {/* Job Details */}
        <div className="md:col-span-2 flex flex-col justify-between space-y-4">
          {/* Token Card */}
          <div className="bg-gradient-to-br from-[var(--color-primary)] to-[#2D5A20] rounded-2xl p-4 border border-white/30 text-white shadow-md">
            <span className="text-[10px] font-bold tracking-widest uppercase text-[#9AD872] block mb-1">
              Token Number
            </span>
            <div className="flex items-center justify-between">
              <span className="text-2xl sm:text-3xl font-mono font-black text-white tracking-wider select-all">
                {job.token}
              </span>
              <button
                onClick={handleCopy}
                className="p-2 rounded-xl bg-white/20 hover:bg-white/30 active:scale-95 text-white border border-white/30"
                title="Copy Token"
              >
                {copied ? <Check className="w-4 h-4 text-[#9AD872]" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Specs Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div className="bg-white/50 rounded-xl p-3 border border-white/60">
              <span className="text-[10px] text-[var(--color-text-dark)]/60 font-bold block uppercase">সাইজ</span>
              <span className="text-sm font-black text-[var(--color-text-dark)] mt-0.5 block font-mono">
                {job.photoType || 'PASSPORT'}
              </span>
            </div>
            <div className="bg-white/50 rounded-xl p-3 border border-white/60">
              <span className="text-[10px] text-[var(--color-text-dark)]/60 font-bold block uppercase">পেপার টাইপ</span>
              <span className="text-sm font-black text-[var(--color-text-dark)] mt-0.5 block truncate">
                {job.paperType || 'GLOSSY'}
              </span>
            </div>
            <div className="bg-white/50 rounded-xl p-3 border border-white/60">
              <span className="text-[10px] text-[var(--color-text-dark)]/60 font-bold block uppercase">মূল্য</span>
              <span className="text-sm font-black text-[var(--color-primary)] mt-0.5 block font-mono">
                ৳{job.totalAmount || 0}
              </span>
            </div>
            <div className="bg-white/50 rounded-xl p-3 border border-white/60">
              <span className="text-[10px] text-[var(--color-text-dark)]/60 font-bold block uppercase">তারিখ</span>
              <span className="text-xs font-bold text-[var(--color-text-dark)] mt-0.5 block">
                {new Date(job.createdAt).toLocaleDateString('bn-BD')}
              </span>
            </div>
            <div className="bg-white/50 rounded-xl p-3 border border-white/60">
              <span className="text-[10px] text-[var(--color-text-dark)]/60 font-bold block uppercase">রিপ্রিন্ট সংখ্যা</span>
              <span className="text-sm font-black text-[var(--color-accent)] mt-0.5 block font-mono">
                {job.reprintCount || 0} বার
              </span>
            </div>
            <div className="bg-white/50 rounded-xl p-3 border border-white/60">
              <span className="text-[10px] text-[var(--color-text-dark)]/60 font-bold block uppercase">কিওস্ক</span>
              <span className="text-xs font-bold text-[var(--color-text-dark)] mt-0.5 block font-mono">
                {job.kioskId || kioskId || 'Auto'}
              </span>
            </div>
          </div>

          {/* Customer snippet if present */}
          {customer && (
            <div className="flex items-center gap-2 text-xs text-[var(--color-text-dark)] bg-white/50 px-3 py-2 rounded-xl border border-white/60">
              <User className="w-3.5 h-3.5 text-[var(--color-accent)]" />
              <span className="font-bold">{customer.name || 'কাস্টমার'}: </span>
              <span className="font-mono text-[var(--color-primary)] font-bold">
                {customer.maskedPhone || customer.phone}
              </span>
            </div>
          )}

          {/* Reprint Controls */}
          <div className="pt-2 flex flex-col sm:flex-row items-center gap-3">
            <div className="flex items-center gap-2 bg-white/70 px-3 py-2 rounded-xl border border-white/80 w-full sm:w-auto justify-between">
              <span className="text-xs text-[var(--color-text-dark)] font-bold">কপি:</span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setCopyCount(Math.max(1, copyCount - 1))}
                  className="w-6 h-6 rounded bg-white text-[var(--color-text-dark)] font-bold flex items-center justify-center hover:bg-white/80 border border-white/80"
                >
                  -
                </button>
                <span className="w-6 text-center font-mono font-bold text-[var(--color-primary)] text-sm">
                  {copyCount}
                </span>
                <button
                  onClick={() => setCopyCount(copyCount + 1)}
                  className="w-6 h-6 rounded bg-white text-[var(--color-text-dark)] font-bold flex items-center justify-center hover:bg-white/80 border border-white/80"
                >
                  +
                </button>
              </div>
            </div>

            <button
              onClick={handleReprint}
              disabled={reprinting}
              className="btn-primary flex-1 w-full !py-3 !px-5 text-sm flex items-center justify-center gap-2 shadow-lg"
            >
              <RefreshCw className={`w-4 h-4 ${reprinting ? 'animate-spin' : ''}`} />
              <span>{reprinting ? 'প্রিন্ট হচ্ছে...' : '🖨️ এখনই রিপ্রিন্ট করুন'}</span>
            </button>
          </div>

          {/* Feedback */}
          {feedback && (
            <div
              className={`p-3 rounded-xl text-xs sm:text-sm font-bold text-center border ${feedback.type === 'success'
                  ? 'bg-green-100 border-green-200 text-green-800'
                  : 'bg-red-100 border-red-200 text-red-800'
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
