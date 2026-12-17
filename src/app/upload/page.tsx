'use client';

import { Suspense, useCallback, useState, useRef, useEffect, useMemo } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import {
  UploadCloud,
  FileText,
  X,
  Plus,
  Minus,
  Loader2,
  ArrowRight,
  Printer,
  Layers,
  RotateCcw,
  AlertCircle,
  QrCode,
  Palette,
  Layout,
  CheckCircle2,
  Eye,
  ShieldCheck,
  Sparkles,
  ChevronDown,
  Menu,
} from 'lucide-react';
import { apiClient } from '@/lib/apiClient';
import LoadingSpinner from '@/components/LoadingSpinner';
import { usePricing, formatBdt } from '@/lib/pricing';
import PricingNotice from '@/components/PricingNotice';
import { useOrderStore } from '@/store/useOrderStore';
import { useDrawerStore } from '@/store/useDrawerStore';

const ACCEPTED = ['.pdf', '.jpg', '.jpeg', '.png', '.webp'];

interface PaperSizeOption {
  id: string;
  name: string;
  subtitle: string;
  widthMm: number;
  heightMm: number;
  isPopular?: boolean;
}

const ALL_PAPER_SIZES: PaperSizeOption[] = [
  { id: 'A4', name: 'A4 (210 × 297 mm)', subtitle: 'Standard / অফিসিয়াল নথি', widthMm: 210, heightMm: 297, isPopular: true },
  { id: 'LEGAL', name: 'Legal (8.5 × 14 in)', subtitle: 'Long / স্ট্যাম্প ও দলিল', widthMm: 215.9, heightMm: 355.6, isPopular: true },
  { id: 'LETTER', name: 'Letter (8.5 × 11 in)', subtitle: 'US Letter সাইজ', widthMm: 215.9, heightMm: 279.4, isPopular: true },
  { id: 'A3', name: 'A3 (297 × 420 mm)', subtitle: 'Large / বড় পোস্টার ও আর্ট', widthMm: 297, heightMm: 420, isPopular: true },
  { id: 'A5', name: 'A5 (148 × 210 mm)', subtitle: 'Booklet / রসিদ বই সাইজ', widthMm: 148, heightMm: 210 },
  { id: 'B5', name: 'B5 (182 × 257 mm)', subtitle: 'Books / বই ও নোটবুক', widthMm: 182, heightMm: 257 },
  { id: 'PHOTO_4X6', name: 'Photo 4×6" (10 × 15 cm)', subtitle: '4R স্ট্যান্ডার্ড অ্যালবাম ছবি', widthMm: 101.6, heightMm: 152.4 },
  { id: 'PHOTO_5X7', name: 'Photo 5×7" (13 × 18 cm)', subtitle: '5R স্টুডিও পোর্ট্রেট', widthMm: 127.0, heightMm: 177.8 },
  { id: 'PHOTO_8X10', name: 'Photo 8×10" (20 × 25 cm)', subtitle: '8R লার্জ পোর্ট্রেট', widthMm: 203.2, heightMm: 254.0 },
  { id: 'A6', name: 'A6 (105 × 148 mm)', subtitle: 'Postcard / পোস্টকার্ড সাইজ', widthMm: 105, heightMm: 148 },
  { id: 'TABLOID', name: 'Tabloid (11 × 17 in)', subtitle: 'Ledger / সংবাদপত্র সাইজ', widthMm: 279.4, heightMm: 431.8 },
];

function UploadContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const deviceId = searchParams?.get('kiosk') || searchParams?.get('deviceId') || '';

  const openDrawer = useDrawerStore((s) => s.openDrawer);
  const store = useOrderStore();
  const setKioskId = store.setKioskId;

  useEffect(() => {
    if (deviceId) setKioskId(deviceId);
  }, [deviceId, setKioskId]);

  // Form & File States
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isImage, setIsImage] = useState(false);
  const [pageCount, setPageCount] = useState(0);

  // Print Configuration States
  const [copyCount, setCopyCount] = useState(1);
  const [isColor, setIsColor] = useState(false);
  const [isDuplex, setIsDuplex] = useState(false);
  const [orientation, setOrientation] = useState<'PORTRAIT' | 'LANDSCAPE'>('PORTRAIT');
  const [paperSize, setPaperSize] = useState<string>('A4');
  const [fitMode, setFitMode] = useState<'fit' | 'fill'>('fit');

  // Drag & Parsing States
  const [dragging, setDragging] = useState(false);
  const [fileError, setFileError] = useState('');
  const [isParsing, setIsParsing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  // Pricing: server price table only — no hardcoded fallback rate.
  const { pricing, loading: pricingLoading, error: pricingError, retry: retryPricing } = usePricing();
  const bwRate = pricing?.print.bwPerPage ?? null;
  const colorRate = pricing?.print.colorPerPage ?? null;

  // Cleanup object URL on unmount or file change
  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const selectedPaper = useMemo(() => {
    return ALL_PAPER_SIZES.find((p) => p.id === paperSize) || ALL_PAPER_SIZES[0];
  }, [paperSize]);

  // Calculate paper sheet aspect ratio for live visual canvas
  const sheetAspectRatio = useMemo(() => {
    const isLandscape = orientation === 'LANDSCAPE';
    const w = isLandscape ? selectedPaper.heightMm : selectedPaper.widthMm;
    const h = isLandscape ? selectedPaper.widthMm : selectedPaper.heightMm;
    return w / h;
  }, [selectedPaper, orientation]);

  const activeRate = isColor ? colorRate : bwRate;
  const total = activeRate === null ? null : pageCount * copyCount * activeRate;

  const processFile = useCallback(
    async (f: File) => {
      const ext = '.' + f.name.split('.').pop()?.toLowerCase();
      if (!ACCEPTED.includes(ext)) {
        setFileError(`ফাইল ফরম্যাট গ্রহণযোগ্য নয়। গ্রহণযোগ্য: ${ACCEPTED.join(', ')}`);
        return;
      }
      if (f.size > 50 * 1024 * 1024) {
        setFileError('ফাইল সাইজ ৫০ MB এর বেশি হতে পারবে না।');
        return;
      }

      setFileError('');
      setFile(f);
      setIsParsing(true);

      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
        setPreviewUrl(null);
      }

      const isImgFile = ['.jpg', '.jpeg', '.png', '.webp'].includes(ext);
      setIsImage(isImgFile);

      if (isImgFile) {
        setPreviewUrl(URL.createObjectURL(f));
      }

      try {
        if (ext === '.pdf') {
          const { PDFDocument } = await import('pdf-lib');
          const arrayBuffer = await f.arrayBuffer();
          const pdfDoc = await PDFDocument.load(arrayBuffer, { ignoreEncryption: true });
          setPageCount(pdfDoc.getPageCount());
        } else {
          setPageCount(1);
        }
      } catch {
        setFileError('ফাইল পড়তে সমস্যা হয়েছে। অনুগ্রহ করে অন্য ফাইল দিয়ে চেষ্টা করুন।');
        setFile(null);
        if (previewUrl) setPreviewUrl(null);
      } finally {
        setIsParsing(false);
      }
    },
    [previewUrl]
  );

  const onDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(true);
  };
  const onDragLeave = () => setDragging(false);
  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const f = e.dataTransfer.files[0];
    if (f) processFile(f);
  };

  const handleClearFile = (e: React.MouseEvent) => {
    e.stopPropagation();
    setFile(null);
    setPageCount(0);
    setIsImage(false);
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    }
    if (inputRef.current) {
      inputRef.current.value = '';
    }
  };

  const handleSubmit = async () => {
    if (!file) {
      setFileError('অনুগ্রহ করে প্রিন্ট করার জন্য একটি ফাইল নির্বাচন করুন।');
      return;
    }
    if (pageCount === 0) {
      setFileError('ফাইল প্রসেসিং সম্পন্ন হওয়া পর্যন্ত অপেক্ষা করুন।');
      return;
    }
    setUploading(true);
    setUploadError('');
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('kioskId', store.kioskId || deviceId || '');
      fd.append('copyCount', String(copyCount));
      fd.append('isColor', String(isColor));
      fd.append('isDuplex', String(isDuplex));
      fd.append('orientation', orientation);
      fd.append('paperSize', paperSize);
      fd.append('fitMode', fitMode);

      const res = await apiClient.post('/v1/order/upload', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const order = res.data;
      store.setOrderId(order.id);
      store.setFileInfo(file.name, pageCount);
      store.setSettings(copyCount, isColor, paperSize, fitMode);
      // Server-computed total wins over the displayed estimate.
      store.setTotalAmount(Number(order.totalAmount ?? total ?? 0));
      router.push(`/checkout?orderId=${order.id}`);
    } catch (err: unknown) {
      setUploadError(err instanceof Error ? err.message : 'ফাইল আপলোড করতে সমস্যা হয়েছে। পুনরায় চেষ্টা করুন।');
    } finally {
      setUploading(false);
    }
  };

  useEffect(() => {
    if (!deviceId) {
      const timer = setTimeout(() => router.replace('/'), 3000);
      return () => clearTimeout(timer);
    }
  }, [deviceId, router]);

  if (!deviceId) {
    return (
      <div className="flex-1 flex items-center justify-center w-full px-6 py-16">
        <div className="glass-card p-10 text-center max-w-sm w-full relative overflow-hidden">
          <div className="absolute top-0 left-0 w-full h-2 bg-gradient-to-r from-[var(--color-primary)] to-[var(--color-accent)]" />
          <div className="w-24 h-24 rounded-[2rem] bg-[var(--color-accent)]/10 flex items-center justify-center mx-auto mb-6">
            <QrCode size={48} className="text-[var(--color-accent)]" />
          </div>
          <h2 className="text-3xl font-black uppercase mb-3">স্ক্যান আবশ্যক</h2>
          <p className="text-sm opacity-70 mb-8 font-bold leading-relaxed">
            প্রিন্ট শুরু করতে অনুগ্রহ করে কিয়স্কে প্রদর্শিত QR কোডটি স্ক্যান করুন।
          </p>
          <div className="flex items-center justify-center gap-2 text-xs font-black text-[var(--color-primary)] animate-pulse">
            <Loader2 size={16} className="animate-spin" /> রিডাইরেক্ট হচ্ছে...
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
      {/* ── Top Bar: Kiosk Badge + Drawer Button ── */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div className="flex items-center gap-2.5 bg-white/60 backdrop-blur-md px-3.5 py-1.5 rounded-full border border-white/70 shadow-sm">
          <div className="relative flex h-2.5 w-2.5">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[var(--color-primary)] opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[var(--color-primary)]"></span>
          </div>
          <span className="text-[11px] font-bold text-[var(--color-text-dark)]/70 uppercase tracking-wider">
            কিয়স্ক:
          </span>
          <span className="text-xs font-mono font-black text-[var(--color-primary)]">
            {deviceId}
          </span>
        </div>

        {/* Drawer Trigger Button */}
        <button
          type="button"
          onClick={openDrawer}
          className="flex items-center gap-2 px-4 py-2 rounded-2xl bg-white/70 hover:bg-white text-[var(--color-primary)] border border-white/80 shadow-sm transition-all duration-200 text-xs font-black active:scale-95 cursor-pointer"
        >
          <Menu size={16} />
          <span>সার্ভিস ড্রয়ার মেনু</span>
        </button>
      </div>

      {/* ── Page Header ── */}
      <div className="text-center mb-8">
        <h1 className="text-3xl sm:text-4xl font-black uppercase tracking-tighter mb-2">
          ডকুমেন্ট আপলোড ও <span className="text-[var(--color-accent)]">প্রিন্ট</span>
        </h1>
        <p className="text-xs sm:text-sm font-bold opacity-60">
          PDF, Word বা ছবি আপলোড করে সাইজ, রঙ ও পাতার সংখ্যা নির্বাচন করুন
        </p>
      </div>

      <div className="space-y-6">
        {/* ── File Dropzone with Small Image / File Preview ── */}
        <div
          onClick={() => inputRef.current?.click()}
          onDragOver={onDragOver}
          onDragLeave={onDragLeave}
          onDrop={onDrop}
          className={`glass-card p-6 sm:p-8 border-2 border-dashed transition-all cursor-pointer flex flex-col items-center justify-center gap-4 ${
            dragging
              ? 'border-[var(--color-accent)] scale-[1.01] bg-white/60'
              : 'border-white/60 hover:border-[var(--color-primary)]/50'
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            className="hidden"
            accept={ACCEPTED.join(',')}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) processFile(f);
            }}
          />

          {isParsing ? (
            <div className="flex flex-col items-center gap-3 py-4">
              <Loader2 className="animate-spin text-[var(--color-primary)]" size={44} />
              <p className="font-black uppercase tracking-widest text-xs text-[var(--color-primary)]">
                ফাইল পড়া হচ্ছে...
              </p>
            </div>
          ) : file ? (
            /* Uploaded File Card with Small Image Preview */
            <div className="flex items-center gap-4 sm:gap-5 w-full">
              {/* Thumbnail Container */}
              <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl overflow-hidden border-2 border-white/80 shadow-md relative group shrink-0 bg-white/60 flex items-center justify-center">
                {isImage && previewUrl ? (
                  /* Small Image Preview */
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={previewUrl}
                    alt={file.name}
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                ) : (
                  /* PDF Icon Preview */
                  <div className="flex flex-col items-center justify-center text-[var(--color-primary)]">
                    <FileText size={36} />
                    <span className="text-[10px] font-black uppercase font-mono mt-0.5">PDF</span>
                  </div>
                )}
                {/* Format pill badge */}
                <span className="absolute bottom-1 right-1 bg-[#1A2E0D]/80 backdrop-blur-xs text-white text-[9px] font-mono font-black px-1.5 py-0.5 rounded uppercase">
                  {file.name.split('.').pop()?.toUpperCase()}
                </span>
              </div>

              {/* File Info */}
              <div className="flex-1 min-w-0">
                <p className="text-base sm:text-lg font-black text-[var(--color-text-dark)] truncate mb-1">
                  {file.name}
                </p>
                <p className="text-xs font-bold text-[var(--color-text-dark)]/60 uppercase tracking-wider mb-2">
                  {(file.size / 1024 / 1024).toFixed(2)} MB • {pageCount} {pageCount === 1 ? 'Page' : 'Pages'}
                </p>
                <div className="inline-flex items-center gap-1.5 text-[11px] font-black text-[var(--color-primary)] bg-[var(--color-primary)]/10 px-2.5 py-0.5 rounded-full">
                  <CheckCircle2 size={13} />
                  <span>প্রিন্টের জন্য ফাইল প্রস্তুত</span>
                </div>
              </div>

              {/* Remove File Button */}
              <button
                type="button"
                onClick={handleClearFile}
                aria-label="ফাইল মুছুন"
                title="ফাইল মুছুন"
                className="w-11 h-11 flex items-center justify-center bg-red-100 hover:bg-red-200 text-red-600 rounded-2xl transition-colors shadow-sm shrink-0 active:scale-95"
              >
                <X size={20} />
              </button>
            </div>
          ) : (
            /* Empty Dropzone Notice */
            <div className="text-center py-4">
              <div className="w-16 h-16 sm:w-20 sm:h-20 bg-white/70 rounded-full flex items-center justify-center mx-auto mb-4 shadow-md text-[var(--color-primary)]">
                <UploadCloud size={38} />
              </div>
              <p className="text-lg sm:text-xl font-black text-[var(--color-text-dark)] mb-1">
                ক্লিক করুন অথবা ফাইল ড্রপ করুন
              </p>
              <p className="text-xs font-bold text-[var(--color-text-dark)]/50 uppercase tracking-widest">
                PDF, JPG, PNG, WEBP (সর্বোচ্চ 50MB)
              </p>
            </div>
          )}
        </div>

        {fileError && (
          <div className="flex items-center gap-2 text-red-600 bg-red-50 p-4 rounded-2xl border border-red-100 text-sm font-bold shadow-sm">
            <AlertCircle size={20} className="shrink-0" />
            <span>{fileError}</span>
          </div>
        )}

        {/* ── Paper Size Selection as Dropdown (Requested) ── */}
        <div className="glass-card p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-white/40 pb-4">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[var(--color-primary)]/10 flex items-center justify-center text-[var(--color-primary)]">
                <Layout size={20} />
              </div>
              <div>
                <h3 className="text-sm font-black uppercase tracking-widest text-[var(--color-primary)]">
                  কাগজের সাইজ (Paper Size)
                </h3>
                <p className="text-[11px] font-bold text-[var(--color-text-dark)]/50">
                  আপনার ডকুমেন্ট বা ছবির জন্য উপযুক্ত মাপ সিলেক্ট করুন
                </p>
              </div>
            </div>

            <span className="text-xs font-mono font-black text-[var(--color-primary)] bg-[var(--color-primary)]/10 px-3 py-1 rounded-xl">
              {selectedPaper.name}
            </span>
          </div>

          {/* Paper Size Dropdown Field */}
          <div className="relative">
            <label htmlFor="paper-size-select" className="sr-only">
              কাগজের সাইজ নির্বাচন করুন
            </label>
            <select
              id="paper-size-select"
              value={paperSize}
              onChange={(e) => setPaperSize(e.target.value)}
              className="w-full appearance-none bg-white/70 hover:bg-white/90 border-2 border-white/80 focus:border-[var(--color-primary)] rounded-2xl px-5 py-4 pr-12 text-[#1A2E0D] font-bold text-sm sm:text-base outline-none transition-all shadow-sm cursor-pointer"
            >
              {ALL_PAPER_SIZES.map((p) => (
                <option key={p.id} value={p.id} className="text-[#1A2E0D] bg-white py-2 font-medium">
                  {p.name} — {p.subtitle}
                </option>
              ))}
            </select>
            <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-[var(--color-primary)]">
              <ChevronDown size={22} />
            </div>
          </div>

          {/* Paper Details Pill & Minimal 2 Fit Mode Buttons */}
          <div className="pt-2">
            <div className="flex items-center justify-between mb-2.5 text-xs font-bold text-[var(--color-text-dark)]/70">
              <span className="flex items-center gap-1.5">
                <ShieldCheck size={16} className="text-[var(--color-primary)]" />
                মাপ: {selectedPaper.widthMm} mm × {selectedPaper.heightMm} mm
              </span>
              <span className="text-[10px] font-black uppercase text-[var(--color-primary)] bg-[var(--color-primary)]/10 px-2 py-0.5 rounded-md">
                {fitMode === 'fit' ? 'Fit to Page' : 'Fill Page'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setFitMode('fit')}
                className={`py-3 px-4 rounded-2xl text-xs sm:text-sm font-black transition-all flex items-center justify-center gap-1.5 border cursor-pointer active:scale-95 ${
                  fitMode === 'fit'
                    ? 'bg-[var(--color-primary)] text-white border-[var(--color-primary)] shadow-md'
                    : 'bg-white/50 hover:bg-white/80 text-[var(--color-text-dark)] border-white/80'
                }`}
              >
                <span>Fit to Page (ফিট)</span>
              </button>

              <button
                type="button"
                onClick={() => setFitMode('fill')}
                className={`py-3 px-4 rounded-2xl text-xs sm:text-sm font-black transition-all flex items-center justify-center gap-1.5 border cursor-pointer active:scale-95 ${
                  fitMode === 'fill'
                    ? 'bg-[var(--color-primary)] text-white border-[var(--color-primary)] shadow-md'
                    : 'bg-white/50 hover:bg-white/80 text-[var(--color-text-dark)] border-white/80'
                }`}
              >
                <span>Fill Page (ফুল পেজ)</span>
              </button>
            </div>
          </div>
        </div>

        {/* ── Live Sheet Print Preview ── */}
        {file && (
          <div className="glass-card p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-white/40 pb-3">
              <div className="flex items-center gap-2">
                <Eye size={18} className="text-[var(--color-primary)]" />
                <h3 className="text-xs font-black uppercase tracking-widest text-[var(--color-primary)]">
                  লাইভ শিট প্রিন্ট প্রিভিউ
                </h3>
              </div>
              <span className="text-[11px] font-black text-[var(--color-primary)] bg-[var(--color-primary)]/10 px-3 py-1 rounded-xl">
                {selectedPaper.name} • {orientation}
              </span>
            </div>

            <div className="bg-[#1A2E0D]/5 rounded-3xl p-5 sm:p-6 flex flex-col items-center justify-center min-h-[240px] border border-white/60 overflow-hidden relative">
              {/* Virtual Sheet Container */}
              <div
                style={{
                  aspectRatio: `${sheetAspectRatio}`,
                  maxHeight: '260px',
                  maxWidth: '100%',
                }}
                className="bg-white rounded-xl shadow-xl border border-gray-300 relative flex items-center justify-center p-3 overflow-hidden transition-all duration-300"
              >
                {/* 5mm Safe Margin Line */}
                <div className="absolute inset-2 border border-dashed border-[var(--color-primary)]/40 rounded pointer-events-none z-10 flex items-start justify-end p-1">
                  <span className="text-[8px] font-black text-[var(--color-primary)] bg-white/90 px-1 rounded uppercase tracking-wider">
                    5mm Safe Zone
                  </span>
                </div>

                {previewUrl ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={previewUrl}
                    alt="Preview"
                    className={`w-full h-full ${fitMode === 'fill' ? 'object-cover' : 'object-contain'}`}
                  />
                ) : (
                  <div className="text-center p-4">
                    <FileText size={44} className="mx-auto text-[var(--color-primary)] opacity-40 mb-2" />
                    <p className="text-xs font-black text-gray-800 truncate max-w-[180px]">{file.name}</p>
                    <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mt-1">
                      PDF ({pageCount} {pageCount === 1 ? 'Page' : 'Pages'})
                    </p>
                  </div>
                )}
              </div>

              <p className="text-[11px] font-bold text-[var(--color-text-dark)]/60 mt-4 text-center">
                {fitMode === 'fit'
                  ? '🔒 ফিট মোড: আপনার সম্পূর্ণ ফাইল কাগজের সীমানার ভেতরে সুন্দরভাবে প্রদর্শিত হবে।'
                  : '⚠️ ফিল মোড: সম্পূর্ণ কাগজ পূরণ করতে সামান্য কিনারা ট্রিম হতে পারে।'}
              </p>
            </div>
          </div>
        )}

        {/* ── Print Options Grid (Color, Orientation, Copies, Duplex) ── */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Color & Orientation */}
          <div className="glass-card p-6 space-y-6">
            <div className="flex items-center gap-3 border-b border-white/40 pb-4">
              <Palette size={20} className="text-[var(--color-primary)]" />
              <h3 className="text-sm font-black uppercase tracking-widest text-[var(--color-primary)]">
                রঙ ও ওরিয়েন্টেশন
              </h3>
            </div>

            {/* B&W vs Color Toggle */}
            <div className="flex p-1 bg-white/40 rounded-2xl border border-white/60">
              <button
                type="button"
                onClick={() => setIsColor(false)}
                className={`flex-1 py-3 text-xs font-black rounded-xl transition-all ${
                  !isColor
                    ? 'bg-[var(--color-primary)] text-white shadow-lg'
                    : 'text-[var(--color-text-dark)]/60 hover:bg-white/40'
                }`}
              >
                B&W{bwRate === null ? '' : ` (${formatBdt(bwRate)})`}
              </button>
              <button
                type="button"
                onClick={() => setIsColor(true)}
                className={`flex-1 py-3 text-xs font-black rounded-xl transition-all ${
                  isColor
                    ? 'bg-[var(--color-accent)] text-white shadow-lg'
                    : 'text-[var(--color-text-dark)]/60 hover:bg-white/40'
                }`}
              >
                COLOR{colorRate === null ? '' : ` (${formatBdt(colorRate)})`}
              </button>
            </div>

            {/* Orientation Toggle */}
            <div className="flex items-center justify-between glass-panel p-4">
              <div className="flex items-center gap-3">
                <RotateCcw size={18} className="text-[var(--color-primary)]" />
                <span className="text-sm font-bold uppercase tracking-tight">
                  {orientation === 'PORTRAIT' ? 'লম্বালম্বি (Portrait)' : 'আড়াআড়ি (Landscape)'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setOrientation(orientation === 'PORTRAIT' ? 'LANDSCAPE' : 'PORTRAIT')}
                aria-label="Toggle orientation"
                className="w-10 h-10 flex items-center justify-center bg-white/80 rounded-xl hover:rotate-90 transition-all duration-500 shadow-sm"
              >
                <RotateCcw size={18} />
              </button>
            </div>
          </div>

          {/* Copies & Duplex */}
          <div className="glass-card p-6 space-y-6">
            <div className="flex items-center gap-3 border-b border-white/40 pb-4">
              <Layers size={20} className="text-[var(--color-primary)]" />
              <h3 className="text-sm font-black uppercase tracking-widest text-[var(--color-primary)]">
                কপি সংখ্যা ও লেআউট
              </h3>
            </div>

            {/* Copy Counter */}
            <div className="flex items-center justify-between glass-panel p-2">
              <button
                type="button"
                onClick={() => setCopyCount(Math.max(1, copyCount - 1))}
                aria-label="Decrease copies"
                className="w-12 h-12 flex items-center justify-center bg-white/80 rounded-xl shadow-sm hover:scale-105 transition-transform"
              >
                <Minus size={20} />
              </button>
              <div className="text-center">
                <p className="text-xs font-black text-[var(--color-primary)]/60 uppercase">Copies</p>
                <p className="text-2xl font-black text-[var(--color-text-dark)]">{copyCount}</p>
              </div>
              <button
                type="button"
                onClick={() => setCopyCount(Math.min(50, copyCount + 1))}
                aria-label="Increase copies"
                className="w-12 h-12 flex items-center justify-center bg-white/80 rounded-xl shadow-sm hover:scale-105 transition-transform"
              >
                <Plus size={20} />
              </button>
            </div>

            {/* Duplex Toggle */}
            <div className="flex items-center justify-between glass-panel p-4">
              <div className="flex items-center gap-3">
                <Layers size={18} className="text-[var(--color-primary)]" />
                <span className="text-sm font-bold uppercase tracking-tight">
                  {isDuplex ? 'ডাবল সাইড (Double Sided)' : 'এক পাশ (Single Sided)'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsDuplex(!isDuplex)}
                aria-label="Toggle duplex"
                className={`w-12 h-6 rounded-full transition-colors relative ${
                  isDuplex ? 'bg-[var(--color-primary)]' : 'bg-white/60'
                }`}
              >
                <span
                  className={`absolute top-1 w-4 h-4 bg-white rounded-full shadow-md transition-all ${
                    isDuplex ? 'left-7' : 'left-1'
                  }`}
                />
              </button>
            </div>
          </div>
        </div>

        {/* ── Bill Summary & Checkout Action Bar ── */}
        <div className="glass-card p-6 sm:p-8 bg-gradient-to-r from-white/70 to-white/40">
          <div className="flex flex-col md:flex-row items-center justify-between gap-6">
            <div>
              <p className="text-[10px] font-black uppercase tracking-[0.3em] opacity-40 mb-1">
                মোট প্রদেয় বিল
              </p>
              <div className="flex items-baseline gap-2">
                <span className="text-4xl sm:text-5xl font-black text-[var(--color-primary)] tracking-tighter">
                  {total === null ? 'দাম লোড হচ্ছে…' : formatBdt(total)}
                </span>
                <span className="text-xs font-black opacity-40 uppercase tracking-widest">BDT</span>
              </div>
              <p className="text-[11px] font-bold text-[var(--color-text-dark)]/60 mt-1">
                কাগজ: {selectedPaper.name} • {orientation} • {copyCount} {copyCount === 1 ? 'Copy' : 'Copies'}
              </p>
            </div>

            <div className="mb-4">
              <PricingNotice loading={pricingLoading} error={pricingError} retry={retryPricing} />
            </div>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={!file || uploading || pageCount === 0 || total === null}
              className="btn-primary !py-5 !px-10 text-lg w-full md:w-auto shadow-2xl shadow-orange-500/30"
            >
              {uploading ? (
                <span className="flex items-center gap-2">
                  <Loader2 className="animate-spin" size={24} />
                  <span>প্রসেসিং হচ্ছে...</span>
                </span>
              ) : (
                <span className="flex items-center gap-2">
                  <Printer size={24} />
                  <span>পেমেন্ট ও প্রিন্ট করুন</span>
                  <ArrowRight size={24} />
                </span>
              )}
            </button>
          </div>

          {uploadError && (
            <p className="mt-4 text-center text-xs font-black text-red-600 bg-red-50 py-2.5 rounded-xl border border-red-100">
              {uploadError}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

export default function UploadPage() {
  return (
    <Suspense fallback={<LoadingSpinner fullPage />}>
      <UploadContent />
    </Suspense>
  );
}
