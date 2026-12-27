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
  Layout,
  Eye,
  ChevronDown,
} from 'lucide-react';
import { apiClient } from '@/lib/apiClient';
import LoadingSpinner from '@/components/LoadingSpinner';
import { usePricing, formatBdt } from '@/lib/pricing';
import PricingNotice from '@/components/PricingNotice';
import { useOrderStore } from '@/store/useOrderStore';
import { ensureBrowserImage, isHeicFile, HEIC_ACCEPT } from '@/lib/heic';
import { isWordFile, wordFileToPdf } from '@/lib/word';
import { idempotencyHeaders, useOrderAttempt } from '@/lib/idempotency';
import { trackEvent } from '@/lib/analytics';
import { isBdPhone, normalizePhone } from '@/lib/phoneSearch';
import { useJobStore } from '@/store/job.store';
import { countSelectedPages, normalizePageRange } from '@/lib/pageRange';
import { loadPrintPrefs, savePrintPrefs } from '@/lib/printPrefs';

const ACCEPTED = ['.pdf', '.doc', '.docx', '.jpg', '.jpeg', '.png', '.webp', '.heic', '.heif'];

/** One order: up to this many files, 50 MB together (server limit). */
const MAX_FILES = 10;
const MAX_BYTES = 50 * 1024 * 1024;

