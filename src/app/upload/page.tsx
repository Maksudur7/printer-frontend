'use client';

import { Suspense, useCallback, useState, useRef, useEffect, useMemo } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import {
  UploadCloud, FileText, X, Plus, Minus, Loader2, ArrowRight, Printer,
  Layers, RotateCcw, AlertCircle, QrCode, Palette, Layout, CheckCircle2,
  Maximize2, Eye, ShieldCheck, HelpCircle
} from 'lucide-react';
import { apiClient } from '@/lib/apiClient';
import LoadingSpinner from '@/components/LoadingSpinner';
import { useOrderStore } from '@/store/useOrderStore';

const ACCEPTED = ['.pdf', '.jpg', '.jpeg', '.png'];
const DEFAULT_BW_RATE = 2;
const DEFAULT_COLOR_RATE = 5;

export interface PaperSizeOption {
  id: string;
  name: string;
  subtitle: string;
  widthMm: number;
  heightMm: number;
  isPopular?: boolean;
}

export const ALL_PAPER_SIZES: PaperSizeOption[] = [
  { id: 'A4', name: 'A4', subtitle: 'Standard • 210 × 297 mm', widthMm: 210, heightMm: 297, isPopular: true },
  { id: 'LEGAL', name: 'Legal', subtitle: 'Long / দলিল • 8.5 × 14 in', widthMm: 215.9, heightMm: 355.6, isPopular: true },
  { id: 'LETTER', name: 'Letter', subtitle: 'US Letter • 8.5 × 11 in', widthMm: 215.9, heightMm: 279.4, isPopular: true },
  { id: 'A3', name: 'A3', subtitle: 'Large / পোস্টার • 297 × 420 mm', widthMm: 297, heightMm: 420, isPopular: true },
  { id: 'A5', name: 'A5', subtitle: 'Booklet / রশিদ • 148 × 210 mm', widthMm: 148, heightMm: 210 },
  { id: 'B5', name: 'B5', subtitle: 'Books • 182 × 257 mm', widthMm: 182, heightMm: 257 },
  { id: 'PHOTO_4X6', name: 'Photo 4×6"', subtitle: '10 × 15 cm Album', widthMm: 101.6, heightMm: 152.4 },
  { id: 'PHOTO_5X7', name: 'Photo 5×7"', subtitle: '13 × 18 cm Studio', widthMm: 127.0, heightMm: 177.8 },
  { id: 'PHOTO_8X10', name: 'Photo 8×10"', subtitle: '20 × 25 cm Portrait', widthMm: 203.2, heightMm: 254.0 },
  { id: 'A6', name: 'A6', subtitle: 'Postcard • 105 × 148 mm', widthMm: 105, heightMm: 148 },
  { id: 'TABLOID', name: 'Tabloid', subtitle: '11 × 17 in Ledger', widthMm: 279.4, heightMm: 431.8 },
];

function UploadContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const deviceId = searchParams.get('kiosk') || searchParams.get('deviceId') || '';

  const store = useOrderStore();
  const setKioskId = store.setKioskId;

  useEffect(() => {
    if (deviceId) setKioskId(deviceId);
  }, [deviceId, setKioskId]);

  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [copyCount, setCopyCount] = useState(1);
  const [isColor, setIsColor] = useState(false);
  const [isDuplex, setIsDuplex] = useState(false);
  const [orientation, setOrientation] = useState<'PORTRAIT' | 'LANDSCAPE'>('PORTRAIT');
  const [paperSize, setPaperSize] = useState<string>('A4');
  const [fitMode, setFitMode] = useState<'fit' | 'fill'>('fit');
  const [showAllSizes, setShowAllSizes] = useState(false);

  const [dragging, setDragging] = useState(false);
  const [fileError, setFileError] = useState('');
  const [isParsing, setIsParsing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const [bwRate, setBwRate] = useState(DEFAULT_BW_RATE);
  const [colorRate, setColorRate] = useState(DEFAULT_COLOR_RATE);

  useEffect(() => {
    apiClient.get('/v1/config')
      .then((res) => {
        if (res.data?.bwPrice) setBwRate(res.data.bwPrice);
        if (res.data?.colorPrice) setColorRate(res.data.colorPrice);
      })
      .catch(() => {});
  }, []);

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

  const total = pageCount * copyCount * (isColor ? colorRate : bwRate);

  const processFile = useCallback(async (f: File) => {
    const ext = '.' + f.name.split('.').pop()?.toLowerCase();
    if (!ACCEPTED.includes(ext)) { setFileError(`Invalid file type. Accepted: ${ACCEPTED.join(', ')}`); return; }
    if (f.size > 50 * 1024 * 1024) { setFileError('File too large. Maximum size is 50 MB.'); return; }
    
    setFileError(''); 
    setFile(f); 
    setIsParsing(true);

    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    }

    // Generate local preview URL if image
    if (['.jpg', '.jpeg', '.png'].includes(ext)) {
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
      setFileError('Failed to parse file. Please try a different document.');
      setFile(null);
      if (previewUrl) setPreviewUrl(null);
    } finally {
      setIsParsing(false);
    }
  }, [previewUrl]);

  const onDragOver = (e: React.DragEvent) => { e.preventDefault(); setDragging(true); };
  const onDragLeave = () => setDragging(false);
  const onDrop = (e: React.DragEvent) => {
    e.preventDefault(); setDragging(false);
    const f = e.dataTransfer.files[0];
    if (f) processFile(f);
  };

  const handleClearFile = (e: React.MouseEvent) => {
    e.stopPropagation();
    setFile(null);
    setPageCount(0);
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    }
  };

  const handleSubmit = async () => {
    if (!file) { setFileError('Please select a file to upload.'); return; }
    if (pageCount === 0) { setFileError('Wait for page count detection.'); return; }
    setUploading(true); setUploadError('');
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('kioskId', store.kioskId ?? '');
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
      store.setTotalAmount(total);
      router.push(`/checkout?orderId=${order.id}`);
    } catch (err: unknown) {
      setUploadError(err instanceof Error ? err.message : 'Upload failed. Please try again.');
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
          <h2 className="text-3xl font-black uppercase mb-3">Scan Required</h2>
          <p className="text-sm opacity-70 mb-8 font-bold leading-relaxed">
            Please scan the QR code on the kiosk first to start your session.
          </p>
          <div className="flex items-center justify-center gap-2 text-xs font-black text-[var(--color-primary)] animate-pulse">
            <Loader2 size={16} className="animate-spin" /> Redirecting...
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-3xl mx-auto px-6 py-12">
      <div className="text-center mb-10">
        <h1 className="text-4xl font-black uppercase tracking-tighter mb-2">Configure <span className="text-[var(--color-accent)]">Print</span></h1>
        <p className="text-sm font-bold opacity-60">Complete your details to start the printing process.</p>
      </div>

      <div className="space-y-6">
        {/* File Dropzone */}
        <div
          onClick={() => inputRef.current?.click()}
          onDragOver={onDragOver} onDragLeave={onDragLeave} onDrop={onDrop}
          className={`glass-card p-10 border-2 border-dashed transition-all cursor-pointer flex flex-col items-center justify-center gap-4 ${
            dragging ? 'border-[var(--color-accent)] scale-[1.02] bg-white/60' : 'border-white/40 hover:border-white/80'
          }`}
        >
          <input ref={inputRef} type="file" className="hidden" accept={ACCEPTED.join(',')} onChange={(e) => { const f = e.target.files?.[0]; if (f) processFile(f); }} />
          {isParsing ? (
            <div className="flex flex-col items-center gap-4">
              <Loader2 className="animate-spin text-[var(--color-primary)]" size={48} />
              <p className="font-black uppercase tracking-widest text-xs text-[var(--color-primary)]">Reading pages...</p>
            </div>
          ) : file ? (
            <div className="flex items-center gap-6 w-full">
              <div className="w-20 h-20 bg-[var(--color-primary)]/10 rounded-3xl flex items-center justify-center shrink-0 shadow-inner">
                <FileText className="text-[var(--color-primary)]" size={40} />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xl font-black text-[var(--color-text-dark)] truncate mb-1">{file.name}</p>
                <p className="text-xs font-bold text-[var(--color-text-dark)]/50 uppercase tracking-widest">
                  {(file.size / 1024 / 1024).toFixed(2)} MB • {pageCount} {pageCount === 1 ? 'Page' : 'Pages'}
                </p>
              </div>
              <button onClick={handleClearFile} aria-label="Remove uploaded file" className="w-12 h-12 flex items-center justify-center bg-red-100 rounded-2xl text-red-600 hover:bg-red-200 transition-colors">
                <X size={24} />
              </button>
            </div>
          ) : (
            <div className="text-center">
              <div className="w-20 h-20 bg-white/60 rounded-full flex items-center justify-center mx-auto mb-6 shadow-xl">
                <UploadCloud className="text-[var(--color-primary)]" size={40} />
              </div>
              <p className="text-xl font-black text-[var(--color-text-dark)] mb-1">Click or Drag to Upload</p>
              <p className="text-xs font-bold text-[var(--color-text-dark)]/40 uppercase tracking-widest">PDF, JPG, PNG (Max 50MB)</p>
            </div>
          )}
        </div>

        {fileError && <div className="flex items-center gap-2 text-red-600 bg-red-50 p-4 rounded-2xl border border-red-100 text-sm font-bold"><AlertCircle size={20} />{fileError}</div>}

        {/* ── Paper Size Selection (Universal Support) ── */}
        <div className="glass-card p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-white/40 pb-4">
            <div className="flex items-center gap-3">
              <Layout size={20} className="text-[var(--color-primary)]" />
              <div>
                <h3 className="text-sm font-black uppercase tracking-widest">Paper Size</h3>
                <p className="text-[11px] font-bold text-[var(--color-text-dark)]/50">Select your document or photo sheet format</p>
              </div>
            </div>
            <button
              onClick={() => setShowAllSizes(!showAllSizes)}
              className="text-xs font-black text-[var(--color-primary)] underline hover:opacity-80"
            >
              {showAllSizes ? 'Show Popular Only' : 'All Sizes (11+)'}
            </button>
          </div>

          {/* Popular Paper Size Buttons */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {ALL_PAPER_SIZES.filter((p) => showAllSizes || p.isPopular).map((p) => {
              const active = paperSize === p.id;
              return (
                <button
                  key={p.id}
                  onClick={() => setPaperSize(p.id)}
                  className={`p-3 rounded-2xl text-left border transition-all flex flex-col justify-between ${
                    active
                      ? 'bg-[var(--color-primary)] text-white border-transparent shadow-lg scale-[1.02]'
                      : 'bg-white/40 border-white/60 hover:bg-white/70 text-[var(--color-text-dark)]'
                  }`}
                >
                  <div className="flex items-center justify-between w-full mb-1">
                    <span className="text-sm font-black tracking-tight">{p.name}</span>
                    {active && <CheckCircle2 size={16} className="text-white" />}
                  </div>
                  <span className={`text-[10px] font-bold leading-tight ${active ? 'text-white/80' : 'opacity-50'}`}>
                    {p.subtitle}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Fit Mode / Pixel-Perfect Scaling Options */}
          <div className="mt-4 pt-4 border-t border-white/40">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-black uppercase tracking-widest text-[var(--color-text-dark)]/70 flex items-center gap-2">
                <ShieldCheck size={16} className="text-emerald-600" />
                Pixel-Perfect Fit Mode
              </span>
              <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
                Safe Margin Guaranteed
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                onClick={() => setFitMode('fit')}
                className={`p-3.5 rounded-2xl border text-left transition-all ${
                  fitMode === 'fit'
                    ? 'bg-emerald-500/10 border-emerald-500 text-emerald-950 shadow-sm'
                    : 'bg-white/30 border-white/60 text-[var(--color-text-dark)]/70 hover:bg-white/50'
                }`}
              >
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-xs font-black uppercase">Fit to Page (No Crop)</span>
                  {fitMode === 'fit' && <span className="text-[10px] bg-emerald-600 text-white px-2 py-0.5 rounded-full font-bold">Recommended</span>}
                </div>
                <p className="text-[11px] font-medium opacity-70">
                  Scales the whole document inside printable bounds. Zero content cut off.
                </p>
              </button>

              <button
                onClick={() => setFitMode('fill')}
                className={`p-3.5 rounded-2xl border text-left transition-all ${
                  fitMode === 'fill'
                    ? 'bg-amber-500/10 border-amber-500 text-amber-950 shadow-sm'
                    : 'bg-white/30 border-white/60 text-[var(--color-text-dark)]/70 hover:bg-white/50'
                }`}
              >
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-xs font-black uppercase">Fill Page (Edge to Edge)</span>
                  {fitMode === 'fill' && <span className="text-[10px] bg-amber-600 text-white px-2 py-0.5 rounded-full font-bold">Crop Alert</span>}
                </div>
                <p className="text-[11px] font-medium opacity-70">
                  Expands to fill entire sheet. Edges may be cropped if aspect ratios differ.
                </p>
              </button>
            </div>
          </div>
        </div>

        {/* ── Live Interactive Sheet Preview ── */}
        {file && (
          <div className="glass-card p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-white/40 pb-3">
              <div className="flex items-center gap-2">
                <Eye size={18} className="text-[var(--color-primary)]" />
                <h3 className="text-xs font-black uppercase tracking-widest">Live Sheet Print Preview</h3>
              </div>
              <span className="text-[11px] font-black text-[var(--color-primary)] bg-[var(--color-primary)]/10 px-3 py-1 rounded-xl">
                {selectedPaper.name} • {orientation}
              </span>
            </div>

            <div className="bg-slate-900/5 rounded-3xl p-6 flex flex-col items-center justify-center min-h-[260px] border border-white/60 overflow-hidden relative">
              {/* Virtual Sheet Container */}
              <div
                style={{
                  aspectRatio: `${sheetAspectRatio}`,
                  maxHeight: '280px',
                  maxWidth: '100%',
                }}
                className="bg-white rounded-lg shadow-2xl border border-slate-300 relative flex items-center justify-center p-3 overflow-hidden transition-all duration-300"
              >
                {/* 5mm Safe Margin Indicator */}
                <div className="absolute inset-2 border border-dashed border-cyan-400/60 rounded pointer-events-none z-10 flex items-start justify-end p-1">
                  <span className="text-[8px] font-black text-cyan-600 bg-cyan-50/80 px-1 rounded uppercase tracking-wider">
                    5mm Safe Zone
                  </span>
                </div>

                {/* Uploaded File Visual Render */}
                {previewUrl ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={previewUrl}
                    alt="Preview"
                    className={`w-full h-full ${fitMode === 'fill' ? 'object-cover' : 'object-contain'}`}
                  />
                ) : (
                  <div className="text-center p-4">
                    <FileText size={48} className="mx-auto text-[var(--color-primary)] opacity-40 mb-2" />
                    <p className="text-xs font-black text-slate-700 truncate max-w-[180px]">{file.name}</p>
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-1">
                      PDF Document ({pageCount} {pageCount === 1 ? 'Page' : 'Pages'})
                    </p>
                    <p className="text-[9px] font-bold text-emerald-600 mt-2 bg-emerald-50 px-2 py-0.5 rounded-full inline-block">
                      ✓ Auto-Fit to {selectedPaper.name}
                    </p>
                  </div>
                )}
              </div>

              <p className="text-[11px] font-bold text-slate-500 mt-4 text-center">
                {fitMode === 'fit'
                  ? '🔒 Zero Crop: Your entire image will fit neatly inside the paper margins.'
                  : '⚠️ Cover Mode: Outer edges may be trimmed to fill the entire paper.'}
              </p>
            </div>
          </div>
        )}

        {/* Options Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="glass-card p-6 space-y-6">
            <div className="flex items-center gap-3 border-b border-white/40 pb-4">
              <Palette size={20} className="text-[var(--color-primary)]" />
              <h3 className="text-sm font-black uppercase tracking-widest">Appearance</h3>
            </div>
            <div className="flex p-1 bg-white/40 rounded-2xl border border-white/60">
              <button onClick={() => setIsColor(false)} className={`flex-1 py-3 text-xs font-black rounded-xl transition-all ${!isColor ? 'bg-[var(--color-primary)] text-white shadow-lg' : 'text-[var(--color-text-dark)]/60 hover:bg-white/40'}`}>B&W (৳{bwRate})</button>
              <button onClick={() => setIsColor(true)} className={`flex-1 py-3 text-xs font-black rounded-xl transition-all ${isColor ? 'bg-[var(--color-accent)] text-white shadow-lg' : 'text-[var(--color-text-dark)]/60 hover:bg-white/40'}`}>COLOR (৳{colorRate})</button>
            </div>
            <div className="flex items-center justify-between glass-panel p-4">
              <div className="flex items-center gap-3">
                <RotateCcw size={18} className="text-[var(--color-primary)]" />
                <span className="text-sm font-bold uppercase tracking-tight">{orientation}</span>
              </div>
              <button onClick={() => setOrientation(orientation === 'PORTRAIT' ? 'LANDSCAPE' : 'PORTRAIT')} aria-label="Toggle document orientation" className="w-10 h-10 flex items-center justify-center bg-white/80 rounded-xl hover:rotate-90 transition-all duration-500 shadow-sm"><RotateCcw size={18} /></button>
            </div>
          </div>

          <div className="glass-card p-6 space-y-6">
            <div className="flex items-center gap-3 border-b border-white/40 pb-4">
              <Layers size={20} className="text-[var(--color-primary)]" />
              <h3 className="text-sm font-black uppercase tracking-widest">Layout</h3>
            </div>
            <div className="flex items-center justify-between glass-panel p-2">
              <button onClick={() => setCopyCount(Math.max(1, copyCount - 1))} aria-label="Decrease copies" className="w-12 h-12 flex items-center justify-center bg-white/80 rounded-xl shadow-sm hover:scale-105 transition-transform"><Minus size={20} /></button>
              <div className="text-center">
                <p className="text-xs font-black text-[var(--color-primary)]/40 uppercase">Copies</p>
                <p className="text-2xl font-black">{copyCount}</p>
              </div>
              <button onClick={() => setCopyCount(Math.min(50, copyCount + 1))} aria-label="Increase copies" className="w-12 h-12 flex items-center justify-center bg-white/80 rounded-xl shadow-sm hover:scale-105 transition-transform"><Plus size={20} /></button>
            </div>
            <div className="flex items-center justify-between glass-panel p-4">
              <div className="flex items-center gap-3">
                <Layers size={18} className="text-[var(--color-primary)]" />
                <span className="text-sm font-bold uppercase tracking-tight">{isDuplex ? 'Double Sided' : 'Single Sided'}</span>
              </div>
              <button
                onClick={() => setIsDuplex(!isDuplex)}
                aria-label="Toggle duplex double sided print"
                className={`w-12 h-6 rounded-full transition-colors relative ${isDuplex ? 'bg-[var(--color-primary)]' : 'bg-white/60'}`}
              >
                <span className={`absolute top-1 w-4 h-4 bg-white rounded-full shadow-md transition-all ${isDuplex ? 'left-7' : 'left-1'}`} />
              </button>
            </div>
          </div>
        </div>

        {/* Action Bar */}
        <div className="glass-card p-8 bg-gradient-to-r from-white/60 to-white/20">
          <div className="flex flex-col md:flex-row items-center justify-between gap-8">
            <div className="text-center md:text-left">
              <p className="text-[10px] font-black uppercase tracking-[0.3em] opacity-40 mb-1">Estimated Total</p>
              <div className="flex items-baseline gap-2">
                <span className="text-5xl font-black text-[var(--color-primary)] tracking-tighter">৳{total}</span>
                <span className="text-sm font-black opacity-30 uppercase tracking-widest">BDT</span>
              </div>
              <p className="text-[11px] font-bold text-[var(--color-text-dark)]/50 mt-1">
                Paper: {selectedPaper.name} • {orientation} • {copyCount} {copyCount === 1 ? 'Copy' : 'Copies'}
              </p>
            </div>
            <button
              onClick={handleSubmit}
              disabled={!file || uploading || pageCount === 0}
              className="btn-primary !py-6 !px-12 text-xl w-full md:w-auto shadow-2xl shadow-orange-500/30"
            >
              {uploading ? <Loader2 className="animate-spin" size={24} /> : <><Printer size={24} /> Pay &amp; Print <ArrowRight size={24} /></>}
            </button>
          </div>
          {uploadError && <p className="mt-6 text-center text-xs font-black text-red-600 bg-red-50 py-3 rounded-xl">{uploadError}</p>}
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
