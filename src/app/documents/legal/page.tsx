'use client';

import React, { useState, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
  FileCheck,
  Scale,
  Printer,
  ArrowLeft,
  Phone,
  User,
  Building,
  RefreshCw,
  Stamp,
  Layers,
} from 'lucide-react';
import { apiClient } from '@/lib/apiClient';
import { useJobStore } from '@/store/job.store';
import TokenSuccessScreen from '@/components/TokenSuccessScreen';
import LoadingSpinner from '@/components/LoadingSpinner';

const DEED_TYPES = [
  {
    id: 'HOUSE_RENT',
    name: 'বাসা ভাড়ার চুক্তিপত্র',
    subtitle: 'বাড়িওয়ালা ও ভাড়াটিয়ার মধ্যকার দ্বিপাক্ষিক চুক্তি',
    defaultAmount: '১৫,০০০',
    defaultDeposit: '৩০,০০০',
  },
  {
    id: 'MONEY_LOAN',
    name: 'টাকা ধারের অঙ্গীকারনামা',
    subtitle: 'হাতে হাতে বা ব্যাংকে টাকা লেনদেন ও ফেরত দেওয়ার শর্ত',
    defaultAmount: '৫০,০০০',
    defaultDeposit: '০',
  },
  {
    id: 'SHOP_RENT',
    name: 'দোকান ভাড়ার চুক্তিপত্র',
    subtitle: 'মার্কেট বা বাণিজ্যিক দোকান বরাদ্দের চুক্তি',
    defaultAmount: '২৫,০০০',
    defaultDeposit: '১,০০,০০০',
  },
];

