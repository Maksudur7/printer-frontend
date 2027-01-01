'use client';

import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  extractPageSizeMm,
  paperDimensionsMm,
  renderTemplate,
  resolveMargins,
  type Template,
} from '@/lib/templates';

export interface TemplatePreviewHandle {
  /** Print exactly this sheet (browser print dialog, @page size set). */
  print: () => void;
}

type PreviewTemplate = Pick<
  Template,
  'title' | 'body' | 'style' | 'paper' | 'orientation' | 'margins' | 'font'
>;

/**
 * Live document preview at the exact paper ratio.
 *
 * The document renders inside a sandboxed iframe (no scripts can run,
 * template CSS cannot leak into the app) sized to the real paper in
 * CSS px and scaled down to fit its container — so line breaks and
 * layout match the printed sheet. Printing prints that frame with
 * `@page { size: <paper> <orientation>; margin: <margins> }`.
 */
const TemplatePreview = forwardRef<
  TemplatePreviewHandle,
  {
    template: PreviewTemplate;
    values: Record<string, string>;
    /** Gallery thumbnail: non-interactive, hidden from assistive tech. */
    decorative?: boolean;
  }
>(function TemplatePreview({ template, values, decorative = false }, ref) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [wrapWidth, setWrapWidth] = useState(0);

  // Exact sheet: the template style's @page size wins (Card/Banner/
  // Poster carry their real mm there), else the named paper size.
  const { widthMm, heightMm } =
    extractPageSizeMm(template.style) ??
    paperDimensionsMm(template.paper, template.orientation);
  // CSS reference pixel: 96dpi => 1mm = 96/25.4 px.
  const pageWidthPx = (widthMm * 96) / 25.4;
  const pageHeightPx = (heightMm * 96) / 25.4;
  const scale = wrapWidth > 0 ? wrapWidth / pageWidthPx : 0;

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      setWrapWidth(entries[0]?.contentRect.width ?? 0);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useImperativeHandle(ref, () => ({
    print: () => {
      const win = frameRef.current?.contentWindow;
      if (!win) return;
      win.focus();
      win.print();
    },
  }));

  const srcDoc = useMemo(() => {
    const designPaper = ['CARD', 'BANNER', 'POSTER'].includes(
      String(template.paper).toUpperCase(),
    );
    const m =
      designPaper &&
      (!template.margins ||
        (typeof template.margins === 'object' &&
          Object.keys(template.margins).length === 0))
        ? { top: 0, right: 0, bottom: 0, left: 0 }
        : resolveMargins(template.margins);
    const orientation =
      String(template.orientation).toLowerCase() === 'landscape'
        ? 'landscape'
        : 'portrait';
    const paper = String(template.paper || 'A4').toUpperCase();
    const font = (template.font || '').trim();
    // Design layouts fill a fixed box, and the kiosk prints them with the
    // browser's normal line height: looser lines here would push text off
    // the card in preview only.
    const isDesign = /class="design[ "]/.test(template.body);
    const lineHeight = isDesign ? 'normal' : '1.6';
    // A design is one fixed sheet. Sub-pixel rounding (86mm = 325.04px)
    // would otherwise give the preview scrollbars that hide its edges.
    const noScroll = decorative || isDesign;
    // Template style/font are admin-authored document CSS; they only
    // ever apply inside this sandboxed frame, never to the app itself.
    return `<!DOCTYPE html>
<html lang="bn"><head><meta charset="utf-8">
<title>${template.title.replace(/</g, '&lt;')}</title>
<style>
  @page { size: ${paper} ${orientation}; margin: ${m.top}mm ${m.right}mm ${m.bottom}mm ${m.left}mm; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; background: #fff; color: #111; }
  body {
    padding: ${m.top}mm ${m.right}mm ${m.bottom}mm ${m.left}mm;
    font-family: ${font ? `${font}, ` : ''}"Hind Siliguri", "Noto Sans Bengali", sans-serif;
    font-size: 12pt; line-height: ${lineHeight};
  }
  @media print { body { padding: 0; } }
  ${template.style ?? ''}
  ${noScroll ? '@media screen { html, body { overflow: hidden !important; } }' : ''}
</style></head>
<body>${renderTemplate(template.body, values)}</body></html>`;
  }, [template, values, decorative]);

  return (
    <div
      ref={wrapRef}
      aria-hidden={decorative || undefined}
      // Gallery surfaces draw their own frame: keep the sheet edge to edge.
      className={`relative w-full overflow-hidden bg-white ${
        decorative ? 'pointer-events-none select-none' : 'rounded-xl shadow-lg ring-1 ring-black/10'
      }`}
      style={{ aspectRatio: `${widthMm} / ${heightMm}` }}
    >
      {scale > 0 && (
        <iframe
          ref={frameRef}
          title={decorative ? '' : `${template.title} — প্রিভিউ`}
          tabIndex={decorative ? -1 : undefined}
          loading={decorative ? 'lazy' : undefined}
          srcDoc={srcDoc}
          sandbox="allow-same-origin allow-modals"
          className="absolute left-0 top-0 origin-top-left border-0 bg-white"
          style={{
            width: pageWidthPx,
            height: pageHeightPx,
            transform: `scale(${scale})`,
          }}
        />
      )}
    </div>
  );
});

export default TemplatePreview;
