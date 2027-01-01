'use client';

import { Check } from 'lucide-react';
import type { CSSProperties, ReactNode } from 'react';

/**
 * Visual pickers for the AI photo studio. Every tile previews the real
 * result: backdrops use the same formulas as the AI service
 * (image-edit-ai-/app/retouch.py create_studio_backdrop), outfits are
 * drawn on the same portrait, and photo types show their true ratio.
 */

/* ── Backdrop: CSS twin of create_studio_backdrop ────────────────────── */

const THEME_PALETTES: Record<string, [string, string]> = {
  // retouch.py stores BGR; these are the same colours in RGB.
  gradient_blue: ['rgb(120,190,235)', 'rgb(45,105,170)'],
  gradient_grey: ['rgb(225,225,225)', 'rgb(150,150,150)'],
  gradient_warm: ['rgb(245,225,200)', 'rgb(215,175,140)'],
};

/** Themes whose palette is fixed — the chosen colour does not apply. */
export const FIXED_PALETTE_THEMES = new Set(Object.keys(THEME_PALETTES));

const hexRgb = (hex: string) => {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const rgb = (c: number[]) => `rgb(${c.map((v) => Math.round(Math.min(255, Math.max(0, v)))).join(',')})`;

export function backdropStyle(theme: string, hex: string): CSSProperties {
  // A little outdoor scene stands for the photo's own background.
  if (theme === 'original') return { background: 'linear-gradient(180deg, rgb(190,220,240) 0 45%, rgb(120,165,105) 45% 70%, rgb(150,185,125) 70%)' };
  const palette = THEME_PALETTES[theme];
  if (palette) return { background: `linear-gradient(180deg, ${palette[0]}, ${palette[1]})` };
  const base = hexRgb(hex);
  if (theme === 'vignette' || (theme === 'studio_flash' && hex.toUpperCase() !== '#FFFFFF')) {
    const center = theme === 'vignette' ? base : base.map((v) => v * 1.25 + 20);
    const edge = theme === 'vignette' ? base.map((v) => v * 0.55) : base.map((v) => v * 0.75 - 10);
    const mid = center.map((v, i) => (v + edge[i]) / 2);
    // Cosine falloff (0 → ½ → 1) centred at 50% / 42%, radius 0.7·diagonal.
    return { background: `radial-gradient(circle at 50% 42%, ${rgb(center)} 0%, ${rgb(mid)} 42%, ${rgb(edge)} 85%)` };
  }
  return { background: hex };
}

/* ── Portrait illustration ───────────────────────────────────────────── */

const SKIN = '#e2b48f';
const OUTFITS: Record<string, { body: string; shirt?: string; tie?: string; lapel?: string; female?: boolean; panjabi?: boolean }> = {
  none: { body: '#7c9a92' },
  blazer: { body: '#4b5563', shirt: '#ffffff', lapel: '#374151' },
  suit_navy: { body: '#1f2f55', shirt: '#ffffff', tie: '#8b1e2d', lapel: '#16223f' },
  suit_black: { body: '#1c1c21', shirt: '#ffffff', tie: '#2b2b33', lapel: '#0d0d10' },
  suit_female: { body: '#6b2737', shirt: '#f5efe6', lapel: '#521c29', female: true },
  traditional: { body: '#f1ebde', panjabi: true },
};

export function Portrait({ outfit = 'none', people = 1, className = '' }: { outfit?: string; people?: number; className?: string }) {
  if (people > 1) {
    return (
      <svg viewBox="0 0 150 128" className={className} aria-hidden>
        <g transform="translate(-14 14) scale(0.8)"><Figure outfit="blazer" /></g>
        <g transform="translate(78 14) scale(0.8)"><Figure outfit="suit_female" /></g>
        <g transform="translate(25 0)"><Figure outfit="none" /></g>
      </svg>
    );
  }
  return <svg viewBox="0 0 100 128" className={className} aria-hidden><Figure outfit={outfit} /></svg>;
}

function Figure({ outfit }: { outfit: string }) {
  const o = OUTFITS[outfit] ?? OUTFITS.none;
  return (
    <>
      {o.female && (
        <path d="M31 46C30 24 42 20 50 20c10 0 21 5 19 26l2 28c-5-4-7-10-7-18V40c-4-7-9-9-14-9s-10 2-14 9v16c0 8-2 14-7 18z" fill="#2b2420" />
      )}
      <rect x="43" y="56" width="14" height="24" rx="5" fill={SKIN} />
      <path d="M10 128c0-28 16-40 40-42 24 2 40 14 40 42z" fill={o.body} />
      {o.shirt && <path d="M40 86l10 22 10-22c-3-1-7-2-10-2s-7 1-10 2z" fill={o.shirt} />}
      {o.tie && <path d="M48 89h4l1.5 19-3.5 5-3.5-5z" fill={o.tie} />}
      {o.lapel && <path d="M40 86l9 22-6 20M60 86l-9 22 6 20" fill="none" stroke={o.lapel} strokeWidth="2.5" />}
      {o.panjabi && (
        <>
          <path d="M41 85q9 6 18 0" fill="none" stroke="#cfc6b2" strokeWidth="2.5" />
          <path d="M50 89v26" stroke="#cfc6b2" strokeWidth="1.5" />
          {[95, 103, 111].map((y) => <circle key={y} cx="50" cy={y} r="1.4" fill="#b9ad95" />)}
        </>
      )}
      {!o.shirt && !o.panjabi && <path d="M42 86q8 7 16 0" fill={SKIN} />}
      <ellipse cx="50" cy="44" rx="16" ry="19" fill={SKIN} />
      {!o.female && <path d="M34 42c-1-16 10-20 16-20 8 0 18 4 16 20-4-8-10-11-16-11s-12 3-16 11z" fill="#2b2420" />}
      {o.female && <path d="M34 40c2-12 10-17 16-17s14 5 16 17c-5-6-10-9-16-9s-11 3-16 9z" fill="#2b2420" />}
    </>
  );
}

/* ── Selectable tile ─────────────────────────────────────────────────── */

export function OptionTile({
  selected, onClick, label, sub, children, disabled = false, ratio = '4 / 5',
}: {
  selected: boolean; onClick: () => void; label: string; sub?: ReactNode; children: ReactNode;
  disabled?: boolean; ratio?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      disabled={disabled}
      onClick={onClick}
      className={`group relative flex min-w-0 flex-col overflow-hidden rounded-xl bg-white text-left transition disabled:opacity-40 ${
        selected ? 'ring-2 ring-primary' : 'ring-1 ring-ink-200 hover:ring-ink-300'
      }`}
    >
      <span className="relative block w-full overflow-hidden" style={{ aspectRatio: ratio }}>
        {children}
        {selected && (
          <span className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-primary text-white shadow-sm">
            <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden />
          </span>
        )}
      </span>
      <span className="block border-t border-ink-100 px-2 py-1.5">
        <span className="block truncate text-xs font-semibold text-text-dark">{label}</span>
        {sub && <span className="block truncate text-xs text-ink-500">{sub}</span>}
      </span>
    </button>
  );
}

/** Photo-size tile body: the frame drawn at the preset's true ratio. */
export function SizePreview({ w, h, people }: { w: number; h: number; people: number }) {
  const landscape = w > h;
  return (
    <span className="flex h-full w-full items-center justify-center bg-ink-50 p-3">
      <span
        className="flex items-end justify-center overflow-hidden bg-[#dceeff] shadow-sm ring-1 ring-black/5"
        style={{ aspectRatio: `${w} / ${h}`, [landscape ? 'width' : 'height']: '100%' }}
      >
        <Portrait people={people} className={people > 1 ? 'h-[78%]' : 'h-[88%]'} />
      </span>
    </span>
  );
}
