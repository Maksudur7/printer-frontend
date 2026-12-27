'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search,
  RefreshCw,
  CheckCircle,
} from 'lucide-react';
import { useJobStore } from '@/store/job.store';
import PhotoJobResult from '@/components/PhotoJobResult';
import DesignJobResult from '@/components/DesignJobResult';
import CustomerHistory, { type CustomerData } from '@/components/CustomerHistory';
import JobCard, { templateJobItem } from '@/components/JobCard';
import LoadingSpinner from '@/components/LoadingSpinner';
import OtpVerify from '@/components/OtpVerify';
import { isBdPhone, normalizePhone, searchJobs, storedSearchToken, type SearchResult } from '@/lib/phoneSearch';
import { BackLink, ErrorNotice, PageHeader } from '@/components/ui';

function SearchPageContent() {
  const searchParams = useSearchParams();

  const kioskId = searchParams.get('kiosk');
  const initialQuery =
    searchParams.get('q') ||
    searchParams.get('token') ||
    searchParams.get('phone') ||
    '';

  const [query, setQuery] = useState(initialQuery);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<SearchResult | null>(null);
  const [error, setError] = useState('');
  const [otpPhone, setOtpPhone] = useState('');

  const { recentTokens, addRecentToken, setCustomerPhone } = useJobStore();

  const handleSearch = async (overrideQuery?: string, token?: string) => {
    const q = (overrideQuery !== undefined ? overrideQuery : query).trim();
    if (!q) return;

    // Phone history is OTP-gated on the backend; token search is not.
    if (isBdPhone(q) && !token && !storedSearchToken(q)) {
      setOtpPhone(normalizePhone(q));
      setError('');
      setResult(null);
      return;
    }
    setOtpPhone('');

    setLoading(true);
    setError('');
    setResult(null);

    try {
      const res = await searchJobs(q, token);
      const data = res.data;

      if (!data || data.type === 'not_found') {
        setError('কোনো তথ্য পাওয়া যায়নি। টোকেন নম্বর অথবা মোবাইল নম্বর যাচাই করে আবার চেষ্টা করুন।');
      } else {
        setResult(data);

        // Store history in zustand store
        if (data.token) {
          addRecentToken(data.token);
        }
        if (data.customer?.phone && isBdPhone(data.customer.phone)) {
          setCustomerPhone(normalizePhone(data.customer.phone));
        }
      }
    } catch (err) {
      const e = err as Error & { status?: number };
      const errMsg =
        e.status === 401 && isBdPhone(q)
          ? 'কোড যাচাই করা দরকার। আবার চেষ্টা করুন।'
          : e.message ||
            'সার্ভারে সংযোগ করতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।';
      if (e.status === 401 && isBdPhone(q)) setOtpPhone(normalizePhone(q));
      setError(errMsg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialQuery) {
      handleSearch(initialQuery);
    }
  }, [initialQuery]);

  return (
    <div className="w-full max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
      {/* Top Navigation */}
      <div className="flex items-center justify-between mb-6">
        <BackLink href={`/${kioskId ? `?kiosk=${encodeURIComponent(kioskId)}` : ''}`} />

      </div>

      {/* Hero Header */}
      <PageHeader icon={Search} title={<>পুরনো কাজ <span className="text-accent-dark">খুঁজুন</span></>} />

      {/* Search Input Box */}
      <div>
        <div className="glass-card p-6 sm:p-8">
          <div className="relative">
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
              placeholder="টোকেন (PH-20261119-XXXXXXXX)  অথবা  01XXXXXXXXX"
              className="input-field !pl-12 font-mono" aria-label="টোকেন বা মোবাইল নম্বর"
            />
            <Search className="w-5 h-5 text-primary-dark text-ink-500 absolute left-4 top-1/2 -translate-y-1/2" />
          </div>

          <button
            onClick={() => handleSearch()}
            disabled={loading || !query.trim()}
            className="btn-primary w-full mt-4 py-4 text-base"
          >
            {loading ? (
              <>
                <RefreshCw className="w-5 h-5 animate-spin" />
                <span>খোঁজা হচ্ছে…</span>
              </>
            ) : (
              <>
                <Search className="w-5 h-5" />
                <span>খুঁজুন</span>
              </>
            )}
          </button>

          

          {/* Quick Helper / Recents */}
          {recentTokens.length > 0 && (
            <div className="mt-5 pt-4 border-t border-primary/15 text-xs">
              <span className="text-text-dark text-ink-500 font-bold block mb-2">
                সাম্প্রতিক টোকেন:
              </span>
              <div className="flex flex-wrap gap-2">
                {recentTokens.slice(0, 5).map((tok) => (
                  <button
                    key={tok}
                    onClick={() => {
                      setQuery(tok);
                      handleSearch(tok);
                    }}
                    className="flex min-h-12 items-center bg-white hover:bg-white text-primary-dark font-mono font-bold px-3 rounded-xl border border-ink-200 shadow-sm transition-all"
                  >
                    {tok}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Error message */}
        {error && (
          <div className="mt-4"><ErrorNotice>{error}</ErrorNotice></div>
        )}

        {otpPhone && (
          <OtpVerify
            phone={otpPhone}
            onVerified={(token) => handleSearch(otpPhone, token)}
          />
        )}

        {/* Results Container */}
        <div className="mt-6">
          <AnimatePresence mode="wait">
            {result && (
              <motion.div
                key={result.type + (result.token || result.customer?.id || 'res')}
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.3 }}
              >
                {/* Result Type 1: Single Photo Job */}
                {result.type === 'photo' && (
                  <PhotoJobResult
                    job={result.job as never}
                    kioskId={kioskId}
                    customer={result.customer as unknown as CustomerData}
                  />
                )}

                {/* Result Type 2: Single Design Job */}
                {result.type === 'design' && (
                  <DesignJobResult
                    job={result.job as never}
                    kioskId={kioskId}
                    customer={result.customer as unknown as CustomerData}
                  />
                )}

                {/* Result Type 3: Single Document Job */}
                {result.type === 'document' && (
                  <div className="space-y-4">
                    <div className="glass-card p-6">
                      <h2 className="text-sm font-semibold text-primary-dark mb-3 flex items-center gap-1.5">
                        <CheckCircle className="w-4 h-4" />
                        <span>ডকুমেন্ট সার্ভিস রেকর্ড</span>
                      </h2>
                      <JobCard
                        job={{
                          id: result.job?.id ?? '',
                          token: result.job?.token ?? '',
                          type: 'document',
                          serviceType: result.job?.serviceType || 'DOCUMENT_SERVICE',
                          status: result.job?.status || 'COMPLETED',
                          createdAt: result.job?.createdAt ?? '',
                          totalAmount: result.job?.totalAmount,
                          reprintCount: result.job?.reprintCount || 0,
                          docType: result.job?.docType,
                          copyCount: result.job?.copyCount,
                          kioskId: result.job?.kioskId,
                        }}
                        kioskId={kioskId}
                      />
                    </div>
                  </div>
                )}

                {/* Template-library order (TP- token) */}
                {result.type === 'template' && result.job && (
                  <JobCard job={templateJobItem(result.job)} kioskId={kioskId} />
                )}

                {/* Result Type 4: Customer History (By Phone) */}
                {result.type === 'customer' && (
                  <CustomerHistory
                    customer={result.customer as unknown as CustomerData}
                    kioskId={kioskId}
                  />
                )}

              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense fallback={<LoadingSpinner fullPage message="লোড হচ্ছে..." />}>
      <SearchPageContent />
    </Suspense>
  );
}
