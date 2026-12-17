'use client';

import React, { useState, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  User,
  GraduationCap,
  Briefcase,
  Printer,
  ArrowLeft,
  Sparkles,
  RefreshCw,
  Plus,
  Trash2,
} from 'lucide-react';
import { apiClient } from '@/lib/apiClient';
import { useJobStore } from '@/store/job.store';
import TokenSuccessScreen from '@/components/TokenSuccessScreen';
import LoadingSpinner from '@/components/LoadingSpinner';
import { usePricing, formatBdt } from '@/lib/pricing';
import PricingNotice from '@/components/PricingNotice';

function CvGeneratorContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const kioskId = searchParams.get('kiosk') || searchParams.get('deviceId') || '';

  const { customerPhone, setCustomerPhone, setCurrentJob } = useJobStore();

  const [activeTab, setActiveTab] = useState<'edit' | 'preview'>('edit');

  // CV Fields
  const [personal, setPersonal] = useState({
    name: '',
    fatherName: '',
    motherName: '',
    phone: customerPhone || '',
    email: '',
    address: '',
    dob: '',
    bloodGroup: '',
    religion: '',
  });

  const [objective, setObjective] = useState(
    'একটি প্রতিশ্রুতিশীল ও গতিশীল প্রতিষ্ঠানে নিজের সৃজনশীলতা ও পেশাদার দক্ষতার সর্বোচ্চ প্রয়োগ ঘটিয়ে প্রতিষ্ঠানের লক্ষ্য অর্জনে সক্রিয় ভূমিকা পালন করতে ইচ্ছুক।'
  );

  // Start blank: pre-filled sample education/skills would otherwise be
  // printed as if they were the customer's own qualifications.
  const [educations, setEducations] = useState([
    { degree: '', institute: '', year: '', result: '' },
  ]);

  const [skills, setSkills] = useState('');
  const [experience, setExperience] = useState('');

  // Print Settings
  const [isColor, setIsColor] = useState(true);
  const [copyCount, setCopyCount] = useState(2);
  const [orderPhone, setOrderPhone] = useState(customerPhone || personal.phone);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [completedJob, setCompletedJob] = useState<{
    token: string;
    jobId: string;
    totalAmount?: number;
  } | null>(null);

  // Displayed price = server price table (same numbers charged).
  const { pricing, loading: pricingLoading, error: pricingError, retry: retryPricing } = usePricing();
  const cvPrice = pricing?.document.CV_RESUME;
  const unitPrice = cvPrice
    ? (isColor ? cvPrice.colorUnitPricePerPage : cvPrice.unitPricePerPage)
    : null;
  const calculateTotal = (): number | null =>
    unitPrice === null ? null : unitPrice * copyCount;

  const handleAddEducation = () => {
    setEducations([...educations, { degree: '', institute: '', year: '', result: '' }]);
  };

  const handleRemoveEducation = (index: number) => {
    setEducations(educations.filter((_, i) => i !== index));
  };

  const handleSubmit = async () => {
    if (!personal.name.trim()) {
      setError('সিভিতে ছাপার জন্য আপনার পূর্ণ নাম দিন।');
      return;
    }
    if (!/^01[3-9]\d{8}$/.test(orderPhone.trim())) {
      setError('টোকেন ও রিপ্রিন্টের জন্য সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন (01 দিয়ে শুরু)।');
      return;
    }
    if (personal.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(personal.email.trim())) {
      setError('সঠিক ইমেইল ঠিকানা দিন, অথবা ইমেইল ঘরটি খালি রাখুন।');
      return;
    }

    setSubmitting(true);
    setError('');

    try {
      const payload = {
        kioskId,
        phone: orderPhone.trim(),
        name: personal.name,
        docType: 'CV_RESUME',
        docData: {
          personal,
          objective,
          educations: educations.filter((e) => e.degree.trim() || e.institute.trim()),
          skills,
          experience,
        },
        pageCount: 1,
        copyCount,
        isColor,
        paperSize: 'A4',
      };

      const res = await apiClient.post('/v1/document-studio/jobs', payload);
      const data = res.data;

      if (data && data.token) {
        setCustomerPhone(orderPhone.trim());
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
        throw new Error('টোকেন জেনারেট করা যায়নি।');
      }
    } catch (err) {
      setError((err instanceof Error ? err.message : '') || 'সিভি প্রিন্ট রিকোয়েস্ট পাঠাতে ব্যর্থ হয়েছে।');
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
        title="সিভি প্রিন্ট অর্ডার সফল হয়েছে!"
        subtitle="আপনার প্রফেশনাল কারিকুলাম ভিটা প্রিন্ট কিউতে পাঠানো হয়েছে"
        totalAmount={completedJob.totalAmount}
        jobType="document"
      />
    );
  }

  return (
    <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-10 pb-28 text-[var(--color-text-dark)]">
      {/* Top Bar */}
      <div className="max-w-5xl mx-auto flex items-center justify-between py-2 mb-6">
        <Link
          href={`/${kioskId ? `?kiosk=${encodeURIComponent(kioskId)}` : ''}`}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--color-text-dark)]/80 hover:text-[var(--color-text-dark)] glass-card px-4 py-2 rounded-xl transition-all shadow-sm"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>হোম পেজে ফিরুন</span>
        </Link>
        <Link
          href={`/documents/legal${kioskId ? `?kiosk=${encodeURIComponent(kioskId)}` : ''}`}
          className="text-xs font-bold text-[var(--color-primary)] hover:underline"
        >
          আইনি দলিল / চুক্তিপত্র ড্রাফটার →
        </Link>
      </div>

      <div className="max-w-5xl mx-auto mb-6 text-center">
        <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-[var(--color-text-dark)] flex items-center justify-center gap-2">
          <span>📄 স্মার্ট সিভি ও বায়োডাটা জেনারেটর</span>
        </h1>
        <p className="text-[var(--color-text-dark)]/70 text-xs sm:text-sm mt-1">
          তথ্য দিন → এক নজরে প্রফেশনাল A4 প্রিভিউ দেখুন → সরাসরি কিয়স্কে প্রিন্ট পান
        </p>

        {/* Tab switch on mobile */}
        <div className="flex justify-center gap-2 mt-4 lg:hidden">
          <button
            onClick={() => setActiveTab('edit')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
              activeTab === 'edit'
                ? 'bg-[var(--color-primary)] text-white shadow-md'
                : 'bg-white/60 text-[var(--color-text-dark)]/70 hover:bg-white/90'
            }`}
          >
            ✏️ তথ্য পূরণ করুন
          </button>
          <button
            onClick={() => setActiveTab('preview')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
              activeTab === 'preview'
                ? 'bg-[var(--color-primary)] text-white shadow-md'
                : 'bg-white/60 text-[var(--color-text-dark)]/70 hover:bg-white/90'
            }`}
          >
            👁️ সিভি প্রিভিউ দেখুন
          </button>
        </div>
      </div>

      <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Form Inputs */}
        <div
          className={`lg:col-span-7 space-y-4 ${
            activeTab === 'preview' ? 'hidden lg:block' : 'block'
          }`}
        >
          {/* Personal Info */}
          <div className="glass-card p-6 rounded-3xl border-white/80 shadow-glass space-y-4">
            <h2 className="text-sm font-black text-[var(--color-primary)] uppercase tracking-wide flex items-center gap-2">
              <User className="w-4 h-4" />
              <span>১. ব্যক্তিগত তথ্য (Personal Details)</span>
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-bold text-[var(--color-text-dark)]/80 block mb-1">পূর্ণ নাম</label>
                <input
                  type="text"
                  value={personal.name}
                  onChange={(e) => setPersonal({ ...personal, name: e.target.value })}
                  className="w-full input-field text-xs sm:text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-[var(--color-text-dark)]/80 block mb-1">পিতার নাম</label>
                <input
                  type="text"
                  value={personal.fatherName}
                  onChange={(e) => setPersonal({ ...personal, fatherName: e.target.value })}
                  className="w-full input-field text-xs sm:text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-[var(--color-text-dark)]/80 block mb-1">মোবাইল নম্বর</label>
                <input
                  type="text"
                  value={personal.phone}
                  onChange={(e) => {
                    setPersonal({ ...personal, phone: e.target.value });
                    setOrderPhone(e.target.value);
                  }}
                  className="w-full input-field text-xs sm:text-sm font-mono"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-[var(--color-text-dark)]/80 block mb-1">ইমেইল</label>
                <input
                  type="email"
                  value={personal.email}
                  onChange={(e) => setPersonal({ ...personal, email: e.target.value })}
                  className="w-full input-field text-xs sm:text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="text-xs font-bold text-[var(--color-text-dark)]/80 block mb-1">বর্তমান ঠিকানা</label>
                <input
                  type="text"
                  value={personal.address}
                  onChange={(e) => setPersonal({ ...personal, address: e.target.value })}
                  className="w-full input-field text-xs sm:text-sm"
                />
              </div>
            </div>
          </div>

          {/* Career Objective */}
          <div className="glass-card p-6 rounded-3xl border-white/80 shadow-glass space-y-3">
            <h2 className="text-sm font-black text-[var(--color-primary)] uppercase tracking-wide flex items-center gap-2">
              <Sparkles className="w-4 h-4" />
              <span>২. ক্যারিয়ার অবজেক্টিভ (Objective)</span>
            </h2>
            <textarea
              rows={3}
              value={objective}
              onChange={(e) => setObjective(e.target.value)}
              className="w-full input-field p-3 text-xs sm:text-sm"
            />
          </div>

          {/* Educations */}
          <div className="glass-card p-6 rounded-3xl border-white/80 shadow-glass space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-black text-[var(--color-primary)] uppercase tracking-wide flex items-center gap-2">
                <GraduationCap className="w-4 h-4" />
                <span>৩. শিক্ষাগত যোগ্যতা (Education)</span>
              </h2>
              <button
                type="button"
                onClick={handleAddEducation}
                className="text-xs btn-secondary px-3 py-1.5 rounded-xl flex items-center gap-1 font-bold shadow-sm"
              >
                <Plus className="w-3.5 h-3.5" /> নতুন ডিগ্রি
              </button>
            </div>
            {educations.map((edu, idx) => (
              <div
                key={idx}
                className="p-3 bg-white/50 rounded-2xl border border-white/80 grid grid-cols-2 sm:grid-cols-4 gap-2 relative shadow-sm"
              >
                <input
                  type="text"
                  placeholder="ডিগ্রি (যেমন: B.Sc.)"
                  value={edu.degree}
                  onChange={(e) => {
                    const val = e.target.value;
                    setEducations(prev => prev.map((item, i) => i === idx ? { ...item, degree: val } : item));
                  }}
                  className="input-field p-2 text-xs"
                />
                <input
                  type="text"
                  placeholder="প্রতিষ্ঠান (Board/Uni)"
                  value={edu.institute}
                  onChange={(e) => {
                    const val = e.target.value;
                    setEducations(prev => prev.map((item, i) => i === idx ? { ...item, institute: val } : item));
                  }}
                  className="input-field p-2 text-xs"
                />
                <input
                  type="text"
                  placeholder="সাল (Year)"
                  value={edu.year}
                  onChange={(e) => {
                    const val = e.target.value;
                    setEducations(prev => prev.map((item, i) => i === idx ? { ...item, year: val } : item));
                  }}
                  className="input-field p-2 text-xs"
                />
                <div className="flex items-center gap-1">
                  <input
                    type="text"
                    placeholder="GPA/CGPA"
                    value={edu.result}
                    onChange={(e) => {
                      const val = e.target.value;
                      setEducations(prev => prev.map((item, i) => i === idx ? { ...item, result: val } : item));
                    }}
                    className="w-full input-field p-2 text-xs"
                  />
                  {educations.length > 1 && (
                    <button
                      type="button"
                      aria-label="এই শিক্ষাগত যোগ্যতা মুছুন"
                      onClick={() => handleRemoveEducation(idx)}
                      className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Skills & Experience */}
          <div className="glass-card p-6 rounded-3xl border-white/80 shadow-glass space-y-4">
            <h2 className="text-sm font-black text-[var(--color-primary)] uppercase tracking-wide flex items-center gap-2">
              <Briefcase className="w-4 h-4" />
              <span>৪. অভিজ্ঞতা ও দক্ষতা</span>
            </h2>
            <div>
              <label className="text-xs font-bold text-[var(--color-text-dark)]/80 block mb-1">দক্ষতা (Skills)</label>
              <input
                type="text"
                placeholder="যেমন: MS Office, Graphic Design"
                value={skills}
                onChange={(e) => setSkills(e.target.value)}
                className="w-full input-field text-xs sm:text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-[var(--color-text-dark)]/80 block mb-1">কাজের অভিজ্ঞতা (Work Experience)</label>
              <input
                type="text"
                placeholder="যেমন: Sales Associate — ABC Traders (2022–বর্তমান)"
                value={experience}
                onChange={(e) => setExperience(e.target.value)}
                className="w-full input-field text-xs sm:text-sm"
              />
            </div>
          </div>
        </div>

        {/* Right Column: Live A4 Preview & Print Bar */}
        <div
          className={`lg:col-span-5 space-y-4 ${
            activeTab === 'edit' ? 'hidden lg:block' : 'block'
          }`}
        >
          {/* A4 Paper Simulated Container */}
          <div className="bg-white text-gray-900 rounded-3xl p-6 shadow-glass border border-white min-h-[460px] text-left text-xs leading-relaxed font-sans break-words">
            <div className="border-b-2 border-[var(--color-primary)] pb-3 mb-3">
              <h2 className="text-lg font-black text-[var(--color-primary)] uppercase tracking-wide">
                {personal.name || 'FULL NAME'}
              </h2>
              <div className="text-[10px] text-gray-600 mt-1 flex flex-wrap gap-x-3">
                {personal.phone && <span>📱 {personal.phone}</span>}
                {personal.email && <span>✉️ {personal.email}</span>}
                {personal.address && <span>📍 {personal.address}</span>}
              </div>
            </div>

            <div className="mb-3">
              <h4 className="text-[11px] font-bold text-[var(--color-primary)] uppercase tracking-wider border-b border-black/10 pb-0.5 mb-1">
                Career Objective
              </h4>
              <p className="text-[10px] text-gray-700 leading-normal">{objective}</p>
            </div>

            <div className="mb-3">
              <h4 className="text-[11px] font-bold text-[var(--color-primary)] uppercase tracking-wider border-b border-black/10 pb-0.5 mb-1">
                Academic Qualifications
              </h4>
              <div className="space-y-1">
                {educations.map((e, idx) => (
                  <div key={idx} className="flex justify-between text-[10px] text-gray-800">
                    <span className="font-semibold">{e.degree}</span>
                    <span className="text-gray-500">{e.institute} ({e.year}) — GPA {e.result}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="mb-3">
              <h4 className="text-[11px] font-bold text-[var(--color-primary)] uppercase tracking-wider border-b border-black/10 pb-0.5 mb-1">
                Skills & Competencies
              </h4>
              <p className="text-[10px] text-gray-700">{skills}</p>
            </div>

            <div>
              <h4 className="text-[11px] font-bold text-[var(--color-primary)] uppercase tracking-wider border-b border-black/10 pb-0.5 mb-1">
                Experience
              </h4>
              <p className="text-[10px] text-gray-700">{experience}</p>
            </div>
          </div>

          {/* Print Order Card */}
          <div className="glass-card p-6 rounded-3xl border-white/80 shadow-glass space-y-4">
            <h3 className="text-xs font-black text-[var(--color-primary)] uppercase tracking-wider">
              প্রিন্ট সেটিংস ও অর্ডার
            </h3>

            {/* Color toggle */}
            <div className="flex items-center justify-between text-xs">
              <span className="text-[var(--color-text-dark)] font-bold">প্রিন্ট মোড:</span>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setIsColor(false)}
                  className={`px-3 py-1.5 rounded-xl font-bold transition-all ${
                    !isColor
                      ? 'bg-[var(--color-primary)] text-white shadow-sm'
                      : 'bg-white/60 text-[var(--color-text-dark)]/70 hover:bg-white'
                  }`}
                >
                  সাদা-কালো{cvPrice ? ` (${formatBdt(cvPrice.unitPricePerPage)})` : ''}
                </button>
                <button
                  type="button"
                  onClick={() => setIsColor(true)}
                  className={`px-3 py-1.5 rounded-xl font-bold transition-all ${
                    isColor
                      ? 'bg-[var(--color-primary)] text-white shadow-sm'
                      : 'bg-white/60 text-[var(--color-text-dark)]/70 hover:bg-white'
                  }`}
                >
                  রঙিন{cvPrice ? ` (${formatBdt(cvPrice.colorUnitPricePerPage)})` : ''}
                </button>
              </div>
            </div>

            {/* Copies */}
            <div className="flex items-center justify-between text-xs">
              <span className="text-[var(--color-text-dark)] font-bold">কপি সংখ্যা:</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label="কপি কমান"
                  onClick={() => setCopyCount(Math.max(1, copyCount - 1))}
                  className="w-7 h-7 rounded-lg bg-white/70 hover:bg-white text-[var(--color-text-dark)] font-black border border-white/80 flex items-center justify-center transition-all"
                >
                  -
                </button>
                <span className="w-8 text-center font-mono font-black text-base text-[var(--color-text-dark)]">
                  {copyCount}
                </span>
                <button
                  type="button"
                  aria-label="কপি বাড়ান"
                  onClick={() => setCopyCount(Math.min(20, copyCount + 1))}
                  className="w-7 h-7 rounded-lg bg-white/70 hover:bg-white text-[var(--color-text-dark)] font-black border border-white/80 flex items-center justify-center transition-all"
                >
                  +
                </button>
              </div>
            </div>

            {/* Phone */}
            <div>
              <label className="text-xs font-bold text-[var(--color-text-dark)]/80 block mb-1">
                টোকেন গ্রহণের মোবাইল নম্বর:
              </label>
              <input
                type="tel"
                inputMode="numeric"
                autoComplete="tel"
                value={orderPhone}
                onChange={(e) => setOrderPhone(e.target.value)}
                placeholder="01XXXXXXXXX"
                className="w-full input-field text-xs sm:text-sm font-mono"
              />
            </div>

            {/* Bill summary */}
            <div className="pt-3 border-t border-black/10 flex justify-between items-center text-sm">
              <span className="font-bold text-[var(--color-text-dark)]">মোট বিল:</span>
              <span className="text-xl font-black text-[var(--color-accent)] font-mono">
                {calculateTotal() === null ? 'দাম লোড হচ্ছে…' : formatBdt(calculateTotal()!)}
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
                  <span>সিভি প্রসেস হচ্ছে...</span>
                </>
              ) : (
                <>
                  <Printer className="w-4 h-4" />
                  <span>সিভি প্রিন্ট নিশ্চিত করুন{calculateTotal() === null ? '' : ` (${formatBdt(calculateTotal()!)})`}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function CvGeneratorPage() {
  return (
    <Suspense fallback={<LoadingSpinner fullPage message="সিভি জেনারেটর লোড হচ্ছে..." />}>
      <CvGeneratorContent />
    </Suspense>
  );
}
