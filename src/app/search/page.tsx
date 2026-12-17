'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search,
  RefreshCw,
  User,
  CheckCircle,
} from 'lucide-react';
import { apiClient } from '@/lib/apiClient';
import { useJobStore } from '@/store/job.store';
import PhotoJobResult from '@/components/PhotoJobResult';
import DesignJobResult from '@/components/DesignJobResult';
import CustomerHistory from '@/components/CustomerHistory';
import JobCard from '@/components/JobCard';
import LoadingSpinner from '@/components/LoadingSpinner';
import { BackLink, DisabledHint, ErrorNotice, PageHeader } from '@/components/ui';

function SearchPageContent() {
  const searchParams = useSearchParams();
  const router = useRouter();

  const kioskId = searchParams.get('kiosk');
  const initialQuery =
    searchParams.get('q') ||
    searchParams.get('token') ||
    searchParams.get('phone') ||
    '';

  const [query, setQuery] = useState(initialQuery);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState('');

  const { recentTokens, addRecentToken, setCustomerPhone } = useJobStore();

  const handleSearch = async (overrideQuery?: string) => {
    const q = (overrideQuery !== undefined ? overrideQuery : query).trim();
    if (!q) return;

    setLoading(true);
    setError('');
    setResult(null);

    try {
      const res = await apiClient.get(`/v1/search?q=${encodeURIComponent(q)}`);
      const data = res.data;

      if (!data || data.type === 'not_found') {
        setError('কোনো তথ্য পাওয়া যায়নি। টোকেন নম্বর অথবা মোবাইল নম্বর যাচাই করে আবার চেষ্টা করুন।');
      } else {
        setResult(data);

        // Store history in zustand store
        if (data.token) {
          addRecentToken(data.token);
        }
        if (data.customer?.phone) {
          setCustomerPhone(data.customer.phone);
        }
      }
    } catch (err: any) {
      const errMsg =
        err.message ||
        'সার্ভারে সংযোগ করতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।';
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

        {kioskId && (
          <span className="text-xs font-mono font-black bg-white/70 text-primary-dark border border-white/80 px-3.5 py-1.5 rounded-full shadow-sm">
            দোকান: {kioskId}
          </span>
        )}
      </div>

      {/* Hero Header */}
      <PageHeader icon={Search} title={<>পুরনো কাজ <span className="text-accent-dark">খুঁজুন</span></>}
        subtitle="টোকেন নম্বর অথবা আপনার ১১ ডিজিটের মোবাইল নম্বর দিন" />

      {/* Search Input Box */}
      <div>
        <div className="glass-card p-6 sm:p-8">
          <div className="relative">
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
              placeholder="PH-20261119-XXXX  অথবা  01XXXXXXXXX"
              className="input-field !pl-12 font-mono" aria-label="টোকেন বা মোবাইল নম্বর"
            />
            <Search className="w-5 h-5 text-primary-dark opacity-60 absolute left-4 top-1/2 -translate-y-1/2" />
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

          {!loading && !query.trim() && <DisabledHint>আগে টোকেন বা মোবাইল নম্বর লিখুন।</DisabledHint>}

          {/* Quick Helper / Recents */}
          {recentTokens.length > 0 && (
            <div className="mt-5 pt-4 border-t border-primary/15 text-xs">
              <span className="text-text-dark opacity-60 font-bold uppercase block mb-2">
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
                    className="flex min-h-12 items-center bg-white/70 hover:bg-white text-primary-dark font-mono font-bold px-3 rounded-xl border border-white/80 shadow-sm transition-all"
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
                    job={result.job}
                    kioskId={kioskId}
                    customer={result.customer}
                  />
                )}

                {/* Result Type 2: Single Design Job */}
                {result.type === 'design' && (
                  <DesignJobResult
                    job={result.job}
                    kioskId={kioskId}
                    customer={result.customer}
                  />
                )}

                {/* Result Type 3: Single Document Job */}
                {result.type === 'document' && (
                  <div className="space-y-4">
                    <div className="glass-card p-6">
                      <h2 className="text-sm font-black uppercase text-primary-dark mb-3 flex items-center gap-1.5">
                        <CheckCircle className="w-4 h-4" />
                        <span>ডকুমেন্ট সার্ভিস রেকর্ড</span>
                      </h2>
                      <JobCard
                        job={{
                          id: result.job.id,
                          token: result.job.token,
                          type: 'document',
                          serviceType: result.job.serviceType || 'DOCUMENT_SERVICE',
                          status: result.job.status || 'COMPLETED',
                          createdAt: result.job.createdAt,
                          totalAmount: result.job.totalAmount,
                          reprintCount: result.job.reprintCount || 0,
                          docType: result.job.docType,
                          copyCount: result.job.copyCount,
                          kioskId: result.job.kioskId,
                        }}
                        kioskId={kioskId}
                      />
                    </div>
                  </div>
                )}

                {/* Result Type 4: Customer History (By Phone) */}
                {result.type === 'customer' && (
                  <CustomerHistory
                    customer={result.customer}
                    kioskId={kioskId}
                  />
                )}

                {/* Result Type 5: Customer List (Name Search match) */}
                {result.type === 'customer_list' && (
                  <div className="space-y-3">
                    <h2 className="text-sm font-black uppercase text-text-dark opacity-70">
                      একাধিক কাস্টমার পাওয়া গেছে, আপনার প্রোফাইল নির্বাচন করুন:
                    </h2>
                    {result.results.map((c: any) => (
                      <button
                        type="button"
                        key={c.id}
                        onClick={() => {
                          setQuery(c.phone);
                          handleSearch(c.phone);
                        }}
                        className="glass-card hover:bg-white/60 p-4 w-full text-left transition-all flex items-center justify-between min-h-12"
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-2xl bg-primary/15 text-primary-dark flex items-center justify-center font-bold">
                            <User className="w-5 h-5" />
                          </div>
                          <div>
                            <div className="font-extrabold text-text-dark text-sm">
                              {c.name || 'অজ্ঞাত কাস্টমার'}
                            </div>
                            <div className="text-xs text-text-dark/75 font-mono font-bold">
                              📱 {c.maskedPhone || c.phone}
                            </div>
                          </div>
                        </div>
                        <span className="text-xs text-primary-dark font-black hover:underline">
                          ইতিহাস দেখুন →
                        </span>
                      </button>
                    ))}
                  </div>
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
