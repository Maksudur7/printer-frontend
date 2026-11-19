'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
  CheckCircle2,
  Copy,
  Check,
  Printer,
  Search,
  Home,
  QrCode,
  Calendar,
  Phone,
  ShieldCheck,
  RefreshCw,
  FileDown,
} from 'lucide-react';
import { apiClient } from '@/lib/apiClient';

interface TokenSuccessScreenProps {
  token: string;
  phone?: string | null;
  kioskId?: string | null;
  title?: string;
  subtitle?: string;
  jobType?: 'photo' | 'design' | 'document' | 'print';
  totalAmount?: number;
  downloadUrl?: string;
  onReprint?: () => void;
}

export default function TokenSuccessScreen({
  token,
  phone,
  kioskId,
  title = 'অর্ডার সফল হয়েছে!',
  subtitle = 'আপনার প্রিন্ট রিকোয়েস্ট সফলভাবে জমা হয়েছে',
  jobType,
  totalAmount,
  downloadUrl,
  onReprint,
}: TokenSuccessScreenProps) {
  const [copied, setCopied] = useState(false);
  const [reprinting, setReprinting] = useState(false);
  const [reprintMessage, setReprintMessage] = useState<string | null>(null);

  const apiBase =
    process.env.NEXT_PUBLIC_API_URL ||
    process.env.NEXT_PUBLIC_API ||
    'http://localhost:5000';

  const handleCopy = () => {
    if (!token) return;
    navigator.clipboard.writeText(token);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleReprint = async () => {
    if (onReprint) {
      onReprint();
      return;
    }
    if (!token) return;
    setReprinting(true);
    setReprintMessage(null);
    try {
      await apiClient.post('/v1/search/reprint', {
        token,
        kioskId: kioskId || 'KIOSK-01',
        copyCount: 1,
      });
      setReprintMessage('✅ টোকেন আবার সফলভাবে প্রিন্ট কিউতে পাঠানো হয়েছে!');
    } catch (err: any) {
      setReprintMessage(
        err.message || '❌ রিব্রিন্ট করতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।'
      );
    } finally {
      setReprinting(false);
    }
  };

  const qrUrl = `${apiBase}/v1/qr?text=${encodeURIComponent(token)}`;

  return (
    <div className="min-h-screen bg-gradient-to-b from-gray-950 via-gray-900 to-black text-white flex flex-col items-center justify-center p-4 sm:p-6">
      <motion.div
        initial={{ opacity: 0, scale: 0.9, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="w-full max-w-md flex flex-col items-center"
      >
        {/* Animated Celebration Icon */}
        <div className="relative mb-4">
          <div className="w-20 h-20 rounded-full bg-green-500/20 border-2 border-green-500/40 flex items-center justify-center shadow-lg shadow-green-500/20">
            <CheckCircle2 className="w-12 h-12 text-green-400" />
          </div>
          <div className="absolute inset-0 rounded-full animate-ping bg-green-500/10 pointer-events-none" />
        </div>

        <h1 className="text-2xl sm:text-3xl font-extrabold text-white text-center tracking-tight">
          {title}
        </h1>
        <p className="text-gray-400 text-sm mt-1 text-center font-medium">
          {subtitle}
        </p>

        {/* Token Card */}
        <div className="w-full mt-6 bg-gradient-to-br from-blue-950 via-indigo-950 to-purple-950 rounded-3xl p-6 border border-blue-500/40 shadow-2xl shadow-blue-500/10 text-center relative overflow-hidden">
          <div className="absolute top-0 right-0 w-32 h-32 bg-blue-500/10 rounded-full blur-2xl pointer-events-none" />
          <div className="absolute bottom-0 left-0 w-32 h-32 bg-purple-500/10 rounded-full blur-2xl pointer-events-none" />

          <span className="inline-block text-[11px] font-bold tracking-widest uppercase px-3 py-1 bg-blue-500/20 text-blue-300 rounded-full border border-blue-400/30 mb-3">
            Your Pickup / Reprint Token
          </span>

          <div className="flex items-center justify-center gap-3 my-2">
            <span className="text-3xl sm:text-4xl font-mono font-black text-white tracking-widest select-all">
              {token}
            </span>
            <button
              onClick={handleCopy}
              title="Copy Token"
              className="p-2.5 rounded-xl bg-white/10 hover:bg-white/20 active:scale-95 transition-all text-white border border-white/20"
            >
              {copied ? (
                <Check className="w-5 h-5 text-green-400" />
              ) : (
                <Copy className="w-5 h-5" />
              )}
            </button>
          </div>

          <p className="text-xs text-blue-200/80 mt-2 font-medium">
            এই টোকেন নম্বর দিয়ে ভবিষ্যতে যেকোনো সময় কিয়স্কে এক ক্লিকে রিপ্রিন্ট করতে পারবেন
          </p>

          {/* QR Code Container */}
          <div className="mt-5 flex flex-col items-center">
            <div className="p-3 bg-white rounded-2xl shadow-inner border border-gray-200">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={qrUrl}
                alt={`Token QR for ${token}`}
                className="w-28 h-28 object-contain rounded-lg"
                loading="lazy"
              />
            </div>
            <div className="flex items-center gap-1.5 text-[11px] text-gray-400 mt-2">
              <QrCode className="w-3.5 h-3.5 text-blue-400" />
              <span>কিয়স্ক স্ক্যানার বা মোবাইলে স্ক্যান করুন</span>
            </div>
          </div>

          {totalAmount && (
            <div className="mt-4 pt-4 border-t border-white/10 flex justify-between items-center text-sm font-semibold text-gray-200 px-2">
              <span>মোট পরিশোধিত:</span>
              <span className="text-green-400 font-bold text-lg font-mono">৳{totalAmount}</span>
            </div>
          )}
        </div>

        {/* Notice & Instructions */}
        <div className="w-full bg-gray-900/90 rounded-2xl p-5 mt-4 border border-gray-800 shadow-lg text-left">
          <h3 className="font-bold text-sm text-gray-200 flex items-center gap-2 mb-3">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <span>জরুরী নির্দেশনা ও সুযোগ-সুবিধা</span>
          </h3>
          <ul className="space-y-2 text-xs sm:text-sm text-gray-300">
            <li className="flex items-start gap-2">
              <Search className="w-4 h-4 text-blue-400 flex-shrink-0 mt-0.5" />
              <span>টোকেন নম্বর অথবা মোবাইল নম্বর দিয়ে যেকোনো সময় সার্চ করুন</span>
            </li>
            <li className="flex items-start gap-2">
              <Printer className="w-4 h-4 text-indigo-400 flex-shrink-0 mt-0.5" />
              <span>রিপ্রিন্ট বাটনে চাপ দিলে তৎক্ষণাৎ কিয়স্ক প্রিন্টারে প্রিন্ট হবে</span>
            </li>
            <li className="flex items-start gap-2">
              <Calendar className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />
              <span>আপনার ফাইল ও ছবি ৩০ দিন পর্যন্ত সার্ভারে সুরক্ষিত সংরক্ষিত থাকবে</span>
            </li>
            {phone && (
              <li className="flex items-start gap-2">
                <Phone className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" />
                <span>
                  সংযুক্ত মোবাইল নম্বর:{' '}
                  <span className="text-blue-400 font-mono font-bold">{phone}</span>
                </span>
              </li>
            )}
          </ul>
        </div>

        {/* Reprint Toast Message */}
        {reprintMessage && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className={`w-full mt-3 p-3.5 rounded-xl text-xs sm:text-sm text-center font-bold border ${
              reprintMessage.startsWith('✅')
                ? 'bg-green-950/80 border-green-500/50 text-green-300'
                : 'bg-red-950/80 border-red-500/50 text-red-300'
            }`}
          >
            {reprintMessage}
          </motion.div>
        )}

        {/* Action Buttons */}
        <div className="w-full flex flex-col sm:flex-row gap-3 mt-5">
          <button
            onClick={handleReprint}
            disabled={reprinting}
            className="flex-1 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white rounded-xl py-3.5 px-4 font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-blue-600/30 active:scale-95 transition-all disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${reprinting ? 'animate-spin' : ''}`} />
            <span>{reprinting ? 'প্রিন্ট হচ্ছে...' : 'আবার প্রিন্ট করুন'}</span>
          </button>

          {downloadUrl && (
            <a
              href={downloadUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 bg-gray-800 hover:bg-gray-700 text-white rounded-xl py-3.5 px-4 font-bold text-sm flex items-center justify-center gap-2 border border-gray-700 active:scale-95 transition-all"
            >
              <FileDown className="w-4 h-4 text-purple-400" />
              <span>ডাউনলোড কপি</span>
            </a>
          )}
        </div>

        <div className="w-full flex gap-3 mt-3">
          <Link
            href={`/search${kioskId ? `?kiosk=${kioskId}` : ''}`}
            className="flex-1 bg-gray-800 hover:bg-gray-700 text-white rounded-xl py-3 px-4 font-bold text-xs sm:text-sm flex items-center justify-center gap-2 border border-gray-700 active:scale-95 transition-all text-center"
          >
            <Search className="w-4 h-4 text-blue-400" />
            <span>🔍 ইতিহাস দেখুন</span>
          </Link>
          <Link
            href={`/${kioskId ? `?kiosk=${kioskId}` : ''}`}
            className="flex-1 bg-gray-800 hover:bg-gray-700 text-white rounded-xl py-3 px-4 font-bold text-xs sm:text-sm flex items-center justify-center gap-2 border border-gray-700 active:scale-95 transition-all text-center"
          >
            <Home className="w-4 h-4 text-green-400" />
            <span>🏠 হোম পেজ</span>
          </Link>
        </div>
      </motion.div>
    </div>
  );
}
