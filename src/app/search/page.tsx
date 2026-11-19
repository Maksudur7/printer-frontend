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
    <div className="min-h-screen bg-gray-950 text-white p-4 sm:p-6 pb-20">
      {/* Top Navigation */}
      <div className="max-w-3xl mx-auto flex items-center justify-between py-2 mb-4">
        <Link
          href={`/${kioskId ? `?kiosk=${kioskId}` : ''}`}
          className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold text-gray-400 hover:text-white bg-gray-900 border border-gray-800 px-3.5 py-2 rounded-xl transition-all"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>হোম পেজে ফিরুন</span>
        </Link>

        {kioskId && (
          <span className="text-[11px] font-mono font-bold bg-blue-950/60 text-blue-300 border border-blue-800 px-3 py-1 rounded-full">
            Kiosk: {kioskId}
          </span>
        )}
      </div>

      {/* Hero Header */}
      <div className="max-w-2xl mx-auto text-center pt-2 pb-6">
        <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-600 flex items-center justify-center mx-auto mb-3 shadow-lg shadow-blue-600/30">
          <Search className="w-8 h-8 text-white" />
        </div>
        <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
          পুরনো কাজ ও টোকেন সার্চ
        </h1>
        <p className="text-gray-400 text-xs sm:text-sm mt-1.5 max-w-md mx-auto">
          টোকেন নম্বর (PH / DS / DC / PR) অথবা আপনার ১১ ডিজিটের মোবাইল নম্বর দিন
        </p>
      </div>

      {/* Search Input Box */}
      <div className="max-w-2xl mx-auto">
        <div className="bg-gray-900/90 rounded-3xl p-4 sm:p-5 border border-gray-800 shadow-2xl backdrop-blur-md">
          <div className="relative">
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
              placeholder="PH-20261119-XXXX  অথবা  01XXXXXXXXX"
              className="w-full bg-gray-800/90 text-white rounded-2xl px-5 py-4 pl-12 text-sm sm:text-base font-medium placeholder-gray-500 border border-gray-700/60 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all font-mono"
            />
            <Search className="w-5 h-5 text-gray-400 absolute left-4 top-1/2 -translate-y-1/2" />
          </div>

          <button
            onClick={() => handleSearch()}
            disabled={loading || !query.trim()}
            className="w-full mt-3.5 bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-700 hover:from-blue-500 hover:to-indigo-500 text-white rounded-2xl py-4 font-bold text-base flex items-center justify-center gap-2 shadow-lg shadow-blue-600/30 active:scale-[0.99] transition-all disabled:opacity-50 cursor-pointer"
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
            <div className="mt-4 pt-4 border-t border-gray-800 text-xs">
              <span className="text-gray-400 font-semibold block mb-2">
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
                    className="bg-gray-800 hover:bg-gray-700 text-blue-300 font-mono px-2.5 py-1 rounded-lg border border-gray-700 transition-colors"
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
            className="mt-4 bg-red-950/70 border border-red-500/40 rounded-2xl p-4 text-center text-red-300 text-sm font-semibold flex items-center justify-center gap-2"
          >
            <AlertCircle className="w-4 h-4 text-red-400 flex-shrink-0" />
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
                    <div className="bg-gray-900 rounded-2xl p-4 border border-gray-800">
                      <h2 className="text-sm font-bold text-emerald-400 mb-2 flex items-center gap-1.5">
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
                    <h2 className="text-sm font-bold text-gray-300">
                      একাধিক কাস্টমার পাওয়া গেছে, আপনার প্রোফাইল নির্বাচন করুন:
                    </h2>
                    {result.results.map((c: any) => (
                      <div
                        key={c.id}
                        onClick={() => {
                          setQuery(c.phone);
                          handleSearch(c.phone);
                        }}
                        className="bg-gray-900 hover:bg-gray-800/80 p-4 rounded-2xl border border-gray-800 cursor-pointer transition-all flex items-center justify-between"
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-xl bg-blue-600/30 text-blue-400 flex items-center justify-center font-bold">
                            <User className="w-5 h-5" />
                          </div>
                          <div>
                            <div className="font-bold text-white text-sm">
                              {c.name || 'অজ্ঞাত কাস্টমার'}
                            </div>
                            <div className="text-xs text-gray-400 font-mono">
                              📱 {c.maskedPhone || c.phone}
                            </div>
                          </div>
                        </div>
                        <span className="text-xs text-blue-400 font-bold hover:underline">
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
