'use client';

import React, { useState, use } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  Palette,
  ArrowLeft,
  Printer,
  RefreshCw,
} from 'lucide-react';
import { apiClient } from '@/lib/apiClient';
import { useJobStore } from '@/store/job.store';
import TokenSuccessScreen from '@/components/TokenSuccessScreen';
import { usePricing, formatBdt } from '@/lib/pricing';
import PricingNotice from '@/components/PricingNotice';

const CATALOG: Record<string, any> = {
  'ocean-luxury-card': {
    id: 'ocean-luxury-card',
    name: 'Ocean Luxury Visiting Card',
    serviceType: 'VISITING_CARD',
    dimensions: '3.5" × 2"',
    minQuantity: 100,
    colors: ['#1A2E0D', '#468432', '#2A581E', '#FFA02E'],
    defaultFields: {
      companyName: '',
      ownerName: '',
      designation: '',
      phone: '',
      email: '',
      address: '',
    },
  },
  'minimal-corporate-card': {
    id: 'minimal-corporate-card',
    name: 'Minimal Corporate Visiting Card',
    serviceType: 'VISITING_CARD',
    dimensions: '3.5" × 2"',
    minQuantity: 100,
    colors: ['#1A2E0D', '#468432', '#9AD872', '#2A581E'],
    defaultFields: {
      companyName: '',
      ownerName: '',
      designation: '',
      phone: '',
      email: '',
      address: '',
    },
  },
  'school-student-id': {
    id: 'school-student-id',
    name: 'School Student ID Card',
    serviceType: 'ID_CARD_STUDENT',
    dimensions: '2.125" × 3.37"',
    minQuantity: 1,
    colors: ['#1A2E0D', '#468432', '#FFA02E'],
    defaultFields: {
      instituteName: '',
      studentName: '',
      roll: '',
      className: '',
      bloodGroup: '',
      emergencyPhone: '',
    },
  },
  'corporate-office-id': {
    id: 'corporate-office-id',
    name: 'Corporate Employee ID Card',
    serviceType: 'ID_CARD_OFFICE',
    dimensions: '2.125" × 3.37"',
    minQuantity: 1,
    colors: ['#1A2E0D', '#468432', '#2A581E'],
    defaultFields: {
      companyName: '',
      employeeName: '',
      empId: '',
      department: '',
      bloodGroup: '',
    },
  },
  'shop-opening-banner': {
    id: 'shop-opening-banner',
    name: 'Shop Opening & Promo Banner',
    serviceType: 'BANNER',
    dimensions: '8 ft × 3 ft',
    minQuantity: 1,
    colors: ['#1A2E0D', '#468432', '#FFA02E'],
    defaultFields: {
      shopName: '',
      tagline: '',
      openingDate: '',
      address: '',
      phone: '',
    },
  },
  'standard-cash-memo': {
    id: 'standard-cash-memo',
    name: 'Standard Retail Cash Memo',
    serviceType: 'CASH_MEMO',
    dimensions: '5.5" × 8.5"',
    minQuantity: 50,
    colors: ['#1A2E0D', '#468432', '#2A581E'],
    defaultFields: {
      shopName: '',
      proprietor: '',
      address: '',
      phone: '',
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
  const router = useRouter();
  const kioskId = searchParams.get('kiosk') || searchParams.get('deviceId') || '';

  const { customerPhone, setCustomerPhone, setCurrentJob } = useJobStore();

  const template = CATALOG[templateId] || {
    id: templateId,
    name: 'কাস্টম ডিজাইন টেমপ্লেট',
    serviceType: 'VISITING_CARD',
    dimensions: '3.5" × 2"',
    minQuantity: 100,
    colors: ['#0f172a', '#1e3a8a', '#065f46'],
    defaultFields: {
      companyName: '',
      ownerName: '',
      designation: '',
      phone: '',
      email: '',
      address: '',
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
    totalAmount?: number;
  } | null>(null);

  // Displayed price = server price table (same unit price charged).
  const { pricing, loading: pricingLoading, error: pricingError, retry: retryPricing } = usePricing();
  const designPrice = pricing?.design[template.serviceType];
  const calculateTotal = (): number | null =>
    designPrice ? Math.round(copyCount * designPrice.unitPrice * 100) / 100 : null;

  const handleSubmit = async () => {
    const primaryName =
      formData.ownerName || formData.studentName || formData.employeeName ||
      formData.shopName || formData.companyName || '';
    if (!primaryName.trim()) {
      setError('প্রিন্টে ছাপার জন্য নাম / প্রতিষ্ঠানের নাম দিন।');
      return;
    }
    if (!/^01[3-9]\d{8}$/.test(orderPhone.trim())) {
      setError('টোকেন প্রাপ্তি ও রিপ্রিন্টের জন্য সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন (01 দিয়ে শুরু)।');
      return;
    }

    setSubmitting(true);
    setError('');

    try {
      const payload = {
        kioskId,
        phone: orderPhone.trim(),
        name: orderName.trim() || formData.ownerName || formData.studentName || formData.employeeName || formData.shopName || undefined,
        templateId: template.id,
        templateName: template.name,
        serviceType: template.serviceType,
        designData: {
          ...formData,
          themeColor: selectedBg,
          paperType: template.serviceType === 'VISITING_CARD' ? paperType : undefined,
        },
        paperSize: template.dimensions,
        isDoubleSide: false,
        copyCount,
      };

      const res = await apiClient.post('/v1/design-studio/jobs', payload);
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
      setError((err instanceof Error ? err.message : '') || 'ডিজাইন জব সাবমিট করতে সমস্যা হয়েছে।');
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
    <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-10">
      {/* Top Bar */}
      <div className="flex items-center justify-between mb-6">
        <Link
          href={`/design${kioskId ? `?kiosk=${encodeURIComponent(kioskId)}` : ''}`}
          className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-[var(--color-primary)] hover:opacity-80 bg-white/70 border border-white/80 px-4 py-2 rounded-2xl backdrop-blur-md shadow-sm transition-all"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>গ্যালারিতে ফিরুন</span>
        </Link>
        <span className="text-xs font-mono font-black text-[var(--color-primary)] bg-white/70 border border-white/80 px-3.5 py-1.5 rounded-full shadow-sm">
          সাইজ: {template.dimensions}
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Live Card Canvas Preview */}
        <div className="lg:col-span-6 flex flex-col items-center">
          <div className="sticky top-6 w-full flex flex-col items-center">
            <span className="text-xs font-black uppercase tracking-wider text-[var(--color-primary)] mb-3">
              লাইভ ডিজাইন প্রিভিউ (Real-time Preview):
            </span>

            {/* Virtual Card Canvas */}
            <div
              className="w-full max-w-md aspect-[1.75/1] rounded-3xl p-6 shadow-2xl border-2 border-white/30 flex flex-col justify-between transition-colors duration-300 relative overflow-hidden"
              style={{ backgroundColor: selectedBg }}
            >
              <div className="absolute top-0 right-0 w-32 h-32 bg-white/10 rounded-full blur-2xl pointer-events-none" />

              {/* Card Header */}
              <div className="flex items-start justify-between relative z-10">
                <div>
                  <h3 className="text-lg sm:text-xl font-black text-white tracking-wide break-words">
                    {formData.companyName || formData.instituteName || formData.shopName || 'প্রতিষ্ঠানের নাম'}
                  </h3>
                  <div className="text-[11px] text-white/70 font-medium mt-0.5 break-words">
                    {formData.tagline || formData.department || ''}
                  </div>
                </div>
                <div className="w-8 h-8 rounded-xl bg-white/20 backdrop-blur-md flex items-center justify-center text-sm font-bold border border-white/30">
                  ⚡
                </div>
              </div>

              {/* Card Middle: Owner */}
              <div className="my-2 relative z-10">
                <div className="text-base sm:text-lg font-extrabold text-white break-words">
                  {formData.ownerName || formData.studentName || formData.employeeName || formData.proprietor || 'আপনার নাম'}
                </div>
                <div className="text-xs text-[var(--color-accent)] font-bold tracking-wider break-words">
                  {formData.designation || formData.className || formData.openingDate || 'পদবী / শ্রেণী'}
                </div>
              </div>

              {/* Card Footer: Contact details */}
              <div className="pt-2 border-t border-white/20 flex flex-wrap items-center justify-between text-[10px] text-white/80 gap-2 relative z-10 font-medium">
                <div className="break-all">📱 {formData.phone || formData.emergencyPhone || '01XXXXXXXXX'}</div>
                {formData.email !== undefined && (
                  <div className="break-all">✉️ {formData.email || 'your@email.com'}</div>
                )}
                {(formData.roll || formData.empId) && (
                  <div>🆔 {formData.roll || formData.empId}</div>
                )}
                {formData.bloodGroup && <div>🩸 {formData.bloodGroup}</div>}
                <div className="w-full truncate text-[9px] text-white/60">
                  📍 {formData.address || 'ঢাকা, বাংলাদেশ'}
                </div>
              </div>
            </div>

            {/* Theme Color Selector */}
            <div className="mt-4 flex items-center gap-2.5 bg-white/70 px-5 py-2.5 rounded-2xl border border-white/80 shadow-sm">
              <span className="text-xs text-[var(--color-text-dark)] font-black">কালার থিম:</span>
              <div className="flex items-center gap-2">
                {template.colors.map((c: string) => (
                  <button
                    type="button"
                    key={c}
                    aria-label={`কালার থিম ${c}`}
                    aria-pressed={selectedBg === c}
                    onClick={() => setSelectedBg(c)}
                    className={`w-7 h-7 rounded-full border-2 transition-all ${
                      selectedBg === c ? 'scale-125 border-[var(--color-primary)] ring-2 ring-[var(--color-primary)]/30' : 'border-transparent'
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
          <div className="glass-card p-6 sm:p-8 space-y-4">
            <h2 className="text-base font-black text-[var(--color-text-dark)] flex items-center gap-2">
              <Palette className="w-5 h-5 text-[var(--color-primary)]" />
              <span>কার্ডের তথ্য পরিবর্তন করুন</span>
            </h2>

            {/* Dynamic Fields */}
            {Object.keys(template.defaultFields).map((fieldKey) => (
              <div key={fieldKey}>
                <label className="text-xs font-bold text-[var(--color-text-dark)]/80 block mb-1 capitalize">
                  {{
                    companyName: 'প্রতিষ্ঠানের নাম',
                    ownerName: 'পূর্ণ নাম',
                    designation: 'পদবী / ডেসিগনেশন',
                    phone: 'মোবাইল নম্বর',
                    email: 'ইমেইল অ্যাড্রেস',
                    address: 'ঠিকানা',
                    instituteName: 'শিক্ষা প্রতিষ্ঠানের নাম',
                    studentName: 'শিক্ষার্থীর নাম',
                    roll: 'রোল / আইডি',
                    className: 'শ্রেণী / বিভাগ',
                    bloodGroup: 'রক্তের গ্রুপ',
                    emergencyPhone: 'জরুরী অভিভাবক মোবাইল',
                    employeeName: 'কর্মকর্তার নাম',
                    empId: 'এমপ্লয়ি আইডি',
                    department: 'বিভাগ',
                    shopName: 'দোকান / প্রতিষ্ঠানের নাম',
                    tagline: 'স্লোগান / অফার বার্তা',
                    openingDate: 'উদ্বোধনের তারিখ',
                    proprietor: 'প্রোপাইটর',
                  }[fieldKey] || fieldKey}
                </label>
                <input
                  type={fieldKey === 'email' ? 'email' : fieldKey.toLowerCase().includes('phone') ? 'tel' : 'text'}
                  inputMode={fieldKey.toLowerCase().includes('phone') ? 'numeric' : undefined}
                  value={formData[fieldKey] || ''}
                  onChange={(e) =>
                    setFormData({ ...formData, [fieldKey]: e.target.value })
                  }
                  className="input-field !py-3 text-sm"
                />
              </div>
            ))}

            {/* Print Specs & Quantity */}
            <div className="pt-3 border-t border-[var(--color-primary)]/15 space-y-3">
              <h3 className="text-xs font-black text-[var(--color-primary)] uppercase tracking-wider">
                প্রিন্ট স্পেসিফিকেশন ও কপি সংখ্যা
              </h3>

              <div className="grid grid-cols-3 gap-2">
                {[...new Set([template.minQuantity, template.minQuantity * 2, template.minQuantity * 5])].map((qty) => (
                  <button
                    key={qty}
                    type="button"
                    onClick={() => setCopyCount(qty)}
                    className={`py-2.5 rounded-xl text-xs font-black border transition-all ${
                      copyCount === qty
                        ? 'bg-[var(--color-primary)] text-white border-[var(--color-primary)] shadow-sm'
                        : 'bg-white/60 text-[var(--color-text-dark)] border-white/80 hover:bg-white'
                    }`}
                  >
                    {qty} কপি
                  </button>
                ))}
              </div>

              {template.serviceType === 'VISITING_CARD' && (
              <div>
                <label className="text-xs font-bold text-[var(--color-text-dark)]/80 block mb-1">
                  কাগজ ও ল্যামিনেশন:
                </label>
                <select
                  value={paperType}
                  onChange={(e) => setPaperType(e.target.value)}
                  className="input-field !py-2.5 text-xs sm:text-sm"
                >
                  <option value="300 GSM Art Card">৩০০ জিএসএম প্রিমিয়াম আর্ট কার্ড</option>
                  <option value="Matt Laminated 300 GSM">ম্যাট ল্যামিনেশন আর্ট কার্ড</option>
                  <option value="Gloss Laminated 300 GSM">গ্লস ল্যামিনেশন আর্ট কার্ড</option>
                </select>
              </div>
              )}

              {/* Customer Contact for Token */}
              <div>
                <label className="text-xs font-bold text-[var(--color-text-dark)]/80 block mb-1">
                  আপনার মোবাইল নম্বর <span className="text-red-500">*</span> (টোকেনের জন্য)
                </label>
                <input
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel"
                  value={orderPhone}
                  onChange={(e) => setOrderPhone(e.target.value)}
                  placeholder="01XXXXXXXXX"
                  className="input-field !py-3 text-sm font-mono"
                />
              </div>
            </div>

            {/* Bill Summary */}
            <div className="bg-white/60 rounded-2xl p-5 border border-white/80 space-y-2 text-xs sm:text-sm font-bold">
              <div className="flex justify-between text-[var(--color-text-dark)]/70">
                <span>অর্ডার সাইজ:</span>
                <span className="font-black text-[var(--color-text-dark)]">{copyCount} কপি</span>
              </div>
              <div className="flex justify-between text-[var(--color-text-dark)]/70">
                <span>{template.serviceType === 'VISITING_CARD' ? 'পেপার:' : 'সাইজ:'}</span>
                <span className="font-black text-[var(--color-text-dark)]">{template.serviceType === 'VISITING_CARD' ? paperType : template.dimensions}</span>
              </div>
              <div className="pt-2 border-t border-[var(--color-primary)]/15 flex justify-between items-center">
                <span className="font-black text-[var(--color-text-dark)]">সর্বমোট বিল:</span>
                <span className="text-2xl font-black text-[var(--color-primary)] font-mono">
                  {calculateTotal() === null ? 'দাম লোড হচ্ছে…' : formatBdt(calculateTotal()!)}
                </span>
              </div>
            </div>

            <PricingNotice loading={pricingLoading} error={pricingError} retry={retryPricing} />
            {error && (
              <div role="alert" className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 text-center font-bold">
                {error}
              </div>
            )}

            <button
              onClick={handleSubmit}
              disabled={submitting || calculateTotal() === null}
              className="btn-primary w-full py-4 text-base shadow-xl"
            >
              {submitting ? (
                <>
                  <RefreshCw className="w-5 h-5 animate-spin" />
                  <span>ডিজাইন সাবমিট হচ্ছে...</span>
                </>
              ) : (
                <>
                  <Printer className="w-5 h-5" />
                  <span>প্রিন্ট অর্ডার নিশ্চিত করুন{calculateTotal() === null ? '' : ` (${formatBdt(calculateTotal()!)})`}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
