'use client';

import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  Upload, Sparkles, Printer, Download, RefreshCw, Scissors,
  Sliders, Check, AlertCircle, AlertTriangle, ZoomIn, ZoomOut, Eye, Layers,
  RotateCcw, ShieldCheck, FileText, Image as ImageIcon, CheckCircle2, Plus, Minus, Eraser, X
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import TouchUpModal from './TouchUpModal';
import {
  PHOTO_PRESETS,
  PAPER_PRESETS,
  computeSheetLayout,
  convertTo300DpiPx,
  convertFromPx,
  UnitType,
  LayoutPlan,
  PhotoCategoryPreset,
  PaperSizePreset
} from '@/lib/layoutEngine';
import { env } from '@/lib/env';

interface StudioWorkspaceProps {
  initialKioskId?: string;
  onJobSuccess?: (jobData: { token: string; jobId: string; totalAmount: number }) => void;
}

const BG_SWATCHES = [
  { label: 'Studio Sky Blue', hex: '#0099FF', border: 'border-sky-400' },
  { label: 'Light Blue', hex: '#87CEEB', border: 'border-blue-300' },
  { label: 'Pure White', hex: '#FFFFFF', border: 'border-white/70' },
  { label: 'Light Grey', hex: '#E5E7EB', border: 'border-white/70' },
  { label: 'Royal Blue', hex: '#1D4ED8', border: 'border-blue-700' },
  { label: 'Crimson Red', hex: '#B91C1C', border: 'border-red-700' },
];

