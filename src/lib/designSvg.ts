'use client';

import type { TemplateField } from './templates';

/**
 * Figma / Canva SVG → editable SmartPrint design template.
 *
 * The importer turns every text layer into an editable text element and
 * every raster image into a replaceable photo slot, entirely through
 * {{placeholders}} so the existing order → snapshot → agent-render
 * pipeline prints it unchanged:
 *
 *   <g data-field="name" data-kind="text"
 *      transform="translate({{name__x}} {{name__y}})">
 *     <text fill="{{name__color}}" font-size="{{name__size}}"
 *           font-family="{{name__font}}">…{{name}}…</text>
 *   </g>
 *
 * Field `placeholder` holds each default (original text, colour, size)
 * so a blank value never prints an empty card: the editor pre-fills
 * every value from it.
 */

export interface ImportedLayer {
  key: string;
  kind: 'text' | 'image';
  label: string;
  sample: string;
}

export interface ImportedDesign {
  body: string;
  style: string;
  fields: TemplateField[];
  layers: ImportedLayer[];
  widthMm: number;
  heightMm: number;
  paper: string;
  orientation: 'portrait' | 'landscape';
  warnings: string[];
}

const SVG_NS = 'http://www.w3.org/2000/svg';
const XLINK = 'http://www.w3.org/1999/xlink';

/** Customer font choices — all available on the shop PC renderer too. */
export const DESIGN_FONTS = [
  { value: "'Hind Siliguri', sans-serif", label: 'হিন্দ শিলিগুড়ি' },
  { value: "'Noto Sans Bengali', sans-serif", label: 'নোটো সান্স বাংলা' },
  { value: 'Arial, sans-serif', label: 'Arial' },
  { value: 'Georgia, serif', label: 'Georgia' },
  { value: "'Times New Roman', serif", label: 'Times New Roman' },
];

const NAMED_PAPERS: { paper: string; w: number; h: number }[] = [
  { paper: 'Card', w: 88.9, h: 50.8 },
  { paper: 'A5', w: 148, h: 210 },
  { paper: 'A4', w: 210, h: 297 },
  { paper: 'Letter', w: 215.9, h: 279.4 },
  { paper: 'Legal', w: 215.9, h: 355.6 },
  { paper: 'Poster', w: 297, h: 420 },
  { paper: 'Banner', w: 914.4, h: 609.6 },
];

const toKey = (raw: string, used: Set<string>, fallback: string) => {
  let base = raw
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 28);
  if (!/^[a-z]/.test(base)) base = fallback;
  let key = base;
  for (let n = 2; used.has(key); n++) key = `${base}_${n}`;
  used.add(key);
  return key;
};

