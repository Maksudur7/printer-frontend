'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { renderTemplate } from '@/lib/templates';

/**
 * Canva-style canvas for an imported SVG design.
 *
 * The design renders inline (not in an iframe) so layers can be picked
 * and dragged. While dragging, the layer's transform is changed directly
 * in the DOM and the value is saved once on release: the SVG markup,
 * which may hold large photos, is not re-parsed on every pointer move.
 */
export function DesignCanvas({
  body,
  values,
  selected,
  onSelect,
  onMove,
}: {
  body: string;
  values: Record<string, string>;
  selected: string | null;
  onSelect: (key: string | null) => void;
  onMove: (key: string, x: number, y: number) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<{ left: number; top: number; width: number; height: number } | null>(null);
  const drag = useRef<{
    key: string; el: SVGGElement; inv: DOMMatrix; startX: number; startY: number;
    x0: number; y0: number; x: number; y: number; moved: boolean; pointerId: number;
  } | null>(null);

  const markup = useMemo(() => renderTemplate(body, values), [body, values]);

  const measure = useCallback(() => {
    const root = host.current;
    if (!root || !selected) { setBox(null); return; }
    const el = root.querySelector(`[data-field="${CSS.escape(selected)}"]`);
    if (!el) { setBox(null); return; }
    const r = el.getBoundingClientRect();
    const h = root.getBoundingClientRect();
    setBox({ left: r.left - h.left, top: r.top - h.top, width: r.width, height: r.height });
  }, [selected]);

  // Re-measure after every render of the markup and on resize; fonts
  // finishing loading change text widths too.
  useLayoutEffect(() => { measure(); }, [measure, markup]);
  useEffect(() => {
    const root = host.current;
    if (!root) return;
    const ro = new ResizeObserver(() => measure());
    ro.observe(root);
    document.fonts?.ready.then(() => measure()).catch(() => {});
    return () => ro.disconnect();
  }, [measure]);

  const num = (k: string) => {
    const n = parseFloat(values[k] ?? '0');
    return Number.isFinite(n) ? n : 0;
  };

  const onPointerDown = (e: React.PointerEvent) => {
    const target = (e.target as Element).closest('[data-field]');
    if (!target) { onSelect(null); return; }
    const key = target.getAttribute('data-field')!;
    onSelect(key);
    if (target.getAttribute('data-kind') !== 'text') return;
    const parent = target.parentNode as SVGGraphicsElement | null;
    const ctm = parent?.getScreenCTM?.();
    if (!ctm) return;
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const x0 = num(`${key}__x`);
    const y0 = num(`${key}__y`);
    drag.current = {
      key, el: target as SVGGElement, inv: ctm.inverse(), startX: e.clientX, startY: e.clientY,
      x0, y0, x: x0, y: y0, moved: false, pointerId: e.pointerId,
    };
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.pointerId) return;
    const p0 = new DOMPoint(d.startX, d.startY).matrixTransform(d.inv);
    const p1 = new DOMPoint(e.clientX, e.clientY).matrixTransform(d.inv);
    const dx = p1.x - p0.x;
    const dy = p1.y - p0.y;
    if (!d.moved && Math.hypot(e.clientX - d.startX, e.clientY - d.startY) < 3) return;
    d.moved = true;
    d.x = Math.round((d.x0 + dx) * 10) / 10;
    d.y = Math.round((d.y0 + dy) * 10) / 10;
    d.el.setAttribute('transform', `translate(${d.x} ${d.y})`);
    measure();
  };

  const endDrag = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.pointerId) return;
    drag.current = null;
    if (d.moved) onMove(d.key, d.x, d.y);
  };

  // Arrow keys nudge the selected text (Shift = ×10).
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!selected || !(`${selected}__x` in values)) return;
    const step = e.shiftKey ? 10 : 1;
    const delta: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step],
    };
    const m = delta[e.key];
    if (m) {
      e.preventDefault();
      onMove(selected, num(`${selected}__x`) + m[0], num(`${selected}__y`) + m[1]);
    } else if (e.key === 'Escape') onSelect(null);
  };

  return (
    <div className="relative select-none">
      <div
        ref={host}
        role="application"
        aria-label="ডিজাইন ক্যানভাস — লেখা টেনে সরান, তীর বোতাম দিয়ে নিখুঁতভাবে সরান"
        tabIndex={0}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onKeyDown={onKeyDown}
        className="studio-canvas touch-none bg-white shadow-[0_1px_2px_rgba(16,24,16,0.08),0_8px_24px_-8px_rgba(16,24,16,0.18)] outline-none [&_[data-field]]:cursor-pointer [&_[data-kind=text]]:cursor-move [&_svg]:block [&_svg]:h-auto [&_svg]:w-full"
        dangerouslySetInnerHTML={{ __html: markup }}
      />
      {box && (
        <div
          aria-hidden
          className="pointer-events-none absolute rounded-[2px] outline outline-2 outline-offset-2 outline-primary"
          style={{ left: box.left, top: box.top, width: box.width, height: box.height }}
        />
      )}
    </div>
  );
}
