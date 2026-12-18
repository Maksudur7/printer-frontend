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
  ChevronDown,
} from 'lucide-react';
import { apiClient } from '@/lib/apiClient';
import LoadingSpinner from '@/components/LoadingSpinner';
import { usePricing, formatBdt } from '@/lib/pricing';
import PricingNotice from '@/components/PricingNotice';
import { useOrderStore } from '@/store/useOrderStore';
import { ensureBrowserImage, isHeicFile, HEIC_ACCEPT } from '@/lib/heic';
import { idempotencyHeaders, useOrderAttempt } from '@/lib/idempotency';
import { trackEvent } from '@/lib/analytics';

const ACCEPTED = ['.pdf', '.jpg', '.jpeg', '.png', '.webp', '.heic', '.heif'];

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
  { id: '4R', name: 'Photo 4×6" (10 × 15 cm)', subtitle: '4R স্ট্যান্ডার্ড অ্যালবাম ছবি', widthMm: 101.6, heightMm: 152.4 },
  { id: '5R', name: 'Photo 5×7" (13 × 18 cm)', subtitle: '5R স্টুডিও পোর্ট্রেট', widthMm: 127.0, heightMm: 177.8 },
  { id: '8R', name: 'Photo 8×10" (20 × 25 cm)', subtitle: '8R লার্জ পোর্ট্রেট', widthMm: 203.2, heightMm: 254.0 },
];

function UploadContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const deviceId = searchParams?.get('kiosk') || searchParams?.get('deviceId') || '';

  const store = useOrderStore();
  const setKioskId = store.setKioskId;

  useEffect(() => {
    if (deviceId) setKioskId(deviceId);
  }, [deviceId, setKioskId]);

  // Form & File States
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [pdfPreviewUrl, setPdfPreviewUrl] = useState<string | null>(null);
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
  const [converting, setConverting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const attempt = useOrderAttempt();
  const [uploadError, setUploadError] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  // Pricing: server price table only — no hardcoded fallback rate.
  const { pricing, loading: pricingLoading, error: pricingError, retry: retryPricing } = usePricing();
  const bwRate = pricing?.print.bwPerPage ?? null;
  const colorRate = pricing?.print.colorPerPage ?? null;

  // Cleanup object URLs on unmount or file change
  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);
  useEffect(() => {
    return () => {
      if (pdfPreviewUrl) URL.revokeObjectURL(pdfPreviewUrl);
    };
  }, [pdfPreviewUrl]);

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
      const rawExt = '.' + f.name.split('.').pop()?.toLowerCase();
      if (!ACCEPTED.includes(rawExt) && !isHeicFile(f)) {
        setFileError(`ফাইল ফরম্যাট গ্রহণযোগ্য নয়। গ্রহণযোগ্য: ${ACCEPTED.join(', ')}`);
        return;
      }
      if (f.size > 50 * 1024 * 1024) {
        setFileError('ফাইল সাইজ ৫০ MB এর বেশি হতে পারবে না।');
        return;
      }

      setFileError('');
      setIsParsing(true);
      // iPhone HEIC/HEIF: convert to JPEG in-browser before preview
      // and upload (backend/AI accept JPG/PNG only).
      let fileToUse = f;
      if (isHeicFile(f)) {
        setConverting(true);
        try {
          fileToUse = await ensureBrowserImage(f);
        } catch (err) {
          setFileError(err instanceof Error ? err.message : 'HEIC ছবি রূপান্তর করা যায়নি।');
          setIsParsing(false);
          setConverting(false);
          return;
        }
        setConverting(false);
      }
      const ext = '.' + fileToUse.name.split('.').pop()?.toLowerCase();
      setFile(fileToUse);

      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
        setPreviewUrl(null);
      }
      if (pdfPreviewUrl) {
        URL.revokeObjectURL(pdfPreviewUrl);
        setPdfPreviewUrl(null);
      }

      const isImgFile = ['.jpg', '.jpeg', '.png', '.webp'].includes(ext);
      setIsImage(isImgFile);

      if (isImgFile) {
        setPreviewUrl(URL.createObjectURL(fileToUse));
      } else if (ext === '.pdf') {
        // Real first-page preview (browser PDF viewer, fit = no crop).
        setPdfPreviewUrl(URL.createObjectURL(fileToUse));
      }

      try {
        if (ext === '.pdf') {
          const { PDFDocument } = await import('pdf-lib');
          const arrayBuffer = await fileToUse.arrayBuffer();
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
    [previewUrl, pdfPreviewUrl]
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
    if (pdfPreviewUrl) {
      URL.revokeObjectURL(pdfPreviewUrl);
      setPdfPreviewUrl(null);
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
    if (!attempt.lock()) return; // double-tap guard
    setUploading(true);
    setUploadError('');
    try {
      const clientRequestId = attempt.keyFor(JSON.stringify({
        kioskId: deviceId || store.kioskDeviceId || '',
        fileName: file.name, fileSize: file.size, fileModified: file.lastModified,
        copyCount, isColor, isDuplex, orientation, paperSize, fitMode,
      }));
      const fd = new FormData();
      fd.append('clientRequestId', clientRequestId);
      fd.append('file', file);
      fd.append('kioskId', deviceId || store.kioskDeviceId || '');
      fd.append('copyCount', String(copyCount));
      fd.append('isColor', String(isColor));
      fd.append('isDuplex', String(isDuplex));
      fd.append('orientation', orientation);
      fd.append('paperSize', paperSize);
      fd.append('fitMode', fitMode);

      const res = await apiClient.post('/v1/order/upload', fd, {
        headers: { 'Content-Type': 'multipart/form-data', ...idempotencyHeaders(clientRequestId) },
      });
      const order = res.data;
      attempt.rotate();
      trackEvent('order_created', { service: 'print' });
      store.setOrderId(order.id);
      store.setFileInfo(file.name, pageCount);
      store.setSettings(copyCount, isColor, paperSize, fitMode);
      // Server-computed total wins over the displayed estimate.
      store.setTotalAmount(Number(order.totalAmount ?? total ?? 0));
      router.push(`/checkout?orderId=${encodeURIComponent(order.id)}`);
    } catch (err: unknown) {
      setUploadError(err instanceof Error ? err.message : 'ফাইল আপলোড করতে সমস্যা হয়েছে। পুনরায় চেষ্টা করুন।');
    } finally {
      attempt.unlock();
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
          <div className="w-24 h-24 rounded-xl bg-accent/10 flex items-center justify-center mx-auto mb-6">
            <QrCode size={48} className="text-accent-dark" />
          </div>
          <h2 className="page-title">স্ক্যান আবশ্যক</h2>
          <p className="text-sm opacity-70 mb-8 font-bold leading-relaxed">
            প্রিন্ট শুরু করতে অনুগ্রহ করে কিয়স্কে প্রদর্শিত QR কোডটি স্ক্যান করুন।
          </p>
          <div className="flex items-center justify-center gap-2 text-xs font-black text-primary-dark animate-pulse">
            <Loader2 size={16} className="animate-spin" /> হোমে নেওয়া হচ্ছে…
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
      {/* ── Page Header ── */}
      <div className="text-center mb-8">
        <h1 className="page-title">
          ফাইল প্রিন্ট
        </h1>
        <p className="text-sm font-bold text-text-dark/75">
          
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
              ? 'border-accent scale-[1.01] bg-white/60'
              : 'border-ink-100 hover:border-primary/50'
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            className="hidden"
            accept={`${ACCEPTED.join(',')},${HEIC_ACCEPT}`}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) processFile(f);
            }}
          />

          {isParsing ? (
            <div className="flex flex-col items-center gap-3 py-4">
              <Loader2 className="animate-spin text-primary-dark" size={44} />
              <p className="font-black uppercase text-xs text-primary-dark">
                {converting ? 'iPhone ছবি (HEIC) রূপান্তর হচ্ছে…' : 'ফাইল পড়া হচ্ছে...'}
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
                  <div className="flex flex-col items-center justify-center text-primary-dark">
                    <FileText size={36} />
                    <span className="text-xs font-black uppercase font-mono mt-0.5">PDF</span>
                  </div>
                )}
                {/* Format pill badge */}
                <span className="absolute bottom-1 right-1 bg-text-dark/80 backdrop-blur-xs text-white text-xs font-mono font-black px-1.5 py-0.5 rounded uppercase">
                  {file.name.split('.').pop()?.toUpperCase()}
                </span>
              </div>

              {/* File Info */}
              <div className="flex-1 min-w-0">
                <p className="text-base sm:text-lg font-black text-text-dark truncate mb-1">
                  {file.name}
                </p>
                <p className="text-xs font-bold text-text-dark/75 uppercase mb-2">
                  {(file.size / 1024 / 1024).toFixed(2)} MB • {pageCount} পৃষ্ঠা
                </p>
                <div className="inline-flex items-center gap-1.5 text-xs font-black text-primary-dark bg-primary/10 px-2.5 py-0.5 rounded-full">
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
                className="w-12 h-12 flex items-center justify-center bg-red-100 hover:bg-red-200 text-red-600 rounded-2xl transition-colors shadow-sm shrink-0 active:scale-95"
              >
                <X size={20} />
              </button>
            </div>
          ) : (
            /* Empty Dropzone Notice */
            <div className="text-center py-4">
              <div className="w-16 h-16 sm:w-20 sm:h-20 bg-white/70 rounded-full flex items-center justify-center mx-auto mb-4 shadow-md text-primary-dark">
                <UploadCloud size={38} />
              </div>
              <p className="text-sm font-bold text-text-dark/75">
                PDF, JPG, PNG, WEBP, iPhone HEIC (সর্বোচ্চ 50MB)
              </p>
              <button type="button" onClick={(e) => { e.stopPropagation(); inputRef.current?.click(); }} className="btn-primary mt-4">
                ফাইল বেছে নিন
              </button>
            </div>
          )}
        </div>

        {fileError && (
          <div role="alert" className="flex items-center gap-2 text-red-700 bg-red-50 p-4 rounded-2xl border border-red-100 text-sm font-bold shadow-sm">
            <AlertCircle size={20} className="shrink-0" />
            <span>{fileError}</span>
          </div>
        )}

        {/* ── Paper Size Selection as Dropdown (Requested) ── */}
        <div className="glass-card p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-white/40 pb-4">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center text-primary-dark">
                <Layout size={20} />
              </div>
              <div>
                <h3 className="text-sm font-black uppercase text-primary-dark">
                  কাগজের সাইজ
                </h3>
                <p className="text-xs font-bold text-text-dark/75">
                  আপনার ডকুমেন্ট বা ছবির জন্য উপযুক্ত মাপ সিলেক্ট করুন
                </p>
              </div>
            </div>

            <span className="text-xs font-mono font-black text-primary-dark bg-primary/10 px-3 py-1 rounded-xl">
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
              className="w-full appearance-none bg-white/70 hover:bg-white/90 border-2 border-white/80 focus:border-primary rounded-2xl px-5 py-4 pr-12 text-text-dark font-bold text-sm sm:text-base outline-none transition-all shadow-sm cursor-pointer"
            >
              {ALL_PAPER_SIZES.map((p) => (
                <option key={p.id} value={p.id} className="text-text-dark bg-white py-2 font-medium">
                  {p.name} — {p.subtitle}
                </option>
              ))}
            </select>
            <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-primary-dark">
              <ChevronDown size={22} />
            </div>
          </div>

          {/* Paper Details Pill & Minimal 2 Fit Mode Buttons */}
          <div className="pt-2">
            <div className="flex items-center justify-between mb-2.5 text-xs font-bold text-text-dark/70">
              <span className="flex items-center gap-1.5">
                <ShieldCheck size={16} className="text-primary-dark" />
                মাপ: {selectedPaper.widthMm} mm × {selectedPaper.heightMm} mm
              </span>
              <span className="text-xs font-black uppercase text-primary-dark bg-primary/10 px-2 py-0.5 rounded-md">
                {fitMode === 'fit' ? 'পুরো ফাইল দেখাবে' : 'পুরো কাগজ ভরবে'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setFitMode('fit')}
                aria-pressed={fitMode === 'fit'}
                className={`min-h-12 px-4 rounded-2xl text-sm font-black transition-all flex items-center justify-center gap-1.5 border cursor-pointer active:scale-95 ${
                  fitMode === 'fit'
                    ? 'bg-primary text-white border-primary shadow-md'
                    : 'bg-white/50 hover:bg-ink-50 text-text-dark border-white/80'
                }`}
              >
                <span>পুরো ফাইল দেখাবে</span>
              </button>

              <button
                type="button"
                onClick={() => setFitMode('fill')}
                aria-pressed={fitMode === 'fill'}
                className={`min-h-12 px-4 rounded-2xl text-sm font-black transition-all flex items-center justify-center gap-1.5 border cursor-pointer active:scale-95 ${
                  fitMode === 'fill'
                    ? 'bg-primary text-white border-primary shadow-md'
                    : 'bg-white/50 hover:bg-ink-50 text-text-dark border-white/80'
                }`}
              >
                <span>পুরো কাগজ ভরবে</span>
              </button>
            </div>
          </div>
        </div>

        {/* ── Live Sheet Print Preview ── */}
        {file && (
          <div className="glass-card p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-white/40 pb-3">
              <div className="flex items-center gap-2">
                <Eye size={18} className="text-primary-dark" />
                <h3 className="text-xs font-black uppercase text-primary-dark">
                  প্রিন্টে যেমন দেখাবে
                </h3>
              </div>
              <span className="text-xs font-black text-primary-dark bg-primary/10 px-3 py-1 rounded-xl">
                {selectedPaper.name} • {orientation}
              </span>
            </div>

            <div className="bg-text-dark/5 rounded-2xl p-5 sm:p-6 flex flex-col items-center justify-center min-h-[240px] border border-ink-100 overflow-hidden relative">
              {/* Virtual Sheet Container */}
              <div
                style={{
                  aspectRatio: `${sheetAspectRatio}`,
                  width: `min(100%, ${Math.round(340 * sheetAspectRatio)}px)`,
                  maxHeight: '340px',
                }}
                className="bg-white rounded-xl shadow-lg border border-ink-300 relative flex items-center justify-center p-3 overflow-hidden transition-all duration-300"
              >
                {/* 5mm Safe Margin Line */}
                <div className="absolute inset-2 border border-dashed border-primary/40 rounded pointer-events-none z-10 flex items-start justify-end p-1">
                  <span className="text-xs font-black text-primary-dark bg-white/90 px-1 rounded uppercase">
                    কিনারা থেকে ৫ মিমি ফাঁকা
                  </span>
                </div>

                {previewUrl ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={previewUrl}
                    alt="প্রিন্ট প্রিভিউ"
                    className={`w-full h-full ${fitMode === 'fill' ? 'object-cover' : 'object-contain'} ${isColor ? '' : 'grayscale'}`}
                  />
                ) : pdfPreviewUrl ? (
                  <iframe
                    key={`${pdfPreviewUrl}-${fitMode}`}
                    src={`${pdfPreviewUrl}#page=1&view=${fitMode === 'fill' ? 'FitH' : 'Fit'}&toolbar=0&navpanes=0&scrollbar=0`}
                    title="PDF প্রথম পৃষ্ঠার প্রিভিউ"
                    className={`pointer-events-none h-full w-full border-0 ${isColor ? '' : 'grayscale'}`}
                  />
                ) : (
                  <div className="text-center p-4">
                    <FileText size={44} className="mx-auto text-primary-dark opacity-70 mb-2" />
                    <p className="text-xs font-black text-ink-800 truncate max-w-[180px]">{file.name}</p>
                    <p className="text-xs font-bold text-ink-400 uppercase mt-1">
                      PDF ({pageCount} পৃষ্ঠা)
                    </p>
                  </div>
                )}
              </div>

              <p className="text-xs font-bold text-text-dark/75 mt-4 text-center">
                {fitMode === 'fit'
                  ? 'পুরো ফাইল কাগজের ভেতরে থাকবে, কিছু কাটা পড়বে না।'
                  : 'পুরো কাগজ ভরবে, তবে ফাইলের কিনারা সামান্য কাটা পড়তে পারে।'}
              </p>
            </div>
          </div>
        )}

        {/* ── Print Options Grid (Color, Orientation, Copies, Duplex) ── */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Color & Orientation */}
          <div className="glass-card p-6 space-y-6">
            <div className="flex items-center gap-3 border-b border-white/40 pb-4">
              <Palette size={20} className="text-primary-dark" />
              <h3 className="text-sm font-black uppercase text-primary-dark">
                রঙ ও কাগজের দিক
              </h3>
            </div>

            {/* B&W vs Color Toggle */}
            <div className="flex p-1 bg-white/40 rounded-2xl border border-ink-100">
              <button
                type="button"
                onClick={() => setIsColor(false)}
                aria-pressed={!isColor}
                className={`min-h-12 flex-1 text-sm font-black rounded-xl transition-all ${
                  !isColor
                    ? 'bg-primary text-white shadow-lg'
                    : 'text-text-dark/75 hover:bg-ink-50'
                }`}
              >
                সাদা-কালো{bwRate === null ? '' : ` (${formatBdt(bwRate)}/পৃষ্ঠা)`}
              </button>
              <button
                type="button"
                onClick={() => setIsColor(true)}
                aria-pressed={isColor}
                className={`min-h-12 flex-1 text-sm font-black rounded-xl transition-all ${
                  isColor
                    ? 'bg-accent text-text-dark shadow-lg'
                    : 'text-text-dark/75 hover:bg-ink-50'
                }`}
              >
                রঙিন{colorRate === null ? '' : ` (${formatBdt(colorRate)}/পৃষ্ঠা)`}
              </button>
            </div>

            {/* Orientation Toggle */}
            <div className="flex items-center justify-between glass-panel p-4">
              <div className="flex items-center gap-3">
                <RotateCcw size={18} className="text-primary-dark" />
                <span className="text-sm font-bold uppercase tracking-tight">
                  {orientation === 'PORTRAIT' ? 'লম্বালম্বি কাগজ' : 'আড়াআড়ি কাগজ'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setOrientation(orientation === 'PORTRAIT' ? 'LANDSCAPE' : 'PORTRAIT')}
                aria-label="কাগজের দিক বদলান"
                className="w-12 h-12 flex items-center justify-center bg-white/80 rounded-xl hover:rotate-90 transition-all duration-500 shadow-sm"
              >
                <RotateCcw size={18} />
              </button>
            </div>
          </div>

          {/* Copies & Duplex */}
          <div className="glass-card p-6 space-y-6">
            <div className="flex items-center gap-3 border-b border-white/40 pb-4">
              <Layers size={20} className="text-primary-dark" />
              <h3 className="text-sm font-black uppercase text-primary-dark">
                কপি ও পাশ
              </h3>
            </div>

            {/* Copy Counter */}
            <div className="flex items-center justify-between glass-panel p-2">
              <button
                type="button"
                onClick={() => setCopyCount(Math.max(1, copyCount - 1))}
                aria-label="কপি কমান"
                className="w-12 h-12 flex items-center justify-center bg-white/80 rounded-xl shadow-sm hover:scale-105 transition-transform"
              >
                <Minus size={20} />
              </button>
              <div className="text-center">
                <p className="text-sm font-black text-primary-dark">কপি</p>
                <p className="text-2xl font-black text-text-dark">{copyCount}</p>
              </div>
              <button
                type="button"
                onClick={() => setCopyCount(Math.min(50, copyCount + 1))}
                aria-label="কপি বাড়ান"
                className="w-12 h-12 flex items-center justify-center bg-white/80 rounded-xl shadow-sm hover:scale-105 transition-transform"
              >
                <Plus size={20} />
              </button>
            </div>

            {/* Duplex Toggle */}
            <div className="flex items-center justify-between glass-panel p-4">
              <div className="flex items-center gap-3">
                <Layers size={18} className="text-primary-dark" />
                <span className="text-sm font-bold uppercase tracking-tight">
                  {isDuplex ? 'কাগজের দুই পাশে' : 'কাগজের এক পাশে'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsDuplex(!isDuplex)}
                role="switch" aria-checked={isDuplex}
                aria-label="দুই পাশে প্রিন্ট চালু/বন্ধ করুন"
                className={`h-12 w-16 shrink-0 rounded-full transition-colors relative ${
                  isDuplex ? 'bg-primary' : 'bg-white/60'
                }`}
              >
                <span
                  className={`absolute top-2.5 h-7 w-7 bg-white rounded-full shadow-md transition-all ${
                    isDuplex ? 'left-9' : 'left-2'
                  }`}
                />
              </button>
            </div>
          </div>
        </div>

        {/* ── Bill Summary & Checkout Action Bar ── */}
        <div className="glass-card p-6 sm:p-8 ">
          <div className="flex flex-col md:flex-row items-center justify-between gap-6">
            <div>
              <p className="text-xs font-black uppercase opacity-70 mb-1">
                মোট
              </p>
              <div className="flex items-baseline gap-2">
                <span className="text-4xl font-black leading-none text-primary-dark sm:text-5xl">
                  {total === null ? (pricingError ? 'দাম জানা যাচ্ছে না' : 'দাম লোড হচ্ছে…') : formatBdt(total)}
                </span>
              </div>
              <p className="text-xs font-bold text-text-dark/75 mt-1">
                কাগজ: {selectedPaper.name} • {orientation === 'PORTRAIT' ? 'লম্বালম্বি' : 'আড়াআড়ি'} • {copyCount} কপি • {pageCount} পৃষ্ঠা
              </p>
              <p className="mt-1 font-bold text-primary-dark">ভুল প্রিন্ট হলে ফ্রি আবার প্রিন্ট। দোকানে নগদেও দেওয়া যাবে।</p>
            </div>

            <div className="mb-4">
              <PricingNotice loading={pricingLoading} error={pricingError} retry={retryPricing} />
            </div>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={!file || uploading || pageCount === 0 || total === null}
              className="btn-primary min-h-14 px-10 text-lg w-full md:w-auto"
            >
              {uploading ? (
                <span className="flex items-center gap-2">
                  <Loader2 className="animate-spin" size={24} />
                  <span>প্রসেসিং হচ্ছে...</span>
                </span>
              ) : (
                <span className="flex items-center gap-2">
                  <Printer size={24} />
                  <span>পেমেন্ট করুন</span>
                  <ArrowRight size={24} />
                </span>
              )}
            </button>
          </div>

          {!uploading && (!file || pageCount === 0 || total === null) && (
            <p className="mt-3 text-center text-sm font-bold text-text-dark/75" aria-live="polite">
              {!file ? 'আগে উপরে ফাইল বেছে নিন।' : pageCount === 0 ? 'ফাইলের পৃষ্ঠা পড়া যায়নি — অন্য ফাইল দিন, বা দোকানের সহায়তা নিন।' : pricingError ? 'সার্ভারের সঙ্গে যোগাযোগ হচ্ছে না — উপরে আবার চেষ্টা করুন।' : 'দাম লোড হলে পেমেন্ট করা যাবে।'}
            </p>
          )}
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
