'use client';

import React, { useState, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import {
  Scale,
  Printer,
  User,
  RefreshCw,
  Stamp,
} from 'lucide-react';
import { apiClient } from '@/lib/apiClient';
import { useJobStore } from '@/store/job.store';
import TokenSuccessScreen from '@/components/TokenSuccessScreen';
import LoadingSpinner from '@/components/LoadingSpinner';
import { usePricing, formatBdt } from '@/lib/pricing';
import PricingNotice from '@/components/PricingNotice';
import Link from 'next/link';
import { BackLink } from '@/components/ui';
import { isBdPhone, normalizePhone } from '@/lib/phoneSearch';
import { idempotencyHeaders, useOrderAttempt } from '@/lib/idempotency';
import { trackEvent } from '@/lib/analytics';

const DEED_TYPES = [
  {
    id: 'HOUSE_RENT',
    name: 'বাড়ি ভাড়ার চুক্তিপত্র',
    subtitle: 'বাড়িওয়ালা ও ভাড়াটিয়ার মধ্যকার দ্বিপাক্ষিক চুক্তি',
    defaultAmount: '১৫,০০০',
    defaultDeposit: '৩০,০০০',
  },
  {
    id: 'MONEY_LOAN',
    name: 'টাকা ধার-দেনার চুক্তিপত্র',
    subtitle: 'হাতে হাতে বা ব্যাংকে টাকা লেনদেন ও ফেরত দেওয়ার শর্ত',
    defaultAmount: '৫০,০০০',
    defaultDeposit: '০',
  },
  {
    id: 'SHOP_RENT',
    name: 'দোকান ভাড়ার চুক্তিপত্র',
    subtitle: 'মার্কেট বা বাণিজ্যিক দোকান বরাদ্দের চুক্তি',
    defaultAmount: '২৫,০০০',
    defaultDeposit: '১,০০,০০০',
  },
];

function LegalDeedContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const kioskId = searchParams.get('kiosk') || searchParams.get('deviceId') || '';

  const { customerPhone, setCustomerPhone, setCurrentJob } = useJobStore();

  const [selectedType, setSelectedType] = useState('HOUSE_RENT');

  // Parties info
  const [firstParty, setFirstParty] = useState({
    name: '',
    father: '',
    nid: '',
    address: '',
  });

  const [secondParty, setSecondParty] = useState({
    name: '',
    father: '',
    nid: '',
    address: '',
  });

  const [amount, setAmount] = useState('১৫,০০০');
  const [advance, setAdvance] = useState('৩০,০০০');
  const [durationMonths, setDurationMonths] = useState('১১');
  const [orderPhone, setOrderPhone] = useState(customerPhone || '');

  const [copyCount, setCopyCount] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const attempt = useOrderAttempt();
  const [error, setError] = useState('');
  const [completedJob, setCompletedJob] = useState<{
    token: string;
    jobId: string;
    totalAmount?: number;
  } | null>(null);

  // Displayed price = server price table (LEGAL_DEED per page x 2 pages).
  const { pricing, loading: pricingLoading, error: pricingError, retry: retryPricing } = usePricing();
  const deedPrice = pricing?.document.LEGAL_DEED;
  const calculateTotal = (): number | null =>
    deedPrice ? deedPrice.unitPricePerPage * 2 * copyCount : null;

  const handleSubmit = async () => {
    if (!kioskId) {
      setError('দোকানের QR কোড স্ক্যান করে আসুন — কোন দোকানে প্রিন্ট হবে তা জানা দরকার।');
      return;
    }
    if (!firstParty.name.trim() || !secondParty.name.trim()) {
      setError('দলিলের জন্য উভয় পক্ষের পূর্ণ নাম দিন।');
      return;
    }
    const nidOk = (nid: string) => !nid.trim() || /^(\d{10}|\d{13}|\d{17})$/.test(nid.trim());
    if (!nidOk(firstParty.nid) || !nidOk(secondParty.nid)) {
      setError('NID নম্বর ১০, ১৩ অথবা ১৭ ডিজিটের হতে হবে, অথবা ঘরটি খালি রাখুন।');
      return;
    }
    // Accept Bengali or English digits in the money/duration fields.
    const toNumber = (v: string) =>
      Number(v.replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d))).replace(/[,\s]/g, ''));
    if (!(toNumber(amount) > 0) || !(toNumber(advance) >= 0) || !(toNumber(durationMonths) > 0)) {
      setError('টাকার অংক ও মেয়াদ (মাস) সঠিক সংখ্যায় দিন।');
      return;
    }
    if (!isBdPhone(orderPhone)) {
      setError('টোকেন ও রিপ্রিন্ট নিশ্চিত করতে সঠিক মোবাইল নম্বর দিন (01 দিয়ে শুরু, +880-ও চলবে)।');
      return;
    }
    if (!attempt.lock()) return; // double-tap guard
    const phone = normalizePhone(orderPhone);
    setSubmitting(true);
    setError('');

    try {
      const clientRequestId = attempt.keyFor(
        JSON.stringify({ kioskId, phone, selectedType, firstParty, secondParty, amount, advance, durationMonths, copyCount }),
      );
      const payload = {
        kioskId,
        phone,
        clientRequestId,
        name: firstParty.name,
        docType: 'LEGAL_DEED',
        docData: {
          deedType: selectedType,
          firstParty,
          secondParty,
          terms: {
            amount,
            advance,
            durationMonths,
          },
        },
        pageCount: 2,
        copyCount,
        isColor: false,
        paperSize: 'LEGAL',
      };

      const res = await apiClient.post('/v1/document-studio/jobs', payload, {
        headers: idempotencyHeaders(clientRequestId),
      });
      const data = res.data;

      if (data && data.token) {
        attempt.rotate();
        trackEvent('order_created', { service: 'document' });
        setCustomerPhone(phone);
        setCurrentJob(data.token, data.jobId);
        if (data.orderId) {
          router.push(`/checkout?orderId=${encodeURIComponent(data.orderId)}&token=${encodeURIComponent(data.token)}`);
          return;
        }
        setCompletedJob({
          token: data.token,
          jobId: data.jobId,
          totalAmount: Number.isFinite(Number(data.totalAmount ?? data.amount))
            ? Number(data.totalAmount ?? data.amount) : undefined,
        });
      } else {
        throw new Error('টোকেন তৈরি করা যায়নি।');
      }
    } catch {
      setError('দলিল ড্রাফট সাবমিট করতে সমস্যা হয়েছে। ইন্টারনেট দেখে আবার চেষ্টা করুন।');
    } finally {
      attempt.unlock();
      setSubmitting(false);
    }
  };

  if (completedJob) {
    return (
      <TokenSuccessScreen
        token={completedJob.token}
        phone={normalizePhone(orderPhone)}
        kioskId={kioskId}
        title="আইনি দলিলের অর্ডার সফল হয়েছে!"
        subtitle="স্ট্যাম্প সাইজ পেপারে দলিল প্রিন্ট কিউতে পাঠানো হয়েছে"
        totalAmount={completedJob.totalAmount}
        jobType="document"
      />
    );
  }

  return (
    <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-10 pb-28 text-text-dark">
      {/* Top Bar */}
      <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-2 py-2 mb-6">
        <BackLink href={`/${kioskId ? `?kiosk=${encodeURIComponent(kioskId)}` : ''}`} />
        <span className="text-xs font-bold text-primary-dark bg-primary/10 border border-primary/30 px-3.5 py-1.5 rounded-full">
          ৩০০ টাকার স্ট্যাম্পের ফরম্যাটে সাজানো
        </span>
        <Link
          href={`/templates${kioskId ? `?kiosk=${encodeURIComponent(kioskId)}` : ''}`}
          className="flex min-h-12 items-center text-sm font-bold text-primary-dark underline-offset-4 hover:underline"
        >
          আবেদন / চিঠির টেমপ্লেট →
        </Link>
      </div>

      <div className="max-w-5xl mx-auto text-center mb-6">
        <h1 className="page-title">
          দলিল তৈরি
        </h1>
        <p className="text-text-dark/70 text-xs sm:text-sm mt-1 max-w-lg mx-auto">
        </p>
      </div>

      {/* Deed Type Selector */}
      <div className="max-w-5xl mx-auto mb-6 grid grid-cols-1 sm:grid-cols-3 gap-3">
        {DEED_TYPES.map((dt) => (
          <button
            type="button"
            key={dt.id}
            aria-pressed={selectedType === dt.id}
            onClick={() => {
              setSelectedType(dt.id);
              setAmount(dt.defaultAmount);
              setAdvance(dt.defaultDeposit);
            }}
            className={`p-4 rounded-2xl border cursor-pointer transition-all text-left ${
              selectedType === dt.id
                ? 'glass-card border-2 border-primary bg-primary/10 shadow-glass text-text-dark'
                : 'glass-card border border-white/70 bg-white/40 hover:bg-white/60 text-text-dark/70'
            }`}
          >
            <div className="font-black text-sm text-text-dark">{dt.name}</div>
            <div className="text-xs text-text-dark/75 mt-1">{dt.subtitle}</div>
          </button>
        ))}
      </div>

      <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Inputs Column */}
        <div className="lg:col-span-7 space-y-4">
          {/* 1st Party */}
          <div className="glass-card p-6 rounded-2xl border-white/80 shadow-glass space-y-4">
            <h2 className="text-sm font-black text-primary-dark uppercase tracking-wide flex items-center gap-1.5">
              <User className="w-4 h-4" />
              <span>১ম পক্ষ ({selectedType === 'MONEY_LOAN' ? 'পাওনাদার' : 'মালিক'}):</span>
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <div>
                <label htmlFor="legal-first-name" className="field-label">পূর্ণ নাম</label>
                <input
                  type="text"
                  id="legal-first-name" value={firstParty.name}
                  onChange={(e) => setFirstParty({ ...firstParty, name: e.target.value })}
                  className="w-full input-field p-2.5 text-xs"
                />
              </div>
              <div>
                <label htmlFor="legal-first-father" className="field-label">পিতার নাম</label>
                <input
                  type="text"
                  id="legal-first-father" value={firstParty.father}
                  onChange={(e) => setFirstParty({ ...firstParty, father: e.target.value })}
                  className="w-full input-field p-2.5 text-xs"
                />
              </div>
              <div>
                <label htmlFor="legal-first-nid" className="field-label">জাতীয় পরিচয়পত্র (NID)</label>
                <input
                  type="text"
                  id="legal-first-nid" value={firstParty.nid}
                  onChange={(e) => setFirstParty({ ...firstParty, nid: e.target.value })}
                  className="w-full input-field p-2.5 text-xs font-mono"
                />
              </div>
              <div>
                <label htmlFor="legal-first-address" className="field-label">ঠিকানা</label>
                <input
                  type="text"
                  id="legal-first-address" value={firstParty.address}
                  onChange={(e) => setFirstParty({ ...firstParty, address: e.target.value })}
                  className="w-full input-field p-2.5 text-xs"
                />
              </div>
            </div>
          </div>

          {/* 2nd Party */}
          <div className="glass-card p-6 rounded-2xl border-white/80 shadow-glass space-y-4">
            <h2 className="text-sm font-black text-primary-dark uppercase tracking-wide flex items-center gap-1.5">
              <User className="w-4 h-4" />
              <span>২য় পক্ষ ({selectedType === 'MONEY_LOAN' ? 'দেনাদার' : 'ভাড়াটিয়া'}):</span>
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <div>
                <label htmlFor="legal-second-name" className="field-label">পূর্ণ নাম</label>
                <input
                  type="text"
                  id="legal-second-name" value={secondParty.name}
                  onChange={(e) => setSecondParty({ ...secondParty, name: e.target.value })}
                  className="w-full input-field p-2.5 text-xs"
                />
              </div>
              <div>
                <label htmlFor="legal-second-father" className="field-label">পিতার নাম</label>
                <input
                  type="text"
                  id="legal-second-father" value={secondParty.father}
                  onChange={(e) => setSecondParty({ ...secondParty, father: e.target.value })}
                  className="w-full input-field p-2.5 text-xs"
                />
              </div>
              <div>
                <label htmlFor="legal-second-nid" className="field-label">জাতীয় পরিচয়পত্র (NID)</label>
                <input
                  type="text"
                  id="legal-second-nid" value={secondParty.nid}
                  onChange={(e) => setSecondParty({ ...secondParty, nid: e.target.value })}
                  className="w-full input-field p-2.5 text-xs font-mono"
                />
              </div>
              <div>
                <label htmlFor="legal-second-address" className="field-label">স্থায়ী ঠিকানা</label>
                <input
                  type="text"
                  id="legal-second-address" value={secondParty.address}
                  onChange={(e) => setSecondParty({ ...secondParty, address: e.target.value })}
                  className="w-full input-field p-2.5 text-xs"
                />
              </div>
            </div>
          </div>

          {/* Financial Terms */}
          <div className="glass-card p-6 rounded-2xl border-white/80 shadow-glass space-y-4">
            <h2 className="text-sm font-black text-primary-dark uppercase tracking-wide flex items-center gap-1.5">
              <Scale className="w-4 h-4" />
              <span>শর্ত ও আর্থিক বিবরণ:</span>
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
              <div>
                <label htmlFor="legal-amount" className="field-label">মাসিক ভাড়া / ঋণের অংক (টাকা)</label>
                <input
                  type="text"
                  id="legal-amount" value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full input-field p-2.5 text-xs font-mono"
                />
              </div>
              <div>
                <label htmlFor="legal-advance" className="field-label">জামানত / অগ্রিম (টাকা)</label>
                <input
                  type="text"
                  id="legal-advance" value={advance}
                  onChange={(e) => setAdvance(e.target.value)}
                  className="w-full input-field p-2.5 text-xs font-mono"
                />
              </div>
              <div>
                <label htmlFor="legal-duration" className="field-label">মেয়াদ (মাস)</label>
                <input
                  type="text"
                  id="legal-duration" value={durationMonths}
                  onChange={(e) => setDurationMonths(e.target.value)}
                  className="w-full input-field p-2.5 text-xs font-mono"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Simulated Stamp Deed Paper Preview & Print Submit */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-amber-50/90 text-ink-900 rounded-2xl p-6 shadow-glass border-2 border-amber-200/80 min-h-[460px] text-xs font-serif leading-relaxed">
            {/* Top Space for 300 Tk Govt Stamp */}
            <div className="w-full h-24 border-2 border-dashed border-amber-400 bg-amber-100/60 rounded-2xl flex flex-col items-center justify-center text-center p-2 mb-4">
              <Stamp className="w-6 h-6 text-amber-700 mb-1" />
              <span className="text-xs font-bold uppercase text-amber-900">
                ৩০০ টাকার নন-জুডিশিয়াল স্ট্যাম্পের জন্য নির্ধারিত খালি স্থান
              </span>
            </div>

            <div className="text-center font-bold text-sm text-ink-900 uppercase border-b border-ink-300 pb-2 mb-3">
              {DEED_TYPES.find((d) => d.id === selectedType)?.name}
            </div>

            <p className="mb-2 text-xs text-justify">
              <strong>১ম পক্ষ:</strong> {firstParty.name}, পিতা: {firstParty.father}, এনআইডি: {firstParty.nid}, ঠিকানা: {firstParty.address}।
            </p>

            <p className="mb-3 text-xs text-justify">
              <strong>২য় পক্ষ:</strong> {secondParty.name}, পিতা: {secondParty.father}, এনআইডি: {secondParty.nid}, ঠিকানা: {secondParty.address}।
            </p>

            <div className="text-xs space-y-1.5 text-justify text-ink-800">
              <p>১. অত্র চুক্তির মেয়াদ আগামী {durationMonths} মাসের জন্য বলবৎ থাকবে।</p>
              {selectedType === 'MONEY_LOAN' ? (
                <>
                  <p>২. ২য় পক্ষ ১ম পক্ষের নিকট হইতে {amount}/- টাকা ধার গ্রহণ করিলেন, যাহা মেয়াদের মধ্যে সম্পূর্ণ ফেরত প্রদান করিতে বাধ্য থাকিবেন।</p>
                  <p>৩. নির্ধারিত মেয়াদের মধ্যে টাকা ফেরত না দিলে ১ম পক্ষ আইনগত ব্যবস্থা গ্রহণ করিতে পারিবেন।</p>
                </>
              ) : (
                <>
                  <p>২. মাসিক ভাড়া বাবদ প্রতি মাসে {amount}/- টাকা পরিশোধযোগ্য হইবে।</p>
                  <p>৩. জামানত বাবদ ১ম পক্ষকে ২য় পক্ষ এককালীন {advance}/- টাকা প্রদান করিলেন।</p>
                </>
              )}
              <p>৪. উভয় পক্ষ অত্র চুক্তিনামার শর্তাবলী স্বেচ্ছায় পড়িয়া বুঝিয়া স্বাক্ষর প্রদান করিলেন।</p>
            </div>

            <div className="mt-8 pt-4 flex justify-between text-xs font-bold border-t border-ink-300">
              <span>১ম পক্ষের স্বাক্ষর</span>
              <span>২য় পক্ষের স্বাক্ষর</span>
            </div>
          </div>

          {/* Print Order Card */}
          <div className="glass-card p-6 rounded-2xl border-white/80 shadow-glass space-y-4">
            <div className="flex items-center justify-between text-xs">
              <span className="text-text-dark font-bold">কপি:</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label="কপি কমান"
                  onClick={() => setCopyCount(Math.max(1, copyCount - 1))}
                  className="w-12 h-12 rounded-lg bg-white/70 hover:bg-white text-text-dark font-black border border-white/80 flex items-center justify-center transition-all"
                >
                  -
                </button>
                <span className="w-8 text-center font-mono font-black text-base text-text-dark">
                  {copyCount}
                </span>
                <button
                  type="button"
                  aria-label="কপি বাড়ান"
                  onClick={() => setCopyCount(Math.min(10, copyCount + 1))}
                  className="w-12 h-12 rounded-lg bg-white/70 hover:bg-white text-text-dark font-black border border-white/80 flex items-center justify-center transition-all"
                >
                  +
                </button>
              </div>
            </div>
            <div>
              <label htmlFor="legal-order-phone" className="field-label">
                মোবাইল নম্বর *
              </label>
              <input
                type="tel"
                inputMode="numeric"
                autoComplete="tel"
                id="legal-order-phone" value={orderPhone}
                onChange={(e) => setOrderPhone(e.target.value)}
                placeholder="01XXXXXXXXX"
                className="w-full input-field font-mono"
              />
            </div>

            <div className="flex justify-between items-center text-sm pt-3 border-t border-black/10">
              <span className="font-bold text-text-dark">মোট (২ পাতা × {copyCount} কপি):</span>
              <span className="text-xl font-black text-accent-dark font-mono">
                {calculateTotal() === null ? (pricingError ? 'দাম জানা যাচ্ছে না' : 'দাম লোড হচ্ছে…') : formatBdt(calculateTotal()!)}
              </span>
            </div>

            <PricingNotice loading={pricingLoading} error={pricingError} retry={retryPricing} />
            {error && (
              <div role="alert" className="p-2.5 bg-red-100 border border-red-300 rounded-xl text-xs text-red-700 text-center font-bold">
                {error}
              </div>
            )}

            <button
              onClick={handleSubmit}
              disabled={submitting || calculateTotal() === null}
              className="btn-primary w-full py-4 text-sm font-black rounded-2xl flex items-center justify-center gap-2 shadow-lg disabled:opacity-50 cursor-pointer"
            >
              {submitting ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>দলিল প্রিন্ট প্রসেস হচ্ছে...</span>
                </>
              ) : (
                <>
                  <Printer className="w-4 h-4" />
                  <span>দলিল প্রিন্ট অর্ডার করুন{calculateTotal() === null ? '' : ` (${formatBdt(calculateTotal()!)})`}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function LegalDeedPage() {
  return (
    <Suspense fallback={<LoadingSpinner fullPage message="দলিল ড্রাফটার লোড হচ্ছে..." />}>
      <LegalDeedContent />
    </Suspense>
  );
}
