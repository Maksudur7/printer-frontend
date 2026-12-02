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
  removedMaxBlobPx,
  reviewReasons,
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
      } else if (e.key.toLowerCase() === 'r' && origCanvasRef.current) {
        setTool('restore');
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
    if (!ready || !fgCanvasRef.current) return;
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
    <div className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-5xl max-h-[94vh] flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between bg-slate-900/95">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-amber-500/15 text-amber-400">
              <Eraser className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-100 text-sm flex items-center gap-2">
                Edge Touch-Up Studio (Eraser / Restore Brush)
                {needsReview && (
                  <span className="px-2 py-0.5 text-[11px] rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 font-semibold">
                    Needs Review ({removedAreaPct.toFixed(1)}% stripped)
                  </span>
                )}
              </h3>
              <p className="text-xs text-slate-400">
                Swipe <span className="text-rose-300 font-medium">Erase [E]</span> to clean leftover background blobs, or{' '}
                <span className="text-emerald-300 font-medium">Restore [R]</span> to bring back missed hair.
                {removedMaxBlobPx > 0 ? ` Max removed blob: ${removedMaxBlobPx}px.` : ''}
                {reviewReasons.length > 0 ? ` Flags: ${reviewReasons.join(', ')}` : ''}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
            title="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Toolbar */}
        <div className="px-5 py-2.5 border-b border-slate-800 bg-slate-950/60 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setTool('erase')}
              className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 border transition ${
                tool === 'erase'
                  ? 'bg-rose-600 border-rose-500 text-white shadow-sm'
                  : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <Eraser className="w-3.5 h-3.5" />
              Erase BG
            </button>
            <button
              onClick={() => setTool('restore')}
              disabled={!originalCropUrl}
              className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 border transition disabled:opacity-40 ${
                tool === 'restore'
                  ? 'bg-emerald-600 border-emerald-500 text-white shadow-sm'
                  : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <Paintbrush className="w-3.5 h-3.5" />
              Restore Photo
            </button>

            <div className="h-5 w-px bg-slate-800 mx-1" />

            <label className="flex items-center gap-2 text-slate-300">
              <span>Size</span>
              <input
                type="range"
                min={4}
                max={72}
                value={brushSize}
                onChange={(e) => setBrushSize(parseInt(e.target.value, 10))}
                className="w-24 accent-indigo-500"
              />
              <span className="font-mono w-8">{brushSize}px</span>
            </label>

            <label className="flex items-center gap-2 text-slate-300">
              <span>Softness</span>
              <input
                type="range"
                min={0}
                max={95}
                value={brushSoftness}
                onChange={(e) => setBrushSoftness(parseInt(e.target.value, 10))}
                className="w-20 accent-indigo-500"
              />
              <span className="font-mono w-8">{brushSoftness}%</span>
            </label>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowChecker((v) => !v)}
              className={`px-2.5 py-1.5 rounded-lg border flex items-center gap-1 transition ${
                showChecker
                  ? 'bg-indigo-600/20 border-indigo-500 text-indigo-300'
                  : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
              }`}
              title="Toggle Transparent Checkerboard"
            >
              <Grid className="w-3.5 h-3.5" />
              Alpha Grid
            </button>
            {originalCropUrl && (
              <button
                onClick={() => setPeekOriginal((v) => !v)}
                className={`px-2.5 py-1.5 rounded-lg border flex items-center gap-1 transition ${
                  peekOriginal
                    ? 'bg-sky-600/20 border-sky-500 text-sky-300'
                    : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                }`}
                title="Show faint original photo behind cutout"
              >
                <Eye className="w-3.5 h-3.5" />
                Peek Orig
              </button>
            )}
            {debugOverlayUrl && (
              <button
                onClick={() => setShowMaskAlert((v) => !v)}
                className={`px-2.5 py-1.5 rounded-lg border flex items-center gap-1 transition ${
                  showMaskAlert
                    ? 'bg-amber-600/25 border-amber-500 text-amber-300'
                    : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                }`}
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                Mask Overlay
              </button>
            )}

            <div className="flex items-center gap-1 bg-slate-800 border border-slate-700 rounded-lg px-1.5 py-1">
              <button
                onClick={() => setZoom((z) => Math.max(0.8, +(z - 0.25).toFixed(2)))}
                className="p-0.5 hover:text-white text-slate-300"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="font-mono px-1">{Math.round(zoom * 100)}%</span>
              <button
                onClick={() => setZoom((z) => Math.min(3.0, +(z + 0.25).toFixed(2)))}
                className="p-0.5 hover:text-white text-slate-300"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>

            <button
              onClick={handleUndo}
              disabled={undoCount === 0}
              className="px-2.5 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-slate-200 hover:bg-slate-700 disabled:opacity-40 flex items-center gap-1"
            >
              <Undo2 className="w-3.5 h-3.5" />
              Undo
            </button>
            <button
              onClick={handleReset}
              className="px-2.5 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-slate-200 hover:bg-slate-700 flex items-center gap-1"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
          </div>
        </div>

        {/* Canvas Workspace */}
        <div className="flex-1 overflow-auto bg-zinc-950 p-6 flex items-center justify-center gap-6">
          <div className="relative inline-block shadow-2xl border border-slate-700 rounded-lg overflow-hidden select-none">
            <canvas
              ref={displayCanvasRef}
              width={width}
              height={height}
              style={{
                width: `${Math.round(width * zoom)}px`,
                height: `${Math.round(height * zoom)}px`,
                cursor: 'crosshair',
                touchAction: 'none',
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
            <div className="w-72 shrink-0 bg-slate-900 border border-amber-500/40 rounded-xl p-3 space-y-2">
              <div className="text-xs font-semibold text-amber-300 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4" />
                Envelope Mask Diagnostic
              </div>
              <img
                src={debugOverlayUrl}
                alt="Envelope Debug Overlay"
                className="w-full rounded-lg border border-slate-700"
              />
              <p className="text-[11px] text-slate-400">
                Green = allowed head &amp; shoulder envelope. Red = object clipped automatically before matting.
              </p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-800 bg-slate-900 flex items-center justify-between">
          <span className="text-xs text-slate-400">
            Shortcuts: <code className="text-slate-300">E</code> Erase &bull;{' '}
            <code className="text-slate-300">R</code> Restore &bull;{' '}
            <code className="text-slate-300">[ / ]</code> Brush Size &bull;{' '}
            <code className="text-slate-300">Ctrl+Z</code> Undo
          </span>
          <div className="flex items-center gap-3">
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 transition"
            >
              Cancel
            </button>
            <button
              onClick={handleApply}
              disabled={!ready}
              className="px-5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-xs font-bold text-white flex items-center gap-1.5 shadow-lg shadow-indigo-600/25 transition"
            >
              <Check className="w-4 h-4" />
              Apply Touch-Up to Print Sheet
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
