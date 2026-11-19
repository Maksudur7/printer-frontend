'use client';

import React, { useState, useEffect, use } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
  Palette,
  ArrowLeft,
  Printer,
  Sparkles,
  Phone,
  User,
  Building,
  Mail,
  MapPin,
  RefreshCw,
  Layers,
  CheckCircle2,
} from 'lucide-react';
import { apiClient } from '@/lib/apiClient';
import { useJobStore } from '@/store/job.store';
import TokenSuccessScreen from '@/components/TokenSuccessScreen';
import LoadingSpinner from '@/components/LoadingSpinner';

const CATALOG: Record<string, any> = {
  'ocean-luxury-card': {
    id: 'ocean-luxury-card',
    name: 'Ocean Luxury Visiting Card',
    serviceType: 'VISITING_CARD',
    dimensions: '3.5" × 2"',
    defaultPrice: 250,
    minQuantity: 100,
    unitPrice: 2.5,
    colors: ['#0f172a', '#1e3a8a', '#065f46', '#581c87'],
    defaultFields: {
      companyName: 'Tech Park BD',
      ownerName: 'মোঃ সাকিব আহমেদ',
      designation: 'ব্যবস্থাপনা পরিচালক',
      phone: '01712345678',
      email: 'sajib@techpark.com',
      address: 'মতিঝিল বা/এ, ঢাকা-১০০০',
    },
  },
  'minimal-corporate-card': {
    id: 'minimal-corporate-card',
    name: 'Minimal Corporate Visiting Card',
    serviceType: 'VISITING_CARD',
    dimensions: '3.5" × 2"',
    defaultPrice: 250,
    minQuantity: 100,
    unitPrice: 2.5,
    colors: ['#18181b', '#0f766e', '#7c2d12', '#1e293b'],
    defaultFields: {
      companyName: 'Apex Solutions',
      ownerName: 'তানভীর হাসান',
      designation: 'চিফ এক্সিকিউটিভ অফিসার',
      phone: '01811223344',
      email: 'tanvir@apex.com',
      address: 'গুলশান-২, ঢাকা',
    },
  },
  'school-student-id': {
    id: 'school-student-id',
    name: 'School Student ID Card',
    serviceType: 'ID_CARD_STUDENT',
    dimensions: '2.125" × 3.37"',
    defaultPrice: 60,
    minQuantity: 1,
    unitPrice: 60,
    colors: ['#1e40af', '#047857', '#b91c1c'],
    defaultFields: {
      instituteName: 'ঢাকা আইডিয়াল কলেজ',
      studentName: 'মাহমুদুল হাসান',
      roll: '১০২৪',
      className: 'একাদশ শ্রেণি (বিজ্ঞান)',
      bloodGroup: 'B (+ve)',
      emergencyPhone: '01911223344',
    },
  },
};

