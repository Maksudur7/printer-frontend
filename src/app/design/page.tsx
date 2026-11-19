'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
  Palette,
  Search,
  ArrowLeft,
  Sparkles,
  Layers,
  ArrowRight,
  CreditCard,
  UserCheck,
  Flag,
  FileSpreadsheet,
} from 'lucide-react';
import { apiClient } from '@/lib/apiClient';
import LoadingSpinner from '@/components/LoadingSpinner';

interface TemplateItem {
  id: string;
  name: string;
  category: string;
  serviceType: string;
  thumbnailUrl: string;
  dimensions: { width: number; height: number; unit: string; dpi: number };
  defaultPrice: number;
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
    defaultPrice: 250,
    minQuantity: 100,
    fields: [
      { key: 'companyName', label: 'প্রতিষ্ঠানের নাম', type: 'text', default: 'Tech Park BD' },
      { key: 'ownerName', label: 'মালিকের নাম', type: 'text', default: 'মোঃ সাকিব আহমেদ' },
      { key: 'designation', label: 'পদবী', type: 'text', default: 'ব্যবস্থাপনা পরিচালক' },
      { key: 'phone', label: 'মোবাইল নম্বর', type: 'text', default: '01712345678' },
      { key: 'email', label: 'ইমেইল', type: 'email', default: 'sajib@techpark.com' },
      { key: 'address', label: 'ঠিকানা', type: 'textarea', default: 'মতিঝিল বা/এ, ঢাকা' },
    ],
  },
  {
    id: 'minimal-corporate-card',
    name: 'Minimal Corporate Visiting Card',
    category: 'VISITING_CARD',
    serviceType: 'VISITING_CARD',
    thumbnailUrl: '/templates/cards/minimal-corporate.png',
    dimensions: { width: 3.5, height: 2, unit: 'inch', dpi: 300 },
    defaultPrice: 250,
    minQuantity: 100,
    fields: [
      { key: 'companyName', label: 'কোম্পানির নাম', type: 'text', default: 'Apex Solutions' },
      { key: 'ownerName', label: 'নাম', type: 'text', default: 'তানভীর হাসান' },
      { key: 'designation', label: 'পদবী', type: 'text', default: 'চিফ এক্সিকিউটিভ অফিসার' },
      { key: 'phone', label: 'মোবাইল', type: 'text', default: '01811223344' },
      { key: 'email', label: 'ইমেইল', type: 'email', default: 'tanvir@apex.com' },
    ],
  },
  {
    id: 'school-student-id',
    name: 'School & College Student ID Card',
    category: 'ID_CARD',
    serviceType: 'ID_CARD_STUDENT',
    thumbnailUrl: '/templates/id-cards/student-id.png',
    dimensions: { width: 2.125, height: 3.37, unit: 'inch', dpi: 300 },
    defaultPrice: 60,
    minQuantity: 1,
    fields: [
      { key: 'instituteName', label: 'শিক্ষা প্রতিষ্ঠানের নাম', type: 'text', default: 'ঢাকা আইডিয়াল কলেজ' },
      { key: 'studentName', label: 'শিক্ষার্থীর নাম', type: 'text', default: 'মাহমুদুল হাসান' },
      { key: 'roll', label: 'রোল / আইডি', type: 'text', default: '1024' },
      { key: 'className', label: 'শ্রেণী / বিভাগ', type: 'text', default: 'একাদশ শ্রেণি (বিজ্ঞান)' },
      { key: 'bloodGroup', label: 'রক্তের গ্রুপ', type: 'text', default: 'B (+ve)' },
      { key: 'emergencyPhone', label: 'জরুরী অভিভাবক মোবাইল', type: 'text', default: '01911223344' },
    ],
  },
  {
    id: 'corporate-office-id',
    name: 'Corporate Employee ID Card',
    category: 'ID_CARD',
    serviceType: 'ID_CARD_OFFICE',
    thumbnailUrl: '/templates/id-cards/office-id.png',
    dimensions: { width: 2.125, height: 3.37, unit: 'inch', dpi: 300 },
    defaultPrice: 80,
    minQuantity: 1,
    fields: [
      { key: 'companyName', label: 'প্রতিষ্ঠানের নাম', type: 'text', default: 'ইনফোসিস বাংলাদেশ' },
      { key: 'employeeName', label: 'কর্মকর্তার নাম', type: 'text', default: 'ফারহানা ইসলাম' },
      { key: 'empId', label: 'এমপ্লয়ি আইডি', type: 'text', default: 'EMP-9021' },
      { key: 'department', label: 'বিভাগ', type: 'text', default: 'সফটওয়্যার ইঞ্জিনিয়ারিং' },
      { key: 'bloodGroup', label: 'ব্লাড গ্রুপ', type: 'text', default: 'O (+ve)' },
    ],
  },
  {
    id: 'shop-opening-banner',
    name: 'Shop Opening & Promo Banner',
    category: 'BANNER',
    serviceType: 'BANNER',
    thumbnailUrl: '/templates/banners/shop-opening.png',
    dimensions: { width: 8, height: 3, unit: 'feet', dpi: 100 },
    defaultPrice: 450,
    minQuantity: 1,
    fields: [
      { key: 'shopName', label: 'দোকান / শোরুমের নাম', type: 'text', default: 'আল-মদিনা ক্লথ স্টোর' },
      { key: 'tagline', label: 'স্লোগান / অফার বার্তা', type: 'text', default: 'শুভ উদ্বোধন উপলক্ষে বিশেষ ২০% ছাড়!' },
      { key: 'openingDate', label: 'উদ্বোধনের তারিখ', type: 'text', default: '০১ ডিসেম্বর, ২০২৬' },
      { key: 'address', label: 'ঠিকানা', type: 'textarea', default: 'দোকান নং ১২, সিটি প্লাজা, ঢাকা' },
      { key: 'phone', label: 'যোগাযোগ নম্বর', type: 'text', default: '01700112233' },
    ],
  },
  {
    id: 'standard-cash-memo',
    name: 'Standard Retail Cash Memo',
    category: 'CASH_MEMO',
    serviceType: 'CASH_MEMO',
    thumbnailUrl: '/templates/memos/cash-memo.png',
    dimensions: { width: 5.5, height: 8.5, unit: 'inch', dpi: 300 },
    defaultPrice: 150,
    minQuantity: 50,
    fields: [
      { key: 'shopName', label: 'প্রতিষ্ঠানের নাম', type: 'text', default: 'রহমান অ্যান্ড ব্রাদার্স' },
      { key: 'proprietor', label: 'প্রোপাইটর', type: 'text', default: 'হাজী মোঃ খলিলুর রহমান' },
      { key: 'address', label: 'ঠিকানা', type: 'text', default: 'চকবাজার, ঢাকা' },
      { key: 'phone', label: 'মোবাইল', type: 'text', default: '01800112233' },
    ],
  },
];

function DesignGalleryContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const kioskId = searchParams.get('kiosk');

  const [templates, setTemplates] = useState<TemplateItem[]>(FALLBACK_TEMPLATES);
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);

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
        // Keep fallback templates if server offline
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
    <div className="min-h-screen bg-gray-950 text-white p-4 sm:p-6 pb-20">
      {/* Top Bar */}
      <div className="max-w-6xl mx-auto flex items-center justify-between py-2 mb-4">
        <Link
          href={`/${kioskId ? `?kiosk=${kioskId}` : ''}`}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-gray-400 hover:text-white bg-gray-900 border border-gray-800 px-3.5 py-2 rounded-xl transition-all"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>হোম পেজে ফিরুন</span>
        </Link>
        <span className="text-xs font-bold text-orange-400 bg-orange-950/60 border border-orange-800 px-3 py-1 rounded-full">
          🎨 Canva-Style Design Studio
        </span>
      </div>

      {/* Header */}
      <div className="max-w-3xl mx-auto text-center pt-2 pb-6">
        <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-orange-500 to-pink-600 flex items-center justify-center mx-auto mb-3 shadow-lg shadow-orange-500/30">
          <Palette className="w-8 h-8 text-white" />
        </div>
        <h1 className="text-2xl sm:text-4xl font-black tracking-tight">
          রেডিমেড ডিজাইন গ্যালারি
        </h1>
        <p className="text-gray-400 text-xs sm:text-sm mt-1.5 max-w-lg mx-auto">
          পছন্দের টেমপ্লেট নির্বাচন করুন → নিজের তথ্য লিখুন → কিয়স্ক প্রিন্টারে সরাসরি প্রিন্ট পান
        </p>
      </div>

      {/* Search & Categories Bar */}
      <div className="max-w-6xl mx-auto mb-8 space-y-4">
        <div className="max-w-xl mx-auto relative">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="টেমপ্লেটের নাম দিয়ে খুঁজুন (যেমন: visiting card, id card)..."
            className="w-full bg-gray-900/90 text-white rounded-2xl px-5 py-3.5 pl-11 text-sm border border-gray-800 focus:outline-none focus:border-orange-500"
          />
          <Search className="w-5 h-5 text-gray-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
        </div>

        {/* Category Pills */}
        <div className="flex items-center justify-center gap-2 overflow-x-auto pb-1 scrollbar-none">
          {categories.map((c) => {
            const Icon = c.icon;
            return (
              <button
                key={c.id}
                onClick={() => setSelectedCategory(c.id)}
                className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-1.5 transition-all whitespace-nowrap ${
                  selectedCategory === c.id
                    ? 'bg-gradient-to-r from-orange-500 to-pink-600 text-white shadow-lg shadow-orange-500/30'
                    : 'bg-gray-900 text-gray-400 hover:text-white border border-gray-800'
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
      <div className="max-w-6xl mx-auto">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((t) => (
            <motion.div
              key={t.id}
              whileHover={{ y: -4 }}
              className="bg-gray-900/80 rounded-3xl p-5 border border-gray-800 hover:border-orange-500/50 transition-all flex flex-col justify-between shadow-xl group"
            >
              <div>
                {/* Visual Preview Box */}
                <div className="w-full h-44 rounded-2xl bg-gradient-to-br from-gray-800 via-gray-850 to-gray-900 border border-gray-700/60 p-4 flex flex-col items-center justify-center relative overflow-hidden mb-4 group-hover:border-orange-500/40 transition-colors">
                  <div className="w-36 h-24 rounded-xl bg-gradient-to-br from-blue-900 to-indigo-950 p-3 shadow-lg border border-blue-400/30 flex flex-col justify-between text-left transform group-hover:scale-105 transition-transform duration-300">
                    <div className="w-6 h-6 rounded-md bg-white/20 flex items-center justify-center text-xs">
                      ✨
                    </div>
                    <div>
                      <div className="w-16 h-2 rounded bg-white/80 mb-1" />
                      <div className="w-10 h-1.5 rounded bg-white/50" />
                    </div>
                  </div>
                  <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-md bg-black/60 text-[10px] font-mono text-gray-300">
                    {t.dimensions.width}×{t.dimensions.height} {t.dimensions.unit}
                  </span>
                </div>

                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 bg-orange-500/10 text-orange-400 rounded-full border border-orange-500/30">
                    {t.category}
                  </span>
                  <span className="text-xs font-mono font-bold text-green-400">
                    শুরু ৳{t.defaultPrice}
                  </span>
                </div>

                <h3 className="font-extrabold text-white text-base mt-2 group-hover:text-orange-400 transition-colors">
                  {t.name}
                </h3>
                <p className="text-gray-400 text-xs mt-1">
                  নূন্যতম অর্ডার: {t.minQuantity} কপি • হাই-রেজ্যুলেশন প্রিন্ট
                </p>
              </div>

              <Link
                href={`/design/editor/${t.id}${kioskId ? `?kiosk=${kioskId}` : ''}`}
                className="mt-5 w-full bg-orange-600 hover:bg-orange-500 text-white rounded-xl py-3 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 shadow-lg shadow-orange-600/30 active:scale-95 transition-all text-center"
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