/** Page count of a file that is about to be printed; throws if unreadable. */
async function readPages(f: File): Promise<{ pages: number; landscape: boolean }> {
  if (!f.name.toLowerCase().endsWith('.pdf')) return { pages: 1, landscape: false };
  const { PDFDocument } = await import('pdf-lib');
  const pdfDoc = await PDFDocument.load(await f.arrayBuffer(), { ignoreEncryption: true });
  const first = pdfDoc.getPage(0);
  const { width, height } = first.getSize();
  const turned = first.getRotation().angle % 180 !== 0;
  return { pages: pdfDoc.getPageCount(), landscape: turned ? height > width : width > height };
}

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
  const { setKioskId, setKioskDeviceId } = store;

  useEffect(() => {
    if (deviceId) {
      setKioskId(deviceId);
      // Printed QR codes land here: remember the shop for the next pages too.
      setKioskDeviceId(deviceId);
    }
  }, [deviceId, setKioskId, setKioskDeviceId]);

  // Form & File States
  const [file, setFile] = useState<File | null>(null);
  const { customerPhone, setCustomerPhone } = useJobStore();
  const [phone, setPhone] = useState(customerPhone || '');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [pdfPreviewUrl, setPdfPreviewUrl] = useState<string | null>(null);
  const [isImage, setIsImage] = useState(false);
  const [filePages, setFilePages] = useState(0);
  // Further files for the same order, printed after the first one.
  const [extras, setExtras] = useState<{ file: File; pages: number }[]>([]);
  const [pageRange, setPageRange] = useState('');

  // Print Configuration States
  const [copyCount, setCopyCount] = useState(1);
  const [isColor, setIsColor] = useState(false);
  const [isDuplex, setIsDuplex] = useState(false);
  const [orientation, setOrientation] = useState<'PORTRAIT' | 'LANDSCAPE'>('PORTRAIT');
  const [paperSize, setPaperSize] = useState<string>('A4');
  const [fitMode, setFitMode] = useState<'fit' | 'fill'>('fit');
  const [showMore, setShowMore] = useState(false);

  // Drag & Parsing States
  const [dragging, setDragging] = useState(false);
  const [fileError, setFileError] = useState('');
  const [isParsing, setIsParsing] = useState(false);
  const [converting, setConverting] = useState<'photo' | 'word' | null>(null);
  const [uploading, setUploading] = useState(false);
  const attempt = useOrderAttempt();
  const [uploadError, setUploadError] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const addMoreRef = useRef<HTMLInputElement>(null);

  // Start from what this phone chose last time.
  useEffect(() => {
    const last = loadPrintPrefs();
    if (last.phone) setPhone((current) => current || last.phone || '');
    if (last.isColor !== undefined) setIsColor(last.isColor);
    if (last.isDuplex !== undefined) setIsDuplex(last.isDuplex);
    if (last.paperSize) setPaperSize(last.paperSize);
    if (last.fitMode) setFitMode(last.fitMode);
  }, []);

  // Pages can be picked from a single PDF; several files print in full.
  const canPickPages = filePages > 1 && extras.length === 0;
  const pickedPages = canPickPages ? countSelectedPages(pageRange, filePages) : filePages;
  const pageCount = (pickedPages ?? 0) + extras.reduce((sum, x) => sum + x.pages, 0);

  // Pricing: server price table only — no hardcoded fallback rate.
  const { pricing, shop, loading: pricingLoading, error: pricingError, retry: retryPricing } = usePricing();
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

  // Offer only what this shop's printers can do. The choices below are
  // what is shown, priced and sent; a stored pick the shop cannot do is
  // ignored rather than submitted.
  const limits = shop?.printOptions?.papers ?? null;
  const paperSizes = useMemo(() => {
    const offered = limits
      ? ALL_PAPER_SIZES.filter((p) => limits.some((o) => o.id === p.id))
      : ALL_PAPER_SIZES;
    return offered.length ? offered : ALL_PAPER_SIZES;
  }, [limits]);
  const selectedPaper = paperSizes.find((p) => p.id === paperSize) ?? paperSizes[0];
  const limit = limits?.find((o) => o.id === selectedPaper.id);
  const colorAllowed = limit ? limit.color : true;
  const color = isColor && colorAllowed;
  // Two sides need two pages.
  const duplexAllowed =
    pageCount > 1 && (limit ? (color ? limit.colorDuplex : limit.duplex) : true);
  const duplex = isDuplex && duplexAllowed;

  // Calculate paper sheet aspect ratio for live visual canvas
  const sheetAspectRatio = useMemo(() => {
    const isLandscape = orientation === 'LANDSCAPE';
    const w = isLandscape ? selectedPaper.heightMm : selectedPaper.widthMm;
    const h = isLandscape ? selectedPaper.widthMm : selectedPaper.heightMm;
    return w / h;
  }, [selectedPaper, orientation]);

  const activeRate = color ? colorRate : bwRate;
  const total = activeRate === null ? null : pageCount * copyCount * activeRate;

  const processFile = useCallback(
    async (f: File): Promise<boolean> => {
      const rawExt = '.' + f.name.split('.').pop()?.toLowerCase();
      if (!ACCEPTED.includes(rawExt) && !isHeicFile(f)) {
        setFileError(`ফাইল ফরম্যাট গ্রহণযোগ্য নয়। গ্রহণযোগ্য: ${ACCEPTED.join(', ')}`);
        return false;
      }
      if (f.size > 50 * 1024 * 1024) {
        setFileError('ফাইল সাইজ ৫০ MB এর বেশি হতে পারবে না।');
        return false;
      }

      setFileError('');
      setIsParsing(true);
      // iPhone HEIC/HEIF: convert to JPEG in-browser before preview
      // and upload (backend/AI accept JPG/PNG only).
      let fileToUse = f;
      if (isWordFile(f)) {
        setConverting('word');
        try {
          fileToUse = await wordFileToPdf(f, deviceId);
        } catch (err) {
          setFileError(err instanceof Error ? err.message : 'Word ফাইলটি নেওয়া যায়নি। PDF হিসেবে দিন।');
          setIsParsing(false);
          setConverting(null);
          return false;
        }
        setConverting(null);
      } else if (isHeicFile(f)) {
        setConverting('photo');
        try {
          fileToUse = await ensureBrowserImage(f);
        } catch (err) {
          setFileError(err instanceof Error ? err.message : 'HEIC ছবি রূপান্তর করা যায়নি।');
          setIsParsing(false);
          setConverting(null);
          return false;
        }
        setConverting(null);
      }
      const ext = '.' + fileToUse.name.split('.').pop()?.toLowerCase();
      setFile(fileToUse);
      setPageRange('');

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

      setOrientation('PORTRAIT');
      if (isImgFile) {
        const url = URL.createObjectURL(fileToUse);
        setPreviewUrl(url);
        const probe = new window.Image();
        probe.onload = () => {
          if (probe.naturalWidth > probe.naturalHeight) setOrientation('LANDSCAPE');
        };
        probe.src = url;
      } else if (ext === '.pdf') {
        // Real first-page preview (browser PDF viewer, fit = no crop).
        setPdfPreviewUrl(URL.createObjectURL(fileToUse));
      }

      try {
        const { pages, landscape } = await readPages(fileToUse);
        setFilePages(pages);
        if (landscape) setOrientation('LANDSCAPE');
        return true;
      } catch {
        setFileError('ফাইল পড়তে সমস্যা হয়েছে। অনুগ্রহ করে অন্য ফাইল দিয়ে চেষ্টা করুন।');
        setFile(null);
        setFilePages(0);
        if (previewUrl) setPreviewUrl(null);
        return false;
      } finally {
        setIsParsing(false);
      }
    },
    [previewUrl, pdfPreviewUrl, deviceId]
  );

  /** Adds files after the ones already chosen, one by one. */
  const addExtras = async (list: File[], already: number, alreadyBytes: number) => {
    if (!list.length) return;
    let room = MAX_FILES - already;
    let bytes = alreadyBytes;
    setIsParsing(true);
    try {
      for (const f of list) {
        const ext = '.' + f.name.split('.').pop()?.toLowerCase();
        if (!ACCEPTED.includes(ext) && !isHeicFile(f)) {
          setFileError(`"${f.name}" নেওয়া যায়নি। গ্রহণযোগ্য: ${ACCEPTED.join(', ')}`);
          continue;
        }
        if (room <= 0) {
          setFileError(`এক অর্ডারে সর্বোচ্চ ${MAX_FILES}টি ফাইল দেওয়া যায়।`);
          break;
        }
        let ready = f;
        try {
          if (isWordFile(f)) {
            setConverting('word');
            ready = await wordFileToPdf(f, deviceId);
          } else if (isHeicFile(f)) {
            setConverting('photo');
            ready = await ensureBrowserImage(f);
          }
        } catch (err) {
          setFileError(`"${f.name}": ${err instanceof Error ? err.message : 'নেওয়া যায়নি।'}`);
          continue;
        } finally {
          setConverting(null);
        }
        try {
          if (bytes + ready.size > MAX_BYTES) {
            setFileError('সব ফাইল মিলিয়ে ৫০ MB এর বেশি হতে পারবে না।');
            break;
          }
          const { pages } = await readPages(ready);
          setExtras((current) => [...current, { file: ready, pages }]);
          bytes += ready.size;
          room -= 1;
        } catch {
          setFileError(`"${f.name}" পড়া যায়নি। অন্য ফাইল দিন।`);
        }
      }
    } finally {
      setIsParsing(false);
    }
  };

  /** Files picked or dropped on the main box: the first one leads. */
  const takeFiles = async (list: File[]) => {
    if (!list.length) return;
    const [first, ...rest] = list;
    if (await processFile(first)) {
      await addExtras(rest, 1 + extras.length,
        first.size + extras.reduce((sum, x) => sum + x.file.size, 0));
    }
  };

  const onDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(true);
  };
  const onDragLeave = () => setDragging(false);
  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    void takeFiles(Array.from(e.dataTransfer.files));
  };

  const handleClearFile = (e: React.MouseEvent) => {
    e.stopPropagation();
    setFileError('');
    // The next file takes its place.
    if (extras.length) {
      const [next, ...rest] = extras;
      setExtras(rest);
      void processFile(next.file);
      return;
    }
    setFile(null);
    setFilePages(0);
    setPageRange('');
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
    if (pickedPages === null) {
      setShowMore(true);
      return;
    }
    if (pageCount === 0) {
      setFileError('ফাইল প্রসেসিং সম্পন্ন হওয়া পর্যন্ত অপেক্ষা করুন।');
      return;
    }
    if (phone.trim() && !isBdPhone(phone)) {
      setUploadError('সঠিক মোবাইল নম্বর দিন, অথবা ঘরটি খালি রাখুন।');
      return;
    }
    const userPhone = phone.trim() ? normalizePhone(phone) : '';
    const pages = canPickPages ? normalizePageRange(pageRange) : '';
    if (!attempt.lock()) return; // double-tap guard
    setUploading(true);
    setUploadError('');
    try {
      const clientRequestId = attempt.keyFor(JSON.stringify({
        kioskId: deviceId || store.kioskDeviceId || '',
        fileName: file.name, fileSize: file.size, fileModified: file.lastModified,
        extras: extras.map((x) => [x.file.name, x.file.size, x.file.lastModified]), pages,
        copyCount, isColor: color, isDuplex: duplex, orientation,
        paperSize: selectedPaper.id, fitMode, userPhone,
      }));
      const fd = new FormData();
      fd.append('clientRequestId', clientRequestId);
      fd.append('file', file);
      extras.forEach((x) => fd.append('files', x.file));
      if (pages) fd.append('pages', pages);
      fd.append('kioskId', deviceId || store.kioskDeviceId || '');
      fd.append('copyCount', String(copyCount));
      fd.append('isColor', String(color));
      fd.append('isDuplex', String(duplex));
      fd.append('orientation', orientation);
      fd.append('paperSize', selectedPaper.id);
      fd.append('fitMode', fitMode);
      if (userPhone) fd.append('userPhone', userPhone);

      const res = await apiClient.post('/v1/order/upload', fd, {
        headers: { 'Content-Type': 'multipart/form-data', ...idempotencyHeaders(clientRequestId) },
        // Big files on a slow phone connection need longer than a normal call.
        timeout: 180_000,
      });
      const order = res.data;
      attempt.rotate();
      trackEvent('order_created', { service: 'print' });
      if (userPhone) setCustomerPhone(userPhone);
      savePrintPrefs({
        phone: userPhone, isColor: color, isDuplex, paperSize: selectedPaper.id, fitMode,
      });
      store.setOrderId(order.id);
      store.setFileInfo(order.fileName ?? file.name, pageCount);
      store.setSettings(copyCount, color, selectedPaper.id, fitMode);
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
          <p className="text-sm text-ink-500 mb-8 font-bold leading-relaxed">
            প্রিন্ট শুরু করতে অনুগ্রহ করে কিয়স্কে প্রদর্শিত QR কোডটি স্ক্যান করুন।
          </p>
          <div className="flex items-center justify-center gap-2 text-xs font-semibold text-primary-dark animate-pulse">
            <Loader2 size={16} className="animate-spin" /> হোমে নেওয়া হচ্ছে…
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-3xl mx-auto px-4 sm:px-6 py-4 sm:py-12">
      {/* ── Page Header ── */}
      <div className="text-center mb-3 sm:mb-8">
        <h1 className="page-title">
          ফাইল প্রিন্ট
        </h1>
      </div>

      <div className="space-y-3 sm:space-y-6">
        {/* ── File Dropzone with Small Image / File Preview ── */}
        <div
          onClick={() => inputRef.current?.click()}
          onDragOver={onDragOver}
          onDragLeave={onDragLeave}
          onDrop={onDrop}
          className={`glass-card ${file ? 'p-3 sm:p-6' : 'p-6 sm:p-8'} border-2 border-dashed transition-all cursor-pointer flex flex-col items-center justify-center gap-4 ${
            dragging
              ? 'border-accent scale-[1.01] bg-white'
              : 'border-ink-100 hover:border-primary/50'
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            multiple
            className="hidden"
            accept={`${ACCEPTED.join(',')},${HEIC_ACCEPT}`}
            onChange={(e) => {
              void takeFiles(Array.from(e.target.files ?? []));
              e.target.value = '';
            }}
          />

          {isParsing ? (
            <div className="flex flex-col items-center gap-3 py-4">
              <Loader2 className="animate-spin text-primary-dark" size={44} />
              <p className="font-semibold text-xs text-primary-dark">
                {converting === 'word' ? 'Word ফাইল তৈরি হচ্ছে, একটু অপেক্ষা করুন…' : converting ? 'iPhone ছবি (HEIC) রূপান্তর হচ্ছে…' : 'ফাইল পড়া হচ্ছে...'}
              </p>
            </div>
          ) : file ? (
            /* Uploaded File Card with Small Image Preview */
            <div className="flex items-center gap-4 sm:gap-5 w-full">
              {/* Thumbnail Container */}
              <div className="w-16 h-16 sm:w-24 sm:h-24 rounded-2xl overflow-hidden border-2 border-ink-200 shadow-md relative group shrink-0 bg-white flex items-center justify-center">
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
                    <span className="text-xs font-semibold font-mono mt-0.5">PDF</span>
                  </div>
                )}
                {isImage && (
                  <span className="absolute bottom-1 right-1 bg-text-dark/80 text-white text-xs font-mono font-semibold px-1.5 py-0.5 rounded">
                    {file.name.split('.').pop()?.toUpperCase()}
                  </span>
                )}
              </div>

              {/* File Info */}
              <div className="flex-1 min-w-0">
                <p className="text-base sm:text-lg font-semibold text-text-dark truncate">
                  {file.name}
                </p>
                <p className="text-xs font-bold text-text-dark/75">
                  {(file.size / 1024 / 1024).toFixed(2)} MB • {filePages} পৃষ্ঠা
                </p>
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
              <div className="w-16 h-16 sm:w-20 sm:h-20 bg-white rounded-full flex items-center justify-center mx-auto mb-4 shadow-md text-primary-dark">
                <UploadCloud size={38} />
              </div>
              <p className="text-sm font-bold text-text-dark/75">
                PDF, Word, JPG, PNG, WEBP, iPhone HEIC (সর্বোচ্চ 50MB)
              </p>
              <button type="button" onClick={(e) => { e.stopPropagation(); inputRef.current?.click(); }} className="btn-primary mt-4">
                ফাইল বেছে নিন
              </button>
            </div>
          )}
        </div>

        {file && !isParsing && (
          <div className="glass-card p-3 sm:p-4 space-y-2">
            {extras.map((x, i) => (
              <div key={`${x.file.name}-${i}`} className="flex items-center gap-3">
                <FileText size={22} className="shrink-0 text-primary-dark" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-text-dark">{x.file.name}</p>
                  <p className="text-xs font-bold text-text-dark/75">{x.pages} পৃষ্ঠা</p>
                </div>
                <button
                  type="button"
                  onClick={() => setExtras((current) => current.filter((_, at) => at !== i))}
                  aria-label={`${x.file.name} বাদ দিন`}
                  className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-red-600 hover:bg-red-50"
                >
                  <X size={20} />
                </button>
              </div>
            ))}
            {extras.length + 1 < MAX_FILES && (
              <button
                type="button"
                onClick={() => addMoreRef.current?.click()}
                className="btn-ghost flex min-h-12 w-full items-center justify-center gap-2"
              >
                <Plus size={18} /> আরও ফাইল যোগ করুন
              </button>
            )}
            <input
              ref={addMoreRef}
              type="file"
              multiple
              className="hidden"
              aria-label="আরও ফাইল"
              accept={`${ACCEPTED.join(',')},${HEIC_ACCEPT}`}
              onChange={(e) => {
                setFileError('');
                void addExtras(Array.from(e.target.files ?? []), 1 + extras.length,
                  file.size + extras.reduce((sum, x) => sum + x.file.size, 0));
                e.target.value = '';
              }}
            />
          </div>
        )}

        {fileError && (
          <div role="alert" className="flex items-center gap-2 text-red-700 bg-red-50 p-4 rounded-2xl border border-red-100 text-sm font-bold shadow-sm">
            <AlertCircle size={20} className="shrink-0" />
            <span>{fileError}</span>
          </div>
        )}

        {/* ── The two everyday choices ── */}
        <div className="glass-card p-3 sm:p-6 space-y-3 sm:space-y-4">
          <div className="flex p-1 bg-white rounded-2xl border border-ink-100">
            <button
              type="button"
              onClick={() => setIsColor(false)}
              aria-pressed={!color}
              className={`min-h-12 flex-1 text-sm font-semibold rounded-xl transition-all ${
                !color ? 'bg-primary text-white shadow-lg' : 'text-text-dark/75 hover:bg-ink-50'
              }`}
            >
              সাদা-কালো{bwRate === null ? '' : ` (${formatBdt(bwRate)}/পৃষ্ঠা)`}
            </button>
            <button
              type="button"
              onClick={() => setIsColor(true)}
              aria-pressed={color}
              disabled={!colorAllowed}
              className={`min-h-12 flex-1 text-sm font-semibold rounded-xl transition-all disabled:cursor-not-allowed disabled:opacity-40 ${
                color ? 'bg-accent text-text-dark shadow-lg' : 'text-text-dark/75 hover:bg-ink-50'
              }`}
            >
              রঙিন{colorRate === null ? '' : ` (${formatBdt(colorRate)}/পৃষ্ঠা)`}
            </button>
          </div>
          {!colorAllowed && (
            <p className="text-xs font-bold text-text-dark/75">
              এই দোকানে {selectedPaper.id} কাগজে রঙিন প্রিন্ট হয় না।
            </p>
          )}

          <div className="flex items-center justify-between glass-panel p-2">
            <button
              type="button"
              onClick={() => setCopyCount(Math.max(1, copyCount - 1))}
              aria-label="কপি কমান"
              className="w-12 h-12 flex items-center justify-center bg-white rounded-xl shadow-sm transition-transform"
            >
              <Minus size={20} />
            </button>
            <div className="text-center">
              <p className="text-sm font-semibold text-primary-dark">কপি</p>
              <p className="text-2xl font-semibold text-text-dark">{copyCount}</p>
            </div>
            <button
              type="button"
              onClick={() => setCopyCount(Math.min(50, copyCount + 1))}
              aria-label="কপি বাড়ান"
              className="w-12 h-12 flex items-center justify-center bg-white rounded-xl shadow-sm transition-transform"
            >
              <Plus size={20} />
            </button>
          </div>
        </div>

        {/* ── Everything else, already set sensibly ── */}
        <div className="glass-card p-1 sm:p-2">
          <button
            type="button"
            onClick={() => setShowMore((v) => !v)}
            aria-expanded={showMore}
            aria-controls="more-options"
            className="flex min-h-14 w-full items-center justify-between gap-3 rounded-2xl px-4 text-left"
          >
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-primary-dark">আরও অপশন</span>
              <span className="block text-xs font-bold text-text-dark/75">
                {selectedPaper.id} • {orientation === 'PORTRAIT' ? 'লম্বালম্বি' : 'আড়াআড়ি'}
                {canPickPages ? ` • ${pageRange.trim() ? `${pickedPages ?? '?'}টি পৃষ্ঠা` : 'সব পৃষ্ঠা'}` : ''}
                {pageCount > 1 ? ` • ${duplex ? 'দুই পাশে' : 'এক পাশে'}` : ''}
              </span>
            </span>
            <ChevronDown
              size={22}
              className={`shrink-0 text-primary-dark transition-transform ${showMore ? 'rotate-180' : ''}`}
            />
          </button>
        </div>

        {showMore && (
          <div id="more-options" className="space-y-6">
        {canPickPages && (
          <div className="glass-card p-4 sm:p-6 space-y-2">
            <label htmlFor="page-range" className="text-sm font-semibold text-primary-dark">
              কোন পৃষ্ঠা প্রিন্ট হবে
            </label>
            <input
              id="page-range"
              autoComplete="off"
              placeholder={`সব (1-${filePages})`}
              value={pageRange}
              onChange={(e) => setPageRange(e.target.value)}
              aria-invalid={pickedPages === null}
              aria-describedby="page-range-hint"
              className="input-field w-full"
            />
            <p
              id="page-range-hint"
              className={`text-xs font-bold ${pickedPages === null ? 'text-red-600' : 'text-text-dark/75'}`}
            >
              {pickedPages === null
                ? `1 থেকে ${filePages} এর মধ্যে লিখুন, যেমন 1, ${filePages}`
                : `যেমন 1, ${filePages}। খালি রাখলে সব পৃষ্ঠা।`}
            </p>
          </div>
        )}
        {/* ── Paper Size Selection as Dropdown (Requested) ── */}
        <div className="glass-card p-4 sm:p-6 space-y-3">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-primary-dark">
            <Layout size={18} /> কাগজের সাইজ
          </h3>

          {/* Paper Size Dropdown Field */}
          <div className="relative">
            <label htmlFor="paper-size-select" className="sr-only">
              কাগজের সাইজ নির্বাচন করুন
            </label>
            <select
              id="paper-size-select"
              value={selectedPaper.id}
              onChange={(e) => setPaperSize(e.target.value)}
              className="w-full appearance-none bg-white hover:bg-ink-50 border-2 border-ink-200 focus:border-primary rounded-2xl px-5 py-4 pr-12 text-text-dark font-bold text-sm sm:text-base outline-none transition-all shadow-sm cursor-pointer"
            >
              {paperSizes.map((p) => (
                <option key={p.id} value={p.id} className="text-text-dark bg-white py-2 font-medium">
                  {p.name} — {p.subtitle}
                </option>
              ))}
            </select>
            <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-primary-dark">
              <ChevronDown size={22} />
            </div>
          </div>

          {/* Fit or fill */}
          <div>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setFitMode('fit')}
                aria-pressed={fitMode === 'fit'}
                className={`min-h-12 px-4 rounded-2xl text-sm font-semibold transition-all flex items-center justify-center gap-1.5 border cursor-pointer active:scale-95 ${
                  fitMode === 'fit'
                    ? 'bg-primary text-white border-primary shadow-md'
                    : 'bg-white hover:bg-ink-50 text-text-dark border-ink-200'
                }`}
              >
                <span>পুরো ফাইল দেখাবে</span>
              </button>

              <button
                type="button"
                onClick={() => setFitMode('fill')}
                aria-pressed={fitMode === 'fill'}
                className={`min-h-12 px-4 rounded-2xl text-sm font-semibold transition-all flex items-center justify-center gap-1.5 border cursor-pointer active:scale-95 ${
                  fitMode === 'fill'
                    ? 'bg-primary text-white border-primary shadow-md'
                    : 'bg-white hover:bg-ink-50 text-text-dark border-ink-200'
                }`}
              >
                <span>পুরো কাগজ ভরবে</span>
              </button>
            </div>
          </div>
        </div>

        <div className="glass-card p-6 space-y-4">
          {/* Orientation Toggle */}
          <div className="flex items-center justify-between glass-panel p-4">
            <div className="flex items-center gap-3">
              <RotateCcw size={18} className="text-primary-dark" />
              <span className="text-sm font-bold tracking-tight">
                {orientation === 'PORTRAIT' ? 'লম্বালম্বি কাগজ' : 'আড়াআড়ি কাগজ'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setOrientation(orientation === 'PORTRAIT' ? 'LANDSCAPE' : 'PORTRAIT')}
              aria-label="কাগজের দিক বদলান"
              className="w-12 h-12 flex items-center justify-center bg-white rounded-xl hover:rotate-90 transition-all duration-500 shadow-sm"
            >
              <RotateCcw size={18} />
            </button>
          </div>
          {duplexAllowed && (
            <div className="flex items-center justify-between glass-panel p-4">
              <div className="flex items-center gap-3">
                <Layers size={18} className="text-primary-dark" />
                <span className="text-sm font-bold tracking-tight">
                  {duplex ? 'কাগজের দুই পাশে' : 'কাগজের এক পাশে'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsDuplex(!duplex)}
                role="switch" aria-checked={duplex}
                aria-label="দুই পাশে প্রিন্ট চালু/বন্ধ করুন"
                className={`h-12 w-16 shrink-0 rounded-full transition-colors relative ${
                  duplex ? 'bg-primary' : 'bg-white'
                }`}
              >
                <span
                  className={`absolute top-2.5 h-7 w-7 bg-white rounded-full shadow-md transition-all ${
                    duplex ? 'left-9' : 'left-2'
                  }`}
                />
              </button>
            </div>
          )}
        </div>

        {/* ── Live Sheet Print Preview ── */}
        {file && (
          <div className="glass-card p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-ink-200 pb-3">
              <div className="flex items-center gap-2">
                <Eye size={18} className="text-primary-dark" />
                <h3 className="text-xs font-semibold text-primary-dark">
                  প্রিন্টে যেমন দেখাবে
                </h3>
              </div>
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
                  <span className="text-xs font-semibold text-primary-dark bg-white px-1 rounded">
                    কিনারা থেকে ৫ মিমি ফাঁকা
                  </span>
                </div>

                {previewUrl ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={previewUrl}
                    alt="প্রিন্ট প্রিভিউ"
                    className={`w-full h-full ${fitMode === 'fill' ? 'object-cover' : 'object-contain'} ${color ? '' : 'grayscale'}`}
                  />
                ) : pdfPreviewUrl ? (
                  <iframe
                    key={`${pdfPreviewUrl}-${fitMode}`}
                    src={`${pdfPreviewUrl}#page=1&view=${fitMode === 'fill' ? 'FitH' : 'Fit'}&toolbar=0&navpanes=0&scrollbar=0`}
                    title="PDF প্রথম পৃষ্ঠার প্রিভিউ"
                    className={`pointer-events-none h-full w-full border-0 ${color ? '' : 'grayscale'}`}
                  />
                ) : (
                  <div className="text-center p-4">
                    <FileText size={44} className="mx-auto text-primary-dark text-ink-500 mb-2" />
                    <p className="text-xs font-semibold text-ink-800 truncate max-w-[180px]">{file.name}</p>
                    <p className="text-xs font-bold text-ink-400 mt-1">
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
          </div>
        )}

        {/* ── Bill Summary & Checkout Action Bar ── */}
        <div className="glass-card p-4 sm:p-8">
          <div className="flex items-end justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-ink-500">মোট</p>
              <span className="text-3xl font-semibold leading-none text-primary-dark sm:text-5xl">
                {total === null ? (pricingError ? 'দাম জানা যাচ্ছে না' : 'দাম লোড হচ্ছে…') : formatBdt(total)}
              </span>
            </div>
            <p className="text-right text-xs font-bold text-text-dark/75">
              {selectedPaper.id} • {color ? 'রঙিন' : 'সাদা-কালো'}
              <br />
              {copyCount} কপি • {pageCount} পৃষ্ঠা
            </p>
          </div>

          <PricingNotice loading={pricingLoading} error={pricingError} retry={retryPricing} />

          <label htmlFor="upload-phone" className="sr-only">
            মোবাইল নম্বর (ঐচ্ছিক) — দিলে পরে এই কাজ খুঁজে পাবেন
          </label>
          <input
            id="upload-phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="মোবাইল নম্বর (ঐচ্ছিক)"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="input-field mt-3 w-full"
          />

          <button
            type="button"
            onClick={handleSubmit}
            disabled={!file || uploading || isParsing || pageCount === 0 || pickedPages === null || total === null}
            className="btn-primary mt-3 min-h-14 w-full text-lg"
          >
            {uploading ? (
              <span className="flex items-center justify-center gap-2">
                <Loader2 className="animate-spin" size={24} />
                <span>প্রসেসিং হচ্ছে...</span>
              </span>
            ) : (
              <span className="flex items-center justify-center gap-2">
                <Printer size={24} />
                <span>পেমেন্ট করুন</span>
                <ArrowRight size={24} />
              </span>
            )}
          </button>
          <p className="mt-2 text-center text-xs font-bold text-primary-dark">
            ভুল প্রিন্ট হলে ফ্রি আবার প্রিন্ট। দোকানে নগদেও দেওয়া যাবে।
          </p>

          {!uploading && (!file || pageCount === 0 || total === null) && (
            <p className="mt-3 text-center text-sm font-bold text-text-dark/75" aria-live="polite">
              {!file ? 'আগে উপরে ফাইল বেছে নিন।' : pickedPages === null ? 'আরও অপশনে পৃষ্ঠার নম্বর ঠিক করুন।' : pageCount === 0 ? 'ফাইলের পৃষ্ঠা পড়া যায়নি — অন্য ফাইল দিন, বা দোকানের সহায়তা নিন।' : pricingError ? 'সার্ভারের সঙ্গে যোগাযোগ হচ্ছে না — উপরে আবার চেষ্টা করুন।' : 'দাম লোড হলে পেমেন্ট করা যাবে।'}
            </p>
          )}
          {uploadError && (
            <p className="mt-4 text-center text-xs font-semibold text-red-600 bg-red-50 py-2.5 rounded-xl border border-red-100">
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
