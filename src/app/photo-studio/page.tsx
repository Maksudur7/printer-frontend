'use client';

import React, { useState, useRef, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Camera,
  Upload,
  Sparkles,
  Sliders,
  Printer,
  ArrowLeft,
  ArrowRight,
  Check,
  RefreshCw,
  Scissors,
  Layers,
  ShieldCheck,
  User,
  Phone,
  Image as ImageIcon,
  CheckCircle2,
  Menu,
  FileText,
} from 'lucide-react';
import { apiClient } from '@/lib/apiClient';
import { useJobStore } from '@/store/job.store';
import { useDrawerStore } from '@/store/useDrawerStore';
import TokenSuccessScreen from '@/components/TokenSuccessScreen';
import LoadingSpinner from '@/components/LoadingSpinner';
import StudioWorkspace from '@/components/studio/StudioWorkspace';

const BD_GOVT_PRESETS = [
  {
    id: 'BD_PASSPORT',
    name: 'বাংলাদেশ ই-পাসপোর্ট',
    spec: '45x55mm • সাদা ব্যাকগ্রাউন্ড',
    bgColor: '#FFFFFF',
    layout: '4_passport',
    suit: 'suit_navy',
    price: 50,
  },
  {
    id: 'BD_NID',
    name: 'জাতীয় পরিচয়পত্র / NID',
    spec: '40x50mm • হালকা নীল ব্যাকগ্রাউন্ড',
    bgColor: '#38BDF8',
    layout: '4_passport',
    suit: 'none',
    price: 50,
  },
  {
    id: 'JOB_INTERVIEW',
    name: 'চাকরি ও ভাইভা স্পেশাল',
    spec: '35x45mm • ফর্মাল স্যুট ও টাই',
    bgColor: '#FFFFFF',
    layout: '8_passport',
    suit: 'suit_black',
    price: 80,
  },
  {
    id: 'STAMP_SIZE',
    name: 'স্ট্যাম্প সাইজ ফটো',
    spec: '20x25mm • ১২ কপি শীট',
    bgColor: '#FFFFFF',
    layout: 'stamp_combo',
    suit: 'none',
    price: 40,
  },
];

const BG_COLORS = [
  { name: 'সাদা (White)', hex: '#FFFFFF', border: 'border-gray-300' },
  { name: 'হালকা নীল (Sky Blue)', hex: '#38BDF8', border: 'border-sky-400' },
  { name: 'রয়্যাল ব্লু (Royal Blue)', hex: '#1D4ED8', border: 'border-blue-600' },
  { name: 'হালকা গ্রে (Off White)', hex: '#F1F5F9', border: 'border-slate-300' },
  { name: 'গাঢ় লাল (Crimson)', hex: '#991B1B', border: 'border-red-700' },
];

const SUIT_OPTIONS = [
  { id: 'none', label: 'নিজের পোশাক', emoji: '👕' },
  { id: 'suit_navy', label: 'নেভি ব্লু স্যুট', emoji: '👔' },
  { id: 'suit_black', label: 'কালো ব্লেজার ও টাই', emoji: '🤵' },
  { id: 'suit_female', label: 'ফর্মাল নারী ব্লেজার', emoji: '👩‍💼' },
  { id: 'traditional', label: 'পাঞ্জাবি ও কটি', emoji: '🥻' },
];

