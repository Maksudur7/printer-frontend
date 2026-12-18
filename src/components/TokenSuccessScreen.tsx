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
import { env } from '@/lib/env';
import { idempotencyHeaders, useOrderAttempt } from '@/lib/idempotency';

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
  totalAmount,
  downloadUrl,
  onReprint,
}: TokenSuccessScreenProps) {
  const router = useRouter();
  const [copied, setCopied] = useState(false);
  const [reprinting, setReprinting] = useState(false);
  const attempt = useOrderAttempt();
  const [reprintMessage, setReprintMessage] = useState<string | null>(null);

  const apiBase = env.API_URL;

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
    if (!attempt.lock()) return; // double-tap guard
    setReprinting(true);
    setReprintMessage(null);
    try {
      const clientRequestId = attempt.keyFor(`${token}:${kioskId || ''}:1`);
      const res = await apiClient.post('/v1/search/reprint', {
        token,
        kioskId: kioskId || '',
        copyCount: 1,
        clientRequestId,
      }, { headers: idempotencyHeaders(clientRequestId) });
      // Backend creates an unpaid reprint order: route to checkout
      // instead of claiming it queued (nothing prints before payment).
      const outcome = interpretReprintResponse(res.data, token);
      setReprintMessage(outcome.feedback.message);
      if (outcome.checkoutPath) {
        router.push(outcome.checkoutPath);
        return;
      }
    } catch (err) {
      setReprintMessage(
        (err instanceof Error ? err.message : '') || '❌ রিব্রিন্ট করতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।'
      );
    } finally {
      attempt.unlock();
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
              <div className="w-20 h-20 rounded-xl bg-primary flex items-center justify-center shadow-lg ">
                <CheckCircle2 className="w-10 h-10 text-white" />
              </div>
              <div className="absolute inset-0 rounded-xl animate-ping bg-secondary/30 pointer-events-none" />
            </div>

              <h1 className="text-2xl sm:text-3xl font-black uppercase tracking-tight text-primary-dark text-center">
                {title}
              </h1>
                <p className="text-text-dark opacity-70 text-sm mt-1 text-center font-bold">
                  {subtitle}
                </p>

                {/* Token Card */}
                  <div className="w-full mt-6 bg-primary rounded-2xl p-6 border border-ink-100 shadow-lg text-center relative overflow-hidden text-white">
                    <div className="absolute top-0 right-0 w-32 h-32 bg-secondary/20 rounded-full blur-2xl pointer-events-none" />
                    <div className="absolute bottom-0 left-0 w-32 h-32 bg-accent/20 rounded-full blur-2xl pointer-events-none" />

                      <span className="inline-block text-xs font-black uppercase px-3 py-1 bg-white/20 text-secondary rounded-full border border-white/20 mb-3">
                        টোকেন নম্বর
                      </span>

                      <div className="flex items-center justify-center gap-3 my-2">
                        <span className="text-3xl sm:text-4xl font-mono font-black text-white select-all">
                          {token}
                        </span>
                        <button
                          onClick={handleCopy}
                          title="টোকেন কপি করুন" aria-label="টোকেন কপি করুন"
                          className="p-2.5 rounded-xl bg-white/20 hover:bg-white/30 active:scale-95 transition-all text-white border border-ink-100"
                        >
                          {copied ? (
                <Check className="w-5 h-5 text-secondary" />
                          ) : (
                            <Copy className="w-5 h-5" />
                          )}
                        </button>
                      </div>

                        <p className="text-xs text-white/80 mt-2 font-bold">
                          এই টোকেন দিয়ে পরে আবার প্রিন্টের অর্ডার করতে পারবেন (পেমেন্টের পর প্রিন্ট হবে)
                        </p>

                        {/* QR Code Container */}
                        <div className="mt-5 flex flex-col items-center">
                            <div className="p-3 bg-white rounded-2xl shadow-inner border border-ink-100">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={qrUrl}
                                alt={`Token QR for ${token}`}
                                className="w-28 h-28 object-contain rounded-lg"
                                loading="lazy"
                              />
                            </div>
                              <div className="flex items-center gap-1.5 text-xs text-white/70 mt-2 font-bold">
                                <QrCode className="w-3.5 h-3.5 text-secondary" />
                                <span>কিয়স্ক স্ক্যানার বা মোবাইলে স্ক্যান করুন</span>
                              </div>
                            </div>

                            {totalAmount && (
                                <div className="mt-4 pt-4 border-t border-white/20 flex justify-between items-center text-sm font-bold text-white px-2">
                                  <span>মোট</span>
                                  <span className="text-secondary font-black text-xl font-mono">৳{totalAmount}</span>
                                </div>
          )}
                              </div>

        {/* Notice & Instructions */}
                                <div className="w-full glass-card p-5 mt-4 border-white/80 shadow-md text-left">
                                  <h3 className="font-black text-sm text-primary-dark flex items-center gap-2 mb-3 uppercase">
                                    <ShieldCheck className="w-4 h-4 text-primary-dark" />
                                    <span>জরুরী নির্দেশনা ও সুযোগ-সুবিধা</span>
                                  </h3>
                                    <ul className="space-y-2.5 text-xs sm:text-sm text-text-dark/80 font-bold">
                                      <li className="flex items-start gap-2">
                                        <Search className="w-4 h-4 text-primary-dark flex-shrink-0 mt-0.5" />
                                        <span>টোকেন নম্বর অথবা মোবাইল নম্বর দিয়ে যেকোনো সময় সার্চ করুন</span>
                                      </li>
                                      <li className="flex items-start gap-2">
                                        <Printer className="w-4 h-4 text-primary-dark flex-shrink-0 mt-0.5" />
                                        <span>আবার প্রিন্ট চাইলে দাম দেখে পেমেন্ট করলেই প্রিন্ট হবে</span>
                                      </li>
                                      <li className="flex items-start gap-2">
                                        <Calendar className="w-4 h-4 text-accent-dark flex-shrink-0 mt-0.5" />
                                        <span>টোকেনটি রেখে দিন — পরে আবার প্রিন্ট করতে লাগবে</span>
                                      </li>
                                      {phone && (
                                        <li className="flex items-start gap-2">
                                          <Phone className="w-4 h-4 text-primary-dark flex-shrink-0 mt-0.5" />
                                          <span>
                                            সংযুক্ত মোবাইল নম্বর:{' '}
                                            <span className="text-primary-dark font-mono font-black">{phone}</span>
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
                                        ? 'bg-secondary/30 border-secondary/60 text-primary-dark'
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
            className="btn-primary min-h-14 flex-1"
          >
            <RefreshCw className={`w-4 h-4 ${reprinting ? 'animate-spin' : ''}`} />
            <span>{reprinting ? 'পাঠানো হচ্ছে…' : 'আবার প্রিন্ট করুন'}</span>
          </button>

          {downloadUrl && (
            <a
              href={downloadUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-ghost min-h-14 flex-1"
            >
              <FileDown className="w-4 h-4 text-primary-dark" />
              <span>ডাউনলোড কপি</span>
            </a>
          )}
        </div>

        <div className="w-full flex gap-3 mt-3">
          <Link
                                href={`/search${kioskId ? `?kiosk=${encodeURIComponent(kioskId)}` : ''}`}
                                className="btn-ghost flex-1"
          >
                                <Search className="w-4 h-4 text-primary-dark" />
                                <span>🔍 ইতিহাস দেখুন</span>
                              </Link>
                              <Link
                                href={`/${kioskId ? `?kiosk=${encodeURIComponent(kioskId)}` : ''}`}
                                className="btn-ghost flex-1"
                              >
                                <Home className="w-4 h-4 text-primary-dark" />
                                <span>🏠 হোম পেজ</span>
                              </Link>
                            </div>
                          </motion.div>
                        </div>
                        );
}
