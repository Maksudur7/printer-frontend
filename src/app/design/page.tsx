'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
  Palette,
  Search,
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
import { BackLink, EmptyState, PageHeader } from '@/components/ui';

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
        <BackLink href={`/${kioskId ? `?kiosk=${encodeURIComponent(kioskId)}` : ''}`} />
      </div>

      {/* Header */}
      <PageHeader icon={Palette} title={<>রেডিমেড <span className="text-accent-dark">ডিজাইন</span></>}
        subtitle="১. পছন্দের ডিজাইন বেছে নিন → ২. নিজের তথ্য লিখুন → ৩. দাম দেখে প্রিন্ট করুন" />

      {/* Document templates live in their own library */}
      <Link
        href={`/templates${kioskId ? `?kiosk=${encodeURIComponent(kioskId)}` : ''}`}
        className="glass-card mb-6 flex min-h-12 items-center justify-between gap-3 p-4 font-bold text-text-dark"
      >
        <span>আবেদন / চিঠি / দলিলের লেখা টেমপ্লেট খুঁজছেন?</span>
        <span className="flex items-center gap-1 text-primary-dark">
          টেমপ্লেট লাইব্রেরি <ArrowRight className="h-4 w-4" aria-hidden />
        </span>
      </Link>

      {/* Search & Categories Bar */}
      <div className="mb-8 space-y-4">
        <div className="max-w-xl mx-auto relative">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="ডিজাইনের নাম দিয়ে খুঁজুন (যেমন: ভিজিটিং কার্ড)"
            aria-label="টেমপ্লেট খুঁজুন"
            className="input-field !pl-11"
          />
          <Search className="w-5 h-5 text-primary-dark opacity-75 absolute left-3.5 top-1/2 -translate-y-1/2" />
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
                className={`min-h-12 px-4 rounded-2xl text-sm font-bold flex items-center gap-1.5 transition-all whitespace-nowrap ${
                  selectedCategory === c.id
                    ? 'bg-primary text-white shadow-md shadow-primary/10'
                    : 'bg-white/60 text-text-dark/70 hover:bg-white border border-white/70'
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
          <p role="status" className="text-center text-xs font-bold text-text-dark/75 mb-4">
            টেমপ্লেট লোড হচ্ছে...
          </p>
        )}
        <div className="mb-4">
          <PricingNotice loading={pricingLoading} error={pricingError} retry={retryPricing} />
        </div>
        {!loading && filtered.length === 0 && (
          <EmptyState title="কোনো ডিজাইন পাওয়া যায়নি" body="অন্য নামে খুঁজুন, অথবা সব ডিজাইন দেখুন।">
            <button type="button" onClick={() => { setSearchQuery(''); setSelectedCategory('ALL'); }} className="btn-primary mt-4">
              সব ডিজাইন দেখুন
            </button>
          </EmptyState>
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
                  <div className="w-36 h-24 rounded-xl bg-gradient-to-br from-primary to-primary-dark p-3 shadow-lg border border-white/30 flex flex-col justify-between text-left transform group-hover:scale-105 transition-transform duration-300 text-white">
                    <div className="w-6 h-6 rounded-md bg-white/20 flex items-center justify-center text-xs">
                      ✨
                    </div>
                    <div>
                      <div className="w-16 h-2 rounded bg-white/80 mb-1" />
                      <div className="w-10 h-1.5 rounded bg-white/50" />
                    </div>
                  </div>
                  <span className="absolute bottom-2 right-2 px-2.5 py-0.5 rounded-md bg-text-dark/60 backdrop-blur-md text-xs font-mono text-white">
                    {t.dimensions.width}×{t.dimensions.height} {t.dimensions.unit}
                  </span>
                </div>

                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-black uppercase px-2.5 py-0.5 bg-secondary/30 text-text-dark rounded-full border border-white/60">
                    {categories.find((c) => c.id === t.category)?.label || t.category}
                  </span>
                  <span className="text-xs font-mono font-black text-primary-dark">
                    {pricing?.design[t.serviceType]
                      ? `শুরু ${formatBdt(pricing.design[t.serviceType].minTotal)}`
                      : pricingError ? 'দাম জানা যাচ্ছে না' : 'দাম লোড হচ্ছে…'}
                  </span>
                </div>

                <h3 className="font-black text-text-dark text-lg mt-2 group-hover:text-primary-dark transition-colors">
                  {t.name}
                </h3>
                <p className="text-text-dark/75 text-xs mt-1 font-bold">
                  কমপক্ষে {pricing?.design[t.serviceType]?.minQuantity ?? t.minQuantity} কপি নিতে হবে
                </p>
              </div>

              <Link
                href={`/design/editor/${encodeURIComponent(t.id)}${kioskId ? `?kiosk=${encodeURIComponent(kioskId)}` : ''}`}
                className="btn-primary mt-5 w-full"
              >
                <span>তথ্য দিয়ে প্রিন্ট করুন</span>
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