function PhotoStudioContent() {
  const searchParams = useSearchParams();
  const kioskId = searchParams.get('kiosk') || 'KIOSK-01';
  const modeParam = searchParams.get('mode');
  const [viewMode, setViewMode] = useState<'pro' | 'express'>(modeParam === 'express' ? 'express' : 'pro');

  const openDrawer = useDrawerStore((s) => s.openDrawer);
  const { customerPhone, setCustomerPhone, setCurrentJob } = useJobStore();

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  // AI & Studio Settings
  const [activePreset, setActivePreset] = useState<string>('BD_PASSPORT');
  const [bgColor, setBgColor] = useState<string>('#FFFFFF');
  const [suitType, setSuitType] = useState<string>('suit_navy');
  const [brightness, setBrightness] = useState<number>(0);
  const [contrast, setContrast] = useState<number>(0);
  const [smoothing, setSmoothing] = useState<number>(10);
  const [layoutPreset, setLayoutPreset] = useState<string>('4_passport');
  const [paperType, setPaperType] = useState<'GLOSSY' | 'MATTE'>('GLOSSY');
  const [copyCount, setCopyCount] = useState<number>(1);

  // Customer Contact
  const [phone, setPhone] = useState<string>(customerPhone || '');
  const [customerName, setCustomerName] = useState<string>('');

  // Submit / Processing State
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [completedJob, setCompletedJob] = useState<{
    token: string;
    jobId: string;
    totalAmount: number;
  } | null>(null);
  const [error, setError] = useState<string>('');

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setSelectedFile(file);
      setPreviewUrl(URL.createObjectURL(file));
      setStep(2);
    }
  };

  const applyGovtPreset = (p: typeof BD_GOVT_PRESETS[0]) => {
    setActivePreset(p.id);
    setBgColor(p.bgColor);
    setLayoutPreset(p.layout);
    setSuitType(p.suit);
  };

  const calculateTotal = () => {
    let unit = 50;
    if (layoutPreset === '8_passport') unit = 80;
    if (layoutPreset === 'stamp_combo') unit = 40;
    return unit * copyCount;
  };

  const handleSubmit = async () => {
    if (!selectedFile) {
      setError('অনুগ্রহ করে একটি ছবি নির্বাচন করুন।');
      setStep(1);
      return;
    }
    if (!phone || phone.length < 11) {
      setError('সঠিক ১১ ডিজিটের মোবাইল নম্বর দিন (যেমন: 017XXXXXXXX)।');
      return;
    }

    setSubmitting(true);
    setError('');

    try {
      const formData = new FormData();
      formData.append('image', selectedFile);
      formData.append('kioskId', kioskId);
      formData.append('phone', phone.trim());
      if (customerName) formData.append('name', customerName.trim());
      formData.append('bgColor', bgColor);
      formData.append('layoutPreset', layoutPreset);
      formData.append('govtPreset', activePreset);
      formData.append('suitType', suitType);
      formData.append('brightness', String(brightness));
      formData.append('contrast', String(contrast));
      formData.append('smoothing', String(smoothing));
      formData.append('copyCount', String(copyCount));
      formData.append('paperType', paperType);
      formData.append('unitPrice', String(calculateTotal() / copyCount));

      const res = await apiClient.post('/v1/photo-studio/upload', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });

      const data = res.data;
      if (data && data.token) {
        setCustomerPhone(phone.trim());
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
      setError(err.message || 'ফটো প্রসেসিং জমা দিতে সমস্যা হয়েছে।');
    } finally {
      setSubmitting(false);
    }
  };

  // If completed, show TokenSuccessScreen
  if (completedJob) {
    return (
      <TokenSuccessScreen
        token={completedJob.token}
        phone={phone}
        kioskId={kioskId}
        title="AI ফটো অর্ডার নিশ্চিত হয়েছে!"
        subtitle="আপনার ছবি প্রসেস ও প্রিন্ট কিউতে যুক্ত হয়েছে"
        totalAmount={completedJob.totalAmount}
        jobType="photo"
      />
    );
  }

  if (viewMode === 'pro') {
    return (
      <div className="relative">
        <div className="fixed top-3 right-6 z-50 flex items-center gap-1.5 bg-slate-900/95 border border-slate-700/90 rounded-xl p-1 text-xs shadow-2xl backdrop-blur-md">
          <button
            onClick={() => setViewMode('pro')}
            className="px-3 py-1.5 rounded-lg font-bold transition bg-indigo-600 text-white shadow-md"
          >
            Studio Pro (300 DPI)
          </button>
          <button
            onClick={() => setViewMode('express')}
            className="px-3 py-1.5 rounded-lg font-bold transition text-slate-400 hover:text-white"
          >
            Kiosk Express
          </button>
        </div>
        <StudioWorkspace initialKioskId={kioskId} />
      </div>
    );
  }

  return (
    <div className="w-full max-w-2xl mx-auto px-4 sm:px-6 py-6 sm:py-10">
      {/* Top Header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <Link
            href={`/${kioskId ? `?kiosk=${encodeURIComponent(kioskId)}` : ''}`}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--color-primary)] hover:opacity-80 bg-white/70 border border-white/80 px-3 py-1.5 rounded-xl transition-all shadow-sm"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>হোম</span>
          </Link>
          <button
            type="button"
            onClick={openDrawer}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--color-primary)] bg-white/70 hover:bg-white border border-white/80 px-3 py-1.5 rounded-xl transition-all shadow-sm cursor-pointer"
          >
            <Menu className="w-3.5 h-3.5" />
            <span>সার্ভিস মেনু</span>
          </button>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-black tracking-wider uppercase px-3 py-1 bg-white/70 text-[var(--color-primary)] rounded-full border border-white/80 shadow-sm">
            AI Photo Studio
          </span>
        </div>
      </div>

      {/* Step Indicators */}
      <div className="mb-6">
        <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
          {[
            { s: 1, label: '১. আপলোড' },
            { s: 2, label: '২. AI এডিট' },
            { s: 3, label: '৩. সাইজ' },
            { s: 4, label: '৪. প্রিন্ট' },
          ].map(({ s, label }) => (
            <button
              key={s}
              onClick={() => {
                if (previewUrl || s === 1) setStep(s as any);
              }}
              className={`py-2.5 px-1 text-center rounded-2xl text-xs font-black transition-all ${
                step === s
                  ? 'bg-[var(--color-primary)] text-white shadow-md shadow-green-900/10'
                  : step > s
                  ? 'bg-[var(--color-secondary)]/30 text-[var(--color-text-dark)] border border-white/80'
                  : 'bg-white/50 text-[var(--color-text-dark)]/50 border border-white/60'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div>
        {/* Step 1: Upload Photo */}
        {step === 1 && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-4"
          >
            <div className="glass-card p-6 sm:p-8 text-center">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="hidden"
              />

              <div
                onClick={() => fileInputRef.current?.click()}
                className="border-2 border-dashed border-[var(--color-primary)]/40 hover:border-[var(--color-primary)] rounded-2xl p-8 sm:p-12 cursor-pointer transition-all hover:bg-white/40 flex flex-col items-center justify-center group"
              >
                <div className="w-20 h-20 rounded-2xl bg-[var(--color-primary)]/15 text-[var(--color-primary)] flex items-center justify-center mb-4 group-hover:scale-110 transition-transform shadow-inner">
                  <Camera className="w-10 h-10" />
                </div>
                <h3 className="text-lg sm:text-xl font-black text-[var(--color-text-dark)] mb-1">
                  ছবি তুলুন অথবা গ্যালারি থেকে আপলোড করুন
                </h3>
                <p className="text-[var(--color-text-dark)]/70 text-xs sm:text-sm max-w-sm mb-5 font-bold">
                  স্মার্টফোন ক্যামেরা দিয়ে তোলা ছবি দিন — ব্যাকগ্রাউন্ড রিমুভ ও ফটোশপ রিটাচিং স্বয়ংক্রিয়ভাবে হবে
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <span className="btn-primary !py-2.5 !px-5 !rounded-xl !text-xs">
                    <Upload className="w-3.5 h-3.5" /> গ্যালারি ফাইল বাছুন
                  </span>
                </div>
              </div>

              {/* Tips */}
              <div className="mt-6 text-left bg-white/40 rounded-2xl p-4 border border-white/60 text-xs text-[var(--color-text-dark)]/80 font-bold space-y-1.5">
                <span className="font-black text-[var(--color-primary)] block mb-1">
                  💡 ভালো ছবির জন্য পরামর্শ:
                </span>
                <div>• সোজা ক্যামেরার দিকে তাকিয়ে স্বাভাবিক আলোতে ছবি তুলুন</div>
                <div>• মুখের উপর অতিরিক্ত ছায়া যেন না থাকে</div>
                <div>• চশমার ফ্রেম চোখের ওপর বাধা সৃষ্টি না করলে ভালো হয়</div>
              </div>
            </div>
          </motion.div>
        )}

        {/* Step 2: AI Retouch & Attire Styling */}
        {step === 2 && previewUrl && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-4"
          >
            {/* Live Interactive Photo Canvas Preview */}
            <div className="glass-card p-5 flex flex-col items-center">
              <div
                className="w-48 h-60 rounded-2xl relative overflow-hidden shadow-2xl border-4 border-white/90 transition-all"
                style={{
                  backgroundColor: bgColor,
                }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={previewUrl}
                  alt="Live Preview"
                  className="w-full h-full object-cover relative z-10 transition-all"
                  style={{
                    filter: `brightness(${100 + brightness}%) contrast(${100 + contrast}%) blur(${
                      smoothing > 20 ? 0.4 : 0
                    }px)`,
                  }}
                />

                {/* Suit Overlay Indicator if enabled */}
                {suitType !== 'none' && (
                  <div className="absolute bottom-0 inset-x-0 z-20 pointer-events-none flex flex-col items-center">
                    <div className="text-4xl drop-shadow-lg -mb-2">
                      {SUIT_OPTIONS.find((s) => s.id === suitType)?.emoji}
                    </div>
                  </div>
                )}

                <div className="absolute top-2 right-2 z-30 bg-[#1A2E0D]/70 backdrop-blur-md px-2.5 py-0.5 rounded-full text-[9px] font-mono font-black text-white border border-white/20">
                  {layoutPreset === '4_passport' ? '45×55mm' : '35×45mm'}
                </div>
              </div>
              <span className="text-xs text-[var(--color-text-dark)]/70 mt-3 font-bold">
                লাইভ প্রিভিউ (ব্যাকগ্রাউন্ড ও স্যুট সিমুলেশন)
              </span>
            </div>

            {/* BD Govt Quick Presets */}
            <div className="glass-card p-5">
              <span className="text-xs font-black uppercase tracking-wider text-[var(--color-primary)] block mb-3">
                বাংলাদেশ সরকারি ফরম্যাট প্রিসেট:
              </span>
              <div className="grid grid-cols-2 gap-2.5">
                {BD_GOVT_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => applyGovtPreset(p)}
                    className={`p-3 rounded-2xl text-left border transition-all ${
                      activePreset === p.id
                        ? 'bg-[var(--color-primary)]/15 border-[var(--color-primary)] text-[var(--color-text-dark)] shadow-sm'
                        : 'bg-white/50 border-white/70 text-[var(--color-text-dark)]/70 hover:bg-white'
                    }`}
                  >
                    <div className="font-black text-xs sm:text-sm text-[var(--color-text-dark)]">{p.name}</div>
                    <div className="text-[10px] text-[var(--color-text-dark)]/60 font-bold mt-0.5">{p.spec}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Custom Background Color Picker */}
            <div className="glass-card p-5">
              <span className="text-xs font-black uppercase tracking-wider text-[var(--color-primary)] block mb-3">
                ব্যাকগ্রাউন্ড কালার নির্বাচন:
              </span>
              <div className="flex items-center gap-3 overflow-x-auto pb-1">
                {BG_COLORS.map((bg) => (
                  <button
                    key={bg.hex}
                    onClick={() => setBgColor(bg.hex)}
                    className={`w-10 h-10 rounded-2xl flex items-center justify-center border-2 transition-all shadow-md relative ${
                      bg.border
                    } ${bgColor === bg.hex ? 'scale-110 ring-2 ring-[var(--color-primary)]' : 'opacity-80'}`}
                    style={{ backgroundColor: bg.hex }}
                    title={bg.name}
                  >
                    {bgColor === bg.hex && (
                      <Check className={`w-5 h-5 ${bg.hex === '#FFFFFF' ? 'text-black' : 'text-white'}`} />
                    )}
                  </button>
                ))}
              </div>
            </div>

            {/* Attire / Suit Changer */}
            <div className="glass-card p-5">
              <span className="text-xs font-black uppercase tracking-wider text-[var(--color-primary)] block mb-3">
                পোশাক / স্যুট চেঞ্জার (AI Suit):
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {SUIT_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    onClick={() => setSuitType(opt.id)}
                    className={`p-2.5 rounded-2xl border text-xs font-bold flex items-center gap-2 transition-all ${
                      suitType === opt.id
                        ? 'bg-[var(--color-accent)] text-white border-white/30 shadow-md'
                        : 'bg-white/50 text-[var(--color-text-dark)] border-white/70 hover:bg-white'
                    }`}
                  >
                    <span className="text-lg">{opt.emoji}</span>
                    <span className="truncate">{opt.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Retouch Sliders */}
            <div className="glass-card p-5 space-y-3">
              <span className="text-xs font-black uppercase tracking-wider text-[var(--color-primary)] block">
                AI রিটাচিং ও ব্রাইটনেস অ্যাডজাস্ট:
              </span>
              <div>
                <div className="flex justify-between text-xs text-[var(--color-text-dark)] font-bold mb-1">
                  <span>উজ্জ্বলতা (Brightness)</span>
                  <span className="font-mono">{brightness > 0 ? `+${brightness}` : brightness}</span>
                </div>
                <input
                  type="range"
                  min="-30"
                  max="30"
                  value={brightness}
                  onChange={(e) => setBrightness(Number(e.target.value))}
                  className="w-full accent-[var(--color-primary)]"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs text-[var(--color-text-dark)] font-bold mb-1">
                  <span>কনট্রাস্ট (Contrast)</span>
                  <span className="font-mono">{contrast > 0 ? `+${contrast}` : contrast}</span>
                </div>
                <input
                  type="range"
                  min="-30"
                  max="30"
                  value={contrast}
                  onChange={(e) => setContrast(Number(e.target.value))}
                  className="w-full accent-[var(--color-primary)]"
                />
              </div>
            </div>

            {/* Navigation buttons */}
            <div className="flex gap-3 pt-2">
              <button
                onClick={() => setStep(1)}
                className="btn-ghost flex-1 py-4 font-bold text-sm"
              >
                ছবি পরিবর্তন
              </button>
              <button
                onClick={() => setStep(3)}
                className="btn-primary flex-2 py-4 font-bold text-sm flex items-center justify-center gap-1.5"
              >
                <span>পরের ধাপ: সাইজ নির্বাচন</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </motion.div>
        )}

        {/* Step 3: Size & Print Sheet Layout */}
        {step === 3 && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-4"
          >
            {/* Sheet Layout Preview */}
            <div className="glass-card p-5 flex flex-col items-center">
              <span className="text-xs font-black uppercase tracking-wider text-[var(--color-primary)] mb-3">
                কাটিং গাইডলাইন সহ প্রিন্ট শিট প্রিভিউ:
              </span>
              <div className="w-64 bg-white p-3 rounded-2xl shadow-2xl border-2 border-white/80 grid grid-cols-2 gap-2">
                {[...Array(layoutPreset === '8_passport' ? 8 : 4)].map((_, i) => (
                  <div
                    key={i}
                    className="aspect-[35/45] rounded-md relative overflow-hidden border border-dashed border-gray-400"
                    style={{ backgroundColor: bgColor }}
                  >
                    {previewUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={previewUrl}
                        alt="Sheet Item"
                        className="w-full h-full object-fill"
                        style={{
                          filter: `brightness(${100 + brightness}%) contrast(${100 + contrast}%)`,
                        }}
                      />
                    )}
                  </div>
                ))}
              </div>
              <div className="flex items-center gap-1.5 text-xs text-[var(--color-text-dark)]/70 mt-3 font-bold">
                <Scissors className="w-3.5 h-3.5 text-[var(--color-primary)]" />
                <span>প্রিন্ট শেষে সহজে কাটার জন্য ড্যাশড বর্ডার থাকবে</span>
              </div>
            </div>

            {/* Layout Presets Selection */}
            <div className="glass-card p-5">
              <span className="text-xs font-black uppercase tracking-wider text-[var(--color-primary)] block mb-3">
                প্রিন্ট সাইজ ও কপি ফরম্যাট:
              </span>
              <div className="space-y-2">
                {[
                  {
                    id: '4_passport',
                    title: '৪ কপি পাসপোর্ট সাইজ (১ শিট)',
                    sub: 'স্ট্যান্ডার্ড ৪R ফটো পেপারে ৪টি পাসপোর্ট ছবি',
                    price: '৳৫০',
                  },
                  {
                    id: '8_passport',
                    title: '৮ কপি পাসপোর্ট সাইজ (১ শিট)',
                    sub: 'চাকরি বা ভিসার জন্য একসাথে ৮ কপি',
                    price: '৳৮০',
                  },
                  {
                    id: 'stamp_combo',
                    title: '১২ কপি স্ট্যাম্প সাইজ কম্বো',
                    sub: 'স্কুল, কলেজ ও ব্যাংক ফর্মের জন্য ১২টি স্ট্যাম্প ছবি',
                    price: '৳৪০',
                  },
                ].map((l) => (
                  <div
                    key={l.id}
                    onClick={() => setLayoutPreset(l.id)}
                    className={`p-3.5 rounded-2xl border cursor-pointer transition-all flex items-center justify-between ${
                      layoutPreset === l.id
                        ? 'bg-[var(--color-primary)]/15 border-[var(--color-primary)] text-[var(--color-text-dark)] shadow-sm'
                        : 'bg-white/50 border-white/70 text-[var(--color-text-dark)]/70 hover:bg-white'
                    }`}
                  >
                    <div>
                      <div className="font-black text-sm text-[var(--color-text-dark)]">{l.title}</div>
                      <div className="text-xs text-[var(--color-text-dark)]/60 font-bold mt-0.5">{l.sub}</div>
                    </div>
                    <span className="font-black text-[var(--color-primary)] text-sm font-mono">
                      {l.price}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Paper Selection */}
            <div className="glass-card p-5">
              <span className="text-xs font-black uppercase tracking-wider text-[var(--color-primary)] block mb-3">
                ফটো পেপার কোয়ালিটি:
              </span>
              <div className="grid grid-cols-2 gap-3">
                <button
                  onClick={() => setPaperType('GLOSSY')}
                  className={`p-3 rounded-2xl border text-left transition-all ${
                    paperType === 'GLOSSY'
                      ? 'bg-[var(--color-primary)] text-white border-white/40 shadow-md'
                      : 'bg-white/50 text-[var(--color-text-dark)] border-white/70 hover:bg-white'
                  }`}
                >
                  <div className="font-black text-sm">✨ হাই-গ্লসি ফটো পেপার</div>
                  <div className="text-[11px] opacity-80 mt-0.5 font-bold">চকচকে প্রিমিয়াম ফিনিশ</div>
                </button>
                <button
                  onClick={() => setPaperType('MATTE')}
                  className={`p-3 rounded-2xl border text-left transition-all ${
                    paperType === 'MATTE'
                      ? 'bg-[var(--color-primary)] text-white border-white/40 shadow-md'
                      : 'bg-white/50 text-[var(--color-text-dark)] border-white/70 hover:bg-white'
                  }`}
                >
                  <div className="font-black text-sm">📄 ম্যাট ফটো পেপার</div>
                  <div className="text-[11px] opacity-80 mt-0.5 font-bold">স্মুথ নন-গ্লেয়ার ফিনিশ</div>
                </button>
              </div>
            </div>

            {/* Navigation buttons */}
            <div className="flex gap-3 pt-2">
              <button
                onClick={() => setStep(2)}
                className="btn-ghost flex-1 py-4 font-bold text-sm"
              >
                আগের ধাপ
              </button>
              <button
                onClick={() => setStep(4)}
                className="btn-primary flex-2 py-4 font-bold text-sm flex items-center justify-center gap-1.5"
              >
                <span>পরের ধাপ: অর্ডার ও প্রিন্ট</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </motion.div>
        )}

        {/* Step 4: Contact & Confirm Order */}
        {step === 4 && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-4"
          >
            <div className="glass-card p-6 sm:p-8 space-y-4">
              <h2 className="text-base font-black text-[var(--color-text-dark)] flex items-center gap-2">
                <Printer className="w-5 h-5 text-[var(--color-primary)]" />
                <span>অর্ডার নিশ্চিতকরণ ও টোকেন গ্রহণ</span>
              </h2>

              {/* Phone Input (Required for Reprint & Token linking) */}
              <div>
                <label className="text-xs font-bold text-[var(--color-text-dark)] block mb-1.5">
                  মোবাইল নম্বর <span className="text-red-500">*</span> (টোকেন সেভ ও রিপ্রিন্টের জন্য)
                </label>
                <div className="relative">
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="01XXXXXXXXX"
                    maxLength={14}
                    className="input-field !pl-11 font-mono text-base"
                  />
                  <Phone className="w-5 h-5 text-[var(--color-primary)] opacity-60 absolute left-3.5 top-1/2 -translate-y-1/2" />
                </div>
              </div>

              {/* Customer Name */}
              <div>
                <label className="text-xs font-bold text-[var(--color-text-dark)] block mb-1.5">
                  আপনার নাম (ঐচ্ছিক)
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="যেমন: মোঃ সাকিব হোসেন"
                    className="input-field !pl-11 text-sm"
                  />
                  <User className="w-5 h-5 text-[var(--color-primary)] opacity-60 absolute left-3.5 top-1/2 -translate-y-1/2" />
                </div>
              </div>

              {/* Number of Copies Stepper */}
              <div className="flex items-center justify-between p-4 bg-white/50 rounded-2xl border border-white/70">
                <div>
                  <div className="font-black text-sm text-[var(--color-text-dark)]">শিট সংখ্যা (Copies)</div>
                  <div className="text-xs text-[var(--color-text-dark)]/60 font-bold">প্রতি শিটে সিলেক্টেড ছবি থাকবে</div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setCopyCount(Math.max(1, copyCount - 1))}
                    className="w-8 h-8 rounded-xl bg-white text-[var(--color-text-dark)] font-black flex items-center justify-center hover:bg-white/80 border border-white/80"
                  >
                    -
                  </button>
                  <span className="w-8 text-center font-mono font-black text-[var(--color-primary)] text-lg">
                    {copyCount}
                  </span>
                  <button
                    onClick={() => setCopyCount(copyCount + 1)}
                    className="w-8 h-8 rounded-xl bg-white text-[var(--color-text-dark)] font-black flex items-center justify-center hover:bg-white/80 border border-white/80"
                  >
                    +
                  </button>
                </div>
              </div>

              {/* Bill Summary */}
              <div className="bg-white/60 rounded-2xl p-5 border border-white/80 space-y-2 text-sm">
                <div className="flex justify-between text-[var(--color-text-dark)]/70 font-bold">
                  <span>সার্ভিস:</span>
                  <span className="font-black text-[var(--color-text-dark)]">AI Photo Studio Print</span>
                </div>
                <div className="flex justify-between text-[var(--color-text-dark)]/70 font-bold">
                  <span>কাগজ:</span>
                  <span className="font-black text-[var(--color-text-dark)]">{paperType}</span>
                </div>
                <div className="flex justify-between text-[var(--color-text-dark)]/70 font-bold">
                  <span>কপি:</span>
                  <span className="font-mono font-black text-[var(--color-text-dark)]">{copyCount} শিট</span>
                </div>
                <div className="pt-2 border-t border-[var(--color-primary)]/15 flex justify-between items-center">
                  <span className="font-black text-[var(--color-text-dark)]">মোট প্রদেয় বিল:</span>
                  <span className="text-2xl font-black text-[var(--color-primary)] font-mono">
                    ৳{calculateTotal()}
                  </span>
                </div>
              </div>

              {error && (
                <div className="p-3.5 bg-red-50 border border-red-200 rounded-2xl text-xs text-red-700 text-center font-bold">
                  {error}
                </div>
              )}

              {/* Submit Button */}
              <button
                onClick={handleSubmit}
                disabled={submitting}
                className="btn-primary w-full py-4 text-base"
              >
                {submitting ? (
                  <>
                    <RefreshCw className="w-5 h-5 animate-spin" />
                    <span>AI প্রসেসিং ও টোকেন তৈরি হচ্ছে...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-5 h-5" />
                    <span>প্রিন্ট অর্ডার নিশ্চিত করুন (৳{calculateTotal()})</span>
                  </>
                )}
              </button>

              <button
                onClick={() => setStep(3)}
                className="btn-ghost w-full py-3.5 font-bold text-xs sm:text-sm"
              >
                আগের ধাপে ফিরে যান
              </button>
            </div>
          </motion.div>
        )}
      </div>
    </div>
  );
}

export default function PhotoStudioPage() {
  return (
    <Suspense fallback={<LoadingSpinner fullPage message="AI স্টুডিও লোড হচ্ছে..." />}>
      <PhotoStudioContent />
    </Suspense>
  );
}
