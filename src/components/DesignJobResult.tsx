'use client';

import React, { useState } from 'react';
import {
  Printer,
  Copy,
  Check,
  RefreshCw,
  Palette,
  Calendar,
  Layers,
  Sparkles,
  User,
  CheckCircle2,
} from 'lucide-react';
import { apiClient } from '@/lib/apiClient';

interface DesignJobResultProps {
  job: any;
  kioskId?: string | null;
  customer?: any;
}

export default function DesignJobResult({ job, kioskId, customer }: DesignJobResultProps) {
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
      const activeKiosk = kioskId || job.kioskId || 'KIOSK-01';
      await apiClient.post('/v1/search/reprint', {
        token: job.token,
        kioskId: activeKiosk,
        copyCount,
      });
      setFeedback({
        type: 'success',
        message: `✅ টোকেন ${job.token} সফলভাবে আবার প্রিন্ট কিউতে পাঠানো হয়েছে!`,
      });
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err.message || '❌ রিব্রিন্ট করতে সমস্যা হয়েছে।',
      });
    } finally {
      setReprinting(false);
    }
  };

  const previewImg = job.thumbnailPath
    ? job.thumbnailPath.startsWith('http')
      ? job.thumbnailPath
      : `${apiBase}/uploads/${job.thumbnailPath.replace(/^[/\\]+/, '')}`
    : null;

  return (
    <div className="bg-gray-900/90 rounded-3xl p-6 border border-gray-800 shadow-2xl backdrop-blur-md">
      {/* Header status */}
      <div className="flex items-center justify-between pb-4 border-b border-gray-800">
        <div className="flex items-center gap-2">
          <span className="text-xl">🎨</span>
          <span className="font-bold text-white text-base">Graphic Design Studio Record</span>
        </div>
        <span className="px-3 py-1 rounded-full text-xs font-bold bg-green-500/20 text-green-400 border border-green-500/30 flex items-center gap-1">
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>{job.status === 'COMPLETED' ? 'সম্পন্ন' : job.status}</span>
        </span>
      </div>

      <div className="mt-5 grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Preview */}
        <div className="flex flex-col items-center justify-center">
          <div className="w-48 h-56 rounded-2xl bg-gray-800 border-2 border-gray-700/60 overflow-hidden shadow-xl flex items-center justify-center relative">
            {previewImg ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={previewImg}
                alt="Design Preview"
                className="w-full h-full object-contain p-2"
              />
            ) : (
              <div className="text-gray-500 text-center p-4">
                <Palette className="w-12 h-12 mx-auto mb-2 text-orange-400" />
                <span className="text-xs">ডিজাইন টেমপ্লেট প্রিভিউ</span>
              </div>
            )}
          </div>
          <span className="text-[11px] text-gray-400 mt-2">ডিজাইন আউটপুট</span>
        </div>

        {/* Job Details */}
        <div className="md:col-span-2 flex flex-col justify-between space-y-4">
          {/* Token Card */}
          <div className="bg-gradient-to-r from-orange-950/80 to-pink-950/80 rounded-2xl p-4 border border-orange-500/30">
            <span className="text-[10px] font-bold tracking-widest uppercase text-orange-300 block mb-1">
              Token Number
            </span>
            <div className="flex items-center justify-between">
              <span className="text-2xl sm:text-3xl font-mono font-black text-white tracking-wider select-all">
                {job.token}
              </span>
              <button
                onClick={handleCopy}
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 active:scale-95 text-white border border-white/20"
                title="Copy Token"
              >
                {copied ? <Check className="w-4 h-4 text-green-400" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Specs Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div className="bg-gray-800/60 rounded-xl p-3 border border-gray-700/40">
              <span className="text-[10px] text-gray-400 font-bold block uppercase">ক্যাটেগরি</span>
              <span className="text-sm font-bold text-white mt-0.5 block truncate font-mono">
                {job.serviceType || job.templateId || 'DESIGN'}
              </span>
            </div>
            <div className="bg-gray-800/60 rounded-xl p-3 border border-gray-700/40">
              <span className="text-[10px] text-gray-400 font-bold block uppercase">পেপার টাইপ</span>
              <span className="text-sm font-bold text-white mt-0.5 block truncate">
                {job.paperType || 'ART CARD'}
              </span>
            </div>
            <div className="bg-gray-800/60 rounded-xl p-3 border border-gray-700/40">
              <span className="text-[10px] text-gray-400 font-bold block uppercase">মোট মূল্য</span>
              <span className="text-sm font-bold text-green-400 mt-0.5 block font-mono">
                ৳{job.totalAmount || 0}
              </span>
            </div>
            <div className="bg-gray-800/60 rounded-xl p-3 border border-gray-700/40">
              <span className="text-[10px] text-gray-400 font-bold block uppercase">তারিখ</span>
              <span className="text-xs font-semibold text-gray-200 mt-0.5 block">
                {new Date(job.createdAt).toLocaleDateString('bn-BD')}
              </span>
            </div>
            <div className="bg-gray-800/60 rounded-xl p-3 border border-gray-700/40">
              <span className="text-[10px] text-gray-400 font-bold block uppercase">রিপ্রিন্ট</span>
              <span className="text-sm font-bold text-orange-400 mt-0.5 block font-mono">
                {job.reprintCount || 0} বার
              </span>
            </div>
            <div className="bg-gray-800/60 rounded-xl p-3 border border-gray-700/40">
              <span className="text-[10px] text-gray-400 font-bold block uppercase">কিওস্ক</span>
              <span className="text-xs font-semibold text-gray-300 mt-0.5 block font-mono">
                {job.kioskId || kioskId || 'Auto'}
              </span>
            </div>
          </div>

          {customer && (
            <div className="flex items-center gap-2 text-xs text-gray-400 bg-gray-800/40 px-3 py-2 rounded-xl border border-gray-700/30">
              <User className="w-3.5 h-3.5 text-orange-400" />
              <span>{customer.name || 'কাস্টমার'}: </span>
              <span className="font-mono text-gray-200 font-semibold">
                {customer.maskedPhone || customer.phone}
              </span>
            </div>
          )}

          {/* Reprint Controls */}
          <div className="pt-2 flex flex-col sm:flex-row items-center gap-3">
            <div className="flex items-center gap-2 bg-gray-800 px-3 py-2 rounded-xl border border-gray-700 w-full sm:w-auto justify-between">
              <span className="text-xs text-gray-300 font-semibold">কপি:</span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setCopyCount(Math.max(1, copyCount - 1))}
                  className="w-6 h-6 rounded bg-gray-700 text-white font-bold flex items-center justify-center hover:bg-gray-600"
                >
                  -
                </button>
                <span className="w-6 text-center font-mono font-bold text-white text-sm">
                  {copyCount}
                </span>
                <button
                  onClick={() => setCopyCount(copyCount + 1)}
                  className="w-6 h-6 rounded bg-gray-700 text-white font-bold flex items-center justify-center hover:bg-gray-600"
                >
                  +
                </button>
              </div>
            </div>

            <button
              onClick={handleReprint}
              disabled={reprinting}
              className="flex-1 w-full bg-orange-600 hover:bg-orange-500 active:scale-95 text-white py-3 px-5 rounded-xl font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-orange-600/30 transition-all disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${reprinting ? 'animate-spin' : ''}`} />
              <span>{reprinting ? 'প্রিন্ট হচ্ছে...' : '🖨️ এখনই রিপ্রিন্ট করুন'}</span>
            </button>
          </div>

          {feedback && (
            <div
              className={`p-3 rounded-xl text-xs sm:text-sm font-bold text-center border ${
                feedback.type === 'success'
                  ? 'bg-green-950/80 border-green-500/50 text-green-300'
                  : 'bg-red-950/80 border-red-500/50 text-red-300'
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
