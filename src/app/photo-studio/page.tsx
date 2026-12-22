'use client';

import React, { Suspense, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams, useRouter } from 'next/navigation';
import { Camera, Check, Minus, Plus, Sparkles, Upload } from 'lucide-react';
import { apiClient } from '@/lib/apiClient';
import { useJobStore } from '@/store/job.store';
import TokenSuccessScreen from '@/components/TokenSuccessScreen';
import StudioWorkspace from '@/components/studio/StudioWorkspace';
import TouchUpModal from '@/components/studio/TouchUpModal';
import { usePricing, formatBdt } from '@/lib/pricing';
import PricingNotice from '@/components/PricingNotice';
import TrustBadges from '@/components/TrustBadges';
import { useSiteConfig } from '@/lib/siteConfig';
import { BackLink } from '@/components/ui';
import { useAuthStore } from '@/store/useAuthStore';
import { ensureBrowserImage, isHeicFile, isPhotoFile, HEIC_ACCEPT } from '@/lib/heic';
import { isBdPhone, normalizePhone } from '@/lib/phoneSearch';
import { idempotencyHeaders, useOrderAttempt } from '@/lib/idempotency';
import { trackEvent } from '@/lib/analytics';
import { Alert } from '@/components/feedback/Alert';
import { backdropStyle, FIXED_PALETTE_THEMES, OptionTile, Portrait, SizePreview } from '@/components/photo/PhotoOptionCards';

const PHOTO_TYPES = [
  { preset: 'passport', label: 'পাসপোর্ট', spec: '৩৫×৪৫ মিমি', w: 413, h: 531, photoType: 'single' },
  { preset: 'nid', label: 'NID / ই-পাসপোর্ট', spec: '৪০×৫০ মিমি', w: 472, h: 591, photoType: 'single' },
  { preset: 'stamp', label: 'স্ট্যাম্প', spec: '১৫×১৮ মিমি', w: 177, h: 213, photoType: 'single' },
  { preset: 'job', label: 'চাকরি / CV', spec: '৩৫×৪৫ মিমি', w: 413, h: 531, photoType: 'single' },
  { preset: 'us_visa', label: 'US ভিসা', spec: '৫১×৫১ মিমি', w: 602, h: 602, photoType: 'single' },
  { preset: '4r', label: 'সাধারণ ছবি 4R', spec: '৪×৬ ইঞ্চি', w: 1205, h: 1795, photoType: 'single' },
  { preset: 'family_4r', label: 'ফ্যামিলি ছবি', spec: '৪×৬ ইঞ্চি', w: 1795, h: 1205, photoType: 'family' },
  { preset: 'frame_8x10', label: 'ফ্রেমের ছবি', spec: '৮×১০ ইঞ্চি', w: 2400, h: 3000, photoType: 'family' },
] as const;

const BG_COLORS = [
  { name: 'সাদা', hex: '#FFFFFF' },
  { name: 'আকাশী', hex: '#DCEEFF' },
  { name: 'নীল', hex: '#2E7CD6' },
  { name: 'ধূসর', hex: '#E5E7EB' },
  { name: 'ক্রিম', hex: '#FFF3C4' },
  { name: 'লাল', hex: '#D32F2F' },
];

const BG_THEMES = [
  { id: 'flat', label: 'এক রঙ' },
  { id: 'studio_flash', label: 'স্টুডিও আলো' },
  { id: 'gradient_blue', label: 'নীল গ্রেডিয়েন্ট' },
  { id: 'gradient_grey', label: 'ধূসর গ্রেডিয়েন্ট' },
  { id: 'gradient_warm', label: 'উষ্ণ গ্রেডিয়েন্ট' },
  { id: 'vignette', label: 'ভিনিয়েট' },
];

const SUITS = [
  { id: 'none', label: 'নিজের পোশাক' },
  { id: 'blazer', label: 'ব্লেজার' },
  { id: 'suit_navy', label: 'নেভি স্যুট' },
  { id: 'suit_black', label: 'কালো স্যুট' },
  { id: 'suit_female', label: 'নারী ব্লেজার' },
  { id: 'traditional', label: 'পাঞ্জাবি' },
];

