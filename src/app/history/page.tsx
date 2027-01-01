'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  Phone,
  Search,
  RefreshCw,
  History,
} from 'lucide-react';
import { useJobStore } from '@/store/job.store';
import CustomerHistory, { type CustomerData } from '@/components/CustomerHistory';
import LoadingSpinner from '@/components/LoadingSpinner';
import OtpVerify from '@/components/OtpVerify';
import { isBdPhone, normalizePhone, searchJobs, storedSearchToken } from '@/lib/phoneSearch';
import { BackLink, DisabledHint, ErrorNotice, PageHeader } from '@/components/ui';

function HistoryPageContent() {
  const searchParams = useSearchParams();
  const kioskId = searchParams.get('kiosk');
  const queryPhone = searchParams.get('phone');

  const { customerPhone, setCustomerPhone } = useJobStore();
  const initialPhone = queryPhone || customerPhone || '';

  const [phoneInput, setPhoneInput] = useState(initialPhone);
  const [loading, setLoading] = useState(false);
  const [customerData, setCustomerData] = useState<CustomerData | null>(null);
  const [error, setError] = useState('');
  const [otpPhone, setOtpPhone] = useState('');

  const fetchHistory = async (phoneToFetch: string, token?: string) => {
    if (!phoneToFetch.trim()) return;
    // Phone history is OTP-gated on the backend.
    if (isBdPhone(phoneToFetch) && !token && !storedSearchToken(phoneToFetch)) {
      setOtpPhone(normalizePhone(phoneToFetch));
      setError('');
      return;
    }
    setOtpPhone('');
    setLoading(true);
    setError('');

    try {
      const res = await searchJobs(phoneToFetch.trim(), token);
      const data = res.data;

      if (data.type === 'customer' && data.customer) {
        setCustomerData(data.customer as unknown as CustomerData);
        setCustomerPhone(normalizePhone(phoneToFetch));
      } else {
        setError('এই মোবাইল নম্বরে কোনো কাজের ইতিহাস পাওয়া যায়নি।');
        setCustomerData(null);
      }
    } catch (err) {
      const e = err as Error & { status?: number };
      if (e.status === 401 && isBdPhone(phoneToFetch)) setOtpPhone(normalizePhone(phoneToFetch));
      setError(e.status === 401 ? 'কোড যাচাই করা দরকার।' : e.message || 'ইতিহাস লোড করতে সমস্যা হয়েছে।');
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
            <Phone className="w-5 h-5 text-primary-dark text-ink-500 absolute left-4 top-1/2 -translate-y-1/2" />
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

        {otpPhone && (
          <div className="mb-6">
            <OtpVerify phone={otpPhone} onVerified={(token) => fetchHistory(otpPhone, token)} />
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