export default function TemplateEditorPage({
  params,
}: {
  params: Promise<{ templateId: string }>;
}) {
  const resolvedParams = use(params);
  const templateId = resolvedParams.templateId;

  const searchParams = useSearchParams();
  const kioskId = searchParams.get('kiosk') || 'KIOSK-01';

  const { customerPhone, setCustomerPhone, setCurrentJob } = useJobStore();

  const template = CATALOG[templateId] || {
    id: templateId,
    name: 'কাস্টম ডিজাইন টেমপ্লেট',
    serviceType: 'VISITING_CARD',
    dimensions: '3.5" × 2"',
    defaultPrice: 250,
    minQuantity: 100,
    unitPrice: 2.5,
    colors: ['#0f172a', '#1e3a8a', '#065f46'],
    defaultFields: {
      companyName: 'স্মার্ট বিজনেস',
      ownerName: 'মোঃ আব্দুল্লাহ',
      designation: 'প্রোপ্রাইটর',
      phone: '01700000000',
      email: 'info@business.com',
      address: 'ঢাকা, বাংলাদেশ',
    },
  };

  const [formData, setFormData] = useState<Record<string, string>>(
    template.defaultFields
  );
  const [selectedBg, setSelectedBg] = useState<string>(template.colors[0]);
  const [copyCount, setCopyCount] = useState<number>(template.minQuantity);
  const [paperType, setPaperType] = useState<string>('300 GSM Art Card');
  const [orderPhone, setOrderPhone] = useState<string>(customerPhone || '');
  const [orderName, setOrderName] = useState<string>('');

  const [submitting, setSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string>('');
  const [completedJob, setCompletedJob] = useState<{
    token: string;
    jobId: string;
    totalAmount: number;
  } | null>(null);

  const calculateTotal = () => {
    return Math.round(copyCount * template.unitPrice);
  };

  const handleSubmit = async () => {
    if (!orderPhone || orderPhone.length < 11) {
      setError('টোকেন প্রাপ্তি ও রিপ্রিন্টের জন্য ১১ ডিজিটের সঠিক মোবাইল নম্বর দিন।');
      return;
    }

    setSubmitting(true);
    setError('');

    try {
      const payload = {
        kioskId,
        phone: orderPhone.trim(),
        name: orderName.trim() || formData.ownerName || undefined,
        templateId: template.id,
        templateName: template.name,
        serviceType: template.serviceType,
        designData: {
          ...formData,
          themeColor: selectedBg,
          paperType,
        },
        paperSize: template.dimensions,
        isDoubleSide: false,
        copyCount,
        unitPrice: template.unitPrice,
      };

      const res = await apiClient.post('/v1/design-studio/jobs', payload);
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
        throw new Error('টোকেন জেনারেট করা যায়নি।');
      }
    } catch (err: any) {
      setError(err.message || 'ডিজাইন জব সাবমিট করতে সমস্যা হয়েছে।');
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
        title="ডিজাইন প্রিন্ট অর্ডার সফল হয়েছে!"
        subtitle="আপনার ডিজাইন রেন্ডার ও প্রিন্ট কিউতে প্রস্তুত রয়েছে"
        totalAmount={completedJob.totalAmount}
        jobType="design"
      />
    );
  }

  return (
    <div className="min-h-screen bg-gray-950 text-white p-3 sm:p-6 pb-24">
      {/* Top Bar */}
      <div className="max-w-5xl mx-auto flex items-center justify-between py-2 mb-4">
        <Link
          href={`/design${kioskId ? `?kiosk=${kioskId}` : ''}`}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-gray-400 hover:text-white bg-gray-900 border border-gray-800 px-3.5 py-2 rounded-xl transition-all"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>গ্যালারিতে ফিরুন</span>
        </Link>
        <span className="text-xs font-mono font-bold text-orange-400 bg-orange-950/60 border border-orange-800 px-3 py-1 rounded-full">
          সাইজ: {template.dimensions}
        </span>
      </div>

      <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Live Card Canvas Preview */}
        <div className="lg:col-span-6 flex flex-col items-center">
          <div className="sticky top-6 w-full flex flex-col items-center">
            <span className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-3">
              লাইভ ডিজাইন প্রিভিউ (Real-time Preview):
            </span>

            {/* Virtual Card Canvas */}
            <div
              className="w-full max-w-md aspect-[1.75/1] rounded-2xl p-6 shadow-2xl border-2 border-white/20 flex flex-col justify-between transition-colors duration-300 relative overflow-hidden"
              style={{ backgroundColor: selectedBg }}
            >
              <div className="absolute top-0 right-0 w-32 h-32 bg-white/10 rounded-full blur-2xl pointer-events-none" />

              {/* Card Header */}
              <div className="flex items-start justify-between relative z-10">
                <div>
                  <h3 className="text-lg sm:text-xl font-black text-white tracking-wide">
                    {formData.companyName || 'প্রতিষ্ঠানের নাম'}
                  </h3>
                  <div className="text-[11px] text-gray-300 font-medium mt-0.5">
                    {formData.instituteName || 'Exclusive Brand Solutions'}
                  </div>
                </div>
                <div className="w-8 h-8 rounded-lg bg-white/20 backdrop-blur-md flex items-center justify-center text-sm font-bold border border-white/30">
                  ⚡
                </div>
              </div>

              {/* Card Middle: Owner */}
              <div className="my-2 relative z-10">
                <div className="text-base sm:text-lg font-extrabold text-white">
                  {formData.ownerName || formData.studentName || 'মোঃ নাম'}
                </div>
                <div className="text-xs text-orange-400 font-bold tracking-wider">
                  {formData.designation || formData.className || 'পদবী / শ্রেণী'}
                </div>
              </div>

              {/* Card Footer: Contact details */}
              <div className="pt-2 border-t border-white/20 flex flex-wrap items-center justify-between text-[10px] text-gray-300 gap-2 relative z-10 font-medium">
                <div>📱 {formData.phone || formData.emergencyPhone || '01XXXXXXXXX'}</div>
                <div>✉️ {formData.email || 'info@company.com'}</div>
                <div className="w-full truncate text-[9px] text-gray-400">
                  📍 {formData.address || 'ঢাকা, বাংলাদেশ'}
                </div>
              </div>
            </div>

            {/* Theme Color Selector */}
            <div className="mt-4 flex items-center gap-2 bg-gray-900 px-4 py-2 rounded-2xl border border-gray-800">
              <span className="text-xs text-gray-400 font-bold">কালার থিম:</span>
              <div className="flex items-center gap-2">
                {template.colors.map((c: string) => (
                  <button
                    key={c}
                    onClick={() => setSelectedBg(c)}
                    className={`w-6 h-6 rounded-full border-2 transition-all ${
                      selectedBg === c ? 'scale-125 border-orange-400' : 'border-transparent'
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Customization Fields & Print Order Form */}
        <div className="lg:col-span-6 space-y-4">
          <div className="bg-gray-900/90 rounded-3xl p-5 sm:p-6 border border-gray-800 shadow-xl space-y-4">
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <Palette className="w-5 h-5 text-orange-400" />
              <span>কার্ডের তথ্য পরিবর্তন করুন</span>
            </h2>

            {/* Dynamic Fields */}
            {Object.keys(template.defaultFields).map((fieldKey) => (
              <div key={fieldKey}>
                <label className="text-xs font-bold text-gray-300 block mb-1 capitalize">
                  {fieldKey === 'companyName'
                    ? 'প্রতিষ্ঠানের নাম'
                    : fieldKey === 'ownerName'
                    ? 'পূর্ণ নাম'
                    : fieldKey === 'designation'
                    ? 'পদবী / ডেসিগনেশন'
                    : fieldKey === 'phone'
                    ? 'মোবাইল নম্বর'
                    : fieldKey === 'email'
                    ? 'ইমেইল অ্যাড্রেস'
                    : fieldKey === 'address'
                    ? 'ঠিকানা'
                    : fieldKey}
                </label>
                <input
                  type="text"
                  value={formData[fieldKey] || ''}
                  onChange={(e) =>
                    setFormData({ ...formData, [fieldKey]: e.target.value })
                  }
                  className="w-full bg-gray-800 text-white rounded-xl px-4 py-3 text-sm border border-gray-700 focus:outline-none focus:border-orange-500"
                />
              </div>
            ))}

            {/* Print Specs & Quantity */}
            <div className="pt-2 border-t border-gray-800 space-y-3">
              <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider">
                প্রিন্ট স্পেসিফিকেশন ও কপি সংখ্যা
              </h3>

              <div className="grid grid-cols-3 gap-2">
                {[100, 200, 500].map((qty) => (
                  <button
                    key={qty}
                    type="button"
                    onClick={() => setCopyCount(qty)}
                    className={`py-2 rounded-xl text-xs font-bold border transition-all ${
                      copyCount === qty
                        ? 'bg-orange-600 text-white border-orange-500'
                        : 'bg-gray-800 text-gray-300 border-gray-700'
                    }`}
                  >
                    {qty} কপি
                  </button>
                ))}
              </div>

              <div>
                <label className="text-xs font-bold text-gray-300 block mb-1">
                  কাগজ ও ল্যামিনেশন:
                </label>
                <select
                  value={paperType}
                  onChange={(e) => setPaperType(e.target.value)}
                  className="w-full bg-gray-800 text-white rounded-xl px-3 py-2.5 text-xs sm:text-sm border border-gray-700 focus:outline-none focus:border-orange-500"
                >
                  <option value="300 GSM Art Card">৩০০ জিএসএম প্রিমিয়াম আর্ট কার্ড</option>
                  <option value="Matt Laminated 300 GSM">ম্যাট ল্যামিনেশন আর্ট কার্ড</option>
                  <option value="Gloss Laminated 300 GSM">গ্লস ল্যামিনেশন আর্ট কার্ড</option>
                </select>
              </div>

              {/* Customer Contact for Token */}
              <div>
                <label className="text-xs font-bold text-gray-300 block mb-1">
                  আপনার মোবাইল নম্বর <span className="text-red-400">*</span> (টোকেনের জন্য)
                </label>
                <input
                  type="tel"
                  value={orderPhone}
                  onChange={(e) => setOrderPhone(e.target.value)}
                  placeholder="01XXXXXXXXX"
                  className="w-full bg-gray-800 text-white rounded-xl px-4 py-3 text-sm font-mono border border-gray-700 focus:outline-none focus:border-orange-500"
                />
              </div>
            </div>

            {/* Bill Summary */}
            <div className="bg-orange-950/30 rounded-2xl p-4 border border-orange-600/30 space-y-1.5 text-xs sm:text-sm">
              <div className="flex justify-between text-gray-300">
                <span>অর্ডার সাইজ:</span>
                <span className="font-semibold text-white">{copyCount} কপি</span>
              </div>
              <div className="flex justify-between text-gray-300">
                <span>পেপার:</span>
                <span className="font-semibold text-white">{paperType}</span>
              </div>
              <div className="pt-2 border-t border-orange-600/30 flex justify-between items-center">
                <span className="font-bold text-white">সর্বমোট বিল:</span>
                <span className="text-xl font-black text-green-400 font-mono">
                  ৳{calculateTotal()}
                </span>
              </div>
            </div>

            {error && (
              <div className="p-3 bg-red-950/70 border border-red-500/40 rounded-xl text-xs text-red-300 text-center font-bold">
                {error}
              </div>
            )}

            <button
              onClick={handleSubmit}
              disabled={submitting}
              className="w-full bg-gradient-to-r from-orange-500 via-pink-600 to-rose-600 hover:from-orange-400 hover:to-rose-500 text-white rounded-2xl py-4 font-bold text-sm sm:text-base flex items-center justify-center gap-2 shadow-lg shadow-orange-600/30 active:scale-[0.99] transition-all disabled:opacity-50 cursor-pointer"
            >
              {submitting ? (
                <>
                  <RefreshCw className="w-5 h-5 animate-spin" />
                  <span>ডিজাইন সাবমিট হচ্ছে...</span>
                </>
              ) : (
                <>
                  <Printer className="w-5 h-5" />
                  <span>প্রিন্ট অর্ডার নিশ্চিত করুন (৳{calculateTotal()})</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
