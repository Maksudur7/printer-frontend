'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
  Clock,
  Phone,
  ArrowLeft,
  Search,
  RefreshCw,
  AlertCircle,
  History,
} from 'lucide-react';
import { apiClient } from '@/lib/apiClient';
import { useJobStore } from '@/store/job.store';
import CustomerHistory from '@/components/CustomerHistory';
import LoadingSpinner from '@/components/LoadingSpinner';

function HistoryPageContent() {
  const searchParams = useSearchParams();
  const kioskId = searchParams.get('kiosk');
  const queryPhone = searchParams.get('phone');

  const { customerPhone, setCustomerPhone } = useJobStore();
  const initialPhone = queryPhone || customerPhone || '';

  const [phoneInput, setPhoneInput] = useState(initialPhone);
  const [loading, setLoading] = useState(false);
  const [customerData, setCustomerData] = useState<any>(null);
  const [error, setError] = useState('');

  const fetchHistory = async (phoneToFetch: string) => {
    if (!phoneToFetch.trim()) return;
    setLoading(true);
    setError('');

    try {
      const res = await apiClient.get(`/v1/search?q=${encodeURIComponent(phoneToFetch.trim())}`);
      const data = res.data;

      if (data.type === 'customer' && data.customer) {
        setCustomerData(data.customer);
        setCustomerPhone(phoneToFetch.trim());
      } else {
        setError('এই মোবাইল নম্বরে কোনো কাজের ইতিহাস পাওয়া যায়নি।');
        setCustomerData(null);
      }
    } catch (err: any) {
      setError(err.message || 'ইতিহাস লোড করতে সমস্যা হয়েছে।');
      setCustomerData(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialPhone) {
      fetchHistory(initialPhone);
    }
  }, [initialPhone]);

  return (
    <div className="w-full max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
      {/* Top Bar */}
      <div className="flex items-center justify-between mb-6">
        <Link
          href={`/${kioskId ? `?kiosk=${encodeURIComponent(kioskId)}` : ''}`}
          className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold text-[var(--color-primary)] hover:opacity-80 bg-white/70 border border-white/80 px-4 py-2 rounded-2xl backdrop-blur-md shadow-sm transition-all"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>হোম পেজে ফিরুন</span>
        </Link>

        <Link
          href={`/search${kioskId ? `?kiosk=${encodeURIComponent(kioskId)}` : ''}`}
          className="text-xs font-black text-[var(--color-primary)] hover:underline bg-white/60 px-3.5 py-1.5 rounded-full border border-white/70 shadow-sm"
        >
          টোকেন দিয়ে খুঁজুন →
        </Link>
      </div>

      <div className="text-center pt-2 pb-6">
        <div className="w-20 h-20 rounded-[2rem] bg-gradient-to-br from-[var(--color-primary)] to-[var(--color-secondary)] flex items-center justify-center mx-auto mb-4 shadow-xl shadow-green-900/15">
          <History className="w-10 h-10 text-white" />
        </div>
        <h1 className="text-3xl sm:text-4xl font-black uppercase tracking-tighter mb-2">
          কাস্টমার <span className="text-[var(--color-accent)]">প্রিন্ট হিস্ট্রি</span>
        </h1>
        <p className="text-[var(--color-text-dark)] opacity-70 text-sm max-w-md mx-auto font-bold">
          আপনার পূর্বে প্রিন্ট করা সব ফাইল, ছবি ও ডিজাইন এক নজরে দেখুন ও এক ক্লিকে রিপ্রিন্ট করুন
        </p>
      </div>

      <div>
        {/* Phone Filter Box */}
        <div className="glass-card p-6 sm:p-8 mb-6">
          <div className="relative">
            <input
              type="tel"
              value={phoneInput}
              onChange={(e) => setPhoneInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && fetchHistory(phoneInput)}
              placeholder="মোবাইল নম্বর লিখুন (01XXXXXXXXX)"
              className="input-field !pl-12 font-mono text-base"
            />
            <Phone className="w-5 h-5 text-[var(--color-primary)] opacity-60 absolute left-4 top-1/2 -translate-y-1/2" />
          </div>

          <button
            onClick={() => fetchHistory(phoneInput)}
            disabled={loading || !phoneInput.trim()}
            className="btn-primary w-full mt-4 py-4 text-base"
          >
            {loading ? (
              <>
                <RefreshCw className="w-5 h-5 animate-spin" />
                <span>হিস্ট্রি লোড হচ্ছে...</span>
              </>
            ) : (
              <>
                <Search className="w-5 h-5" />
                <span>ইতিহাস দেখুন (Load History)</span>
              </>
            )}
          </button>
        </div>

        {error && (
          <div className="bg-red-50 border border-red-200 rounded-2xl p-4 text-center text-red-700 text-sm font-bold mb-6 flex items-center justify-center gap-2">
            <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {customerData && (
          <motion.div
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
          >
            <CustomerHistory customer={customerData} kioskId={kioskId} />
          </motion.div>
        )}
      </div>
    </div>
  );
}

export default function HistoryPage() {
  return (
    <Suspense fallback={<LoadingSpinner fullPage message="লোড হচ্ছে..." />}>
      <HistoryPageContent />
    </Suspense>
  );
}