const toHex = (color: string | null): string => {
  if (!color) return '#000000';
  const c = color.trim();
  if (/^#[0-9a-f]{6}$/i.test(c)) return c.toLowerCase();
  if (/^#[0-9a-f]{3}$/i.test(c)) return `#${c.slice(1).split('').map((x) => x + x).join('')}`.toLowerCase();
  const m = c.match(/^rgba?\((\d+)[ ,]+(\d+)[ ,]+(\d+)/i);
  if (m) return `#${[m[1], m[2], m[3]].map((n) => Number(n).toString(16).padStart(2, '0')).join('')}`;
  // Named colours (white, navy, …): let the browser resolve them.
  if (/^[a-z]+$/i.test(c) && !/^(none|currentcolor|inherit|transparent)$/i.test(c)) {
    const ctx = document.createElement('canvas').getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#010203';
      ctx.fillStyle = c;
      const v = String(ctx.fillStyle);
      if (v !== '#010203' && /^#[0-9a-f]{6}$/i.test(v)) return v.toLowerCase();
    }
  }
  return '#000000';
};

/** Reads a presentation value from the attribute or the inline style. */
function prop(el: Element, name: string): string | null {
  const fromStyle = (el.getAttribute('style') || '')
    .split(';')
    .map((s) => s.split(':').map((x) => x.trim()))
    .find(([k]) => k === name)?.[1];
  return fromStyle || el.getAttribute(name);
}

function dropStyleProps(el: Element, names: string[]) {
  const style = el.getAttribute('style');
  if (!style) return;
  const kept = style.split(';').filter((s) => !names.includes(s.split(':')[0]?.trim()));
  if (kept.join(';').trim()) el.setAttribute('style', kept.join(';'));
  else el.removeAttribute('style');
}

/** Embedded raster → JPEG ≤ maxPx so the template stays small. */
async function shrinkDataUrl(href: string, maxPx = 1400): Promise<string> {
  if (!/^data:image\/(png|jpe?g|webp)/i.test(href)) return href;
  try {
    const img = new Image();
    img.src = href;
    await img.decode();
    const scale = Math.min(1, maxPx / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return href;
    ctx.drawImage(img, 0, 0, w, h);
    // PNG keeps transparency (logos); photos become JPEG.
    const png = /^data:image\/png/i.test(href);
    const out = canvas.toDataURL(png ? 'image/png' : 'image/jpeg', 0.86);
    return out.length < href.length ? out : href;
  } catch {
    return href;
  }
}

function guessPaper(wMm: number, hMm: number) {
  const landscape = wMm > hMm;
  const [a, b] = landscape ? [hMm, wMm] : [wMm, hMm];
  const ratio = b / a;
  let best = NAMED_PAPERS[2];
  let diff = Infinity;
  for (const p of NAMED_PAPERS) {
    const [pa, pb] = p.w < p.h ? [p.w, p.h] : [p.h, p.w];
    const d = Math.abs(pb / pa - ratio);
    if (d < diff) { diff = d; best = p; }
  }
  return { paper: best.paper, orientation: (landscape ? 'landscape' : 'portrait') as 'portrait' | 'landscape' };
}

const UNIT_MM: Record<string, number> = { mm: 1, cm: 10, in: 25.4, pt: 25.4 / 72, pc: 25.4 / 6, px: 25.4 / 96, '': 25.4 / 96 };

function lengthMm(v: string | null): number | null {
  if (!v) return null;
  const m = v.trim().match(/^([\d.]+)\s*(mm|cm|in|pt|pc|px)?$/i);
  if (!m) return null;
  return parseFloat(m[1]) * (UNIT_MM[(m[2] || '').toLowerCase()] ?? UNIT_MM.px);
}

/**
 * Parse an exported SVG. `targetMm` overrides the physical size (e.g. a
 * Figma frame of 1050×600 px meant as a 3.5×2 in card).
 */
export async function importDesignSvg(
  svgText: string,
  targetMm?: { widthMm: number; heightMm: number },
): Promise<ImportedDesign> {
  const warnings: string[] = [];
  const doc = new DOMParser().parseFromString(svgText, 'image/svg+xml');
  if (doc.querySelector('parsererror')) throw new Error('SVG ফাইলটি পড়া যাচ্ছে না। Figma/Canva থেকে আবার SVG হিসেবে export করুন।');
  const svg = doc.documentElement;
  if (svg.localName !== 'svg') throw new Error('এটি SVG ফাইল নয়।');

  svg.querySelectorAll('script, foreignObject').forEach((n) => n.remove());

  // Geometry: viewBox drives the coordinate system.
  let vb = (svg.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number);
  const wAttr = svg.getAttribute('width');
  const hAttr = svg.getAttribute('height');
  if (vb.length !== 4 || vb.some((n) => !Number.isFinite(n)) || vb[2] <= 0 || vb[3] <= 0) {
    const w = parseFloat(wAttr || '') || 1000;
    const h = parseFloat(hAttr || '') || 600;
    vb = [0, 0, w, h];
    svg.setAttribute('viewBox', vb.join(' '));
  }
  const naturalW = lengthMm(wAttr) ?? vb[2] * UNIT_MM.px;
  const naturalH = lengthMm(hAttr) ?? vb[3] * UNIT_MM.px;
  const widthMm = Math.round((targetMm?.widthMm ?? naturalW) * 10) / 10;
  const heightMm = Math.round((targetMm?.heightMm ?? naturalH) * 10) / 10;
  svg.removeAttribute('width');
  svg.removeAttribute('height');
  svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
  svg.setAttribute('data-design-root', '');

  const used = new Set<string>();
  const fields: TemplateField[] = [];
  const layers: ImportedLayer[] = [];
  const field = (key: string, label: string, type: string, placeholder: string, required = false) =>
    fields.push({ key, label, type, required, placeholder });

  // ── Text layers ─────────────────────────────────────────────────────
  const texts = Array.from(svg.querySelectorAll('text')).filter((t) => (t.textContent || '').trim());
  if (texts.length === 0) {
    warnings.push('কোনো লেখা পাওয়া যায়নি। Canva সাধারণত লেখাকে আউটলাইন (path) করে দেয় — Figma থেকে export করুন, অথবা Canva-তে "Outline text" বন্ধ রাখুন।');
  }
  const missingFonts = new Set<string>();
  texts.slice(0, 40).forEach((textEl, i) => {
    const lines = Array.from(textEl.querySelectorAll('tspan'));
    const sample = (lines.length ? lines.map((t) => t.textContent || '').join(' ') : textEl.textContent || '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 300);
    const layerName = textEl.getAttribute('id') || textEl.closest('g[id]')?.getAttribute('id') || '';
    const key = toKey(layerName || sample, used, `text_${i + 1}`);
    const label = (layerName && !/^(text|tspan)?[_-]?\d*$/i.test(layerName) ? layerName.replace(/[_-]+/g, ' ') : sample).slice(0, 60) || `লেখা ${i + 1}`;

    const color = toHex(prop(textEl, 'fill') || prop(lines[0] ?? textEl, 'fill'));
    const size = parseFloat(prop(textEl, 'font-size') || prop(lines[0] ?? textEl, 'font-size') || '16') || 16;
    const fontAttr = (prop(textEl, 'font-family') || '').trim();
    const font = DESIGN_FONTS[0].value;

    // Keep the first line's anchor; collapse multi-line into one line
    // (customers edit one value per element).
    const first = lines[0];
    const x = first?.getAttribute('x') ?? textEl.getAttribute('x') ?? '0';
    const y = first?.getAttribute('y') ?? textEl.getAttribute('y') ?? '0';
    while (textEl.firstChild) textEl.removeChild(textEl.firstChild);
    textEl.setAttribute('x', x);
    textEl.setAttribute('y', y);
    textEl.textContent = `{{${key}}}`;
    dropStyleProps(textEl, ['fill', 'font-size', 'font-family', 'white-space']);
    textEl.setAttribute('fill', `{{${key}__color}}`);
    textEl.setAttribute('font-size', `{{${key}__size}}`);
    textEl.setAttribute('font-family', `{{${key}__font}}`);
    textEl.removeAttribute('xml:space');

    const g = doc.createElementNS(SVG_NS, 'g');
    g.setAttribute('data-field', key);
    g.setAttribute('data-kind', 'text');
    g.setAttribute('transform', `translate({{${key}__x}} {{${key}__y}})`);
    textEl.replaceWith(g);
    g.appendChild(textEl);

    field(key, label, 'text', sample, false);
    field(`${key}__x`, `${label} — অবস্থান X`, 'style', '0');
    field(`${key}__y`, `${label} — অবস্থান Y`, 'style', '0');
    field(`${key}__size`, `${label} — অক্ষরের মাপ`, 'style', String(Math.round(size * 100) / 100));
    field(`${key}__color`, `${label} — রং`, 'style', color);
    field(`${key}__font`, `${label} — ফন্ট`, 'style', font);
    layers.push({ key, kind: 'text', label, sample });
    if (fontAttr && !/hind|noto|arial|georgia|times|sans|serif/i.test(fontAttr)) {
      missingFonts.add(fontAttr.split(',')[0].replace(/['"]/g, '').trim());
    }
  });
  if (missingFonts.size) {
    warnings.push(`ফন্ট ${[...missingFonts].join(', ')} দোকানের PC-তে নেই — লেখাগুলো হিন্দ শিলিগুড়ি ফন্টে দেখাবে। গ্রাহক চাইলে ফন্ট বদলাতে পারবেন।`);
  }
  if (texts.length > 40) warnings.push('৪০টির বেশি লেখা আছে — প্রথম ৪০টি সম্পাদনযোগ্য করা হয়েছে।');

  // ── Image layers → photo slots ──────────────────────────────────────
  const images = Array.from(svg.querySelectorAll('image'));
  let photoIndex = 0;
  for (const img of images) {
    const href = img.getAttribute('href') || img.getAttributeNS(XLINK, 'href') || '';
    const smaller = await shrinkDataUrl(href);
    if (smaller !== href) {
      img.removeAttributeNS(XLINK, 'href');
      img.setAttribute('href', smaller);
    }
    if (photoIndex >= 8) continue;
    // Small images placed on the canvas are icons/logo marks, not photo
    // slots. (An image in <defs> carries its pixel size, not its size on
    // the page, so the check does not apply there.)
    const w = parseFloat(img.getAttribute('width') || '0');
    const h = parseFloat(img.getAttribute('height') || '0');
    if (!img.closest('defs') && w * h > 0 && w * h < vb[2] * vb[3] * 0.01) continue;

    photoIndex += 1;
    const key = toKey(img.getAttribute('id') || '', used, `photo_${photoIndex}`);
    const label = photoIndex === 1 ? 'ছবি' : `ছবি ${photoIndex}`;
    const overlayFor = (anchor: Element) => {
      const over = doc.createElementNS(SVG_NS, 'image');
      for (const a of ['x', 'y', 'width', 'height', 'transform']) {
        const v = anchor.getAttribute(a) ?? img.getAttribute(a);
        if (v) over.setAttribute(a, v);
      }
      over.setAttribute('href', `{{${key}}}`);
      over.setAttribute('preserveAspectRatio', 'xMidYMid slice');
      over.setAttribute('data-slot', key);
      anchor.after(over);
      // Click target: the overlay itself, or — inside a Figma <pattern>,
      // which is never hit-tested — every shape painted with it.
      const pattern = over.closest('pattern');
      const targets = pattern?.id
        ? Array.from(svg.querySelectorAll('*')).filter((el) =>
            [el.getAttribute('fill'), prop(el, 'fill')].some((f) => f?.replace(/\s/g, '') === `url(#${pattern.id})`))
        : [over];
      for (const t of targets) {
        t.setAttribute('data-field', key);
        t.setAttribute('data-kind', 'image');
      }
    };
    // Figma puts photos in <defs> and paints them via <pattern><use/>.
    const id = img.getAttribute('id');
    const uses = id
      ? Array.from(svg.querySelectorAll('use')).filter((u) =>
          (u.getAttribute('href') || u.getAttributeNS(XLINK, 'href')) === `#${id}`)
      : [];
    if (img.closest('defs') && uses.length) uses.forEach(overlayFor);
    else overlayFor(img);
    field(key, label, 'image', '');
    layers.push({ key, kind: 'image', label, sample: '' });
  }

  if (layers.length === 0) {
    throw new Error('এই ডিজাইনে বদলানোর মতো কোনো লেখা বা ছবি পাওয়া যায়নি।');
  }

  const body = `<div class="dsn">${new XMLSerializer().serializeToString(svg)
    .replace(/ xmlns:xlink="[^"]*"/, ' xmlns:xlink="http://www.w3.org/1999/xlink"')}</div>`;
  const { paper, orientation } = guessPaper(widthMm, heightMm);
  const style =
    `@page { size: ${widthMm}mm ${heightMm}mm; margin: 0; }\n` +
    `html, body { margin: 0 !important; padding: 0 !important; overflow: hidden; }\n` +
    `.dsn, .dsn > svg { display: block; width: ${widthMm}mm; height: ${heightMm}mm; }`;

  return { body, style, fields, layers, widthMm, heightMm, paper, orientation, warnings };
}

/** Every value pre-filled from its field default (placeholder). */
export function defaultDesignValues(fields: TemplateField[]): Record<string, string> {
  return Object.fromEntries(fields.map((f) => [f.key, f.placeholder ?? '']));
}

/** A template is a Canva-style canvas design when its body has layers. */
export function isCanvasDesign(body: string | null | undefined): boolean {
  return Boolean(body && body.includes('data-design-root'));
}
