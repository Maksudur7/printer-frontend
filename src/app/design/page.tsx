'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
  Palette,
  Search,
  ArrowLeft,
  Layers,
  ArrowRight,
  CreditCard,
  UserCheck,
  Flag,
  FileSpreadsheet,
} from 'lucide-react';
import { apiClient } from '@/lib/apiClient';
import LoadingSpinner from '@/components/LoadingSpinner';
import { usePricing, formatBdt } from '@/lib/pricing';
import PricingNotice from '@/components/PricingNotice';

interface TemplateItem {
  id: string;
  name: string;
  category: string;
  serviceType: string;
  thumbnailUrl: string;
  dimensions: { width: number; height: number; unit: string; dpi: number };
  defaultPrice?: number;
  minQuantity: number;
  fields: { key: string; label: string; type: string; default?: string }[];
}

const FALLBACK_TEMPLATES: TemplateItem[] = [
  {
    id: 'ocean-luxury-card',
    name: 'Ocean Luxury Visiting Card',
    category: 'VISITING_CARD',
    serviceType: 'VISITING_CARD',
    thumbnailUrl: '/templates/cards/ocean-luxury.png',
    dimensions: { width: 3.5, height: 2, unit: 'inch', dpi: 300 },
    minQuantity: 100,
    fields: [
      { key: 'companyName', label: 'প্রতিষ্ঠানের নাম', type: 'text', default: '' },
      { key: 'ownerName', label: 'মালিকের নাম', type: 'text', default: '' },
      { key: 'designation', label: 'পদবী', type: 'text', default: '' },
      { key: 'phone', label: 'মোবাইল নম্বর', type: 'text', default: '' },
      { key: 'email', label: 'ইমেইল', type: 'email', default: '' },
      { key: 'address', label: 'ঠিকানা', type: 'textarea', default: '' },
    ],
  },
  {
    id: 'minimal-corporate-card',
    name: 'Minimal Corporate Visiting Card',
    category: 'VISITING_CARD',
    serviceType: 'VISITING_CARD',
    thumbnailUrl: '/templates/cards/minimal-corporate.png',
    dimensions: { width: 3.5, height: 2, unit: 'inch', dpi: 300 },
    minQuantity: 100,
    fields: [
      { key: 'companyName', label: 'কোম্পানির নাম', type: 'text', default: '' },
      { key: 'ownerName', label: 'নাম', type: 'text', default: '' },
      { key: 'designation', label: 'পদবী', type: 'text', default: '' },
      { key: 'phone', label: 'মোবাইল', type: 'text', default: '' },
      { key: 'email', label: 'ইমেইল', type: 'email', default: '' },
    ],
  },
  {
    id: 'school-student-id',
    name: 'School & College Student ID Card',
    category: 'ID_CARD',
    serviceType: 'ID_CARD_STUDENT',
    thumbnailUrl: '/templates/id-cards/student-id.png',
    dimensions: { width: 2.125, height: 3.37, unit: 'inch', dpi: 300 },
    minQuantity: 1,
    fields: [
      { key: 'instituteName', label: 'শিক্ষা প্রতিষ্ঠানের নাম', type: 'text', default: '' },
      { key: 'studentName', label: 'শিক্ষার্থীর নাম', type: 'text', default: '' },
      { key: 'roll', label: 'রোল / আইডি', type: 'text', default: '' },
      { key: 'className', label: 'শ্রেণী / বিভাগ', type: 'text', default: '' },
      { key: 'bloodGroup', label: 'রক্তের গ্রুপ', type: 'text', default: '' },
      { key: 'emergencyPhone', label: 'জরুরী অভিভাবক মোবাইল', type: 'text', default: '' },
    ],
  },
  {
    id: 'corporate-office-id',
    name: 'Corporate Employee ID Card',
    category: 'ID_CARD',
    serviceType: 'ID_CARD_OFFICE',
    thumbnailUrl: '/templates/id-cards/office-id.png',
    dimensions: { width: 2.125, height: 3.37, unit: 'inch', dpi: 300 },
    minQuantity: 1,
    fields: [
      { key: 'companyName', label: 'প্রতিষ্ঠানের নাম', type: 'text', default: '' },
      { key: 'employeeName', label: 'কর্মকর্তার নাম', type: 'text', default: '' },
      { key: 'empId', label: 'এমপ্লয়ি আইডি', type: 'text', default: '' },
      { key: 'department', label: 'বিভাগ', type: 'text', default: '' },
      { key: 'bloodGroup', label: 'ব্লাড গ্রুপ', type: 'text', default: '' },
    ],
  },
  {
    id: 'shop-opening-banner',
    name: 'Shop Opening & Promo Banner',
    category: 'BANNER',
    serviceType: 'BANNER',
    thumbnailUrl: '/templates/banners/shop-opening.png',
    dimensions: { width: 8, height: 3, unit: 'feet', dpi: 100 },
    minQuantity: 1,
    fields: [
      { key: 'shopName', label: 'দোকান / শোরুমের নাম', type: 'text', default: '' },
      { key: 'tagline', label: 'স্লোগান / অফার বার্তা', type: 'text', default: '' },
      { key: 'openingDate', label: 'উদ্বোধনের তারিখ', type: 'text', default: '' },
      { key: 'address', label: 'ঠিকানা', type: 'textarea', default: '' },
      { key: 'phone', label: 'যোগাযোগ নম্বর', type: 'text', default: '' },
    ],
  },
  {
    id: 'standard-cash-memo',
    name: 'Standard Retail Cash Memo',
    category: 'CASH_MEMO',
    serviceType: 'CASH_MEMO',
    thumbnailUrl: '/templates/memos/cash-memo.png',
    dimensions: { width: 5.5, height: 8.5, unit: 'inch', dpi: 300 },
    minQuantity: 50,
    fields: [
      { key: 'shopName', label: 'প্রতিষ্ঠানের নাম', type: 'text', default: '' },
      { key: 'proprietor', label: 'প্রোপাইটর', type: 'text', default: '' },
      { key: 'address', label: 'ঠিকানা', type: 'text', default: '' },
      { key: 'phone', label: 'মোবাইল', type: 'text', default: '' },
    ],
  },
];

