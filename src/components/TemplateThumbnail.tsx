'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { LayoutTemplate } from 'lucide-react';
import TemplatePreview from '@/components/TemplatePreview';
import {
  categoryLabel,
  getTemplate,
  paperDimensionsMm,
  type Template,
} from '@/lib/templates';

/**
 * Canva-style gallery thumbnail: the real template body/style rendered
 * at paper ratio inside a scaled, sandboxed frame — not a stock image
 * or a plain text box.
 *
 * The list endpoint omits body/style, so the full template is fetched
 * by slug only when the card nears the viewport (IntersectionObserver)
 * and cached by react-query; a several-thousand-template library never
 * downloads bodies for cards nobody scrolls to. Sample values are the
 * field placeholders/labels so the layout reads like a filled document.
 */
export default function TemplateThumbnail({ template }: { template: Template }) {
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
    queryKey: ['template-detail', template.slug],
    queryFn: () => getTemplate(template.slug),
    enabled: visible && Boolean(template.slug),
    staleTime: 5 * 60_000,
    retry: 1,
  });

  const sampleValues = useMemo(
    () =>
      Object.fromEntries(
        (full?.fields ?? []).map((f) => [
          f.key,
          f.placeholder?.trim() || f.label || f.key,
        ]),
      ),
    [full],
  );

  const { widthMm, heightMm } = paperDimensionsMm(
    template.paper,
    template.orientation,
  );
  const isLandscape = widthMm > heightMm;

  return (
    <div
      ref={ref}
      className="relative flex aspect-[4/3] items-start justify-center overflow-hidden rounded-2xl bg-gradient-to-br from-secondary/40 via-white/60 to-accent/25 p-3"
    >
      {full ? (
        <div
          className={`shadow-xl ring-1 ring-black/10 transition-transform duration-300 group-hover:scale-[1.02] ${
            isLandscape ? 'w-full self-center' : 'w-[62%]'
          }`}
        >
          <TemplatePreview template={full} values={sampleValues} decorative />
        </div>
      ) : isError ? (
        // Honest fallback if the detail fetch fails: branded placeholder,
        // the card itself (title/filters/order) still works.
        <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
          <LayoutTemplate className="h-10 w-10 text-primary-dark/60" aria-hidden />
          <span className="px-2 text-sm font-black text-text-dark/70">
            {categoryLabel(template.category)}
          </span>
          <span className="text-xs font-bold text-text-dark/50">
            প্রিভিউ লোড হয়নি
          </span>
        </div>
      ) : (
        <div
          aria-hidden
          className={`animate-pulse rounded-xl bg-white/80 shadow ${
            isLandscape ? 'aspect-[89/51] w-full self-center' : 'aspect-[210/297] w-[62%]'
          }`}
        >
          <div className="space-y-2 p-4">
            <div className="mx-auto h-2.5 w-2/3 rounded bg-ink-200" />
            <div className="h-2 w-full rounded bg-ink-100" />
            <div className="h-2 w-5/6 rounded bg-ink-100" />
            <div className="h-2 w-full rounded bg-ink-100" />
            <div className="h-2 w-3/5 rounded bg-ink-100" />
          </div>
        </div>
      )}
      <span className="absolute bottom-2 right-2 rounded-md bg-text-dark/60 px-2 py-0.5 font-mono text-xs text-white backdrop-blur-md">
        {template.paper}
        {isLandscape ? ' · আড়াআড়ি' : ''}
      </span>
    </div>
  );
}
