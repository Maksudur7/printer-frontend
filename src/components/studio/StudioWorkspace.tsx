'use client';

import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  Upload, Sparkles, Printer, Download, RefreshCw, Sliders, AlertTriangle, ZoomIn, ZoomOut, Eye, Layers,
  RotateCcw, Image as Eraser, X
} from 'lucide-react';
import TouchUpModal from './TouchUpModal';
import {
  PHOTO_PRESETS,
  PAPER_PRESETS,
  computeSheetLayout,
  convertTo300DpiPx,
  UnitType,
  LayoutPlan
} from '@/lib/layoutEngine';
import { env } from '@/lib/env';
import { ensureBrowserImage, isHeicFile, isPhotoFile, HEIC_ACCEPT } from '@/lib/heic';
import { useSiteConfig } from '@/lib/siteConfig';
import { aiErrorMessage } from '@/lib/aiError';
import { suitTypeOf, useSuits } from '@/lib/suits';

interface StudioWorkspaceProps {
  initialKioskId?: string;
  onJobSuccess?: (jobData: { token: string; jobId: string; totalAmount: number }) => void;
}

const BG_SWATCHES = [
  { label: 'আকাশি নীল', hex: '#0099FF', border: 'border-sky-400' },
  { label: 'হালকা নীল', hex: '#87CEEB', border: 'border-blue-300' },
  { label: 'সাদা', hex: '#FFFFFF', border: 'border-ink-200' },
  { label: 'হালকা ধূসর', hex: '#E5E7EB', border: 'border-ink-200' },
  { label: 'গাঢ় নীল', hex: '#1D4ED8', border: 'border-blue-700' },
  { label: 'লাল', hex: '#B91C1C', border: 'border-red-700' },
];

