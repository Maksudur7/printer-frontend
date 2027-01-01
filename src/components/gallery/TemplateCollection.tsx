'use client';

import { useCallback, useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { PreviewSurface, retryWhenBusy, useInView, useTemplatePreview } from '@/components/TemplateThumbnail';
import { listTemplates, type Template, type TemplateListParams } from '@/lib/templates';
import { TemplateLightbox } from './TemplateLightbox';

/** What a screen (customer or admin) adds on top of the shared gallery. */
export interface GalleryView {
  /** Preview by id, so inactive drafts render too. */
  admin?: boolean;
  /** Second line under the title. */
  meta: (t: Template) => string;
  /** Tile link target (open in new tab still works). */
  href?: (t: Template) => string;
  badges?: (t: Template) => ReactNode;
  /** Top-right corner of a tile. */
  menu?: (t: Template) => ReactNode;
  /** Buttons under the full-screen preview. */
  actions: (t: Template) => ReactNode;
  /** A dialog is open above the preview: it owns the keyboard. */
  suspended?: boolean;
}

type Layout = 'grid' | 'row';

function Tile({ t, view, layout, onOpen }: { t: Template; view: GalleryView; layout: Layout; onOpen: () => void }) {
  const [ref, inView] = useInView();
  const preview = useTemplatePreview(t, view.admin ?? false, inView);
  const { ratio } = preview;
  const badges = view.badges?.(t);

  const frame =
    'relative block w-full overflow-hidden rounded-lg bg-white text-left ring-1 ring-ink-200 transition hover:shadow-md hover:ring-ink-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary';
  const content = (
    <>
      <PreviewSurface {...preview} />
      <span className="pointer-events-none absolute inset-x-0 bottom-0 block bg-ink-950/80 px-3 py-2 text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:hidden">
        <span className="line-clamp-2 text-sm font-semibold leading-5">{t.title}</span>
        <span className="block truncate text-xs text-white/80">{view.meta(t)}</span>
      </span>
    </>
  );
  const open = (e: MouseEvent) => {
    // Modified clicks keep the browser's "open in new tab" behaviour.
    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    onOpen();
  };

  return (
    <li
      ref={ref}
      className={`group relative min-w-0 ${layout === 'row' ? 'max-w-[85vw] shrink-0 snap-start' : ''}`}
      style={
        layout === 'row'
          ? { width: `calc(var(--tile-h) * ${ratio})` }
          // Justified rows: width grows in proportion to the ratio, so
          // every tile in a line ends up the same height.
          : { flexGrow: ratio * 100, flexBasis: `calc(var(--tile-h) * ${ratio})` }
      }
    >
      {view.href ? (
        <a href={view.href(t)} onClick={open} aria-label={t.title} className={frame} style={{ aspectRatio: ratio }}>
          {content}
        </a>
      ) : (
        <button type="button" onClick={onOpen} aria-label={t.title} className={frame} style={{ aspectRatio: ratio }}>
          {content}
        </button>
      )}
      {badges && <span className="pointer-events-none absolute left-2 top-2 flex flex-wrap gap-1">{badges}</span>}
      {view.menu && (
        <span className="absolute right-2 top-2 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 has-[[aria-expanded=true]]:opacity-100 [@media(hover:none)]:opacity-100">
          {view.menu(t)}
        </span>
      )}
    </li>
  );
}

/** One horizontal line of tiles with arrow buttons (Canva shelf). */
function Row({ children }: { children: ReactNode }) {
  const list = useRef<HTMLUListElement>(null);
  const [edge, setEdge] = useState({ left: false, right: false });

  const measure = useCallback(() => {
    const el = list.current;
    if (!el) return;
    const left = el.scrollLeft > 4;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
    setEdge((prev) => (prev.left === left && prev.right === right ? prev : { left, right }));
  }, []);

  useEffect(() => {
    const el = list.current;
    if (!el) return;
    // Tiles change width when their real page size arrives.
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    Array.from(el.children).forEach((child) => observer.observe(child));
    return () => observer.disconnect();
  }, [measure, children]);

  const move = (dir: 1 | -1) =>
    list.current?.scrollBy({ left: dir * list.current.clientWidth * 0.85, behavior: 'smooth' });
  const arrow =
    'absolute top-1/2 z-10 hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-ink-200 bg-white text-text-dark shadow-lg hover:bg-ink-50 sm:flex';

  return (
    <div className="relative">
      <ul
        ref={list}
        onScroll={measure}
        className="-mx-1 flex snap-x scroll-px-1 items-start gap-3 overflow-x-auto px-1 py-1 scrollbar-none [--tile-h:180px] sm:gap-4 sm:[--tile-h:220px] xl:[--tile-h:260px]"
      >
        {children}
      </ul>
      {edge.left && (
        <button type="button" onClick={() => move(-1)} aria-label="আগেরগুলো" className={`${arrow} left-1`}>
          <ChevronLeft className="h-5 w-5" aria-hidden />
        </button>
      )}
      {edge.right && (
        <button type="button" onClick={() => move(1)} aria-label="আরও দেখুন" className={`${arrow} right-1`}>
          <ChevronRight className="h-5 w-5" aria-hidden />
        </button>
      )}
    </div>
  );
}

/** Tiles (justified grid or single row) plus their full-screen preview. */
export function TemplateCollection({
  items,
  view,
  layout = 'grid',
  className = '',
}: {
  items: Template[];
  view: GalleryView;
  layout?: Layout;
  className?: string;
}) {
  const [open, setOpen] = useState<{ id: string; index: number } | null>(null);
  // Follow the template by id; if it left the list (deleted, hidden by a
  // filter) show whatever took its place.
  let index = -1;
  if (open && items.length) {
    index = items.findIndex((t) => t.id === open.id);
    if (index < 0) index = Math.min(open.index, items.length - 1);
  }
  const show = (i: number) => setOpen({ id: items[i].id, index: i });
  const tiles = items.map((t, i) => <Tile key={t.id} t={t} view={view} layout={layout} onOpen={() => show(i)} />);

  return (
    <div className={className}>
      {layout === 'row' ? (
        <Row>{tiles}</Row>
      ) : (
        <ul className="flex flex-wrap items-start gap-3 [--tile-h:180px] sm:gap-4 sm:[--tile-h:260px] xl:[--tile-h:320px]">
          {tiles}
          {/* Soaks up the spare width so the last line is not stretched. */}
          <li aria-hidden className="h-0" style={{ flexGrow: 1_000_000 }} />
        </ul>
      )}
      {index >= 0 && (
        <TemplateLightbox items={items} index={index} view={view} onIndex={show} onClose={() => setOpen(null)} />
      )}
    </div>
  );
}

export function TileSkeletons({ layout = 'grid' }: { layout?: Layout }) {
  return (
    <ul
      aria-hidden
      className={`flex gap-3 sm:gap-4 ${layout === 'row' ? 'overflow-hidden py-1' : 'flex-wrap'} [--tile-h:180px] sm:[--tile-h:220px] xl:[--tile-h:260px]`}
    >
      {Array.from({ length: layout === 'row' ? 8 : 12 }, (_, i) => (
        <li key={i} className="h-[var(--tile-h)] w-[calc(var(--tile-h)*0.72)] shrink-0 animate-pulse rounded-lg bg-ink-100/70" />
      ))}
    </ul>
  );
}

/** A titled category row with "সব দেখুন". Loads when scrolled near. */
export function TemplateShelf({
  title,
  queryKey,
  params,
  view,
  onMore,
}: {
  title: string;
  queryKey: readonly unknown[];
  params: TemplateListParams;
  view: GalleryView;
  onMore: () => void;
}) {
  const [ref, inView] = useInView('200px');
  const q = useQuery({
    queryKey,
    queryFn: () => listTemplates({ ...params, limit: 12 }),
    enabled: inView,
    staleTime: 60_000,
    ...retryWhenBusy,
  });
  if (q.isSuccess && q.data.data.length === 0) return null;
  return (
    <section ref={ref} aria-label={title}>
      <div className="mb-2 flex items-center justify-between gap-3">
        <h2 className="min-w-0 truncate text-lg font-semibold text-text-dark">
          {title}
          {q.data && <span className="ml-2 text-sm font-normal text-ink-500">{q.data.total.toLocaleString('bn-BD')}টি</span>}
        </h2>
        <button type="button" onClick={onMore} className="inline-flex min-h-11 shrink-0 items-center gap-1 whitespace-nowrap text-sm font-medium text-primary-dark hover:underline">
          সব দেখুন <ChevronRight className="h-4 w-4" aria-hidden />
        </button>
      </div>
      {q.data ? (
        <TemplateCollection items={q.data.data} view={view} layout="row" />
      ) : q.isError ? (
        <p className="rounded-lg border border-ink-100 bg-white p-4 text-sm text-ink-600">
          লোড করা যায়নি।{' '}
          <button type="button" onClick={() => q.refetch()} className="font-semibold underline underline-offset-2">আবার চেষ্টা করুন</button>
        </p>
      ) : (
        <TileSkeletons layout="row" />
      )}
    </section>
  );
}
