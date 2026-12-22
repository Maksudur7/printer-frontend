'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ImageOff } from 'lucide-react';
import TemplatePreview from '@/components/TemplatePreview';
import {
  extractPageSizeMm,
  getTemplate,
  getTemplateById,
  paperDimensionsMm,
  type Template,
} from '@/lib/templates';

/**
 * Canva-style gallery thumbnail: the real template rendered at its true
 * page ratio (exact @page size when the template has one), centred on a
 * neutral tile — no stock images.
 *
 * The list endpoint omits body/style, so the full template is fetched
 * only when the card nears the viewport and cached by react-query.
 * `admin` fetches by id so inactive drafts preview too.
 */
export default function TemplateThumbnail({
  template,
  admin = false,
  className = '',
}: {
  template: Template;
  admin?: boolean;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: '400px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const { data: full, isError } = useQuery({
    queryKey: admin ? ['template-admin', template.id] : ['template-detail', template.slug],
    queryFn: () => (admin ? getTemplateById(template.id) : getTemplate(template.slug)),
    enabled: visible && Boolean(admin ? template.id : template.slug),
    staleTime: 5 * 60_000,
    retry: 1,
  });

  // Sample content: each field's default/placeholder (design defaults
  // are exact: original text, colour, size); photo slots stay empty so
  // the designer's own artwork shows.
  const sampleValues = useMemo(
    () =>
      Object.fromEntries(
        (full?.fields ?? []).map((f) => [
          f.key,
          f.type === 'image' ? '' : f.type === 'style' ? (f.placeholder ?? '') : f.placeholder?.trim() || f.label || f.key,
        ]),
      ),
    [full],
  );

  const dims =
    (full && extractPageSizeMm(full.style)) ??
    paperDimensionsMm(template.paper, template.orientation);
  const ratio = dims.widthMm / dims.heightMm;
  // Fit the page inside a 4:3 tile: wide pages fill the width, tall
  // pages fill the height.
  const pageStyle = ratio >= 4 / 3
    ? { width: '88%', aspectRatio: `${dims.widthMm} / ${dims.heightMm}` }
    : { height: '88%', aspectRatio: `${dims.widthMm} / ${dims.heightMm}` };

  return (
    <div
      ref={ref}
      className={`relative flex aspect-[4/3] items-center justify-center overflow-hidden bg-ink-50 ${className}`}
    >
      {full ? (
        <div className="overflow-hidden bg-white shadow-[0_1px_3px_rgba(16,24,16,0.12),0_1px_2px_rgba(16,24,16,0.06)] transition-transform duration-200 group-hover:-translate-y-0.5" style={pageStyle}>
          <TemplatePreview template={full} values={sampleValues} decorative />
        </div>
      ) : isError ? (
        <div className="flex flex-col items-center gap-2 text-ink-400">
          <ImageOff className="h-6 w-6" aria-hidden />
          <span className="text-xs">প্রিভিউ পাওয়া যায়নি</span>
        </div>
      ) : (
        <div aria-hidden className="animate-pulse bg-white" style={pageStyle}>
          <div className="space-y-2 p-[8%]">
            <div className="h-2 w-2/3 rounded-sm bg-ink-100" />
            <div className="h-1.5 w-full rounded-sm bg-ink-100" />
            <div className="h-1.5 w-5/6 rounded-sm bg-ink-100" />
          </div>
        </div>
      )}
    </div>
  );
}
