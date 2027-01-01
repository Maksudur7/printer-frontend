'use client';

import { renderTemplate } from './templates';

/**
 * Client-side export of a canvas design to PNG / PDF at print
 * resolution. The SVG is drawn as an image, so the page's web fonts are
 * not available inside it: the Hind Siliguri faces loaded by next/font
 * are fetched and embedded as data: URLs under the family name the
 * template uses ("Hind Siliguri").
 */

let fontCssCache: Promise<string> | null = null;

const toDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });

async function embeddedFontCss(): Promise<string> {
  if (fontCssCache) return fontCssCache;
  fontCssCache = (async () => {
    const faces: string[] = [];
    for (const sheet of Array.from(document.styleSheets)) {
      let rules: CSSRuleList;
      try { rules = sheet.cssRules; } catch { continue; }
      for (const rule of Array.from(rules)) {
        if (!(rule instanceof CSSFontFaceRule)) continue;
        const family = rule.style.getPropertyValue('font-family');
        if (!/hind/i.test(family) || /fallback/i.test(family)) continue;
        const raw = rule.style.getPropertyValue('src').match(/url\(["']?([^"')]+)["']?\)/)?.[1];
        if (!raw) continue;
        try {
          // url() is relative to the stylesheet, not the page.
          const url = new URL(raw, sheet.href || document.baseURI).href;
          const data = await toDataUrl(await (await fetch(url)).blob());
          faces.push(`@font-face{font-family:'Hind Siliguri';src:url(${data});` +
            `font-weight:${rule.style.getPropertyValue('font-weight') || '400'};` +
            `${rule.style.getPropertyValue('unicode-range') ? `unicode-range:${rule.style.getPropertyValue('unicode-range')};` : ''}}`);
        } catch { /* skip a face that fails; fallback font still renders */ }
      }
    }
    return faces.join('');
  })();
  return fontCssCache;
}

/** Final SVG markup: values applied, photos inlined, fonts embedded. */
export async function buildDesignSvg(
  body: string,
  values: Record<string, string>,
  photoDataUrls: Record<string, string>,
): Promise<string> {
  const html = renderTemplate(body, { ...values, ...photoDataUrls });
  const svg = html.match(/<svg[\s\S]*<\/svg>/)?.[0];
  if (!svg) throw new Error('ডিজাইনটি তৈরি করা যায়নি।');
  const css = await embeddedFontCss();
  return svg.replace(/<svg([^>]*)>/, (m, attrs: string) =>
    `<svg${attrs.includes('xmlns=') ? attrs : `${attrs} xmlns="http://www.w3.org/2000/svg"`}><style>${css}</style>`);
}

export async function rasterize(svg: string, widthMm: number, heightMm: number, dpi = 300): Promise<Blob> {
  const w = Math.round((widthMm / 25.4) * dpi);
  const h = Math.round((heightMm / 25.4) * dpi);
  const img = new Image();
  img.decoding = 'async';
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await img.decode();
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('এই ব্রাউজারে ডাউনলোড করা যাচ্ছে না।');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('ছবি তৈরি হয়নি।'))), 'image/png'));
}

export async function toPdf(png: Blob, widthMm: number, heightMm: number): Promise<Blob> {
  const { PDFDocument } = await import('pdf-lib');
  const pdf = await PDFDocument.create();
  const pt = (mm: number) => (mm / 25.4) * 72;
  const page = pdf.addPage([pt(widthMm), pt(heightMm)]);
  const image = await pdf.embedPng(await png.arrayBuffer());
  page.drawImage(image, { x: 0, y: 0, width: pt(widthMm), height: pt(heightMm) });
  const bytes = await pdf.save();
  return new Blob([bytes as BlobPart], { type: 'application/pdf' });
}

export function saveBlob(blob: Blob, filename: string) {
  const href = URL.createObjectURL(blob);
  Object.assign(document.createElement('a'), { href, download: filename }).click();
  setTimeout(() => URL.revokeObjectURL(href), 2000);
}

export { toDataUrl };