function DesignGalleryContent() {
  const searchParams = useSearchParams();
  const kioskId = searchParams.get('kiosk') || searchParams.get('deviceId');

  const [templates, setTemplates] = useState<TemplateItem[]>(FALLBACK_TEMPLATES);
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const { pricing, loading: pricingLoading, error: pricingError, retry: retryPricing } = usePricing();

  useEffect(() => {
    setLoading(true);
    apiClient
      .get<TemplateItem[]>('/v1/design-studio/templates')
      .then((res) => {
        if (res.data && res.data.length > 0) {
          setTemplates(res.data);
        }
      })
      .catch(() => {
        // Keep fallback template names/fields if server offline; prices
        // still come only from the pricing endpoint (or an honest error).
      })
      .finally(() => setLoading(false));
  }, []);

  const categories = [
    { id: 'ALL', label: 'সব টেমপ্লেট', icon: Layers },
    { id: 'VISITING_CARD', label: 'ভিজিটিং কার্ড', icon: CreditCard },
    { id: 'ID_CARD', label: 'আইডি কার্ড', icon: UserCheck },
    { id: 'BANNER', label: 'ব্যানার ও সাইনবোর্ড', icon: Flag },
    { id: 'CASH_MEMO', label: 'ক্যাশ মেমো', icon: FileSpreadsheet },
  ];

  const filtered = templates.filter((t) => {
    const matchesCat =
      selectedCategory === 'ALL' ||
      t.category === selectedCategory ||
      (selectedCategory === 'ID_CARD' && t.category.includes('ID'));
    const matchesSearch =
      !searchQuery ||
      t.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      t.category.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCat && matchesSearch;
  });

  return (
    <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
      {/* Top Bar */}
      <div className="flex items-center justify-between mb-6">
        <Link
          href={`/${kioskId ? `?kiosk=${encodeURIComponent(kioskId)}` : ''}`}
          className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-[var(--color-primary)] hover:opacity-80 bg-white/70 border border-white/80 px-4 py-2 rounded-2xl backdrop-blur-md shadow-sm transition-all"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>হোম পেজে ফিরুন</span>
        </Link>
        <span className="text-xs font-black text-[var(--color-primary)] bg-white/70 border border-white/80 px-3.5 py-1.5 rounded-full shadow-sm">
          🎨 Design Studio
        </span>
      </div>

      {/* Header */}
      <div className="max-w-3xl mx-auto text-center pt-2 pb-6">
        <div className="w-20 h-20 rounded-[2rem] bg-gradient-to-br from-[var(--color-primary)] to-[var(--color-secondary)] flex items-center justify-center mx-auto mb-4 shadow-xl shadow-green-900/15 text-white">
          <Palette className="w-10 h-10" />
        </div>
        <h1 className="text-3xl sm:text-4xl font-black uppercase tracking-tighter mb-2">
          রেডিমেড <span className="text-[var(--color-accent)]">ডিজাইন গ্যালারি</span>
        </h1>
        <p className="text-[var(--color-text-dark)] opacity-70 text-sm max-w-lg mx-auto font-bold">
          পছন্দের টেমপ্লেট নির্বাচন করুন → নিজের তথ্য লিখুন → কিয়স্ক প্রিন্টারে সরাসরি প্রিন্ট পান
        </p>
      </div>

      {/* Search & Categories Bar */}
      <div className="mb-8 space-y-4">
        <div className="max-w-xl mx-auto relative">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="টেমপ্লেটের নাম দিয়ে খুঁজুন (যেমন: visiting card, id card)..."
            aria-label="টেমপ্লেট খুঁজুন"
            className="input-field !pl-11 text-sm"
          />
          <Search className="w-5 h-5 text-[var(--color-primary)] opacity-50 absolute left-3.5 top-1/2 -translate-y-1/2" />
        </div>

        {/* Category Pills */}
        <div className="flex items-center justify-center gap-2 overflow-x-auto pb-1 scrollbar-none">
          {categories.map((c) => {
            const Icon = c.icon;
            return (
              <button
                type="button"
                key={c.id}
                aria-pressed={selectedCategory === c.id}
                onClick={() => setSelectedCategory(c.id)}
                className={`px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-bold flex items-center gap-1.5 transition-all whitespace-nowrap ${
                  selectedCategory === c.id
                    ? 'bg-[var(--color-primary)] text-white shadow-md shadow-green-900/10'
                    : 'bg-white/60 text-[var(--color-text-dark)]/70 hover:bg-white border border-white/70'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{c.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Templates Grid */}
      <div>
        {loading && (
          <p role="status" className="text-center text-xs font-bold text-[var(--color-text-dark)]/60 mb-4">
            টেমপ্লেট লোড হচ্ছে...
          </p>
        )}
        <div className="mb-4">
          <PricingNotice loading={pricingLoading} error={pricingError} retry={retryPricing} />
        </div>
        {!loading && filtered.length === 0 && (
          <div className="glass-card p-10 text-center">
            <p className="text-sm font-black text-[var(--color-text-dark)]">কোনো টেমপ্লেট পাওয়া যায়নি</p>
            <p className="text-xs text-[var(--color-text-dark)]/60 mt-1">অন্য নামে খুঁজুন অথবা ক্যাটাগরি পরিবর্তন করুন।</p>
            <button
              type="button"
              onClick={() => { setSearchQuery(''); setSelectedCategory('ALL'); }}
              className="btn-primary mt-4 px-5 py-2.5 !rounded-xl !text-xs"
            >
              সব টেমপ্লেট দেখুন
            </button>
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((t) => (
            <motion.div
              key={t.id}
              whileHover={{ y: -4 }}
              className="glass-card p-6 flex flex-col justify-between group shadow-glass"
            >
              <div>
                {/* Visual Preview Box */}
                <div className="w-full h-44 rounded-2xl bg-white/50 border border-white/80 p-4 flex flex-col items-center justify-center relative overflow-hidden mb-4 shadow-inner">
                  <div className="w-36 h-24 rounded-xl bg-gradient-to-br from-[var(--color-primary)] to-[#254f17] p-3 shadow-lg border border-white/30 flex flex-col justify-between text-left transform group-hover:scale-105 transition-transform duration-300 text-white">
                    <div className="w-6 h-6 rounded-md bg-white/20 flex items-center justify-center text-xs">
                      ✨
                    </div>
                    <div>
                      <div className="w-16 h-2 rounded bg-white/80 mb-1" />
                      <div className="w-10 h-1.5 rounded bg-white/50" />
                    </div>
                  </div>
                  <span className="absolute bottom-2 right-2 px-2.5 py-0.5 rounded-md bg-[#1A2E0D]/60 backdrop-blur-md text-[10px] font-mono text-white">
                    {t.dimensions.width}×{t.dimensions.height} {t.dimensions.unit}
                  </span>
                </div>

                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 bg-[var(--color-secondary)]/30 text-[var(--color-text-dark)] rounded-full border border-white/60">
                    {categories.find((c) => c.id === t.category)?.label || t.category}
                  </span>
                  <span className="text-xs font-mono font-black text-[var(--color-primary)]">
                    {pricing?.design[t.serviceType]
                      ? `শুরু ${formatBdt(pricing.design[t.serviceType].minTotal)}`
                      : pricingError ? 'দাম জানা যাচ্ছে না' : 'দাম লোড হচ্ছে…'}
                  </span>
                </div>

                <h3 className="font-black text-[var(--color-text-dark)] text-lg mt-2 group-hover:text-[var(--color-primary)] transition-colors">
                  {t.name}
                </h3>
                <p className="text-[var(--color-text-dark)]/60 text-xs mt-1 font-bold">
                  ন্যূনতম অর্ডার: {pricing?.design[t.serviceType]?.minQuantity ?? t.minQuantity} কপি • হাই-রেজ্যুলেশন প্রিন্ট
                </p>
              </div>

              <Link
                href={`/design/editor/${t.id}${kioskId ? `?kiosk=${encodeURIComponent(kioskId)}` : ''}`}
                className="btn-primary mt-5 w-full !py-3 !rounded-xl !text-xs sm:!text-sm flex items-center justify-center gap-1.5"
              >
                <span>কাস্টমাইজ ও প্রিন্ট করুন</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </motion.div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function DesignGalleryPage() {
  return (
    <Suspense fallback={<LoadingSpinner fullPage message="ডিজাইন গ্যালারি লোড হচ্ছে..." />}>
      <DesignGalleryContent />
    </Suspense>
  );
}