export default function StudioWorkspace({ initialKioskId = '', onJobSuccess }: StudioWorkspaceProps) {
  // Input Photo State
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [rawPreviewUrl, setRawPreviewUrl] = useState<string | null>(null);
  const [processedBlob, setProcessedBlob] = useState<Blob | null>(null);
  const [processedUrl, setProcessedUrl] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [processingStatus, setProcessingStatus] = useState<string>('');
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
  const [bgColor, setBgColor] = useState<string>('#38BDF8');
  const [backdropStyle, setBackdropStyle] = useState<'studio_flash' | 'flat'>('flat');
  const [suitType, setSuitType] = useState<string>('suit_navy');
  const [autoRetouch, setAutoRetouch] = useState<boolean>(true);
  const [brightness, setBrightness] = useState<number>(2);
  const [contrast, setContrast] = useState<number>(0);
  const [warmth, setWarmth] = useState<number>(0);
  const [sharpness, setSharpness] = useState<number>(0);

  // Paper & Imposition Controls
  const [paperId, setPaperId] = useState<string>('4R');
  const [isCustomPaper, setIsCustomPaper] = useState<boolean>(false);
  const [customPaperWidth, setCustomPaperWidth] = useState<number>(4);
  const [customPaperHeight, setCustomPaperHeight] = useState<number>(6);
  const [customPaperUnit, setCustomPaperUnit] = useState<UnitType>('in');

  const [requestedCopies, setRequestedCopies] = useState<number>(1);
  const [cuttingGap, setCuttingGap] = useState<number>(20);
  const [drawBorder, setDrawBorder] = useState<boolean>(true);

  // Customer Contact & Kiosk Order
  const [customerPhone, setCustomerPhone] = useState<string>('');
  const [customerName, setCustomerName] = useState<string>('');

  // Hardware Print Agent & Vision Service Connection
  const [agentConnected, setAgentConnected] = useState<boolean>(false);
  const [visionOnline, setVisionOnline] = useState<boolean>(false);
  const [isPrinting, setIsPrinting] = useState<boolean>(false);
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
    const interval = setInterval(checkVision, 4000);
    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, []);

  // Connect to Local Silent Direct Print Agent on ws://localhost:9100
  useEffect(() => {
    let ws: WebSocket;
    const connectAgent = () => {
      try {
        ws = new WebSocket('ws://localhost:9100');
        ws.onopen = () => setAgentConnected(true);
        ws.onclose = () => {
          setAgentConnected(false);
          // Retry connection after 5 seconds
          setTimeout(connectAgent, 5000);
        };
        ws.onerror = () => setAgentConnected(false);
        socketRef.current = ws;
      } catch {
        setAgentConnected(false);
      }
    };

    connectAgent();

    return () => {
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
  const { paperWidthPx, paperHeightPx, activePaperName } = useMemo(() => {
    if (!isCustomPaper) {
      const p = PAPER_PRESETS[paperId] || PAPER_PRESETS['4R'];
      return { paperWidthPx: p.widthPx, paperHeightPx: p.heightPx, activePaperName: p.name };
    }
    return {
      paperWidthPx: convertTo300DpiPx(customPaperWidth, customPaperUnit),
      paperHeightPx: convertTo300DpiPx(customPaperHeight, customPaperUnit),
      activePaperName: `Custom (${customPaperWidth}x${customPaperHeight} ${customPaperUnit})`,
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

  const processSelectedFile = (file: File) => {
    setSelectedFile(file);
    const url = URL.createObjectURL(file);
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
      alert('ছবি তৈরির সার্ভিস এখন পাওয়া যাচ্ছে না। একটু পরে আবার চেষ্টা করুন।');
      return;
    }

    setIsProcessing(true);
    setProcessingStatus('ব্যাকগ্রাউন্ড সরানো হচ্ছে…');

    try {
      const buildFormData = () => {
        const fd = new FormData();
        fd.append('file', selectedFile);
        fd.append('bg_color_hex', bgColor);
        fd.append('backdrop_style', backdropStyle);
        fd.append('suit_type', suitType);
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
        const errText = await res.text().catch(() => res.statusText);
        throw new Error(`Vision microservice error: ${errText || res.statusText}`);
      }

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
        setProcessingStatus(
          flagged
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
      alert('ছবি তৈরি করতে সমস্যা হয়েছে। আবার চেষ্টা করুন।');
    } finally {
      setIsProcessing(false);
    }
  };

  // Direct Silent Print Execution
  const handleDirectSilentPrint = async () => {
    if (!agentConnected || !socketRef.current) {
      alert('প্রিন্টার প্রস্তুত নয়। দোকানের সহায়তা নিন।');
      return;
    }

    setIsPrinting(true);
    try {
      // 1. Build composite payload or create high-res sheet
      const payload = {
        action: 'PRINT_SILENT',
        jobId: `STUDIO-${Date.now()}`,
        paperSize: paperId === 'A4' ? 'A4' : '4x6',
        mediaType: 'Photo Paper Glossy',
        quality: 'High',
        copies: 1,
      };

      socketRef.current.send(JSON.stringify(payload));
      alert('প্রিন্ট পাঠানো হয়েছে।');
    } catch {
      alert('প্রিন্ট করতে সমস্যা হয়েছে। দোকানের সহায়তা নিন।');
    } finally {
      setIsPrinting(false);
    }
  };

  // Download 300 DPI Canvas as JPEG
  const handleDownloadSheet = () => {
    const canvas = document.getElementById('sheet-canvas') as HTMLCanvasElement;
    if (!canvas) return;

    const link = document.createElement('a');
    link.download = `PhotoStudio_300DPI_${paperId}_${Date.now()}.jpg`;
    link.href = canvas.toDataURL('image/jpeg', 0.98);
    link.click();
  };

  const activePhotoSource = processedUrl || rawPreviewUrl;

  return (
    <div className="flex h-screen w-full bg-white/40 text-[var(--color-text-dark)] overflow-hidden font-sans select-none">
      {/* ── LEFT PANEL: STUDIO CONTROLS ────────────────────────────── */}
      <div className="w-[500px] border-r border-white/60 bg-white/70 flex flex-col h-full overflow-y-auto p-5 space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/60 pb-4">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-[var(--color-text-dark)] flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-[var(--color-primary)]" />
              Automated Photo Studio
            </h1>
            <p className="text-xs opacity-80 mt-0.5">
              Photoshop Automation • 300 DPI Biometric Kiosk
            </p>
          </div>
          <span className="text-[11px] font-mono px-2 py-1 rounded bg-white/80 border border-white/70 text-[var(--color-primary)]">
            {initialKioskId}
          </span>
        </div>

        {/* 1. Drag & Drop Raw Photo Uploader */}
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className="border-2 border-dashed border-white/70 hover:border-[var(--color-primary)] rounded-xl p-5 text-center cursor-pointer transition bg-white/40/60 group relative overflow-hidden"
        >
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileInput}
            accept="image/*"
            className="hidden"
          />
          {rawPreviewUrl ? (
            <div className="flex items-center gap-4 text-left">
              <img
                src={rawPreviewUrl}
                alt="Source"
                className="w-16 h-20 object-cover rounded-lg border border-white/70 shadow-md"
              />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold truncate text-[var(--color-text-dark)]">
                  {selectedFile?.name || 'Uploaded Portrait'}
                </p>
                <p className="text-xs opacity-80 mt-0.5">
                  {(selectedFile?.size ? (selectedFile.size / 1024).toFixed(0) : '0')} KB • Ready for AI
                </p>
                <span className="inline-block mt-1 text-[11px] text-[var(--color-primary)] hover:underline">
                  Click to replace photo
                </span>
              </div>
            </div>
          ) : (
            <div className="py-3">
              <Upload className="w-9 h-9 text-[var(--color-primary)] mx-auto mb-2 group-hover:scale-110 transition" />
              <p className="text-sm font-semibold text-[var(--color-text-dark)]">
                Drop raw portrait photo here or Browse
              </p>
              <p className="text-xs opacity-70 mt-1">
                Supports JPG, PNG, WEBP from DSLR, Webcam, or Mobile Phone
              </p>
            </div>
          )}
        </div>

        {/* 2. Photo Size Category Presets & Custom Size Engine */}
        <div className="space-y-3 bg-white/40/40 p-4 rounded-xl border border-white/60/80">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-dark)] flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-[var(--color-primary)]" />
              Photo Category & Dimensions
            </label>
            <button
              onClick={() => setIsCustomPhotoSize(!isCustomPhotoSize)}
              className="text-xs font-medium text-[var(--color-primary)] hover:text-[var(--color-primary)] underline underline-offset-2"
            >
              {isCustomPhotoSize ? 'Use Official Standards' : 'Custom Size Mode'}
            </button>
          </div>

          {!isCustomPhotoSize ? (
            <div className="space-y-1.5">
              <select
                value={selectedPresetId}
                onChange={(e) => {
                  setSelectedPresetId(e.target.value);
                  const p = PHOTO_PRESETS[e.target.value];
                  if (p?.defaultBgColor) setBgColor(p.defaultBgColor);
                }}
                className="w-full bg-white/80 border border-white/70 rounded-lg p-2.5 text-sm text-[var(--color-text-dark)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] font-medium"
              >
                {Object.values(PHOTO_PRESETS).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.description})
                  </option>
                ))}
              </select>
              <p className="text-[11px] opacity-80 px-1">
                300 DPI Locked: {photoWidthPx} × {photoHeightPx} px
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <span className="text-[10px] opacity-80 uppercase">Width</span>
                  <input
                    type="number"
                    step="0.1"
                    min="1"
                    value={customWidth}
                    onChange={(e) => setCustomWidth(parseFloat(e.target.value) || 0)}
                    className="w-full bg-white/80 border border-white/70 rounded-lg p-2 text-sm text-center font-medium mt-1"
                  />
                </div>
                <div>
                  <span className="text-[10px] opacity-80 uppercase">Height</span>
                  <input
                    type="number"
                    step="0.1"
                    min="1"
                    value={customHeight}
                    onChange={(e) => setCustomHeight(parseFloat(e.target.value) || 0)}
                    className="w-full bg-white/80 border border-white/70 rounded-lg p-2 text-sm text-center font-medium mt-1"
                  />
                </div>
                <div>
                  <span className="text-[10px] opacity-80 uppercase">Unit</span>
                  <select
                    value={customUnit}
                    onChange={(e) => setCustomUnit(e.target.value as UnitType)}
                    className="w-full bg-white/80 border border-white/70 rounded-lg p-2 text-sm text-center font-medium mt-1"
                  >
                    <option value="mm">mm</option>
                    <option value="in">Inches (in)</option>
                    <option value="px">Pixels (px)</option>
                  </select>
                </div>
              </div>
              <p className="text-[11px] text-emerald-400 px-1">
                Exact 300 DPI Target: {photoWidthPx} × {photoHeightPx} px
              </p>
            </div>
          )}
        </div>

        {/* 3. Solid Studio Background Color */}
        <div className="space-y-2.5 bg-white/40/40 p-4 rounded-xl border border-white/60/80">
          <label className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-dark)]">
            Studio Background Color & Lighting
          </label>
          <div className="flex items-center gap-2.5">
            {BG_SWATCHES.map((swatch) => (
              <button
                key={swatch.hex}
                onClick={() => setBgColor(swatch.hex)}
                style={{ backgroundColor: swatch.hex }}
                className={`w-8 h-8 rounded-full border-2 transition-transform ${bgColor.toUpperCase() === swatch.hex.toUpperCase()
                    ? 'border-[var(--color-primary)] scale-125 shadow-lg'
                    : 'border-white/70 hover:scale-105'
                  }`}
                title={swatch.label}
              />
            ))}
            <div className="relative flex items-center gap-1.5 ml-2 border-l border-white/70 pl-3">
              <input
                type="color"
                value={bgColor}
                onChange={(e) => setBgColor(e.target.value)}
                className="w-8 h-8 rounded-full bg-transparent cursor-pointer border border-white/70"
              />
              <span className="text-xs font-mono text-[var(--color-text-dark)] uppercase">{bgColor}</span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-white/60/80">
            <button
              onClick={() => setBackdropStyle('studio_flash')}
              className={`py-1.5 px-2 rounded-lg text-xs font-semibold border transition ${backdropStyle === 'studio_flash'
                  ? 'bg-[var(--color-primary)]/30 border-[var(--color-primary)] text-[var(--color-primary)]'
                  : 'bg-white/60 border-white/70 opacity-80 hover:text-[var(--color-text-dark)]'
                }`}
            >
              💡 Studio Flash (Radial)
            </button>
            <button
              onClick={() => setBackdropStyle('flat')}
              className={`py-1.5 px-2 rounded-lg text-xs font-semibold border transition ${backdropStyle === 'flat'
                  ? 'bg-[var(--color-primary)]/30 border-[var(--color-primary)] text-[var(--color-primary)]'
                  : 'bg-white/60 border-white/70 opacity-80 hover:text-[var(--color-text-dark)]'
                }`}
            >
              🎨 Pure Flat Color
            </button>
          </div>
        </div>

        {/* 3.1 Formal Attire / Suit Dressing */}
        <div className="space-y-2.5 bg-white/40/40 p-4 rounded-xl border border-white/60/80">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-dark)] flex items-center gap-1.5">
              <span>👔</span> Formal Attire / Suit Dressing
            </label>
            <span className="text-[10px] text-[var(--color-primary)] font-mono">Auto Fit & Tie</span>
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs">
            {[
              { id: 'suit_navy', label: 'Navy Suit & Tie', icon: '👔' },
              { id: 'suit_black', label: 'Black Formal Blazer', icon: '🤵' },
              { id: 'suit_female', label: 'Female Blazer', icon: '👩‍💼' },
              { id: 'panjabi', label: 'Panjabi & Vest', icon: '🥻' },
              { id: 'none', label: 'Original Clothes', icon: '👕' },
            ].map((s) => (
              <button
                key={s.id}
                onClick={() => setSuitType(s.id)}
                className={`py-2 px-2.5 rounded-lg border font-medium flex items-center gap-1.5 transition text-left ${suitType === s.id
                    ? 'bg-[var(--color-primary)]/30 border-[var(--color-primary)] text-[var(--color-primary)] shadow'
                    : 'bg-white/60 border-white/70 opacity-80 hover:text-[var(--color-text-dark)] hover:border-white/70'
                  }`}
              >
                <span>{s.icon}</span>
                <span className="truncate">{s.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* 4. Auto-Retouch & Print Optimization Sliders */}
        <div className="space-y-3 bg-white/40/40 p-4 rounded-xl border border-white/60/80">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-dark)] flex items-center gap-1.5">
              <Sliders className="w-3.5 h-3.5 text-[var(--color-primary)]" />
              Auto-Retouch & Color Boost
            </label>
            <button
              onClick={resetToAutoRetouch}
              className="text-xs opacity-80 hover:text-[var(--color-primary)] flex items-center gap-1"
            >
              <RotateCcw className="w-3 h-3" />
              Reset Auto
            </button>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="opacity-80">উজ্জ্বলতা</span>
              <span className="font-mono text-[var(--color-primary)]">+{brightness}%</span>
            </div>
            <input
              type="range"
              min={-20}
              max={30}
              value={brightness}
              onChange={(e) => setBrightness(parseInt(e.target.value))}
              className="w-full accent-[var(--color-primary)]"
            />

            <div className="flex items-center justify-between pt-1">
              <span className="opacity-80">কনট্রাস্ট</span>
              <span className="font-mono text-[var(--color-primary)]">+{contrast}%</span>
            </div>
            <input
              type="range"
              min={-20}
              max={30}
              value={contrast}
              onChange={(e) => setContrast(parseInt(e.target.value))}
              className="w-full accent-[var(--color-primary)]"
            />
          </div>
        </div>

        {/* 5. Paper Presets, Copy Count & Auto-Fill */}
        <div className="space-y-3 bg-white/40/40 p-4 rounded-xl border border-white/60/80">
          <label className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-dark)] flex items-center gap-1.5">
            <Printer className="w-3.5 h-3.5 text-[var(--color-primary)]" />
            কাগজ ও কপি
          </label>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <span className="text-[10px] opacity-80 uppercase">কাগজের মাপ</span>
              <select
                value={paperId}
                onChange={(e) => setPaperId(e.target.value)}
                className="w-full bg-white/80 border border-white/70 rounded-lg p-2 text-xs mt-1 font-medium"
              >
                {Object.values(PAPER_PRESETS).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <span className="text-[10px] opacity-80 uppercase">কপি</span>
              <div className="flex items-center gap-1 mt-1">
                <input
                  type="number"
                  min={1}
                  max={layoutPlan.maxCapacity}
                  value={requestedCopies}
                  onChange={(e) => setRequestedCopies(Math.max(1, parseInt(e.target.value) || 1))}
                  className="w-full bg-white/80 border border-white/70 rounded-lg p-2 text-xs text-center font-bold"
                />
                <button
                  onClick={() => setRequestedCopies(layoutPlan.maxCapacity)}
                  className="px-2.5 py-2 bg-[var(--color-primary)] hover:bg-[var(--color-primary)] rounded-lg text-[11px] font-bold text-[var(--color-text-dark)] whitespace-nowrap shadow"
                  title="সর্বোচ্চ বসান"
                >
                  সর্বোচ্চ বসান ({layoutPlan.maxCapacity})
                </button>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between text-xs pt-2 border-t border-white/60/80">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={drawBorder}
                onChange={(e) => setDrawBorder(e.target.checked)}
                className="rounded bg-white/80 border-white/70 text-[var(--color-primary)] focus:ring-0"
              />
              <span className="text-[var(--color-text-dark)]">কাটার দাগ</span>
            </label>
            <div className="flex items-center gap-1.5">
              <span className="opacity-80 text-[11px]">ফাঁক:</span>
              <input
                type="range"
                min={1}
                max={40}
                value={cuttingGap}
                onChange={(e) => setCuttingGap(parseInt(e.target.value))}
                className="w-16 accent-[var(--color-primary)]"
              />
              <span className="font-mono text-[11px]">{cuttingGap}px</span>
            </div>
          </div>
        </div>

        {/* Action Button: Run AI Vision Pipeline */}
        <button
          onClick={handleRunAiPipeline}
          disabled={!selectedFile || isProcessing}
          className="w-full py-3.5 bg-gradient-to-r from-[var(--color-primary)] to-blue-600 hover:from-[var(--color-primary)] hover:to-blue-500 disabled:opacity-40 rounded-xl font-bold flex items-center justify-center gap-2 text-[var(--color-text-dark)] shadow-lg shadow-green-900/20 transition"
        >
          {isProcessing ? (
            <RefreshCw className="w-5 h-5 animate-spin" />
          ) : (
            <Sparkles className="w-5 h-5" />
          )}
          {isProcessing ? 'Processing AI Matting...' : 'Run Automated Photoshop AI'}
        </button>

        {/* Edge Review Warning Banner + Instant Brush Touch-Up */}
        {needsReview && (
          <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/40 space-y-2.5 text-xs">
            <div className="flex items-start gap-2 text-amber-300">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
              <div>
                <p className="font-bold text-amber-200">Manual Edge Review Recommended</p>
                <p className="text-[11px] text-amber-300/90 mt-0.5">
                  Envelope guard removed {removedAreaPct.toFixed(1)}% background clutter
                  {removedMaxBlobPx > 0 ? ` (max blob ${removedMaxBlobPx}px)` : ''}.
                  Check hair &amp; shoulder outline before printing.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {foregroundRgbaUrl && (
                <button
                  onClick={() => setIsTouchUpOpen(true)}
                  className="flex-1 py-2 px-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-[var(--color-text-dark)] font-bold flex items-center justify-center gap-1.5 transition"
                >
                  <Eraser className="w-3.5 h-3.5" />
                  Fix Edges (Brush)
                </button>
              )}
              {debugOverlayUrl && (
                <button
                  onClick={() => setShowDebugModal(true)}
                  className="py-2 px-3 rounded-lg bg-white/80 hover:bg-white/80 border border-white/70 text-[var(--color-text-dark)] font-medium flex items-center gap-1 transition"
                >
                  <Eye className="w-3.5 h-3.5" />
                  Inspect Mask
                </button>
              )}
            </div>
          </div>
        )}

        {!needsReview && foregroundRgbaUrl && (
          <button
            onClick={() => setIsTouchUpOpen(true)}
            className="w-full py-2 px-3 rounded-xl bg-white/80 hover:bg-white/80 border border-white/70 text-xs font-semibold text-[var(--color-text-dark)] flex items-center justify-center gap-2 transition"
          >
            <Eraser className="w-3.5 h-3.5 text-[var(--color-primary)]" />
            Manual Brush Touch-Up (Eraser / Restore)
          </button>
        )}

        {/* Hardware & Microservice Status Indicators */}
        <div className="space-y-2 p-3 rounded-xl bg-white/40 border border-white/60 text-xs">
          {/* AI Vision Status */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span
                className={`w-2.5 h-2.5 rounded-full ${visionOnline ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'
                  }`}
              />
              <span className="text-[var(--color-text-dark)]">
                {visionOnline ? 'ছবি তৈরির সার্ভিস প্রস্তুত' : 'একটু অপেক্ষা করুন'}
              </span>
            </div>
            {!visionOnline && (
              <span className="text-[10px] text-amber-400 font-mono">
                start_vision_service.bat
              </span>
            )}
          </div>

          {/* Direct Print Spooler Status */}
          <div className="flex items-center justify-between border-t border-white/70 pt-2">
            <div className="flex items-center gap-2">
              <span
                className={`w-2.5 h-2.5 rounded-full ${agentConnected ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500'
                  }`}
              />
              <span className="text-[var(--color-text-dark)]">
                {agentConnected ? 'প্রিন্টার প্রস্তুত' : 'প্রিন্টার প্রস্তুত নয়'}
              </span>
            </div>
            {!agentConnected && (
              <span className="text-[10px] opacity-70 font-mono">
                node agent.js
              </span>
            )}
          </div>
        </div>
      </div>

      {/* ── RIGHT PANEL: LIVE 300 DPI INTERACTIVE SHEET PREVIEW ────── */}
      <div className="flex-1 flex flex-col h-full bg-white/40">
        {/* Top Control Bar */}
        <div className="h-16 border-b border-white/60 px-6 flex items-center justify-between bg-white/70/60">
          <div className="flex items-center gap-3 text-xs font-mono">
            <span className="px-3 py-1.5 rounded-lg bg-[var(--color-primary)]/10 text-[var(--color-primary)] border border-[var(--color-primary)]/20 font-semibold">
              {layoutPlan.statusBadge}
            </span>
          </div>

          <div className="flex items-center gap-3">
            {foregroundRgbaUrl && (
              <button
                onClick={() => setIsTouchUpOpen(true)}
                className={`px-3 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 border transition ${
                  needsReview
                    ? 'bg-amber-500 hover:bg-amber-400 text-[var(--color-text-dark)] border-amber-400 font-bold animate-pulse'
                    : 'bg-white/80 hover:bg-white/80 text-[var(--color-text-dark)] border-white/70'
                }`}
              >
                <Eraser className="w-3.5 h-3.5" />
                {needsReview ? 'Fix Flagged Edges' : 'Brush Touch-Up'}
              </button>
            )}
            {/* Zoom Controls */}
            <div className="flex items-center gap-1 bg-white/80 border border-white/70 rounded-lg p-1 text-xs">
              <button
                onClick={() => setZoomScale((s) => Math.max(0.6, s - 0.1))}
                className="p-1 hover:bg-white/80 rounded text-[var(--color-text-dark)]"
                title="Zoom Out"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="px-2 font-mono">{Math.round(zoomScale * 100)}%</span>
              <button
                onClick={() => setZoomScale((s) => Math.min(1.8, s + 0.1))}
                className="p-1 hover:bg-white/80 rounded text-[var(--color-text-dark)]"
                title="Zoom In"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>

            <button
              onClick={handleDownloadSheet}
              className="px-3.5 py-2 bg-white/80 hover:bg-white/80 border border-white/70 rounded-lg text-xs font-medium flex items-center gap-1.5 transition"
            >
              <Download className="w-3.5 h-3.5" />
              Download 300 DPI
            </button>

            <button
              onClick={handleDirectSilentPrint}
              disabled={isPrinting || !activePhotoSource}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 rounded-lg text-xs font-bold flex items-center gap-1.5 text-[var(--color-text-dark)] shadow-md shadow-emerald-600/20 transition"
            >
              <Printer className="w-4 h-4" />
              Direct Silent Print
            </button>
          </div>
        </div>

        {/* Center Stage: Exact 300 DPI Sheet Rendering */}
        <div className="flex-1 overflow-auto p-10 flex items-center justify-center bg-zinc-950/80">
          <div
            style={{
              width: `${(layoutPlan.paperWidthPx / 300) * 85 * zoomScale}px`,
              height: `${(layoutPlan.paperHeightPx / 300) * 85 * zoomScale}px`,
              aspectRatio: `${layoutPlan.paperWidthPx} / ${layoutPlan.paperHeightPx}`,
            }}
            className="relative bg-white shadow-2xl rounded-sm border-2 border-white/70 overflow-hidden transition-transform duration-200"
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
                      alt="Placed"
                      className="w-full h-full object-fill"
                    />
                  ) : (
                    <div className="w-full h-full bg-white flex flex-col items-center justify-center opacity-80 text-[10px]">
                      <span>Slot #{slot.index + 1}</span>
                      <span className="text-[8px] text-[var(--color-text-dark)]">
                        {slot.width}x{slot.height}
                      </span>
                    </div>
                  )}

                  {/* Clean Hairline Cutting Border for Paper Trimmer */}
                  {drawBorder && (
                    <div className="absolute inset-0 border border-white/70 pointer-events-none" />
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
        <div className="fixed inset-0 z-50 bg-white/40/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white/70 border border-white/70 rounded-2xl max-w-xl w-full p-4 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-amber-300 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4" />
                Envelope Guard Mask Overlay
              </h3>
              <button
                onClick={() => setShowDebugModal(false)}
                className="p-1.5 rounded-lg opacity-80 hover:text-[var(--color-text-dark)] hover:bg-white/80"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={debugOverlayUrl}
              alt="Envelope Diagnostic"
              className="w-full rounded-xl border border-white/70"
            />
            <p className="text-xs opacity-80">
              Green contour = allowed head, hair &amp; shoulder envelope. Red highlight = stray object pixels automatically removed before alpha matting.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