function LegalDeedContent() {
  const searchParams = useSearchParams();
  const kioskId = searchParams.get('kiosk') || 'KIOSK-01';

  const { customerPhone, setCustomerPhone, setCurrentJob } = useJobStore();

  const [selectedType, setSelectedType] = useState('HOUSE_RENT');

  // Parties info
  const [firstParty, setFirstParty] = useState({
    name: 'মোঃ আব্দুল মালেক',
    father: 'মরহুম করিম মিয়া',
    nid: '19852691234567890',
    address: 'বাড়ি নং ৮, সেক্টর ৪, উত্তরা, ঢাকা',
  });

  const [secondParty, setSecondParty] = useState({
    name: 'মোঃ জহিরুল ইসলাম',
    father: 'মোঃ রফিকুল হক',
    nid: '19922699876543210',
    address: 'গ্রাম: চরপাড়া, থানা: ভালুকা, জেলা: ময়মনসিংহ',
  });

  const [amount, setAmount] = useState('১৫,০০০');
  const [advance, setAdvance] = useState('৩০,০০০');
  const [durationMonths, setDurationMonths] = useState('১১');
  const [orderPhone, setOrderPhone] = useState(customerPhone || '01700000000');

  const [copyCount, setCopyCount] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [completedJob, setCompletedJob] = useState<{
    token: string;
    jobId: string;
    totalAmount: number;
  } | null>(null);

  const calculateTotal = () => {
    const ratePerPage = 30; // Tk 30 for 2-page stamp deed
    const pageCount = 2;
    return ratePerPage * pageCount * copyCount;
  };

  const handleSubmit = async () => {
    if (!orderPhone || orderPhone.length < 11) {
      setError('টোকেন ও রিপ্রিন্ট নিশ্চিত করতে ১১ ডিজিটের মোবাইল নম্বর দিন।');
      return;
    }

    setSubmitting(true);
    setError('');

    try {
      const payload = {
        kioskId,
        phone: orderPhone.trim(),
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
        paperSize: 'Legal',
        unitPrice: 30,
      };

      const res = await apiClient.post('/v1/document-studio/jobs', payload);
      const data = res.data;

      if (data && data.token) {
        setCustomerPhone(orderPhone.trim());
        setCurrentJob(data.token, data.jobId);
        setCompletedJob({
          token: data.token,
          jobId: data.jobId,
          totalAmount: calculateTotal(),
        });
      } else {
        throw new Error('টোকেন তৈরি করা যায়নি।');
      }
    } catch (err: any) {
      setError(err.message || 'দলিল ড্রাফট সাবমিট করতে সমস্যা হয়েছে।');
    } finally {
      setSubmitting(false);
    }
  };

  if (completedJob) {
    return (
      <TokenSuccessScreen
        token={completedJob.token}
        phone={orderPhone}
        kioskId={kioskId}
        title="আইনি দলিল সফলভাবে প্রিন্ট হয়েছে!"
        subtitle="স্ট্যাম্প সাইজ পেপারে দলিল প্রিন্ট কিউতে পাঠানো হয়েছে"
        totalAmount={completedJob.totalAmount}
        jobType="document"
      />
    );
  }

  return (
    <div className="min-h-screen bg-gray-950 text-white p-3 sm:p-6 pb-24">
      {/* Top Bar */}
      <div className="max-w-5xl mx-auto flex items-center justify-between py-2 mb-4">
        <Link
          href={`/${kioskId ? `?kiosk=${kioskId}` : ''}`}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-gray-400 hover:text-white bg-gray-900 border border-gray-800 px-3.5 py-2 rounded-xl transition-all"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>হোম পেজে ফিরুন</span>
        </Link>
        <span className="text-xs font-bold text-teal-400 bg-teal-950/60 border border-teal-800 px-3 py-1 rounded-full">
          ⚖️ বাংলাদেশ ৩০০ টাকার নন-জুডিশিয়াল স্ট্যাম্প ফরম্যাট
        </span>
      </div>

      <div className="max-w-5xl mx-auto text-center mb-6">
        <h1 className="text-2xl sm:text-3xl font-black text-white">
          আইনি দলিল ও চুক্তিপত্র ড্রাফটার
        </h1>
        <p className="text-gray-400 text-xs sm:text-sm mt-1 max-w-lg mx-auto">
          আইনি নিয়ম মেনে স্বয়ংক্রিয়ভাবে দলিল প্রস্তুত করুন ও কিয়স্কে লিগ্যাল সাইজ পেপারে প্রিন্ট নিন
        </p>
      </div>

      {/* Deed Type Selector */}
      <div className="max-w-5xl mx-auto mb-6 grid grid-cols-1 sm:grid-cols-3 gap-3">
        {DEED_TYPES.map((dt) => (
          <div
            key={dt.id}
            onClick={() => {
              setSelectedType(dt.id);
              setAmount(dt.defaultAmount);
              setAdvance(dt.defaultDeposit);
            }}
            className={`p-4 rounded-2xl border cursor-pointer transition-all ${
              selectedType === dt.id
                ? 'bg-teal-600/20 border-teal-500 shadow-lg text-white'
                : 'bg-gray-900 border-gray-800 text-gray-400 hover:bg-gray-850'
            }`}
          >
            <div className="font-bold text-sm text-white">{dt.name}</div>
            <div className="text-xs text-gray-400 mt-1">{dt.subtitle}</div>
          </div>
        ))}
      </div>

      <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Inputs Column */}
        <div className="lg:col-span-7 space-y-4">
          {/* 1st Party */}
          <div className="bg-gray-900/90 rounded-3xl p-5 border border-gray-800 shadow-xl space-y-3">
            <h2 className="text-sm font-bold text-teal-400 flex items-center gap-1.5">
              <User className="w-4 h-4" />
              <span>১ম পক্ষ (মালিক / পাওনাদার):</span>
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="text-gray-300 block mb-1">পূর্ণ নাম</label>
                <input
                  type="text"
                  value={firstParty.name}
                  onChange={(e) => setFirstParty({ ...firstParty, name: e.target.value })}
                  className="w-full bg-gray-800 text-white rounded-xl p-2.5 border border-gray-700"
                />
              </div>
              <div>
                <label className="text-gray-300 block mb-1">পিতার নাম</label>
                <input
                  type="text"
                  value={firstParty.father}
                  onChange={(e) => setFirstParty({ ...firstParty, father: e.target.value })}
                  className="w-full bg-gray-800 text-white rounded-xl p-2.5 border border-gray-700"
                />
              </div>
              <div>
                <label className="text-gray-300 block mb-1">জাতীয় পরিচয়পত্র (NID)</label>
                <input
                  type="text"
                  value={firstParty.nid}
                  onChange={(e) => setFirstParty({ ...firstParty, nid: e.target.value })}
                  className="w-full bg-gray-800 text-white rounded-xl p-2.5 border border-gray-700 font-mono"
                />
              </div>
              <div>
                <label className="text-gray-300 block mb-1">ঠিকানা</label>
                <input
                  type="text"
                  value={firstParty.address}
                  onChange={(e) => setFirstParty({ ...firstParty, address: e.target.value })}
                  className="w-full bg-gray-800 text-white rounded-xl p-2.5 border border-gray-700"
                />
              </div>
            </div>
          </div>

          {/* 2nd Party */}
          <div className="bg-gray-900/90 rounded-3xl p-5 border border-gray-800 shadow-xl space-y-3">
            <h2 className="text-sm font-bold text-teal-400 flex items-center gap-1.5">
              <User className="w-4 h-4" />
              <span>২য় পক্ষ (ভাড়াটিয়া / দেনাদার):</span>
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="text-gray-300 block mb-1">পূর্ণ নাম</label>
                <input
                  type="text"
                  value={secondParty.name}
                  onChange={(e) => setSecondParty({ ...secondParty, name: e.target.value })}
                  className="w-full bg-gray-800 text-white rounded-xl p-2.5 border border-gray-700"
                />
              </div>
              <div>
                <label className="text-gray-300 block mb-1">পিতার নাম</label>
                <input
                  type="text"
                  value={secondParty.father}
                  onChange={(e) => setSecondParty({ ...secondParty, father: e.target.value })}
                  className="w-full bg-gray-800 text-white rounded-xl p-2.5 border border-gray-700"
                />
              </div>
              <div>
                <label className="text-gray-300 block mb-1">জাতীয় পরিচয়পত্র (NID)</label>
                <input
                  type="text"
                  value={secondParty.nid}
                  onChange={(e) => setSecondParty({ ...secondParty, nid: e.target.value })}
                  className="w-full bg-gray-800 text-white rounded-xl p-2.5 border border-gray-700 font-mono"
                />
              </div>
              <div>
                <label className="text-gray-300 block mb-1">স্থায়ী ঠিকানা</label>
                <input
                  type="text"
                  value={secondParty.address}
                  onChange={(e) => setSecondParty({ ...secondParty, address: e.target.value })}
                  className="w-full bg-gray-800 text-white rounded-xl p-2.5 border border-gray-700"
                />
              </div>
            </div>
          </div>

          {/* Financial Terms */}
          <div className="bg-gray-900/90 rounded-3xl p-5 border border-gray-800 shadow-xl space-y-3">
            <h2 className="text-sm font-bold text-teal-400 flex items-center gap-1.5">
              <Scale className="w-4 h-4" />
              <span>শর্ত ও আর্থিক বিবরণ:</span>
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="text-gray-300 block mb-1">মাসিক ভাড়া / ঋণের অংক (টাকা)</label>
                <input
                  type="text"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full bg-gray-800 text-white rounded-xl p-2.5 border border-gray-700 font-mono"
                />
              </div>
              <div>
                <label className="text-gray-300 block mb-1">জামানত / অগ্রিম (টাকা)</label>
                <input
                  type="text"
                  value={advance}
                  onChange={(e) => setAdvance(e.target.value)}
                  className="w-full bg-gray-800 text-white rounded-xl p-2.5 border border-gray-700 font-mono"
                />
              </div>
              <div>
                <label className="text-gray-300 block mb-1">মেয়াদ (মাস)</label>
                <input
                  type="text"
                  value={durationMonths}
                  onChange={(e) => setDurationMonths(e.target.value)}
                  className="w-full bg-gray-800 text-white rounded-xl p-2.5 border border-gray-700 font-mono"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Simulated Stamp Deed Paper Preview & Print Submit */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-amber-50 text-gray-900 rounded-2xl p-5 shadow-2xl border-2 border-amber-200 min-h-[460px] text-xs font-serif leading-relaxed">
            {/* Top Space for 300 Tk Govt Stamp */}
            <div className="w-full h-24 border-2 border-dashed border-amber-400 bg-amber-100/60 rounded-xl flex flex-col items-center justify-center text-center p-2 mb-4">
              <Stamp className="w-6 h-6 text-amber-700 mb-1" />
              <span className="text-[10px] font-bold uppercase tracking-wider text-amber-900">
                ৩০০ টাকার নন-জুডিশিয়াল স্ট্যাম্পের জন্য নির্ধারিত খালি স্থান
              </span>
            </div>

            <div className="text-center font-bold text-sm text-gray-900 uppercase border-b border-gray-300 pb-2 mb-3">
              {DEED_TYPES.find((d) => d.id === selectedType)?.name}
            </div>

            <p className="mb-2 text-[11px] text-justify">
              <strong>১ম পক্ষ:</strong> {firstParty.name}, পিতা: {firstParty.father}, এনআইডি: {firstParty.nid}, ঠিকানা: {firstParty.address}।
            </p>

            <p className="mb-3 text-[11px] text-justify">
              <strong>২য় পক্ষ:</strong> {secondParty.name}, পিতা: {secondParty.father}, এনআইডি: {secondParty.nid}, ঠিকানা: {secondParty.address}।
            </p>

            <div className="text-[10px] space-y-1.5 text-justify text-gray-800">
              <p>১. অত্র চুক্তির মেয়াদ আগামী {durationMonths} মাসের জন্য বলবৎ থাকবে।</p>
              <p>২. মাসিক ভাড়া বাবদ প্রতি মাসে {amount}/- টাকা পরিশোধযোগ্য হইবে।</p>
              <p>৩. জামানত বাবদ ১ম পক্ষকে ২য় পক্ষ এককালীন {advance}/- টাকা প্রদান করিলেন।</p>
              <p>৪. উভয় পক্ষ অত্র চুক্তিনামার শর্তাবলী স্বেচ্ছায় পড়িয়া বুঝিয়া স্বাক্ষর প্রদান করিলেন।</p>
            </div>

            <div className="mt-8 pt-4 flex justify-between text-[10px] font-bold border-t border-gray-300">
              <span>১ম পক্ষের স্বাক্ষর</span>
              <span>২য় পক্ষের স্বাক্ষর</span>
            </div>
          </div>

          {/* Print Order Card */}
          <div className="bg-gray-900/90 rounded-3xl p-5 border border-gray-800 shadow-xl space-y-3">
            <div>
              <label className="text-xs text-gray-300 block mb-1">
                টোকেন ও রিপ্রিন্ট মোবাইল নম্বর:
              </label>
              <input
                type="tel"
                value={orderPhone}
                onChange={(e) => setOrderPhone(e.target.value)}
                placeholder="01XXXXXXXXX"
                className="w-full bg-gray-800 text-white rounded-xl px-3 py-2 text-xs sm:text-sm font-mono border border-gray-700"
              />
            </div>

            <div className="flex justify-between items-center text-sm pt-2 border-t border-gray-800">
              <span className="font-bold text-white">সর্বমোট বিল (২ পাতা):</span>
              <span className="text-xl font-black text-green-400 font-mono">
                ৳{calculateTotal()}
              </span>
            </div>

            {error && (
              <div className="p-2.5 bg-red-950/70 border border-red-500/40 rounded-xl text-xs text-red-300 text-center font-bold">
                {error}
              </div>
            )}

            <button
              onClick={handleSubmit}
              disabled={submitting}
              className="w-full bg-gradient-to-r from-teal-600 to-cyan-600 hover:from-teal-500 hover:to-cyan-500 text-white rounded-2xl py-3.5 font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-teal-600/30 active:scale-95 transition-all disabled:opacity-50 cursor-pointer"
            >
              {submitting ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>দলিল প্রিন্ট প্রসেস হচ্ছে...</span>
                </>
              ) : (
                <>
                  <Printer className="w-4 h-4" />
                  <span>দলিল প্রিন্ট অর্ডার করুন (৳{calculateTotal()})</span>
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