interface AiResult {
  image_base64: string;
  foreground_rgba_base64?: string;
  backdrop_base64?: string;
  original_crop_base64?: string | null;
  needs_review?: boolean;
  review_reasons?: string[];
  removed_area_pct?: number;
  removed_max_component_px?: number;
  width?: number;
  height?: number;
}

function PhotoStudioContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const kioskId = searchParams.get('kiosk') || searchParams.get('deviceId') || '';
  const { customerPhone, setCustomerPhone, setCurrentJob } = useJobStore();
  const [file, setFile] = useState<File | null>(null);
  const [originalUrl, setOriginalUrl] = useState<string | null>(null);
  const [typeIdx, setTypeIdx] = useState(0);
  const [bgColor, setBgColor] = useState('#FFFFFF');
  const [theme, setTheme] = useState('flat');
  const [suit, setSuit] = useState('none');
  const [copies, setCopies] = useState(1);
  const [phone, setPhone] = useState(customerPhone || '');
  const [name, setName] = useState('');
  const [ai, setAi] = useState<AiResult | null>(null);
  const [editedBlob, setEditedBlob] = useState<Blob | null>(null);
  const [showTouchUp, setShowTouchUp] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [converting, setConverting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [compare, setCompare] = useState(50);
  const [submitting, setSubmitting] = useState(false);
  const attempt = useOrderAttempt();
  const [error, setError] = useState('');
  const [completed, setCompleted] = useState<{ token: string; jobId: string; totalAmount?: number } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const type = PHOTO_TYPES[typeIdx];
  const isFamily = type.photoType === 'family';
  // Displayed price = server price table (same preset price charged).
  const { pricing, loading: pricingLoading, error: pricingError, retry: retryPricing } = usePricing();
  // Suit service is OFF by default (placeholder assets): hide the
  // clothing choices entirely until an admin enables it in settings.
  const { isEnabled } = useSiteConfig();
  const suitEnabled = isEnabled('suit');
  const presetPrice = pricing?.photo.presets[type.preset]?.unitPrice ?? null;
  const photoTotal = presetPrice === null ? null : presetPrice * copies;

  if (searchParams.get('mode') === 'pro') {
    // Operator workspace with direct-to-printer access: admin login
    // required. It was previously open to anyone with ?mode=pro.
    const authUser = useAuthStore.getState().user;
    const isOperator =
      authUser &&
      (authUser.role === 'SUPER_ADMIN' ||
        (authUser.role === 'ADMIN' && authUser.isApproved));
    if (!isOperator) {
      return (
        <div className="mx-auto w-full max-w-md px-4 py-10 text-center">
          <div className="glass-card p-8">
            <h1 className="text-2xl font-semibold">অপারেটর লগইন দরকার</h1>
            <p className="mt-2 font-medium">প্রো স্টুডিও শুধু অনুমোদিত অ্যাডমিনের জন্য।</p>
            <Link href="/admin/login?redirect=/photo-studio%3Fmode%3Dpro" className="btn-primary mt-6 min-h-14 w-full">
              অ্যাডমিন লগইন করুন
            </Link>
          </div>
        </div>
      );
    }
    return <StudioWorkspace initialKioskId={kioskId} />;
  }

  const pick = async (f: File | undefined) => {
    if (!f) return;
    if (!isPhotoFile(f)) {
      setError('ছবির ফাইল দিন (JPG/PNG, iPhone HEIC-ও চলবে)।');
      return;
    }
    if (f.size > 12 * 1024 * 1024) {
      setError('ছবি ১২ MB-এর বেশি হতে পারবে না।');
      return;
    }
    // iPhone HEIC/HEIF cannot be previewed or processed as-is:
    // convert to JPEG in-browser first.
    let fileToUse = f;
    if (isHeicFile(f)) {
      setConverting(true);
      setError('');
      try {
        fileToUse = await ensureBrowserImage(f);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'HEIC ছবি রূপান্তর করা যায়নি।');
        return;
      } finally {
        setConverting(false);
      }
    }
    setFile(fileToUse);
    setOriginalUrl(URL.createObjectURL(fileToUse));
    setAi(null);
    setEditedBlob(null);
    setError('');
  };

  const processPhoto = async () => {
    if (!file) return;
    setProcessing(true);
    setProgress(8);
    setError('');
    const timer = setInterval(() => setProgress((v) => Math.min(92, v + 4)), 1200);
    try {
      const form = new FormData();
      form.append('file', file);
      form.append('preset', type.preset);
      form.append('photo_type', type.photoType);
      form.append('backdrop_style', theme);
      form.append('bg_color_hex', bgColor);
      form.append('suit_type', isFamily || !suitEnabled ? 'none' : suit);
      form.append('copies', String(copies));
      form.append('paper', 'auto');
      form.append('target_width_px', String(type.w));
      form.append('target_height_px', String(type.h));
      form.append('auto_retouch', 'true');
      form.append('response_format', 'json');
      const res = await apiClient.post<AiResult>('/v1/photo-studio/ai-process', form, {
        headers: { 'Content-Type': 'multipart/form-data' },
        timeout: 240000,
      });
      setAi(res.data);
      setEditedBlob(null);
    } catch {
      setError('ছবি তৈরি করতে সমস্যা হয়েছে। আবার চেষ্টা করুন, বা দোকানের সহায়তা নিন।');
    } finally {
      clearInterval(timer);
      setProgress(100);
      setProcessing(false);
    }
  };

  const submitOrder = async () => {
    if (!file || !ai) return;
    if (!kioskId) {
      setError('দোকানের QR কোড স্ক্যান করে আসুন — কোন দোকানে প্রিন্ট হবে তা জানা দরকার।');
      return;
    }
    if (!isBdPhone(phone)) {
      setError('সঠিক মোবাইল নম্বর দিন (01 দিয়ে শুরু, +880-ও চলবে)।');
      return;
    }
    if (!attempt.lock()) return; // double-tap guard
    const normalizedPhone = normalizePhone(phone);
    setSubmitting(true);
    setError('');
    try {
      const clientRequestId = attempt.keyFor(JSON.stringify({
        kioskId, phone: normalizedPhone, name: name.trim(), preset: type.preset,
        photoType: type.photoType, bgColor, theme, suit, copies,
        fileName: file.name, fileSize: file.size, fileModified: file.lastModified,
        edited: editedBlob ? editedBlob.size : 0,
      }));
      const form = new FormData();
      form.append('image', editedBlob ? new File([editedBlob], 'photo.jpg', { type: 'image/jpeg' }) : file);
      if (kioskId) form.append('kioskId', kioskId);
      form.append('phone', normalizedPhone);
      form.append('clientRequestId', clientRequestId);
      if (name.trim()) form.append('name', name.trim());
      form.append('preset', type.preset);
      form.append('photoType', type.photoType);
      form.append('bgColor', bgColor);
      form.append('backdropStyle', theme);
      form.append('suitType', isFamily || !suitEnabled ? 'none' : suit);
      form.append('copyCount', String(copies));
      form.append('paper', 'auto');
      const res = await apiClient.post('/v1/photo-studio/upload', form, {
        headers: { 'Content-Type': 'multipart/form-data', ...idempotencyHeaders(clientRequestId) },
      });
      const data = res.data;
      if (!data?.token) throw new Error('no token');
      attempt.rotate();
      trackEvent('order_created', { service: 'photo' });
      setCustomerPhone(normalizedPhone);
      setCurrentJob(data.token, data.jobId);
      if (data.orderId) {
        router.push(`/checkout?orderId=${encodeURIComponent(data.orderId)}&token=${encodeURIComponent(data.token)}`);
        return;
      }
      setCompleted({ token: data.token, jobId: data.jobId, totalAmount: Number.isFinite(Number(data.totalAmount ?? data.amount ?? data.price))
        ? Number(data.totalAmount ?? data.amount ?? data.price) : undefined });
    } catch {
      setError('অর্ডার জমা দিতে সমস্যা হয়েছে। আবার চেষ্টা করুন।');
    } finally {
      attempt.unlock();
      setSubmitting(false);
    }
  };

  if (completed) {
    return (
      <TokenSuccessScreen token={completed.token} phone={normalizePhone(phone)} kioskId={kioskId}
        title="ছবির অর্ডার নিশ্চিত হয়েছে!" subtitle="আপনার ছবি প্রিন্টের জন্য তৈরি হচ্ছে"
        totalAmount={completed.totalAmount} jobType="photo" />
    );
  }

  const phoneOk = isBdPhone(phone);
  const orderDisabledReason = !phoneOk ? 'সঠিক মোবাইল নম্বর দিন (01 দিয়ে শুরু, +880-ও চলবে)' : '';

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-6">
      <BackLink href={kioskId ? `/?kiosk=${encodeURIComponent(kioskId)}` : '/'} />
      <h1 className="page-title">ছবি প্রিন্ট</h1>
      <TrustBadges sizeLabel={type.spec} showCash className="mt-3" />
      {!kioskId && <p className="mt-3 rounded-2xl bg-white p-3 font-bold">দোকানের QR কোড স্ক্যান করে এলে প্রিন্ট সরাসরি সেই দোকানেই হবে।</p>}
      {error && <p role="alert" className="mt-3 rounded-2xl bg-red-100 p-3 font-bold text-red-800">{error}</p>}

      <section className="mt-5 rounded-2xl bg-white p-4">
        <h2 className="text-lg font-semibold">১. ছবি দিন</h2>
        <input ref={fileRef} type="file" accept={`image/*,${HEIC_ACCEPT}`} className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
        <button type="button" disabled={converting} onClick={() => fileRef.current?.click()} className="btn-primary mt-3 min-h-14 w-full disabled:opacity-50">
          {file ? <Camera className="h-5 w-5" /> : <Upload className="h-5 w-5" />}
          {converting ? 'iPhone ছবি (HEIC) রূপান্তর হচ্ছে…' : file ? 'ছবি বদলান' : 'ছবি আপলোড / ক্যামেরা'}
        </button>
        <p className="mt-2 text-sm font-medium text-text-dark/75">JPG, PNG বা iPhone-এর HEIC ছবি — সবই চলবে।</p>
        {originalUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={originalUrl} alt="আপনার দেওয়া ছবি" className="mx-auto mt-3 max-h-64 rounded-2xl object-contain" />
        )}
      </section>

      <section className="mt-4 rounded-2xl bg-white p-4">
        <h2 className="text-lg font-semibold">২. মাপ ও স্টাইল</h2>
        <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {PHOTO_TYPES.map((t, i) => (
            <OptionTile key={t.preset} selected={i === typeIdx} onClick={() => { setTypeIdx(i); setAi(null); }} ratio="4 / 3"
              label={t.label}
              sub={<>{t.spec} · <span className="font-medium text-primary-dark">{pricing?.photo.presets[t.preset]
                ? formatBdt(pricing.photo.presets[t.preset].unitPrice)
                : pricingError ? '—' : '…'}</span></>}>
              <SizePreview w={t.w} h={t.h} people={t.photoType === 'family' ? 3 : 1} />
            </OptionTile>
          ))}
        </div>

        <h3 className="mt-6 text-sm font-semibold text-text-dark">ব্যাকগ্রাউন্ড</h3>
        <div className="mt-2 grid grid-cols-3 gap-2.5 sm:grid-cols-6">
          {BG_THEMES.map((t) => (
            <OptionTile key={t.id} selected={theme === t.id} onClick={() => { setTheme(t.id); setAi(null); }} label={t.label}>
              <span className="flex h-full w-full items-end justify-center" style={backdropStyle(t.id, bgColor)}>
                <Portrait outfit={isFamily || !suitEnabled ? 'none' : suit} className="h-[82%]" />
              </span>
            </OptionTile>
          ))}
        </div>

        <div className="mt-3">
          <span className="text-xs font-medium text-ink-500" id="bg-color-label">
            {FIXED_PALETTE_THEMES.has(theme) ? 'এই থিমের রঙ নির্দিষ্ট — রঙ বাছতে «এক রঙ», «স্টুডিও আলো» বা «ভিনিয়েট» নিন।' : 'রঙ'}
          </span>
          <div className="mt-2 grid max-w-md grid-cols-6 gap-1.5" role="group" aria-labelledby="bg-color-label">
            {BG_COLORS.map((c) => (
              <button key={c.hex} type="button" aria-pressed={bgColor === c.hex} disabled={FIXED_PALETTE_THEMES.has(theme)}
                onClick={() => { setBgColor(c.hex); setAi(null); }}
                className="flex min-w-0 flex-col items-center gap-1 disabled:opacity-35">
                <span className={`h-9 w-9 rounded-full ring-1 ring-inset ring-black/15 transition ${bgColor === c.hex ? 'outline outline-2 outline-offset-2 outline-primary' : ''}`} style={{ background: c.hex }} />
                <span className="w-full truncate text-center text-xs text-ink-600">{c.name}</span>
              </button>
            ))}
          </div>
        </div>

        {!isFamily && suitEnabled && (
          <>
            <h3 className="mt-6 text-sm font-semibold text-text-dark">পোশাক</h3>
            <div className="mt-2 grid grid-cols-3 gap-2.5 sm:grid-cols-6">
              {SUITS.map((o) => (
                <OptionTile key={o.id} selected={suit === o.id} onClick={() => { setSuit(o.id); setAi(null); }} label={o.label}>
                  <span className="flex h-full w-full items-end justify-center" style={backdropStyle(theme, bgColor)}>
                    <Portrait outfit={o.id} className="h-[82%]" />
                  </span>
                </OptionTile>
              ))}
            </div>
            {suit !== 'none' && ['passport', 'nid', 'us_visa'].includes(type.preset) && (
              <div className="mt-3">
                <Alert tone="warning">সরকারি ছবিতে পোশাক বদলানো গ্রহণযোগ্য নাও হতে পারে — নিশ্চিত হয়ে নিন।</Alert>
              </div>
            )}
          </>
        )}
        <div className="mt-4 flex items-center justify-between">
          <span className="font-semibold">কপি</span>
          <div className="flex items-center gap-3">
            <button type="button" aria-label="কপি কমান" disabled={copies <= 1} onClick={() => setCopies(Math.max(1, copies - 1))} className="flex h-12 w-12 items-center justify-center rounded-full bg-white font-semibold disabled:opacity-40"><Minus /></button>
            <span className="min-w-8 text-center text-xl font-semibold" aria-live="polite">{copies}</span>
            <button type="button" aria-label="কপি বাড়ান" disabled={copies >= 50} onClick={() => setCopies(Math.min(50, copies + 1))} className="flex h-12 w-12 items-center justify-center rounded-full bg-white font-semibold disabled:opacity-40"><Plus /></button>
          </div>
        </div>
        <p className="mt-1 font-medium">কাগজ আমরা সবচেয়ে কম অপচয়ে সাজিয়ে দেব।</p>
        <div className="mt-3">
          <PricingNotice loading={pricingLoading} error={pricingError} retry={retryPricing} />
        </div>
        {photoTotal !== null && (
          <>
          <p className="mt-3 font-semibold" aria-live="polite">
            <span className="text-lg">মোট</span>{' '}
            <span className="text-4xl font-semibold leading-none text-primary-dark">{formatBdt(photoTotal)}</span>
            <span className="ml-2 text-sm font-medium">({formatBdt(presetPrice!)} × {copies} কপি · ঠিক মাপ {type.spec})</span>
          </p>
          <p className="mt-1 font-bold text-primary-dark">মাপ বা প্রিন্ট ভুল হলে ফ্রি আবার প্রিন্ট।</p>
          </>
        )}
        <button type="button" disabled={!file || processing} onClick={processPhoto}
          className="btn-accent mt-4 min-h-14 w-full">
          <Sparkles className="h-5 w-5" />
          {processing ? 'ব্যাকগ্রাউন্ড সরানো হচ্ছে, একটু অপেক্ষা করুন…' : 'ছবি তৈরি করুন'}
        </button>
        {!file && <p className="mt-2 font-medium"></p>}
        {processing && (
          <div className="mt-3" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label="ছবি তৈরির অগ্রগতি">
            <div className="h-3 overflow-hidden rounded-full bg-white"><div className="h-full rounded-full bg-primary transition-all" style={{ width: `${progress}%` }} /></div>
            <p className="mt-1 font-medium" aria-live="polite">ব্যাকগ্রাউন্ড সরানো ও ছবি সাজানো হচ্ছে… {progress}%</p>
          </div>
        )}
      </section>

      {ai && (
        <section className="mt-4 rounded-2xl bg-white p-4">
          <h2 className="text-lg font-semibold">৩. তৈরি ছবি দেখুন</h2>
          <div className="relative mx-auto mt-3 w-fit max-w-full overflow-hidden rounded-2xl">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={ai.image_base64} alt="তৈরি ছবির প্রিভিউ" className="max-h-96 object-contain" />
            {originalUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={originalUrl} alt="" aria-hidden className="absolute inset-0 h-full w-full object-cover" style={{ clipPath: `inset(0 ${100 - compare}% 0 0)` }} />
            )}
            <span className="absolute left-2 top-2 rounded-full bg-black/60 px-2 py-1 text-xs font-semibold text-white">আগে</span>
            <span className="absolute right-2 top-2 rounded-full bg-black/60 px-2 py-1 text-xs font-semibold text-white">পরে</span>
          </div>
          {originalUrl && (
            <label htmlFor="photo-compare" className="mt-3 block font-semibold">আগে / পরে মিলিয়ে দেখুন
              <input id="photo-compare" type="range" min={0} max={100} value={compare} onChange={(e) => setCompare(Number(e.target.value))} className="mt-1 min-h-12 w-full accent-primary" aria-label="আগের ও পরের ছবি তুলনা" />
            </label>
          )}
          {ai.needs_review && (
            <div className="mt-3 rounded-2xl bg-amber-100 p-3 font-bold text-amber-900">
              ছবির কিছু জায়গা ঠিকমতো পরিষ্কার হয়নি। নিজে ঠিক করুন, বা দোকানের সহায়তা নিন।
              {ai.foreground_rgba_base64 && ai.backdrop_base64 && (
                <button type="button" onClick={() => setShowTouchUp(true)} className="mt-2 block min-h-12 rounded-xl bg-white px-4 font-semibold">ঠিক করুন</button>
              )}
            </div>
          )}
          <label className="mt-4 block font-semibold" htmlFor="phone">মোবাইল নম্বর</label>
          <input id="phone" type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="01XXXXXXXXX" aria-invalid={phone.length > 0 && !phoneOk} aria-describedby="phone-hint" className="input-field mt-1" />
          <p id="phone-hint" className="hint">টোকেন ও অর্ডারের খবর এই নম্বরেই পাবেন।</p>
          <label className="mt-3 block font-semibold" htmlFor="name">নাম (ঐচ্ছিক)</label>
          <input id="name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} className="input-field mt-1" />
          <button type="button" disabled={!!orderDisabledReason || submitting || photoTotal === null} onClick={submitOrder}
            className="btn-primary mt-4 min-h-14 w-full">
            <Check className="h-5 w-5" /> {submitting ? 'অর্ডার যাচ্ছে…' : photoTotal === null ? (pricingError ? 'দাম জানা যাচ্ছে না' : 'দাম লোড হচ্ছে…') : `পেমেন্টে যান (${formatBdt(photoTotal)})`}
          </button>
          {orderDisabledReason && <p className="mt-2 font-medium">{orderDisabledReason}</p>}
          <p className="mt-2 font-medium">পরের ধাপে সার্ভারের দাম দেখে পেমেন্ট করবেন। পেমেন্ট নিশ্চিত হলেই প্রিন্ট হবে।</p>
        </section>
      )}

      {ai?.foreground_rgba_base64 && ai?.backdrop_base64 && (
        <TouchUpModal isOpen={showTouchUp} onClose={() => setShowTouchUp(false)}
          foregroundRgbaUrl={ai.foreground_rgba_base64} backdropUrl={ai.backdrop_base64}
          originalCropUrl={ai.original_crop_base64} needsReview={!!ai.needs_review}
          removedAreaPct={ai.removed_area_pct ?? 0} removedMaxBlobPx={ai.removed_max_component_px ?? 0}
          reviewReasons={ai.review_reasons ?? []} width={ai.width ?? type.w} height={ai.height ?? type.h}
          onApply={(blob, url) => { setEditedBlob(blob); setAi({ ...ai, image_base64: url }); setShowTouchUp(false); }} />
      )}
    </div>
  );
}

export default function PhotoStudioPage() {
  return (
    <Suspense fallback={<p className="p-6 font-bold">লোড হচ্ছে…</p>}>
      <PhotoStudioContent />
    </Suspense>
  );
}
