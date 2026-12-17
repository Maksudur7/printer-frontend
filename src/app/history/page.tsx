'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
  Phone,
  Search,
  RefreshCw,
  History,
} from 'lucide-react';
import { apiClient } from '@/lib/apiClient';
import { useJobStore } from '@/store/job.store';
import CustomerHistory from '@/components/CustomerHistory';
import LoadingSpinner from '@/components/LoadingSpinner';
import { BackLink, DisabledHint, ErrorNotice, PageHeader } from '@/components/ui';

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
        <BackLink href={`/${kioskId ? `?kiosk=${encodeURIComponent(kioskId)}` : ''}`} />

        <Link
          href={`/search${kioskId ? `?kiosk=${encodeURIComponent(kioskId)}` : ''}`}
          className="flex min-h-12 items-center text-sm font-black text-primary-dark bg-white/60 px-4 rounded-full border border-white/70 shadow-sm"
        >
          টোকেন দিয়ে খুঁজুন →
        </Link>
      </div>

      <PageHeader icon={History} title={<>আপনার <span className="text-accent-dark">প্রিন্টের ইতিহাস</span></>}
        subtitle="মোবাইল নম্বর দিন — আগের সব প্রিন্ট দেখুন, দরকার হলে আবার প্রিন্ট করুন" />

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
              className="input-field !pl-12 font-mono" aria-label="মোবাইল নম্বর"
            />
            <Phone className="w-5 h-5 text-primary-dark opacity-60 absolute left-4 top-1/2 -translate-y-1/2" />
          </div>

          <button
            onClick={() => fetchHistory(phoneInput)}
            disabled={loading || !phoneInput.trim()}
            className="btn-primary w-full mt-4 py-4 text-base"
          >
            {loading ? (
              <>
                <RefreshCw className="w-5 h-5 animate-spin" />
                <span>লোড হচ্ছে…</span>
              </>
            ) : (
              <>
                <Search className="w-5 h-5" />
                <span>ইতিহাস দেখুন</span>
              </>
            )}
          </button>
          {!loading && !phoneInput.trim() && <DisabledHint>আগে মোবাইল নম্বর লিখুন।</DisabledHint>}
        </div>

        {error && (
          <div className="mb-6"><ErrorNotice>{error}</ErrorNotice></div>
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