export default function StudioWorkspace({ initialKioskId = '' }: StudioWorkspaceProps) {
  // Input Photo State
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [rawPreviewUrl, setRawPreviewUrl] = useState<string | null>(null);
  const [, setProcessedBlob] = useState<Blob | null>(null);
  const [processedUrl, setProcessedUrl] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [processingStatus, setProcessingStatus] = useState<string>(''); // shown in status area below
  const [studioError, setStudioError] = useState<string>('');
  const [converting, setConverting] = useState<boolean>(false);
  const [needsReview, setNeedsReview] = useState<boolean>(false);
  const [reviewReasons, setReviewReasons] = useState<string[]>([]);
  const [removedAreaPct, setRemovedAreaPct] = useState<number>(0);
  const [removedMaxBlobPx, setRemovedMaxBlobPx] = useState<number>(0);
  const [debugOverlayUrl, setDebugOverlayUrl] = useState<string | null>(null);
  const [foregroundRgbaUrl, setForegroundRgbaUrl] = useState<string | null>(null);
  const [backdropUrl, setBackdropUrl] = useState<string | null>(null);
  const [originalCropUrl, setOriginalCropUrl] = useState<string | null>(null);
  const [isTouchUpOpen, setIsTouchUpOpen] = useState<boolean>(false);
  const [showDebugModal, setShowDebugModal] = useState<boolean>(false);

  // Sizing & Category Presets
  const [selectedPresetId, setSelectedPresetId] = useState<string>('BD_PASSPORT');
  const [isCustomPhotoSize, setIsCustomPhotoSize] = useState<boolean>(false);
  const [customUnit, setCustomUnit] = useState<UnitType>('mm');
  const [customWidth, setCustomWidth] = useState<number>(35);
  const [customHeight, setCustomHeight] = useState<number>(45);

  // Background & Retouching
  const [bgColor, setBgColor] = useState<string>('#FFFFFF');
  const [backdropStyle, setBackdropStyle] = useState<'studio_flash' | 'flat'>('flat');
  const [suitType, setSuitType] = useState<string>('none');
  // Suit service OFF by default (placeholder assets) — operator UI
  // follows the same admin switch as the customer page.
  const { isEnabled } = useSiteConfig();
  const suitEnabled = isEnabled('suit');
  const uploadedSuits = useSuits(suitEnabled);
  const [autoRetouch, setAutoRetouch] = useState<boolean>(true);
  const [brightness, setBrightness] = useState<number>(2);
  const [contrast, setContrast] = useState<number>(0);
  const [warmth, setWarmth] = useState<number>(0);
  const [sharpness, setSharpness] = useState<number>(0);

  // Paper & Imposition Controls
  const [paperId, setPaperId] = useState<string>('4R');
  // Custom paper UI was never wired (setters unused): fixed preset paper.
  const isCustomPaper = false;
  const customPaperWidth = 4;
  const customPaperHeight = 6;
  const customPaperUnit: UnitType = 'in';

  const [requestedCopies, setRequestedCopies] = useState<number>(1);
  const [cuttingGap, setCuttingGap] = useState<number>(20);
  const [drawBorder, setDrawBorder] = useState<boolean>(true);

  // Hardware Print Agent & Vision Service Connection
  const [agentConnected, setAgentConnected] = useState<boolean>(false);
  const [visionOnline, setVisionOnline] = useState<boolean>(false);
  const [isPrinting, setIsPrinting] = useState<boolean>(false);
  const [bridgeToken, setBridgeToken] = useState<string>(
    () => (typeof window !== 'undefined' ? sessionStorage.getItem('sp_bridge_token') || '' : ''),
  );
  const [printNotice, setPrintNotice] = useState<string>('');
  const [zoomScale, setZoomScale] = useState<number>(1);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const socketRef = useRef<WebSocket | null>(null);

  // Ping AI Vision Service (direct hosted/local AI URL or backend proxy)
  useEffect(() => {
    let isMounted = true;
    const healthUrl = `${env.API_URL}/v1/photo-studio/ai-health`;

    const checkVision = async () => {
      try {
        const res = await fetch(healthUrl, {
          signal: AbortSignal.timeout(2500),
        });
        if (res.ok) {
          if (isMounted) setVisionOnline(true);
          return;
        }
        if (isMounted) setVisionOnline(false);
      } catch {
        if (isMounted) setVisionOnline(false);
      }
    };

    checkVision();
    const interval = setInterval(() => { if (!document.hidden) checkVision(); }, 30000);
    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, []);

  // Connect to Local Silent Direct Print Agent on ws://localhost:9100
  useEffect(() => {
    let ws: WebSocket | null = null;
    let retry: ReturnType<typeof setTimeout> | null = null;
    let closed = false;
    const connectAgent = () => {
      if (closed) return;
      try {
        ws = new WebSocket('ws://localhost:9100');
        ws.onopen = () => setAgentConnected(true);
        ws.onclose = () => {
          setAgentConnected(false);
          // Retry connection after 5 seconds (not after unmount)
          if (!closed) retry = setTimeout(connectAgent, 5000);
        };
        ws.onerror = () => setAgentConnected(false);
        socketRef.current = ws;
      } catch {
        setAgentConnected(false);
      }
    };

    connectAgent();

    return () => {
      closed = true;
      if (retry) clearTimeout(retry);
      if (ws) ws.close();
    };
  }, []);

  // Calculate Active Photo Dimensions @ 300 DPI
  const { photoWidthPx, photoHeightPx } = useMemo(() => {
    if (!isCustomPhotoSize) {
      const preset = PHOTO_PRESETS[selectedPresetId] || PHOTO_PRESETS.BD_PASSPORT;
      return { photoWidthPx: preset.widthPx, photoHeightPx: preset.heightPx };
    }
    return {
      photoWidthPx: convertTo300DpiPx(customWidth, customUnit),
      photoHeightPx: convertTo300DpiPx(customHeight, customUnit),
    };
  }, [isCustomPhotoSize, selectedPresetId, customWidth, customHeight, customUnit]);

  // Calculate Active Paper Dimensions @ 300 DPI
  const { paperWidthPx, paperHeightPx } = useMemo(() => {
    if (!isCustomPaper) {
      const p = PAPER_PRESETS[paperId] || PAPER_PRESETS['4R'];
      return { paperWidthPx: p.widthPx, paperHeightPx: p.heightPx };
    }
    return {
      paperWidthPx: convertTo300DpiPx(customPaperWidth, customPaperUnit),
      paperHeightPx: convertTo300DpiPx(customPaperHeight, customPaperUnit),
    };
  }, [isCustomPaper, paperId, customPaperWidth, customPaperHeight, customPaperUnit]);

  // Symmetrical Imposition Grid Calculation
  const layoutPlan: LayoutPlan = useMemo(() => {
    return computeSheetLayout({
      paperWidthPx,
      paperHeightPx,
      photoWidthPx,
      photoHeightPx,
      gapPx: cuttingGap,
      outerMarginPx: 25,
      requestedCopies: Math.max(1, requestedCopies),
      autoRotatePaper: true,
    });
  }, [paperWidthPx, paperHeightPx, photoWidthPx, photoHeightPx, cuttingGap, requestedCopies]);

  // Which generation options the current AI result was made with.
  const optionsKey = [photoWidthPx, photoHeightPx, bgColor, backdropStyle, suitType].join('|');
  const [resultKey, setResultKey] = useState<string>('');
  const resultIsStale = Boolean(processedUrl) && resultKey !== optionsKey;

  // Handle Drag & Drop File Upload
  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      processSelectedFile(e.dataTransfer.files[0]);
    }
  };

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      processSelectedFile(e.target.files[0]);
    }
  };

  const processSelectedFile = async (file: File) => {
    // A result still in flight belongs to the previous photo.
    if (isProcessing) return;
    if (!isPhotoFile(file) || file.size > 12 * 1024 * 1024) {
      setStudioError('ছবির ফাইল দিন (JPG/PNG/HEIC), সর্বোচ্চ ১২ MB।');
      return;
    }
    // iPhone HEIC/HEIF: convert to JPEG in-browser before preview/AI.
    let fileToUse = file;
    if (isHeicFile(file)) {
      setConverting(true);
      setStudioError('');
      try {
        fileToUse = await ensureBrowserImage(file);
      } catch (err) {
        setStudioError(err instanceof Error ? err.message : 'HEIC ছবি রূপান্তর করা যায়নি।');
        return;
      } finally {
        setConverting(false);
      }
    }
    setStudioError('');
    setSelectedFile(fileToUse);
    const url = URL.createObjectURL(fileToUse);
    setRawPreviewUrl(url);
    setProcessedBlob(null);
    setProcessedUrl(null);
    setNeedsReview(false);
    setReviewReasons([]);
    setRemovedAreaPct(0);
    setRemovedMaxBlobPx(0);
    setDebugOverlayUrl(null);
    setForegroundRgbaUrl(null);
    setBackdropUrl(null);
    setOriginalCropUrl(null);
  };

  // Reset Retouch Sliders to Natural Subtle Default
  const resetToAutoRetouch = () => {
    setBrightness(2);
    setContrast(0);
    setWarmth(0);
    setSharpness(0);
    setAutoRetouch(true);
  };

  // Run AI Background Removal, Hair Matting & Biometric Cropping
  const handleRunAiPipeline = async () => {
    if (!selectedFile) return;

    if (!visionOnline) {
      setStudioError('ছবি তৈরির সার্ভিস এখন পাওয়া যাচ্ছে না। একটু পরে আবার চেষ্টা করুন।');
      return;
    }
    setStudioError('');

    setIsProcessing(true);
    setProcessingStatus('ব্যাকগ্রাউন্ড সরানো হচ্ছে…');

    try {
      const buildFormData = () => {
        const fd = new FormData();
        fd.append('file', selectedFile);
        fd.append('bg_color_hex', bgColor);
        fd.append('backdrop_style', backdropStyle);
        fd.append('suit_type', suitEnabled ? suitType : 'none');
        fd.append('target_width_px', photoWidthPx.toString());
        fd.append('target_height_px', photoHeightPx.toString());
        fd.append('auto_retouch', autoRetouch.toString());
        fd.append('brightness', brightness.toString());
        fd.append('contrast', contrast.toString());
        fd.append('warmth', warmth.toString());
        fd.append('sharpness', sharpness.toString());
        fd.append('response_format', 'json');
        return fd;
      };

      const targetUrl = `${env.API_URL}/v1/photo-studio/ai-process`;

      const res = await fetch(targetUrl, {
        method: 'POST',
        body: buildFormData(),
      });

      if (!res.ok) {
        setStudioError(aiErrorMessage(res.status));
        return;
      }

      setResultKey(optionsKey);
      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const data = await res.json();
        const imgRes = await fetch(data.image_base64);
        const blob = await imgRes.blob();
        setProcessedBlob(blob);
        setProcessedUrl(URL.createObjectURL(blob));
        setForegroundRgbaUrl(data.foreground_rgba_base64 || null);
        setBackdropUrl(data.backdrop_base64 || null);
        setOriginalCropUrl(data.original_crop_base64 || null);
        setDebugOverlayUrl(data.debug_overlay_base64 || null);
        const flagged = Boolean(data.needs_review);
        setNeedsReview(flagged);
        setReviewReasons(Array.isArray(data.review_reasons) ? data.review_reasons : []);
        setRemovedAreaPct(Number(data.removed_area_pct || 0));
        setRemovedMaxBlobPx(Number(data.removed_max_component_px || 0));
        const lowRes = Array.isArray(data.warnings) && data.warnings.includes('low_resolution');
        setProcessingStatus(
          lowRes
            ? 'মুখটি ছবিতে ছোট — ছাপা ঝাপসা হতে পারে। কাছ থেকে তোলা ছবি নিন।'
            : flagged
            ? `Edge review recommended (${Number(data.removed_area_pct || 0).toFixed(1)}% clutter stripped)`
            : `Biometric Portrait Generated (${data.model_used || 'AI'}) @ 300 DPI`,
        );
      } else {
        const blob = await res.blob();
        const hdrFlag = res.headers.get('x-needs-review') === 'true';
        const hdrReasons = (res.headers.get('x-review-reasons') || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        setProcessedBlob(blob);
        setProcessedUrl(URL.createObjectURL(blob));
        setNeedsReview(hdrFlag);
        setReviewReasons(hdrReasons);
        setRemovedAreaPct(Number(res.headers.get('x-removed-area-pct') || 0));
        setRemovedMaxBlobPx(Number(res.headers.get('x-removed-max-blob-px') || 0));
        setForegroundRgbaUrl(null);
        setBackdropUrl(null);
        setOriginalCropUrl(null);
        setDebugOverlayUrl(null);
        setProcessingStatus('ছবি তৈরি হয়েছে।');
      }
    } catch {
      setStudioError(aiErrorMessage());
    } finally {
      setIsProcessing(false);
    }
  };

  // Render the exact 300-DPI sheet the preview shows. Previously the
  // download looked for a #sheet-canvas element that never existed
  // (silent no-op) and direct print sent no image at all.
  const buildSheetCanvas = async (): Promise<HTMLCanvasElement | null> => {
    const src = processedUrl || rawPreviewUrl;
    if (!src) return null;
    const img = new Image();
    img.src = src;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = layoutPlan.paperWidthPx;
    canvas.height = layoutPlan.paperHeightPx;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    for (const slot of layoutPlan.slots) {
      // Centre-crop to the slot's shape: faces must never be stretched.
      const scale = Math.max(slot.width / img.naturalWidth, slot.height / img.naturalHeight);
      const sw = slot.width / scale;
      const sh = slot.height / scale;
      ctx.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) / 2, sw, sh,
        slot.x, slot.y, slot.width, slot.height);
      if (drawBorder) {
        ctx.strokeStyle = '#333333';
        ctx.lineWidth = 1;
        ctx.strokeRect(slot.x, slot.y, slot.width, slot.height);
      }
    }
    return canvas;
  };

  // সরাসরি প্রিন্ট করুন: local bridge requires {token, base64Data,
  // paperSize in its allowlist} and replies JOB_COMPLETED/JOB_ERROR.
  // The old payload had none of those and claimed success immediately.
  const handleDirectSilentPrint = async () => {
    if (!agentConnected || !socketRef.current) {
      setPrintNotice('প্রিন্টার প্রস্তুত নয়। দোকানের সহায়তা নিন।');
      return;
    }
    if (!bridgeToken.trim()) {
      setPrintNotice('প্রিন্ট ব্রিজ টোকেন দিন (এজেন্ট config-এর bridge_token)।');
      return;
    }
    const paperSize = ({ '4R': '4x6', A4: 'A4', A5: 'A5' } as Record<string, string>)[paperId];
    if (!paperSize) {
      setPrintNotice('এই কাগজ সরাসরি প্রিন্টে সমর্থিত নয়। 4R/A4/A5 বেছে নিন।');
      return;
    }
    setIsPrinting(true);
    setPrintNotice('');
    try {
      const canvas = await buildSheetCanvas();
      if (!canvas) throw new Error('no sheet');
      const base64Data = canvas.toDataURL('image/jpeg', 0.95).split(',')[1];
      const jobId = `STUDIO-${Date.now()}`;
      const ws = socketRef.current;
      const result = await new Promise<string>((resolve) => {
        const timer = setTimeout(() => resolve('timeout'), 60000);
        const onMessage = (ev: MessageEvent) => {
          try {
            const msg = JSON.parse(String(ev.data));
            if (msg.jobId !== jobId) return;
            clearTimeout(timer);
            ws.removeEventListener('message', onMessage);
            resolve(msg.type === 'JOB_COMPLETED' ? 'ok' : `error:${msg.error || 'unknown'}`);
          } catch { /* ignore non-JSON */ }
        };
        ws.addEventListener('message', onMessage);
        ws.send(JSON.stringify({
          action: 'PRINT_SILENT',
          token: bridgeToken.trim(),
          jobId,
          paperSize,
          copies: 1,
          base64Data,
        }));
      });
      setPrintNotice(
        result === 'ok'
          ? 'প্রিন্ট হয়ে গেছে।'
          : result === 'timeout'
            ? 'প্রিন্টের খবর পাওয়া যায়নি — প্রিন্টার দেখে নিন, আবার পাঠাবেন না।'
            : `প্রিন্ট হয়নি: ${result.slice(6)}`,
      );
    } catch {
      setPrintNotice('প্রিন্ট করতে সমস্যা হয়েছে। দোকানের সহায়তা নিন।');
    } finally {
      setIsPrinting(false);
    }
  };

  const handleDownloadSheet = async () => {
    const canvas = await buildSheetCanvas();
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = `PhotoStudio_300DPI_${paperId}_${Date.now()}.jpg`;
    link.href = canvas.toDataURL('image/jpeg', 0.98);
    link.click();
  };

  const activePhotoSource = processedUrl || rawPreviewUrl;

  return (
    <div className="flex w-full flex-col bg-white font-sans text-text-dark lg:h-screen lg:flex-row lg:overflow-hidden">
      {/* ── LEFT PANEL: STUDIO CONTROLS ────────────────────────────── */}
      <div className="flex w-full flex-col space-y-6 border-b border-ink-100 bg-white p-4 sm:p-5 lg:h-full lg:w-[500px] lg:shrink-0 lg:overflow-y-auto lg:border-b-0 lg:border-r">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-ink-100 pb-4">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-text-dark flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-primary-dark" />
              ছবি তৈরির প্রো স্টুডিও
            </h1>
            <p className="text-xs opacity-80 mt-0.5">
              অপারেটরের জন্য • 300 DPI ছাপার মাপে তৈরি
            </p>
          </div>
          <span className="text-xs font-mono px-2 py-1 rounded bg-white border border-ink-200 text-primary-dark">
            {initialKioskId}
          </span>
        </div>

        {/* 1. Drag & Drop Raw Photo Uploader */}
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className="border-2 border-dashed border-ink-200 hover:border-primary rounded-xl p-5 text-center cursor-pointer transition bg-white group relative overflow-hidden"
        >
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileInput}
            accept={`image/*,${HEIC_ACCEPT}`}
            className="hidden"
          />
          {rawPreviewUrl ? (
            <div className="flex items-center gap-4 text-left">
              <img
                src={rawPreviewUrl}
                alt="দেওয়া ছবি"
                className="w-16 h-20 object-cover rounded-lg border border-ink-200 shadow-md"
              />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold truncate text-text-dark">
                  {selectedFile?.name || 'দেওয়া ছবি'}
                </p>
                <p className="text-xs opacity-80 mt-0.5">
                  {(selectedFile?.size ? (selectedFile.size / 1024).toFixed(0) : '0')} KB • তৈরি করার জন্য প্রস্তুত
                </p>
                <span className="inline-block mt-1 text-xs text-primary-dark hover:underline">
                  ছবি বদলাতে চাপুন
                </span>
              </div>
            </div>
          ) : (
            <div className="py-3">
              <Upload className="w-9 h-9 text-primary-dark mx-auto mb-2 group-hover:scale-110 transition" />
              <p className="text-sm font-semibold text-text-dark">
                ছবি এখানে ছাড়ুন, বা চাপ দিয়ে বেছে নিন
              </p>
              <p className="text-xs text-ink-500 mt-1">
                JPG, PNG, WEBP — ক্যামেরা বা মোবাইলের ছবি চলবে
              </p>
            </div>
          )}
        </div>

        {converting && (
          <p role="status" className="rounded-xl bg-white p-3 text-sm font-bold">
            iPhone ছবি (HEIC) রূপান্তর হচ্ছে…
          </p>
        )}
        {studioError && (
          <p role="alert" className="rounded-xl bg-red-100 p-3 text-sm font-bold text-red-800">
            {studioError}
          </p>
        )}

        {/* 2. Photo Size Category Presets & Custom Size Engine */}
        <div className="space-y-3 bg-white p-4 rounded-xl border border-ink-100">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold text-text-dark flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-primary-dark" aria-hidden />
              ছবির ধরন ও মাপ
            </p>
            <button
              onClick={() => setIsCustomPhotoSize(!isCustomPhotoSize)}
              className="text-xs font-medium text-primary-dark hover:text-primary-dark underline underline-offset-2"
            >
              {isCustomPhotoSize ? 'সরকারি মাপ ব্যবহার করুন' : 'নিজের মাপ দিন'}
            </button>
          </div>

          {!isCustomPhotoSize ? (
            <div className="space-y-1.5">
              <label htmlFor="studio-preset" className="sr-only">ছবির ধরন ও মাপ</label>
              <select
                id="studio-preset"
                value={selectedPresetId}
                onChange={(e) => {
                  setSelectedPresetId(e.target.value);
                  const p = PHOTO_PRESETS[e.target.value];
                  if (p?.defaultBgColor) setBgColor(p.defaultBgColor);
                }}
                className="w-full bg-white border border-ink-200 rounded-lg p-2.5 text-sm text-text-dark focus:outline-none focus:ring-2 focus:ring-primary font-medium"
              >
                {Object.values(PHOTO_PRESETS).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.description})
                  </option>
                ))}
              </select>
              <p className="text-xs opacity-80 px-1">
                প্রিন্টের মাপ (300 DPI): {photoWidthPx} × {photoHeightPx} px
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label htmlFor="studio-custom-width" className="text-xs opacity-80">চওড়া</label>
                  <input
                    id="studio-custom-width"
                    type="number"
                    step="0.1"
                    min="1"
                    value={customWidth}
                    onChange={(e) => setCustomWidth(parseFloat(e.target.value) || 0)}
                    className="w-full bg-white border border-ink-200 rounded-lg p-2 text-sm text-center font-medium mt-1"
                  />
                </div>
                <div>
                  <label htmlFor="studio-custom-height" className="text-xs opacity-80">লম্বা</label>
                  <input
                    id="studio-custom-height"
                    type="number"
                    step="0.1"
                    min="1"
                    value={customHeight}
                    onChange={(e) => setCustomHeight(parseFloat(e.target.value) || 0)}
                    className="w-full bg-white border border-ink-200 rounded-lg p-2 text-sm text-center font-medium mt-1"
                  />
                </div>
                <div>
                  <label htmlFor="studio-custom-unit" className="text-xs opacity-80">একক</label>
                  <select
                    id="studio-custom-unit"
                    value={customUnit}
                    onChange={(e) => setCustomUnit(e.target.value as UnitType)}
                    className="w-full bg-white border border-ink-200 rounded-lg p-2 text-sm text-center font-medium mt-1"
                  >
                    <option value="mm">mm</option>
                    <option value="in">ইঞ্চি</option>
                    <option value="px">পিক্সেল</option>
                  </select>
                </div>
              </div>
              <p className="text-xs text-primary-dark px-1">
                প্রিন্টের মাপ (300 DPI): {photoWidthPx} × {photoHeightPx} px
              </p>
            </div>
          )}
        </div>

        {/* 3. Solid Studio Background Color */}
        <div className="space-y-2.5 bg-white p-4 rounded-xl border border-ink-100">
          <p className="text-xs font-bold text-text-dark">
            ব্যাকগ্রাউন্ডের রঙ ও আলো
          </p>
          <div className="flex items-center gap-2.5">
            {BG_SWATCHES.map((swatch) => (
              <button
                key={swatch.hex}
                onClick={() => setBgColor(swatch.hex)}
                style={{ backgroundColor: swatch.hex }}
                className={`w-8 h-8 rounded-full border-2 transition-transform ${bgColor.toUpperCase() === swatch.hex.toUpperCase()
                    ? 'border-primary scale-125 shadow-lg'
                    : 'border-ink-200 '
                  }`}
                title={swatch.label}
              />
            ))}
            <div className="relative flex items-center gap-1.5 ml-2 border-l border-ink-200 pl-3">
              <input
                type="color"
                aria-label="নিজের পছন্দের ব্যাকগ্রাউন্ড রঙ"
                value={bgColor}
                onChange={(e) => setBgColor(e.target.value)}
                className="w-8 h-8 rounded-full bg-transparent cursor-pointer border border-ink-200"
              />
              <span className="text-xs font-mono text-text-dark">{bgColor}</span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-ink-100">
            <button
              onClick={() => setBackdropStyle('studio_flash')}
              className={`py-1.5 px-2 rounded-lg text-xs font-semibold border transition ${backdropStyle === 'studio_flash'
                  ? 'bg-primary/30 border-primary text-primary-dark'
                  : 'bg-white border-ink-200 opacity-80 hover:text-text-dark'
                }`}
            >
              স্টুডিও আলো
            </button>
            <button
              onClick={() => setBackdropStyle('flat')}
              className={`py-1.5 px-2 rounded-lg text-xs font-semibold border transition ${backdropStyle === 'flat'
                  ? 'bg-primary/30 border-primary text-primary-dark'
                  : 'bg-white border-ink-200 opacity-80 hover:text-text-dark'
                }`}
            >
              এক রঙ
            </button>
          </div>
        </div>

        {/* 3.1 পোশাক বদলান (admin suit switch on হলেই দেখা যাবে) */}
        {suitEnabled && (
        <div className="space-y-2.5 bg-white p-4 rounded-xl border border-ink-100">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold text-text-dark flex items-center gap-1.5">
              <span aria-hidden>👔</span> পোশাক বদলান
            </p>
            <span className="text-xs text-primary-dark font-mono">স্বয়ংক্রিয়ভাবে বসবে</span>
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs">
            {[
              ...uploadedSuits.map((u) => ({ id: suitTypeOf(u.id), label: u.name, icon: '👔' })),
              { id: 'none', label: 'আসল পোশাকই থাকুক', icon: '👕' },
            ].map((s) => (
              <button
                key={s.id}
                onClick={() => setSuitType(s.id)}
                className={`py-2 px-2.5 rounded-lg border font-medium flex items-center gap-1.5 transition text-left ${suitType === s.id
                    ? 'bg-primary/30 border-primary text-primary-dark shadow'
                    : 'bg-white border-ink-200 opacity-80 hover:text-text-dark hover:border-white/70'
                  }`}
              >
                <span>{s.icon}</span>
                <span className="truncate">{s.label}</span>
              </button>
            ))}
          </div>
        </div>
        )}

        {/* 4. Auto-Retouch & Print Optimization Sliders */}
        <div className="space-y-3 bg-white p-4 rounded-xl border border-ink-100">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold text-text-dark flex items-center gap-1.5">
              <Sliders className="w-3.5 h-3.5 text-primary-dark" aria-hidden />
              রঙ ও উজ্জ্বলতা ঠিক করুন
            </p>
            <button
              onClick={resetToAutoRetouch}
              className="text-xs opacity-80 hover:text-primary-dark flex items-center gap-1"
            >
              <RotateCcw className="w-3 h-3" />
              আগের মতো করুন
            </button>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <label htmlFor="studio-brightness" className="opacity-80">উজ্জ্বলতা</label>
              <span className="font-mono text-primary-dark">+{brightness}%</span>
            </div>
            <input
              id="studio-brightness"
              type="range"
              min={-20}
              max={30}
              value={brightness}
              onChange={(e) => setBrightness(parseInt(e.target.value))}
              className="w-full accent-primary"
            />

            <div className="flex items-center justify-between pt-1">
              <label htmlFor="studio-contrast" className="opacity-80">কনট্রাস্ট</label>
              <span className="font-mono text-primary-dark">+{contrast}%</span>
            </div>
            <input
              id="studio-contrast"
              type="range"
              min={-20}
              max={30}
              value={contrast}
              onChange={(e) => setContrast(parseInt(e.target.value))}
              className="w-full accent-primary"
            />
          </div>
        </div>

        {/* 5. Paper Presets, Copy Count & Auto-Fill */}
        <div className="space-y-3 bg-white p-4 rounded-xl border border-ink-100">
          <p className="text-xs font-bold text-text-dark flex items-center gap-1.5">
            <Printer className="w-3.5 h-3.5 text-primary-dark" aria-hidden />
            কাগজ ও কপি
          </p>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="studio-paper" className="text-xs opacity-80">কাগজের মাপ</label>
              <select
                id="studio-paper"
                value={paperId}
                onChange={(e) => setPaperId(e.target.value)}
                className="w-full bg-white border border-ink-200 rounded-lg p-2 text-xs mt-1 font-medium"
              >
                {Object.values(PAPER_PRESETS).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="studio-copies" className="text-xs opacity-80">কপি</label>
              <div className="flex items-center gap-1 mt-1">
                <input
                  id="studio-copies"
                  type="number"
                  min={1}
                  max={layoutPlan.maxCapacity}
                  value={requestedCopies}
                  onChange={(e) => setRequestedCopies(Math.max(1, parseInt(e.target.value) || 1))}
                  className="w-full bg-white border border-ink-200 rounded-lg p-2 text-xs text-center font-bold"
                />
                <button
                  onClick={() => setRequestedCopies(layoutPlan.maxCapacity)}
                  className="btn-secondary min-h-12 whitespace-nowrap px-3 text-sm"
                  title="সর্বোচ্চ বসান"
                >
                  সর্বোচ্চ বসান ({layoutPlan.maxCapacity})
                </button>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between text-xs pt-2 border-t border-ink-100">
            <label htmlFor="studio-border" className="flex items-center gap-2 cursor-pointer">
              <input
                id="studio-border"
                type="checkbox"
                checked={drawBorder}
                onChange={(e) => setDrawBorder(e.target.checked)}
                className="rounded bg-white border-ink-200 text-primary-dark focus:ring-0"
              />
              <span className="text-text-dark">কাটার দাগ</span>
            </label>
            <div className="flex items-center gap-1.5">
              <label htmlFor="studio-gap" className="opacity-80 text-xs">ফাঁক:</label>
              <input
                id="studio-gap"
                type="range"
                min={1}
                max={40}
                value={cuttingGap}
                onChange={(e) => setCuttingGap(parseInt(e.target.value))}
                className="w-16 accent-primary"
              />
              <span className="font-mono text-xs">{cuttingGap}px</span>
            </div>
          </div>
        </div>

        {/* Action Button: Run AI Vision Pipeline */}
        <button
          onClick={handleRunAiPipeline}
          disabled={!selectedFile || isProcessing}
          className="btn-primary min-h-14 w-full"
        >
          {isProcessing ? (
            <RefreshCw className="w-5 h-5 animate-spin" />
          ) : (
            <Sparkles className="w-5 h-5" />
          )}
          {isProcessing ? 'ব্যাকগ্রাউন্ড সরানো হচ্ছে…' : 'ছবি তৈরি করুন'}
        </button>

        {resultIsStale && (
          <p role="status" className="rounded-xl bg-amber-100 p-3 text-sm font-bold text-amber-900">
            সেটিং বদলেছে — নতুন সেটিং লাগাতে আবার «ছবি তৈরি করুন» চাপুন।
          </p>
        )}

        {/* Edge Review Warning Banner + Instant Brush Touch-Up */}
        {needsReview && (
          <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/40 space-y-2.5 text-xs">
            <div className="flex items-start gap-2 text-amber-900">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
              <div>
                <p className="font-bold text-amber-900">ছবির কিনারা যাচাই করুন</p>
                <p className="text-sm text-amber-900 mt-0.5">
                  ব্যাকগ্রাউন্ডের {removedAreaPct.toFixed(1)}% সরানো হয়েছে।
                  ছাপার আগে চুল ও কাঁধের কিনারা দেখে নিন।
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {foregroundRgbaUrl && (
                <button
                  onClick={() => setIsTouchUpOpen(true)}
                  className="btn-accent min-h-12 flex-1 text-sm"
                >
                  <Eraser className="w-3.5 h-3.5" />
                  ধার ঠিক করুন
                </button>
              )}
              {debugOverlayUrl && (
                <button
                  onClick={() => setShowDebugModal(true)}
                  className="py-2 px-3 rounded-lg bg-white hover:bg-ink-50 border border-ink-200 text-text-dark font-medium flex items-center gap-1 transition"
                >
                  <Eye className="w-3.5 h-3.5" />
                  কাটা অংশ দেখুন
                </button>
              )}
            </div>
          </div>
        )}

        {/* Hardware & Microservice Status Indicators */}
        <div className="space-y-2 p-3 rounded-xl bg-white border border-ink-100 text-xs">
          {/* AI Vision Status */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span
                className={`w-2.5 h-2.5 rounded-full ${visionOnline ? 'bg-primary animate-pulse' : 'bg-amber-500'
                  }`}
              />
              <span className="text-text-dark">
                {visionOnline ? 'ছবি তৈরির সার্ভিস প্রস্তুত' : 'একটু অপেক্ষা করুন'}
              </span>
            </div>
            {!visionOnline && (
              <span className="text-xs text-amber-400 font-mono">
                start_vision_service.bat
              </span>
            )}
          </div>

          {/* Direct Print Spooler Status */}
          <div className="flex items-center justify-between border-t border-ink-200 pt-2">
            <div className="flex items-center gap-2">
              <span
                className={`w-2.5 h-2.5 rounded-full ${agentConnected ? 'bg-primary animate-pulse' : 'bg-red-500'
                  }`}
              />
              <span className="text-text-dark">
                {agentConnected ? 'প্রিন্টার প্রস্তুত' : 'প্রিন্টার প্রস্তুত নয়'}
              </span>
            </div>
            {!agentConnected && (
              <span className="text-xs text-ink-500 font-mono">
                node agent.js
              </span>
            )}
          </div>
        </div>
      </div>

      {/* ── RIGHT PANEL: LIVE 300 DPI INTERACTIVE SHEET PREVIEW ────── */}
      <div className="flex min-w-0 flex-1 flex-col bg-white lg:h-full">
        {/* Top Control Bar */}
        <div className="flex min-h-16 flex-wrap items-center justify-between gap-3 border-b border-ink-100 bg-white px-4 py-2 sm:px-6">
          <div className="flex items-center gap-3 text-xs font-mono">
            <span className="px-3 py-1.5 rounded-lg bg-primary/10 text-primary-dark border border-primary/20 font-semibold">
              {layoutPlan.statusBadge}
            </span>
          </div>

          <div className="flex items-center gap-3">
            {foregroundRgbaUrl && (
              <button
                onClick={() => setIsTouchUpOpen(true)}
                className={`px-3 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 border transition ${
                  needsReview
                    ? 'bg-amber-500 hover:bg-amber-400 text-text-dark border-amber-400 font-bold animate-pulse'
                    : 'bg-white hover:bg-ink-50 text-text-dark border-ink-200'
                }`}
              >
                <Eraser className="w-3.5 h-3.5" />
                {needsReview ? 'কিনারা ঠিক করুন' : 'ব্রাশ দিয়ে ঠিক করুন'}
              </button>
            )}
            {/* Zoom Controls */}
            <div className="flex items-center gap-1 bg-white border border-ink-200 rounded-lg p-1 text-xs">
              <button
                onClick={() => setZoomScale((s) => Math.max(0.6, s - 0.1))}
                className="flex h-12 w-12 items-center justify-center rounded-lg text-text-dark hover:bg-white"
                title="ছোট করে দেখুন" aria-label="ছোট করে দেখুন"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="px-2 font-mono">{Math.round(zoomScale * 100)}%</span>
              <button
                onClick={() => setZoomScale((s) => Math.min(1.8, s + 0.1))}
                className="flex h-12 w-12 items-center justify-center rounded-lg text-text-dark hover:bg-white"
                title="বড় করে দেখুন" aria-label="বড় করে দেখুন"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>

            <button
              onClick={handleDownloadSheet}
              className="px-3.5 py-2 bg-white hover:bg-ink-50 border border-ink-200 rounded-lg text-xs font-medium flex items-center gap-1.5 transition"
            >
              <Download className="w-3.5 h-3.5" />
              ছবি ডাউনলোড করুন
            </button>

            <input
              type="password"
              value={bridgeToken}
              onChange={(e) => {
                setBridgeToken(e.target.value);
                try { sessionStorage.setItem('sp_bridge_token', e.target.value); } catch { /* ignore */ }
              }}
              placeholder="ব্রিজ টোকেন"
              aria-label="প্রিন্ট ব্রিজ টোকেন"
              className="min-h-12 w-32 rounded-lg border border-ink-200 bg-white px-2 text-xs"
            />
            <button
              onClick={handleDirectSilentPrint}
              disabled={isPrinting || !activePhotoSource}
              className="btn-primary min-h-12 px-4 text-sm"
            >
              <Printer className="w-4 h-4" />
              সরাসরি প্রিন্ট করুন
            </button>
          </div>
        </div>

        {printNotice && (
          <p role="status" className="border-b border-ink-100 bg-white px-4 py-2 text-sm font-bold">
            {printNotice}
          </p>
        )}
        {processingStatus && (
          <p role="status" className="border-b border-ink-100 bg-white px-4 py-2 text-xs font-bold">
            {processingStatus}
          </p>
        )}

        {/* Center Stage: Exact 300 DPI Sheet Rendering */}
        <div className="flex min-h-[60vh] flex-1 items-center justify-center overflow-auto bg-ink-950/80 p-4 sm:p-10">
          <div
            style={{
              width: `${(layoutPlan.paperWidthPx / 300) * 85 * zoomScale}px`,
              height: `${(layoutPlan.paperHeightPx / 300) * 85 * zoomScale}px`,
              aspectRatio: `${layoutPlan.paperWidthPx} / ${layoutPlan.paperHeightPx}`,
            }}
            className="relative bg-white shadow-lg rounded-sm border-2 border-ink-200 overflow-hidden transition-transform duration-200"
          >
            {/* Draw Placed Photo Slots */}
            {layoutPlan.slots.map((slot) => {
              const leftPercent = (slot.x / layoutPlan.paperWidthPx) * 100;
              const topPercent = (slot.y / layoutPlan.paperHeightPx) * 100;
              const widthPercent = (slot.width / layoutPlan.paperWidthPx) * 100;
              const heightPercent = (slot.height / layoutPlan.paperHeightPx) * 100;

              return (
                <div
                  key={slot.index}
                  style={{
                    left: `${leftPercent}%`,
                    top: `${topPercent}%`,
                    width: `${widthPercent}%`,
                    height: `${heightPercent}%`,
                  }}
                  className={`absolute overflow-hidden ${drawBorder ? 'border border-[#333333]' : ''
                    }`}
                >
                  {activePhotoSource ? (
                    <img
                      src={activePhotoSource}
                      alt="সাজানো ছবি"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full bg-white flex flex-col items-center justify-center opacity-80 text-xs">
                      <span>ঘর {slot.index + 1}</span>
                      <span className="text-xs text-text-dark">
                        {slot.width}x{slot.height}
                      </span>
                    </div>
                  )}

                  {/* Clean Hairline Cutting Border for Paper Trimmer */}
                  {drawBorder && (
                    <div className="absolute inset-0 border border-ink-200 pointer-events-none" />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {foregroundRgbaUrl && backdropUrl && (
        <TouchUpModal
          isOpen={isTouchUpOpen}
          onClose={() => setIsTouchUpOpen(false)}
          foregroundRgbaUrl={foregroundRgbaUrl}
          backdropUrl={backdropUrl}
          originalCropUrl={originalCropUrl}
          debugOverlayUrl={debugOverlayUrl}
          needsReview={needsReview}
          removedAreaPct={removedAreaPct}
          removedMaxBlobPx={removedMaxBlobPx}
          reviewReasons={reviewReasons}
          width={photoWidthPx}
          height={photoHeightPx}
          onApply={(updatedBlob, updatedUrl, updatedFgUrl) => {
            setProcessedBlob(updatedBlob);
            setProcessedUrl(updatedUrl);
            setForegroundRgbaUrl(updatedFgUrl);
            setNeedsReview(false);
            setProcessingStatus('Manual Touch-Up Applied @ 300 DPI');
          }}
        />
      )}

      {showDebugModal && debugOverlayUrl && (
        <div className="fixed inset-0 z-50 bg-white flex items-center justify-center p-4">
          <div className="bg-white border border-ink-200 rounded-2xl max-w-xl w-full p-4 space-y-3 shadow-lg">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-amber-900 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4" />
                কিনারা যাচাইয়ের ছবি
              </h3>
              <button
                onClick={() => setShowDebugModal(false)}
                className="p-1.5 rounded-lg opacity-80 hover:text-text-dark hover:bg-ink-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={debugOverlayUrl}
              alt="কিনারা যাচাই"
              className="w-full rounded-xl border border-ink-200"
            />
            <p className="text-xs opacity-80">
              সবুজ দাগের ভেতরের অংশ (মাথা, চুল, কাঁধ) থাকবে। লাল অংশ বাদ দেওয়া হয়েছে।
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
