'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search,
  RefreshCw,
  AlertCircle,
  Clock,
  ArrowLeft,
  Sparkles,
  Phone,
  Ticket,
  User,
  CheckCircle,
} from 'lucide-react';
import Link from 'next/link';
import { apiClient } from '@/lib/apiClient';
import { useJobStore } from '@/store/job.store';
import PhotoJobResult from '@/components/PhotoJobResult';
import DesignJobResult from '@/components/DesignJobResult';
import CustomerHistory from '@/components/CustomerHistory';
import JobCard from '@/components/JobCard';
import LoadingSpinner from '@/components/LoadingSpinner';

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
        <Link
          href={`/${kioskId ? `?kiosk=${encodeURIComponent(kioskId)}` : ''}`}
          className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold text-[var(--color-primary)] hover:opacity-80 bg-white/70 border border-white/80 px-4 py-2 rounded-2xl backdrop-blur-md shadow-sm transition-all"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>হোম পেজে ফিরুন</span>
        </Link>

        {kioskId && (
          <span className="text-xs font-mono font-black bg-white/70 text-[var(--color-primary)] border border-white/80 px-3.5 py-1.5 rounded-full shadow-sm">
            Kiosk: {kioskId}
          </span>
        )}
      </div>

      {/* Hero Header */}
      <div className="text-center pt-2 pb-6">
        <div className="w-20 h-20 rounded-[2rem] bg-gradient-to-br from-[var(--color-primary)] to-[var(--color-secondary)] flex items-center justify-center mx-auto mb-4 shadow-xl shadow-green-900/15">
          <Search className="w-10 h-10 text-white" />
        </div>
        <h1 className="text-3xl sm:text-4xl font-black uppercase tracking-tighter mb-2">
          পুরনো কাজ ও <span className="text-[var(--color-accent)]">টোকেন সার্চ</span>
        </h1>
        <p className="text-[var(--color-text-dark)] opacity-70 text-sm max-w-md mx-auto font-bold">
          টোকেন নম্বর (PH / DS / DC / PR) অথবা আপনার ১১ ডিজিটের মোবাইল নম্বর দিন
        </p>
      </div>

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
              className="input-field !pl-12 font-mono text-base"
            />
            <Search className="w-5 h-5 text-[var(--color-primary)] opacity-60 absolute left-4 top-1/2 -translate-y-1/2" />
          </div>

          <button
            onClick={() => handleSearch()}
            disabled={loading || !query.trim()}
            className="btn-primary w-full mt-4 py-4 text-base"
          >
            {loading ? (
              <>
                <RefreshCw className="w-5 h-5 animate-spin" />
                <span>সার্ভারে খোঁজা হচ্ছে...</span>
              </>
            ) : (
              <>
                <Search className="w-5 h-5" />
                <span>সার্চ করুন (Search Now)</span>
              </>
            )}
          </button>

          {/* Quick Helper / Recents */}
          {recentTokens.length > 0 && (
            <div className="mt-5 pt-4 border-t border-[var(--color-primary)]/15 text-xs">
              <span className="text-[var(--color-text-dark)] opacity-60 font-bold uppercase tracking-wider block mb-2">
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
                    className="bg-white/70 hover:bg-white text-[var(--color-primary)] font-mono font-bold px-3 py-1.5 rounded-xl border border-white/80 shadow-sm transition-all"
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
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="mt-4 bg-red-50 border border-red-200 rounded-2xl p-4 text-center text-red-700 text-sm font-bold flex items-center justify-center gap-2"
          >
            <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0" />
            <span>{error}</span>
          </motion.div>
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
                      <h2 className="text-sm font-black uppercase tracking-wider text-[var(--color-primary)] mb-3 flex items-center gap-1.5">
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
                    <h2 className="text-sm font-black uppercase tracking-wider text-[var(--color-text-dark)] opacity-70">
                      একাধিক কাস্টমার পাওয়া গেছে, আপনার প্রোফাইল নির্বাচন করুন:
                    </h2>
                    {result.results.map((c: any) => (
                      <div
                        key={c.id}
                        onClick={() => {
                          setQuery(c.phone);
                          handleSearch(c.phone);
                        }}
                        className="glass-card hover:bg-white/60 p-4 cursor-pointer transition-all flex items-center justify-between"
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-2xl bg-[var(--color-primary)]/15 text-[var(--color-primary)] flex items-center justify-center font-bold">
                            <User className="w-5 h-5" />
                          </div>
                          <div>
                            <div className="font-extrabold text-[var(--color-text-dark)] text-sm">
                              {c.name || 'অজ্ঞাত কাস্টমার'}
                            </div>
                            <div className="text-xs text-[var(--color-text-dark)]/60 font-mono font-bold">
                              📱 {c.maskedPhone || c.phone}
                            </div>
                          </div>
                        </div>
                        <span className="text-xs text-[var(--color-primary)] font-black hover:underline">
                          ইতিহাস দেখুন →
                        </span>
                      </div>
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
