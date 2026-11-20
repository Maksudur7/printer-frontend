'use client';

import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  Upload, Sparkles, Printer, Download, RefreshCw, Scissors,
  Sliders, Check, AlertCircle, ZoomIn, ZoomOut, Eye, Layers,
  RotateCcw, ShieldCheck, FileText, Image as ImageIcon, CheckCircle2, Plus, Minus
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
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

interface StudioWorkspaceProps {
  initialKioskId?: string;
  onJobSuccess?: (jobData: { token: string; jobId: string; totalAmount: number }) => void;
}

const BG_SWATCHES = [
  { label: 'Studio Sky Blue', hex: '#0099FF', border: 'border-sky-400' },
  { label: 'Light Blue', hex: '#87CEEB', border: 'border-blue-300' },
  { label: 'Pure White', hex: '#FFFFFF', border: 'border-slate-300' },
  { label: 'Light Grey', hex: '#E5E7EB', border: 'border-slate-400' },
  { label: 'Royal Blue', hex: '#1D4ED8', border: 'border-blue-700' },
  { label: 'Crimson Red', hex: '#B91C1C', border: 'border-red-700' },
];

export default function StudioWorkspace({ initialKioskId = 'KIOSK-01', onJobSuccess }: StudioWorkspaceProps) {
  // Input Photo State
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [rawPreviewUrl, setRawPreviewUrl] = useState<string | null>(null);
  const [processedBlob, setProcessedBlob] = useState<Blob | null>(null);
  const [processedUrl, setProcessedUrl] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [processingStatus, setProcessingStatus] = useState<string>('');

  // Sizing & Category Presets
  const [selectedPresetId, setSelectedPresetId] = useState<string>('BD_PASSPORT');
  const [isCustomPhotoSize, setIsCustomPhotoSize] = useState<boolean>(false);
  const [customUnit, setCustomUnit] = useState<UnitType>('mm');
  const [customWidth, setCustomWidth] = useState<number>(35);
  const [customHeight, setCustomHeight] = useState<number>(45);

  // Background & Retouching
  const [bgColor, setBgColor] = useState<string>('#38BDF8');
  const [backdropStyle, setBackdropStyle] = useState<'studio_flash' | 'flat'>('studio_flash');
  const [suitType, setSuitType] = useState<string>('suit_navy');
  const [autoRetouch, setAutoRetouch] = useState<boolean>(true);
  const [brightness, setBrightness] = useState<number>(5);
  const [contrast, setContrast] = useState<number>(8);
  const [warmth, setWarmth] = useState<number>(0);
  const [sharpness, setSharpness] = useState<number>(10);

  // Paper & Imposition Controls
  const [paperId, setPaperId] = useState<string>('4R');
  const [isCustomPaper, setIsCustomPaper] = useState<boolean>(false);
  const [customPaperWidth, setCustomPaperWidth] = useState<number>(4);
  const [customPaperHeight, setCustomPaperHeight] = useState<number>(6);
  const [customPaperUnit, setCustomPaperUnit] = useState<UnitType>('in');

  const [requestedCopies, setRequestedCopies] = useState<number>(0); // 0 = Auto-fill Max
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

  // Ping AI Vision Service on http://localhost:8000/health
  useEffect(() => {
    let isMounted = true;
    const checkVision = async () => {
      try {
        const res = await fetch('http://localhost:8000/health', {
          signal: AbortSignal.timeout(2500),
        });
        if (isMounted) setVisionOnline(res.ok);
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
      requestedCopies: requestedCopies === 0 ? undefined : requestedCopies,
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
  };

  // Reset Retouch Sliders to Auto Optimal
  const resetToAutoRetouch = () => {
    setBrightness(5);
    setContrast(8);
    setWarmth(0);
    setSharpness(10);
    setAutoRetouch(true);
  };

  // Run AI Background Removal & Biometric Cropping
  const handleRunAiPipeline = async () => {
    if (!selectedFile) return;

    if (!visionOnline) {
      alert(
        "⚠️ AI Vision Engine (Port 8000) চালু নেই!\n\n" +
        "ব্যাকগ্রাউন্ড রিমুভাল ও বায়োমেট্রিক আই-লেভেলিং চালু করতে প্রোজেক্ট ফোল্ডারের 'start_vision_service.bat' ডাবল-ক্লিক করে চালু করুন।\n" +
        "(কমান্ড: python services/ai-vision/main.py)"
      );
      return;
    }

    setIsProcessing(true);
    setProcessingStatus('AI Background Removal & Biometric Eye-Level Alignment...');

    try {
      const formData = new FormData();
      formData.append('file', selectedFile);
      formData.append('bg_color_hex', bgColor);
      formData.append('backdrop_style', backdropStyle);
      formData.append('suit_type', suitType);
      formData.append('target_width_px', photoWidthPx.toString());
      formData.append('target_height_px', photoHeightPx.toString());
      formData.append('auto_retouch', autoRetouch.toString());

      const res = await fetch('http://localhost:8000/api/v1/process-portrait', {
        method: 'POST',
        body: formData,
      });

      if (!res.ok) {
        throw new Error(`Vision microservice error: ${res.statusText}`);
      }

      const blob = await res.blob();
      setProcessedBlob(blob);
      setProcessedUrl(URL.createObjectURL(blob));
      setProcessingStatus('Biometric Portrait Generated @ 300 DPI');
    } catch (err: any) {
      alert(`AI Vision Engine Error: ${err.message}.`);
    } finally {
      setIsProcessing(false);
    }
  };

  // Direct Silent Print Execution
  const handleDirectSilentPrint = async () => {
    if (!agentConnected || !socketRef.current) {
      alert('Local Print Agent is not detected on ws://localhost:9100. Please start agent.js.');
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
      alert('Silent print command sent directly to photo printer queue!');
    } catch (err: any) {
      alert(`Print Error: ${err.message}`);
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
    <div className="flex h-screen w-full bg-slate-950 text-slate-100 overflow-hidden font-sans select-none">
      {/* ── LEFT PANEL: STUDIO CONTROLS ────────────────────────────── */}
      <div className="w-[500px] border-r border-slate-800 bg-slate-900/95 flex flex-col h-full overflow-y-auto p-5 space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 pb-4">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-white flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-indigo-400" />
              Automated Photo Studio
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">
              Photoshop Automation • 300 DPI Biometric Kiosk
            </p>
          </div>
          <span className="text-[11px] font-mono px-2 py-1 rounded bg-slate-800 border border-slate-700 text-indigo-300">
            {initialKioskId}
          </span>
        </div>

        {/* 1. Drag & Drop Raw Photo Uploader */}
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className="border-2 border-dashed border-slate-700 hover:border-indigo-500 rounded-xl p-5 text-center cursor-pointer transition bg-slate-950/60 group relative overflow-hidden"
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
                className="w-16 h-20 object-cover rounded-lg border border-slate-700 shadow-md"
              />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold truncate text-white">
                  {selectedFile?.name || 'Uploaded Portrait'}
                </p>
                <p className="text-xs text-slate-400 mt-0.5">
                  {(selectedFile?.size ? (selectedFile.size / 1024).toFixed(0) : '0')} KB • Ready for AI
                </p>
                <span className="inline-block mt-1 text-[11px] text-indigo-400 hover:underline">
                  Click to replace photo
                </span>
              </div>
            </div>
          ) : (
            <div className="py-3">
              <Upload className="w-9 h-9 text-indigo-400 mx-auto mb-2 group-hover:scale-110 transition" />
              <p className="text-sm font-semibold text-slate-200">
                Drop raw portrait photo here or Browse
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Supports JPG, PNG, WEBP from DSLR, Webcam, or Mobile Phone
              </p>
            </div>
          )}
        </div>

        {/* 2. Photo Size Category Presets & Custom Size Engine */}
        <div className="space-y-3 bg-slate-950/40 p-4 rounded-xl border border-slate-800/80">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-indigo-400" />
              Photo Category & Dimensions
            </label>
            <button
              onClick={() => setIsCustomPhotoSize(!isCustomPhotoSize)}
              className="text-xs font-medium text-indigo-400 hover:text-indigo-300 underline underline-offset-2"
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
                className="w-full bg-slate-800 border border-slate-700 rounded-lg p-2.5 text-sm text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 font-medium"
              >
                {Object.values(PHOTO_PRESETS).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.description})
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-slate-400 px-1">
                300 DPI Locked: {photoWidthPx} × {photoHeightPx} px
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <span className="text-[10px] text-slate-400 uppercase">Width</span>
                  <input
                    type="number"
                    step="0.1"
                    min="1"
                    value={customWidth}
                    onChange={(e) => setCustomWidth(parseFloat(e.target.value) || 0)}
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg p-2 text-sm text-center font-medium mt-1"
                  />
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 uppercase">Height</span>
                  <input
                    type="number"
                    step="0.1"
                    min="1"
                    value={customHeight}
                    onChange={(e) => setCustomHeight(parseFloat(e.target.value) || 0)}
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg p-2 text-sm text-center font-medium mt-1"
                  />
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 uppercase">Unit</span>
                  <select
                    value={customUnit}
                    onChange={(e) => setCustomUnit(e.target.value as UnitType)}
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg p-2 text-sm text-center font-medium mt-1"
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
        <div className="space-y-2.5 bg-slate-950/40 p-4 rounded-xl border border-slate-800/80">
          <label className="text-xs font-bold uppercase tracking-wider text-slate-300">
            Studio Background Color & Lighting
          </label>
          <div className="flex items-center gap-2.5">
            {BG_SWATCHES.map((swatch) => (
              <button
                key={swatch.hex}
                onClick={() => setBgColor(swatch.hex)}
                style={{ backgroundColor: swatch.hex }}
                className={`w-8 h-8 rounded-full border-2 transition-transform ${bgColor.toUpperCase() === swatch.hex.toUpperCase()
                    ? 'border-indigo-400 scale-125 shadow-lg'
                    : 'border-slate-700 hover:scale-105'
                  }`}
                title={swatch.label}
              />
            ))}
            <div className="relative flex items-center gap-1.5 ml-2 border-l border-slate-700 pl-3">
              <input
                type="color"
                value={bgColor}
                onChange={(e) => setBgColor(e.target.value)}
                className="w-8 h-8 rounded-full bg-transparent cursor-pointer border border-slate-600"
              />
              <span className="text-xs font-mono text-slate-300 uppercase">{bgColor}</span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-800/80">
            <button
              onClick={() => setBackdropStyle('studio_flash')}
              className={`py-1.5 px-2 rounded-lg text-xs font-semibold border transition ${backdropStyle === 'studio_flash'
                  ? 'bg-indigo-600/30 border-indigo-500 text-indigo-300'
                  : 'bg-slate-850 border-slate-700 text-slate-400 hover:text-white'
                }`}
            >
              💡 Studio Flash (Radial)
            </button>
            <button
              onClick={() => setBackdropStyle('flat')}
              className={`py-1.5 px-2 rounded-lg text-xs font-semibold border transition ${backdropStyle === 'flat'
                  ? 'bg-indigo-600/30 border-indigo-500 text-indigo-300'
                  : 'bg-slate-850 border-slate-700 text-slate-400 hover:text-white'
                }`}
            >
              🎨 Pure Flat Color
            </button>
          </div>
        </div>

        {/* 3.1 Formal Attire / Suit Dressing */}
        <div className="space-y-2.5 bg-slate-950/40 p-4 rounded-xl border border-slate-800/80">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
              <span>👔</span> Formal Attire / Suit Dressing
            </label>
            <span className="text-[10px] text-indigo-400 font-mono">Auto Fit & Tie</span>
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
                    ? 'bg-indigo-600/30 border-indigo-500 text-indigo-200 shadow'
                    : 'bg-slate-850 border-slate-700 text-slate-400 hover:text-white hover:border-slate-600'
                  }`}
              >
                <span>{s.icon}</span>
                <span className="truncate">{s.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* 4. Auto-Retouch & Print Optimization Sliders */}
        <div className="space-y-3 bg-slate-950/40 p-4 rounded-xl border border-slate-800/80">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
              <Sliders className="w-3.5 h-3.5 text-indigo-400" />
              Auto-Retouch & Color Boost
            </label>
            <button
              onClick={resetToAutoRetouch}
              className="text-xs text-slate-400 hover:text-indigo-300 flex items-center gap-1"
            >
              <RotateCcw className="w-3 h-3" />
              Reset Auto
            </button>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Brightness (Inkjet Boost)</span>
              <span className="font-mono text-indigo-300">+{brightness}%</span>
            </div>
            <input
              type="range"
              min={-20}
              max={30}
              value={brightness}
              onChange={(e) => setBrightness(parseInt(e.target.value))}
              className="w-full accent-indigo-500"
            />

            <div className="flex items-center justify-between pt-1">
              <span className="text-slate-400">Contrast (CLAHE Depth)</span>
              <span className="font-mono text-indigo-300">+{contrast}%</span>
            </div>
            <input
              type="range"
              min={-20}
              max={30}
              value={contrast}
              onChange={(e) => setContrast(parseInt(e.target.value))}
              className="w-full accent-indigo-500"
            />
          </div>
        </div>

        {/* 5. Paper Presets, Copy Count & Auto-Fill */}
        <div className="space-y-3 bg-slate-950/40 p-4 rounded-xl border border-slate-800/80">
          <label className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
            <Printer className="w-3.5 h-3.5 text-indigo-400" />
            Paper Sheet & Imposition
          </label>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <span className="text-[10px] text-slate-400 uppercase">Paper Standard</span>
              <select
                value={paperId}
                onChange={(e) => setPaperId(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-lg p-2 text-xs mt-1 font-medium"
              >
                {Object.values(PAPER_PRESETS).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <span className="text-[10px] text-slate-400 uppercase">Copies</span>
              <div className="flex items-center gap-1 mt-1">
                <input
                  type="number"
                  min={0}
                  max={layoutPlan.maxCapacity}
                  value={requestedCopies}
                  onChange={(e) => setRequestedCopies(parseInt(e.target.value) || 0)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-lg p-2 text-xs text-center font-bold"
                />
                <button
                  onClick={() => setRequestedCopies(0)}
                  className="px-2.5 py-2 bg-indigo-600 hover:bg-indigo-500 rounded-lg text-[11px] font-bold text-white whitespace-nowrap shadow"
                  title="Auto-Fill Maximum Photos"
                >
                  Auto-Fill Max ({layoutPlan.maxCapacity})
                </button>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-800/80">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={drawBorder}
                onChange={(e) => setDrawBorder(e.target.checked)}
                className="rounded bg-slate-800 border-slate-700 text-indigo-600 focus:ring-0"
              />
              <span className="text-slate-300">2px Cut Border & Crop Marks</span>
            </label>
            <div className="flex items-center gap-1.5">
              <span className="text-slate-400 text-[11px]">Gap:</span>
              <input
                type="range"
                min={0}
                max={40}
                value={cuttingGap}
                onChange={(e) => setCuttingGap(parseInt(e.target.value))}
                className="w-16 accent-indigo-500"
              />
              <span className="font-mono text-[11px]">{cuttingGap}px</span>
            </div>
          </div>
        </div>

        {/* Action Button: Run AI Vision Pipeline */}
        <button
          onClick={handleRunAiPipeline}
          disabled={!selectedFile || isProcessing}
          className="w-full py-3.5 bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 disabled:opacity-40 rounded-xl font-bold flex items-center justify-center gap-2 text-white shadow-lg shadow-indigo-600/25 transition"
        >
          {isProcessing ? (
            <RefreshCw className="w-5 h-5 animate-spin" />
          ) : (
            <Sparkles className="w-5 h-5" />
          )}
          {isProcessing ? 'Processing AI Matting...' : 'Run Automated Photoshop AI'}
        </button>

        {/* Hardware & Microservice Status Indicators */}
        <div className="space-y-2 p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs">
          {/* AI Vision Status */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span
                className={`w-2.5 h-2.5 rounded-full ${visionOnline ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'
                  }`}
              />
              <span className="text-slate-300">
                {visionOnline ? 'AI Vision Engine Online' : 'AI Vision Offline (Port 8000)'}
              </span>
            </div>
            {!visionOnline && (
              <span className="text-[10px] text-amber-400 font-mono">
                start_vision_service.bat
              </span>
            )}
          </div>

          {/* Direct Print Spooler Status */}
          <div className="flex items-center justify-between border-t border-slate-900 pt-2">
            <div className="flex items-center gap-2">
              <span
                className={`w-2.5 h-2.5 rounded-full ${agentConnected ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500'
                  }`}
              />
              <span className="text-slate-300">
                {agentConnected ? 'Direct Print Spooler Connected' : 'Print Bridge Offline (Port 9100)'}
              </span>
            </div>
            {!agentConnected && (
              <span className="text-[10px] text-slate-500 font-mono">
                node agent.js
              </span>
            )}
          </div>
        </div>
      </div>

      {/* ── RIGHT PANEL: LIVE 300 DPI INTERACTIVE SHEET PREVIEW ────── */}
      <div className="flex-1 flex flex-col h-full bg-slate-950">
        {/* Top Control Bar */}
        <div className="h-16 border-b border-slate-800 px-6 flex items-center justify-between bg-slate-900/60">
          <div className="flex items-center gap-3 text-xs font-mono">
            <span className="px-3 py-1.5 rounded-lg bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 font-semibold">
              {layoutPlan.statusBadge}
            </span>
          </div>

          <div className="flex items-center gap-3">
            {/* Zoom Controls */}
            <div className="flex items-center gap-1 bg-slate-800 border border-slate-700 rounded-lg p-1 text-xs">
              <button
                onClick={() => setZoomScale((s) => Math.max(0.6, s - 0.1))}
                className="p-1 hover:bg-slate-700 rounded text-slate-300"
                title="Zoom Out"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="px-2 font-mono">{Math.round(zoomScale * 100)}%</span>
              <button
                onClick={() => setZoomScale((s) => Math.min(1.8, s + 0.1))}
                className="p-1 hover:bg-slate-700 rounded text-slate-300"
                title="Zoom In"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>

            <button
              onClick={handleDownloadSheet}
              className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg text-xs font-medium flex items-center gap-1.5 transition"
            >
              <Download className="w-3.5 h-3.5" />
              Download 300 DPI
            </button>

            <button
              onClick={handleDirectSilentPrint}
              disabled={isPrinting || !activePhotoSource}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 rounded-lg text-xs font-bold flex items-center gap-1.5 text-white shadow-md shadow-emerald-600/20 transition"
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
            className="relative bg-white shadow-2xl rounded-sm border-2 border-slate-600 overflow-hidden transition-transform duration-200"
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
                    <div className="w-full h-full bg-slate-100 flex flex-col items-center justify-center text-slate-400 text-[10px]">
                      <span>Slot #{slot.index + 1}</span>
                      <span className="text-[8px] text-slate-300">
                        {slot.width}x{slot.height}
                      </span>
                    </div>
                  )}

                  {/* Clean Hairline Cutting Border for Paper Trimmer */}
                  {drawBorder && (
                    <div className="absolute inset-0 border border-slate-300 pointer-events-none" />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
