'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  Eraser,
  Paintbrush,
  Undo2,
  RotateCcw,
  X,
  Check,
  AlertTriangle,
  Eye,
  ZoomIn,
  ZoomOut,
  Grid,
  Hand,
} from 'lucide-react';

export interface TouchUpModalProps {
  isOpen: boolean;
  onClose: () => void;
  foregroundRgbaUrl: string;
  backdropUrl: string;
  originalCropUrl?: string | null;
  debugOverlayUrl?: string | null;
  needsReview: boolean;
  removedAreaPct: number;
  removedMaxBlobPx: number;
  reviewReasons: string[];
  width: number;
  height: number;
  onApply: (updatedBlob: Blob, updatedUrl: string, updatedForegroundUrl: string) => void;
}

type BrushTool = 'erase' | 'restore';

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

export default function TouchUpModal({
  isOpen,
  onClose,
  foregroundRgbaUrl,
  backdropUrl,
  originalCropUrl,
  debugOverlayUrl,
  needsReview,
  removedAreaPct,
  width,
  height,
  onApply,
}: TouchUpModalProps) {
  const displayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const bgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const origCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const stampCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const initialFgDataRef = useRef<ImageData | null>(null);
  const historyRef = useRef<ImageData[]>([]);
  const isDrawingRef = useRef<boolean>(false);
  const lastPtRef = useRef<{ x: number; y: number } | null>(null);

  const [tool, setTool] = useState<BrushTool>('erase');
  const [brushSize, setBrushSize] = useState<number>(20);
  const [brushSoftness, setBrushSoftness] = useState<number>(35);
  const [zoom, setZoom] = useState<number>(1.35);
  // Move mode: a finger scrolls the photo instead of painting on it.
  const [moving, setMoving] = useState<boolean>(false);
  const workspaceRef = useRef<HTMLDivElement | null>(null);
  const [showChecker, setShowChecker] = useState<boolean>(false);
  const [peekOriginal, setPeekOriginal] = useState<boolean>(false);
  const [showMaskAlert, setShowMaskAlert] = useState<boolean>(false);
  const [undoCount, setUndoCount] = useState<number>(0);
  const [cursorPos, setCursorPos] = useState<{ x: number; y: number } | null>(null);
  const [ready, setReady] = useState<boolean>(false);

  const redrawDisplay = useCallback(() => {
    const disp = displayCanvasRef.current;
    const fg = fgCanvasRef.current;
    const bg = bgCanvasRef.current;
    const orig = origCanvasRef.current;
    if (!disp || !fg) return;
    const ctx = disp.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, width, height);

    if (showChecker) {
      const tile = 12;
      for (let y = 0; y < height; y += tile) {
        for (let x = 0; x < width; x += tile) {
          ctx.fillStyle = ((x / tile + y / tile) % 2 === 0) ? '#d4d4d8' : '#a1a1aa';
          ctx.fillRect(x, y, tile, tile);
        }
      }
    } else if (bg) {
      ctx.drawImage(bg, 0, 0, width, height);
    } else {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);
    }

    if (peekOriginal && orig) {
      ctx.save();
      ctx.globalAlpha = 0.35;
      ctx.drawImage(orig, 0, 0, width, height);
      ctx.restore();
    }

    ctx.drawImage(fg, 0, 0, width, height);
  }, [width, height, showChecker, peekOriginal]);

  // Initialize offscreen canvases when modal opens
  useEffect(() => {
    if (!isOpen || !foregroundRgbaUrl) return;
    let cancelled = false;
    setReady(false);
    historyRef.current = [];
    setUndoCount(0);

    (async () => {
      try {
        const [fgImg, bgImg, origImg] = await Promise.all([
          loadImage(foregroundRgbaUrl),
          backdropUrl ? loadImage(backdropUrl) : Promise.resolve(null),
          originalCropUrl ? loadImage(originalCropUrl) : Promise.resolve(null),
        ]);
        if (cancelled) return;

        const fgC = document.createElement('canvas');
        fgC.width = width;
        fgC.height = height;
        fgC.getContext('2d')?.drawImage(fgImg, 0, 0, width, height);
        fgCanvasRef.current = fgC;
        initialFgDataRef.current = fgC.getContext('2d')?.getImageData(0, 0, width, height) || null;

        const bgC = document.createElement('canvas');
        bgC.width = width;
        bgC.height = height;
        const bgCtx = bgC.getContext('2d');
        if (bgCtx) {
          if (bgImg) {
            bgCtx.drawImage(bgImg, 0, 0, width, height);
          } else {
            bgCtx.fillStyle = '#ffffff';
            bgCtx.fillRect(0, 0, width, height);
          }
        }
        bgCanvasRef.current = bgC;

        if (origImg) {
          const origC = document.createElement('canvas');
          origC.width = width;
          origC.height = height;
          origC.getContext('2d')?.drawImage(origImg, 0, 0, width, height);
          origCanvasRef.current = origC;
        } else {
          origCanvasRef.current = null;
        }

        if (!stampCanvasRef.current) {
          stampCanvasRef.current = document.createElement('canvas');
        }

        setReady(true);
        requestAnimationFrame(() => redrawDisplay());
      } catch (err) {
        console.error('TouchUpModal init failed:', err);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isOpen, foregroundRgbaUrl, backdropUrl, originalCropUrl, width, height, redrawDisplay]);

  useEffect(() => {
    if (ready) {
      redrawDisplay();
    }
  }, [ready, showChecker, peekOriginal, redrawDisplay]);

  // Open with the whole photo in view; zoom in from there.
  useEffect(() => {
    const area = workspaceRef.current;
    if (!ready || !area) return;
    const pad = parseFloat(getComputedStyle(area).paddingLeft) * 2;
    const fit = Math.min((area.clientWidth - pad) / width, (area.clientHeight - pad) / height);
    setMoving(false);
    setZoom(Math.max(0.25, Math.min(1.35, Math.floor(fit * 100) / 100)));
  }, [ready, width, height]);

  const handleUndo = useCallback(() => {
    const fg = fgCanvasRef.current;
    if (!fg || historyRef.current.length === 0) return;
    const prev = historyRef.current.pop();
    if (prev) {
      fg.getContext('2d')?.putImageData(prev, 0, 0);
      setUndoCount(historyRef.current.length);
      redrawDisplay();
    }
  }, [redrawDisplay]);

  // Keyboard shortcuts for speed (<10s operator flow)
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        handleUndo();
      } else if (e.key === '[') {
        setBrushSize((s) => Math.max(4, s - 4));
      } else if (e.key === ']') {
        setBrushSize((s) => Math.min(72, s + 4));
      } else if (e.key.toLowerCase() === 'e') {
        setTool('erase');
        setMoving(false);
      } else if (e.key.toLowerCase() === 'r' && origCanvasRef.current) {
        setTool('restore');
        setMoving(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, handleUndo]);

  const paintDab = (cx: number, cy: number) => {
    const fg = fgCanvasRef.current;
    if (!fg) return;
    const fgCtx = fg.getContext('2d');
    if (!fgCtx) return;

    const r = Math.max(2, brushSize / 2);
    const softFrac = Math.max(0.0, Math.min(0.95, brushSoftness / 100));
    const innerR = r * (1.0 - softFrac);

    if (tool === 'erase') {
      fgCtx.save();
      fgCtx.globalCompositeOperation = 'destination-out';
      const grad = fgCtx.createRadialGradient(cx, cy, innerR, cx, cy, r);
      grad.addColorStop(0, 'rgba(0,0,0,1)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      fgCtx.fillStyle = grad;
      fgCtx.beginPath();
      fgCtx.arc(cx, cy, r, 0, Math.PI * 2);
      fgCtx.fill();
      fgCtx.restore();
      return;
    }

    // Restore tool: blend original aligned crop back into fgCanvas inside radial brush
    const orig = origCanvasRef.current;
    const stamp = stampCanvasRef.current;
    if (!orig || !stamp) return;

    const diam = Math.ceil(r * 2) + 2;
    if (stamp.width !== diam || stamp.height !== diam) {
      stamp.width = diam;
      stamp.height = diam;
    }
    const sCtx = stamp.getContext('2d');
    if (!sCtx) return;

    const half = diam / 2;
    sCtx.clearRect(0, 0, diam, diam);
    sCtx.save();
    sCtx.globalCompositeOperation = 'source-over';
    sCtx.drawImage(orig, cx - half, cy - half, diam, diam, 0, 0, diam, diam);
    sCtx.globalCompositeOperation = 'destination-in';
    const grad = sCtx.createRadialGradient(half, half, innerR, half, half, r);
    grad.addColorStop(0, 'rgba(0,0,0,1)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    sCtx.fillStyle = grad;
    sCtx.fillRect(0, 0, diam, diam);
    sCtx.restore();

    fgCtx.save();
    fgCtx.globalCompositeOperation = 'source-over';
    fgCtx.drawImage(stamp, cx - half, cy - half);
    fgCtx.restore();
  };

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const disp = displayCanvasRef.current;
    if (!disp) return { x: 0, y: 0 };
    const rect = disp.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * width;
    const y = ((e.clientY - rect.top) / Math.max(1, rect.height)) * height;
    return { x, y };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (moving || !ready || !fgCanvasRef.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);

    const fgCtx = fgCanvasRef.current.getContext('2d');
    if (fgCtx) {
      const snap = fgCtx.getImageData(0, 0, width, height);
      historyRef.current.push(snap);
      if (historyRef.current.length > 25) historyRef.current.shift();
      setUndoCount(historyRef.current.length);
    }

    const pt = getCanvasPoint(e);
    isDrawingRef.current = true;
    lastPtRef.current = pt;
    setCursorPos(pt);
    paintDab(pt.x, pt.y);
    redrawDisplay();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = getCanvasPoint(e);
    setCursorPos(pt);
    if (!isDrawingRef.current || !lastPtRef.current) return;

    const prev = lastPtRef.current;
    const dx = pt.x - prev.x;
    const dy = pt.y - prev.y;
    const dist = Math.hypot(dx, dy);
    const step = Math.max(1.5, brushSize * 0.22);
    const steps = Math.max(1, Math.ceil(dist / step));

    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      paintDab(prev.x + dx * t, prev.y + dy * t);
    }
    lastPtRef.current = pt;
    redrawDisplay();
  };

  const handlePointerUp = () => {
    isDrawingRef.current = false;
    lastPtRef.current = null;
  };

  const handleReset = () => {
    const fg = fgCanvasRef.current;
    const init = initialFgDataRef.current;
    if (!fg || !init) return;
    fg.getContext('2d')?.putImageData(init, 0, 0);
    historyRef.current = [];
    setUndoCount(0);
    redrawDisplay();
  };

  const handleApply = () => {
    const fg = fgCanvasRef.current;
    const bg = bgCanvasRef.current;
    if (!fg) return;

    const exportCanvas = document.createElement('canvas');
    exportCanvas.width = width;
    exportCanvas.height = height;
    const ctx = exportCanvas.getContext('2d');
    if (!ctx) return;

    if (bg) {
      ctx.drawImage(bg, 0, 0, width, height);
    } else {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);
    }
    ctx.drawImage(fg, 0, 0, width, height);

    const updatedFgUrl = fg.toDataURL('image/png');
    exportCanvas.toBlob(
      (blob) => {
        if (!blob) return;
        const updatedUrl = URL.createObjectURL(blob);
        onApply(blob, updatedUrl, updatedFgUrl);
        onClose();
      },
      'image/jpeg',
      0.99,
    );
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink-950/90 p-2 sm:p-4" role="dialog" aria-modal="true" aria-label="ছবির কিনারা ঠিক করুন">
      <div className="bg-ink-900 border border-ink-700 rounded-2xl w-full max-w-5xl max-h-[94vh] flex flex-col overflow-hidden shadow-lg">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-ink-800 flex items-center justify-between bg-ink-900/95">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-amber-500/15 text-amber-400">
              <Eraser className="w-5 h-5" />
            </div>
            <div>
              <h3 className="flex flex-wrap items-center gap-2 text-base font-bold text-ink-100">
                ছবির কিনারা ঠিক করুন
                {needsReview && (
                  <span className="px-2 py-0.5 text-xs rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 font-semibold">
                    যাচাই দরকার{removedAreaPct >= 0.05 ? ` (${removedAreaPct.toFixed(1)}% সরানো হয়েছে)` : ''}
                  </span>
                )}
              </h3>
              <p className="hidden text-sm text-ink-300 sm:block">
                <span className="font-medium text-red-300">মুছুন [E]</span> দিয়ে রয়ে যাওয়া ব্যাকগ্রাউন্ড পরিষ্কার করুন,{' '}
                <span className="font-medium text-secondary">ফেরান [R]</span> দিয়ে কাটা পড়া চুল ফিরিয়ে আনুন।
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg text-ink-300 hover:bg-ink-800 hover:text-white transition"
            title="বন্ধ করুন" aria-label="বন্ধ করুন"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Toolbar */}
        <div className="px-5 py-2.5 border-b border-ink-800 bg-ink-950/60 flex flex-wrap items-center justify-between gap-3 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => { setTool('erase'); setMoving(false); }}
              className={`flex min-h-12 items-center px-3 rounded-lg text-sm font-semibold flex items-center gap-1.5 border transition ${
                tool === 'erase' && !moving
                  ? 'bg-red-600 border-red-500 text-white shadow-sm'
                  : 'bg-ink-800 border-ink-700 text-ink-300 hover:bg-ink-700'
              }`}
            >
              <Eraser className="w-3.5 h-3.5" />
              ব্যাকগ্রাউন্ড মুছুন
            </button>
            <button
              onClick={() => { setTool('restore'); setMoving(false); }}
              disabled={!originalCropUrl}
              className={`flex min-h-12 items-center px-3 rounded-lg text-sm font-semibold flex items-center gap-1.5 border transition disabled:opacity-40 ${
                tool === 'restore' && !moving
                  ? 'bg-primary border-primary text-white shadow-sm'
                  : 'bg-ink-800 border-ink-700 text-ink-300 hover:bg-ink-700'
              }`}
            >
              <Paintbrush className="w-3.5 h-3.5" />
              ছবি ফেরান
            </button>
            <button
              onClick={() => setMoving(true)}
              aria-pressed={moving}
              title="আঙুল দিয়ে ছবি সরান"
              className={`flex min-h-12 items-center px-3 rounded-lg text-sm font-semibold gap-1.5 border transition ${
                moving
                  ? 'bg-primary border-primary text-white shadow-sm'
                  : 'bg-ink-800 border-ink-700 text-ink-300 hover:bg-ink-700'
              }`}
            >
              <Hand className="w-3.5 h-3.5" />
              সরান
            </button>

            <div className="h-5 w-px bg-ink-800 mx-1" />

            <label htmlFor="touchup-brush-size" className="flex items-center gap-2 text-ink-300">
              <span>ব্রাশের মাপ</span>
              <input
                id="touchup-brush-size"
                type="range"
                min={4}
                max={72}
                value={brushSize}
                onChange={(e) => setBrushSize(parseInt(e.target.value, 10))}
                className="h-12 w-24 accent-primary"
              />
              <span className="font-mono w-8">{brushSize}px</span>
            </label>

            <label htmlFor="touchup-brush-softness" className="flex items-center gap-2 text-ink-300">
              <span>নরম ভাব</span>
              <input
                id="touchup-brush-softness"
                type="range"
                min={0}
                max={95}
                value={brushSoftness}
                onChange={(e) => setBrushSoftness(parseInt(e.target.value, 10))}
                className="h-12 w-20 accent-primary"
              />
              <span className="font-mono w-8">{brushSoftness}%</span>
            </label>
          </div>

          <div className="flex w-full items-center gap-2 overflow-x-auto sm:w-auto sm:flex-wrap sm:overflow-visible [&>*]:shrink-0 [&>*]:whitespace-nowrap">
            <button
              onClick={() => setShowChecker((v) => !v)}
              className={`flex min-h-12 items-center px-3 rounded-lg border text-sm flex items-center gap-1 transition ${
                showChecker
                  ? 'bg-primary/20 border-primary text-secondary'
                  : 'bg-ink-800 border-ink-700 text-ink-300 hover:bg-ink-700'
              }`}
              title="স্বচ্ছ অংশ দেখুন/লুকান"
            >
              <Grid className="w-3.5 h-3.5" />
              স্বচ্ছ ছক
            </button>
            {originalCropUrl && (
              <button
                onClick={() => setPeekOriginal((v) => !v)}
                className={`flex min-h-12 items-center px-3 rounded-lg border text-sm flex items-center gap-1 transition ${
                  peekOriginal
                    ? 'bg-accent/20 border-accent text-accent'
                    : 'bg-ink-800 border-ink-700 text-ink-300 hover:bg-ink-700'
                }`}
                title="পেছনে আসল ছবি হালকা করে দেখুন"
              >
                <Eye className="w-3.5 h-3.5" />
                আসল দেখুন
              </button>
            )}
            {debugOverlayUrl && (
              <button
                onClick={() => setShowMaskAlert((v) => !v)}
                className={`flex min-h-12 items-center px-3 rounded-lg border text-sm flex items-center gap-1 transition ${
                  showMaskAlert
                    ? 'bg-amber-600/25 border-amber-500 text-amber-300'
                    : 'bg-ink-800 border-ink-700 text-ink-300 hover:bg-ink-700'
                }`}
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                কাটা অংশ
              </button>
            )}

            <div className="order-first flex items-center gap-1 bg-ink-800 border border-ink-700 rounded-lg px-1.5 py-1 sm:order-none">
              <button
                onClick={() => setZoom((z) => Math.max(Math.min(z, 0.5), +(z - 0.25).toFixed(2)))}
                className="flex h-12 w-12 items-center justify-center rounded-lg text-ink-200 hover:bg-ink-700 hover:text-white"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="min-w-14 text-center text-sm font-semibold text-white">{Math.round(zoom * 100)}%</span>
              <button
                onClick={() => setZoom((z) => Math.min(3.0, +(z + 0.25).toFixed(2)))}
                className="flex h-12 w-12 items-center justify-center rounded-lg text-ink-200 hover:bg-ink-700 hover:text-white"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>

            <button
              onClick={handleUndo}
              disabled={undoCount === 0}
              className="flex min-h-12 items-center px-3 rounded-lg bg-ink-800 text-sm border border-ink-700 text-ink-200 hover:bg-ink-700 disabled:opacity-40 flex items-center gap-1"
            >
              <Undo2 className="w-3.5 h-3.5" />
              আগের ধাপ
            </button>
            <button
              onClick={handleReset}
              className="flex min-h-12 items-center px-3 rounded-lg bg-ink-800 text-sm border border-ink-700 text-ink-200 hover:bg-ink-700 flex items-center gap-1"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              শুরু থেকে
            </button>
          </div>
        </div>

        {/* Canvas Workspace */}
        <div ref={workspaceRef} className="flex-1 min-h-48 overflow-auto bg-ink-950 p-3 sm:p-6 flex gap-6">
          <div className="relative m-auto shrink-0 shadow-lg border border-ink-700 rounded-lg overflow-hidden select-none">
            <canvas
              ref={displayCanvasRef}
              width={width}
              height={height}
              style={{
                width: `${Math.round(width * zoom)}px`,
                height: `${Math.round(height * zoom)}px`,
                display: 'block',
                cursor: moving ? 'grab' : 'crosshair',
                touchAction: moving ? 'auto' : 'none',
              }}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerLeave={() => {
                handlePointerUp();
                setCursorPos(null);
              }}
            />
            {cursorPos && (
              <div
                className="pointer-events-none absolute rounded-full border-2"
                style={{
                  left: `${cursorPos.x * zoom - (brushSize * zoom) / 2}px`,
                  top: `${cursorPos.y * zoom - (brushSize * zoom) / 2}px`,
                  width: `${brushSize * zoom}px`,
                  height: `${brushSize * zoom}px`,
                  borderColor: tool === 'erase' ? '#fb7185' : '#34d399',
                  boxShadow: '0 0 0 1px rgba(0,0,0,0.65)',
                }}
              />
            )}
          </div>

          {showMaskAlert && debugOverlayUrl && (
            <div className="m-auto w-72 shrink-0 bg-ink-900 border border-amber-500/40 rounded-xl p-3 space-y-2">
              <div className="text-xs font-semibold text-amber-300 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4" />
                কী রাখা হলো, কী কাটা হলো
              </div>
              <img
                src={debugOverlayUrl}
                alt="কাটা অংশের ছবি"
                className="w-full rounded-lg border border-ink-700"
              />
              <p className="text-sm text-ink-300">
                সবুজ = মাথা ও কাঁধের অনুমোদিত জায়গা। লাল = নিজে থেকে সরানো অংশ।
              </p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-ink-800 bg-ink-900 flex items-center justify-end gap-3 sm:justify-between">
          <span className="hidden text-xs text-ink-400 sm:inline">
            কীবোর্ড: <code className="text-ink-200">E</code> মুছুন &bull;{' '}
            <code className="text-ink-200">R</code> ফেরান &bull;{' '}
            <code className="text-ink-200">[ / ]</code> ব্রাশের মাপ &bull;{' '}
            <code className="text-ink-200">Ctrl+Z</code> আগের অবস্থা
          </span>
          <div className="flex items-center gap-3">
            <button
              onClick={onClose}
              className="min-h-12 rounded-lg bg-ink-800 px-4 text-sm font-semibold text-ink-100 transition hover:bg-ink-700"
            >
              বাতিল
            </button>
            <button
              onClick={handleApply}
              disabled={!ready}
              className="btn-primary min-h-12 px-5 text-sm"
            >
              <Check className="w-4 h-4" />
              ঠিক করা ছবি ব্যবহার করুন
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
