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
    <div className="min-h-screen bg-gray-950 text-white p-4 sm:p-6 pb-20">
      {/* Top Bar */}
      <div className="max-w-3xl mx-auto flex items-center justify-between py-2 mb-4">
        <Link
          href={`/${kioskId ? `?kiosk=${kioskId}` : ''}`}
          className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold text-gray-400 hover:text-white bg-gray-900 border border-gray-800 px-3.5 py-2 rounded-xl transition-all"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>হোম পেজে ফিরুন</span>
        </Link>

        <Link
          href={`/search${kioskId ? `?kiosk=${kioskId}` : ''}`}
          className="text-xs text-blue-400 font-bold hover:underline"
        >
          টোকেন দিয়ে খুঁজুন →
        </Link>
      </div>

      <div className="max-w-2xl mx-auto text-center pt-2 pb-6">
        <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-purple-600 to-indigo-600 flex items-center justify-center mx-auto mb-3 shadow-lg shadow-purple-600/30">
          <History className="w-8 h-8 text-white" />
        </div>
        <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
          কাস্টমার প্রিন্ট হিস্ট্রি
        </h1>
        <p className="text-gray-400 text-xs sm:text-sm mt-1 max-w-md mx-auto">
          আপনার পূর্বে প্রিন্ট করা সব ফাইল, ছবি ও ডিজাইন এক নজরে দেখুন ও এক ক্লিকে রিপ্রিন্ট করুন
        </p>
      </div>

      <div className="max-w-2xl mx-auto">
        {/* Phone Filter Box */}
        <div className="bg-gray-900/90 rounded-3xl p-4 sm:p-5 border border-gray-800 shadow-xl mb-6">
          <div className="relative">
            <input
              type="tel"
              value={phoneInput}
              onChange={(e) => setPhoneInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && fetchHistory(phoneInput)}
              placeholder="মোবাইল নম্বর লিখুন (01XXXXXXXXX)"
              className="w-full bg-gray-800 text-white rounded-2xl px-5 py-3.5 pl-12 text-sm sm:text-base font-mono border border-gray-700 focus:outline-none focus:border-purple-500"
            />
            <Phone className="w-5 h-5 text-gray-400 absolute left-4 top-1/2 -translate-y-1/2" />
          </div>

          <button
            onClick={() => fetchHistory(phoneInput)}
            disabled={loading || !phoneInput.trim()}
            className="w-full mt-3 bg-purple-600 hover:bg-purple-500 text-white rounded-2xl py-3.5 font-bold text-sm sm:text-base flex items-center justify-center gap-2 shadow-lg shadow-purple-600/30 active:scale-[0.99] transition-all disabled:opacity-50"
          >
            {loading ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>হিস্ট্রি লোড হচ্ছে...</span>
              </>
            ) : (
              <>
                <Search className="w-4 h-4" />
                <span>ইতিহাস দেখুন (Load History)</span>
              </>
            )}
          </button>
        </div>

        {error && (
          <div className="bg-red-950/70 border border-red-500/40 rounded-2xl p-4 text-center text-red-300 text-sm font-semibold mb-6 flex items-center justify-center gap-2">
            <AlertCircle className="w-4 h-4 text-red-400 flex-shrink-0" />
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
