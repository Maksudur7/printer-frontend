'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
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
import { interpretReprintResponse } from '@/lib/reprint';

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
  const router = useRouter();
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
      const res = await apiClient.post('/v1/search/reprint', {
        token,
        kioskId: kioskId || '',
        copyCount: 1,
      });
      // Backend creates an unpaid reprint order: route to checkout
      // instead of claiming it queued (nothing prints before payment).
      const outcome = interpretReprintResponse(res.data, token);
      setReprintMessage(outcome.feedback.message);
      if (outcome.checkoutPath) {
        router.push(outcome.checkoutPath);
        return;
      }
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
      <div className="w-full max-w-md mx-auto px-4 py-8 sm:py-12 flex flex-col items-center">
        <motion.div
          initial={{ opacity: 0, scale: 0.9, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="w-full flex flex-col items-center"
        >
          {/* Animated Celebration Icon */}
          <div className="relative mb-4">
              <div className="w-20 h-20 rounded-[2rem] bg-gradient-to-br from-[var(--color-primary)] to-[var(--color-secondary)] flex items-center justify-center shadow-xl shadow-green-900/20">
                <CheckCircle2 className="w-10 h-10 text-white" />
              </div>
              <div className="absolute inset-0 rounded-[2rem] animate-ping bg-[var(--color-secondary)]/30 pointer-events-none" />
            </div>

              <h1 className="text-2xl sm:text-3xl font-black uppercase tracking-tight text-[var(--color-primary)] text-center">
                {title}
              </h1>
                <p className="text-[var(--color-text-dark)] opacity-70 text-sm mt-1 text-center font-bold">
                  {subtitle}
                </p>

                {/* Token Card */}
                  <div className="w-full mt-6 bg-gradient-to-br from-[var(--color-primary)] via-[#376e25] to-[#254f17] rounded-3xl p-6 border border-white/30 shadow-2xl text-center relative overflow-hidden text-white">
                    <div className="absolute top-0 right-0 w-32 h-32 bg-[var(--color-secondary)]/20 rounded-full blur-2xl pointer-events-none" />
                    <div className="absolute bottom-0 left-0 w-32 h-32 bg-[var(--color-accent)]/20 rounded-full blur-2xl pointer-events-none" />

                      <span className="inline-block text-[10px] font-black tracking-widest uppercase px-3 py-1 bg-white/20 text-[#9AD872] rounded-full border border-white/20 mb-3">
                        Your Pickup / Reprint Token
                      </span>

                      <div className="flex items-center justify-center gap-3 my-2">
                        <span className="text-3xl sm:text-4xl font-mono font-black text-white tracking-widest select-all">
                          {token}
                        </span>
                        <button
                          onClick={handleCopy}
                          title="Copy Token"
                          className="p-2.5 rounded-xl bg-white/20 hover:bg-white/30 active:scale-95 transition-all text-white border border-white/30"
                        >
                          {copied ? (
                <Check className="w-5 h-5 text-[#9AD872]" />
                          ) : (
                            <Copy className="w-5 h-5" />
                          )}
                        </button>
                      </div>

                        <p className="text-xs text-white/80 mt-2 font-bold">
                          এই টোকেন নম্বর দিয়ে ভবিষ্যতে যেকোনো সময় কিয়স্কে এক ক্লিকে রিপ্রিন্ট করতে পারবেন
                        </p>

                        {/* QR Code Container */}
                        <div className="mt-5 flex flex-col items-center">
                            <div className="p-3 bg-white rounded-2xl shadow-inner border border-gray-100">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={qrUrl}
                                alt={`Token QR for ${token}`}
                                className="w-28 h-28 object-contain rounded-lg"
                                loading="lazy"
                              />
                            </div>
                              <div className="flex items-center gap-1.5 text-[11px] text-white/70 mt-2 font-bold">
                                <QrCode className="w-3.5 h-3.5 text-[#9AD872]" />
                                <span>কিয়স্ক স্ক্যানার বা মোবাইলে স্ক্যান করুন</span>
                              </div>
                            </div>

                            {totalAmount && (
                                <div className="mt-4 pt-4 border-t border-white/20 flex justify-between items-center text-sm font-bold text-white px-2">
                                  <span>মোট পরিশোধিত:</span>
                                  <span className="text-[#9AD872] font-black text-xl font-mono">৳{totalAmount}</span>
                                </div>
          )}
                              </div>

        {/* Notice & Instructions */}
                                <div className="w-full glass-card p-5 mt-4 border-white/80 shadow-md text-left">
                                  <h3 className="font-black text-sm text-[var(--color-primary)] flex items-center gap-2 mb-3 uppercase tracking-wider">
                                    <ShieldCheck className="w-4 h-4 text-[var(--color-primary)]" />
                                    <span>জরুরী নির্দেশনা ও সুযোগ-সুবিধা</span>
                                  </h3>
                                    <ul className="space-y-2.5 text-xs sm:text-sm text-[var(--color-text-dark)]/80 font-bold">
                                      <li className="flex items-start gap-2">
                                        <Search className="w-4 h-4 text-[var(--color-primary)] flex-shrink-0 mt-0.5" />
                                        <span>টোকেন নম্বর অথবা মোবাইল নম্বর দিয়ে যেকোনো সময় সার্চ করুন</span>
                                      </li>
                                      <li className="flex items-start gap-2">
                                        <Printer className="w-4 h-4 text-[var(--color-primary)] flex-shrink-0 mt-0.5" />
                                        <span>রিপ্রিন্ট বাটনে চাপ দিলে তৎক্ষণাৎ কিয়স্ক প্রিন্টারে প্রিন্ট হবে</span>
                                      </li>
                                      <li className="flex items-start gap-2">
                                        <Calendar className="w-4 h-4 text-[var(--color-accent)] flex-shrink-0 mt-0.5" />
                                        <span>আপনার ফাইল ও ছবি ৩০ দিন পর্যন্ত সার্ভারে সুরক্ষিত সংরক্ষিত থাকবে</span>
                                      </li>
                                      {phone && (
                                        <li className="flex items-start gap-2">
                                          <Phone className="w-4 h-4 text-[var(--color-primary)] flex-shrink-0 mt-0.5" />
                                          <span>
                                            সংযুক্ত মোবাইল নম্বর:{' '}
                                            <span className="text-[var(--color-primary)] font-mono font-black">{phone}</span>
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
                                        ? 'bg-green-100 border-green-200 text-green-800'
                                        : reprintMessage.startsWith('💳')
                                          ? 'bg-amber-100 border-amber-200 text-amber-800'
                                          : 'bg-red-100 border-red-200 text-red-800'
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
            className="btn-primary flex-1 py-4 text-sm"
          >
            <RefreshCw className={`w-4 h-4 ${reprinting ? 'animate-spin' : ''}`} />
            <span>{reprinting ? 'প্রিন্ট হচ্ছে...' : 'আবার প্রিন্ট করুন'}</span>
          </button>

          {downloadUrl && (
            <a
              href={downloadUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-ghost flex-1 py-4 text-sm font-bold flex items-center justify-center gap-2"
            >
              <FileDown className="w-4 h-4 text-[var(--color-primary)]" />
              <span>ডাউনলোড কপি</span>
            </a>
          )}
        </div>

        <div className="w-full flex gap-3 mt-3">
          <Link
                                href={`/search${kioskId ? `?kiosk=${encodeURIComponent(kioskId)}` : ''}`}
                                className="btn-ghost flex-1 py-3 text-xs sm:text-sm font-bold flex items-center justify-center gap-2"
          >
                                <Search className="w-4 h-4 text-[var(--color-primary)]" />
                                <span>🔍 ইতিহাস দেখুন</span>
                              </Link>
                              <Link
                                href={`/${kioskId ? `?kiosk=${encodeURIComponent(kioskId)}` : ''}`}
                                className="btn-ghost flex-1 py-3 text-xs sm:text-sm font-bold flex items-center justify-center gap-2"
                              >
                                <Home className="w-4 h-4 text-[var(--color-primary)]" />
                                <span>🏠 হোম পেজ</span>
                              </Link>
                            </div>
                          </motion.div>
                        </div>
                        );
}
