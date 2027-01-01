'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ImageOff } from 'lucide-react';
import TemplatePreview from '@/components/TemplatePreview';
import { queuePreview } from '@/lib/previewQueue';
import {
  extractPageSizeMm,
  getTemplate,
  getTemplateById,
  paperDimensionsMm,
  type Template,
} from '@/lib/templates';

/** True once the element has stayed near the viewport for a moment (and
 *  stays true), so flicking past a tile does not load it. */
export function useInView(rootMargin = '200px') {
  const [el, setEl] = useState<Element | null>(null);
  const [inView, setInView] = useState(false);
  const ref = useCallback((node: Element | null) => setEl(node), []);

  useEffect(() => {
    if (!el || inView) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        clearTimeout(timer);
        if (entries[entries.length - 1]?.isIntersecting) timer = setTimeout(() => setInView(true), 150);
      },
      { rootMargin },
    );
    observer.observe(el);
    return () => {
      clearTimeout(timer);
      observer.disconnect();
    };
  }, [el, inView, rootMargin]);

  return [ref, inView] as const;
}

// Sizes the list endpoint cannot tell us (they live in the template's
// @page rule). Only used until the full template has loaded, so tiles
// do not jump from a very different shape.
const SIZE_HINT_MM: Record<string, [number, number]> = {
  'invitation-wedding': [127, 178],
  'invitation-milad': [127, 178],
  'shop-signboard': [1219, 305],
  'id-card-student': [54, 86],
  'id-card-office': [54, 86],
  'id-card-member': [54, 86],
};

function estimateRatio(t: Template): number {
  const hint = SIZE_HINT_MM[t.subcategory ?? ''];
  if (hint) return hint[0] / hint[1];
  const { widthMm, heightMm } = paperDimensionsMm(t.paper, t.orientation);
  const long = Math.max(widthMm, heightMm);
  const short = Math.min(widthMm, heightMm);
  return t.orientation.toLowerCase() === 'landscape' ? long / short : short / long;
}

const isRateLimit = (e: unknown) => (e as { status?: number } | null)?.status === 429;

/** A large gallery can hit the server's per-minute limit: wait it out
 *  instead of showing a broken tile or row. */
export const retryWhenBusy = {
  retry: (count: number, error: Error) => count < (isRateLimit(error) ? 8 : 1),
  retryDelay: (_count: number, error: Error) => (isRateLimit(error) ? 10_000 : 1_000),
};

/**
 * Everything needed to draw a template at its true page ratio. The list
 * endpoint omits body/style, so the full template is fetched once
 * `enabled` and cached by react-query. `admin` fetches by id so inactive
 * drafts preview too.
 */
export function useTemplatePreview(template: Template, admin: boolean, enabled: boolean) {
  const { data: full, isError } = useQuery({
    queryKey: admin ? ['template-admin', template.id] : ['template-detail', template.slug],
    queryFn: ({ signal }) =>
      queuePreview(() => (admin ? getTemplateById(template.id) : getTemplate(template.slug)), signal),
    enabled: enabled && Boolean(admin ? template.id : template.slug),
    staleTime: 5 * 60_000,
    ...retryWhenBusy,
  });

  // Sample content: each field's default/placeholder (design defaults
  // are exact: original text, colour, size); photo slots stay empty so
  // the designer's own artwork shows.
  const values = useMemo(
    () =>
      Object.fromEntries(
        (full?.fields ?? []).map((f) => [
          f.key,
          f.type === 'image' ? '' : f.type === 'style' ? (f.placeholder ?? '') : f.defaultValue?.trim() || f.placeholder?.trim() || f.label || f.key,
        ]),
      ),
    [full],
  );

  const dims = full && extractPageSizeMm(full.style);
  const ratio = dims ? dims.widthMm / dims.heightMm : estimateRatio(template);

  return { full, values, isError, ratio };
}

/** Fills its parent, which must already have the template's ratio. */
export function PreviewSurface({ full, values, isError }: ReturnType<typeof useTemplatePreview>) {
  if (full) return <TemplatePreview template={full} values={values} decorative />;
  if (isError) {
    return (
      <span className="flex h-full w-full flex-col items-center justify-center gap-2 bg-white p-2 text-center text-ink-400">
        <ImageOff className="h-6 w-6" aria-hidden />
        <span className="text-xs">প্রিভিউ পাওয়া যায়নি</span>
      </span>
    );
  }
  return (
    <span aria-hidden className="block h-full w-full animate-pulse space-y-2 bg-white p-[8%]">
      <span className="block h-2 w-2/3 rounded-sm bg-ink-100" />
      <span className="block h-1.5 w-full rounded-sm bg-ink-100" />
      <span className="block h-1.5 w-5/6 rounded-sm bg-ink-100" />
    </span>
  );
}

/** Full-width thumbnail at the template's real page ratio. */
export default function TemplateThumbnail({
  template,
  admin = false,
  className = '',
}: {
  template: Template;
  admin?: boolean;
  className?: string;
}) {
  const [ref, inView] = useInView();
  const preview = useTemplatePreview(template, admin, inView);
  return (
    <div ref={ref} className={`w-full overflow-hidden bg-white ${className}`} style={{ aspectRatio: preview.ratio }}>
      <PreviewSurface {...preview} />
    </div>
  );
}
