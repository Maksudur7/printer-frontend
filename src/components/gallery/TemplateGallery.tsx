'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, LayoutTemplate, Palette, Search, Star } from 'lucide-react';
import TemplateThumbnail from '@/components/TemplateThumbnail';
import { BackLink, EmptyState, ErrorNotice } from '@/components/ui';
import { DESIGN_GROUPS, designSubLabel } from '@/lib/designCatalog';
import { categoryLabel, friendlyTemplateError, listTemplates, type Template } from '@/lib/templates';

type Scope = 'design' | 'documents';

const DOC_FILTERS = [
  { id: 'cv', label: 'সিভি / রেজিউমে' },
  { id: 'application', label: 'আবেদনপত্র' },
  { id: 'letter', label: 'চিঠি' },
  { id: 'legal', label: 'আইনি দলিল' },
  { id: 'official', label: 'অফিসিয়াল' },
];
const DOC_ALL = DOC_FILTERS.map((f) => f.id).join(',');
const PAGE = 24;

function GalleryCard({ t, href, scope }: { t: Template; href: string; scope: Scope }) {
  return (
    <Link
      href={href}
      className="group block overflow-hidden rounded-xl border border-ink-100 bg-white transition hover:border-ink-200 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
    >
      <div className="relative">
        <TemplateThumbnail template={t} />
        {t.featured && (
          <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-xs font-medium text-amber-700 shadow-sm">
            <Star className="h-3 w-3 fill-current" aria-hidden /> জনপ্রিয়
          </span>
        )}
      </div>
      <div className="border-t border-ink-100 px-3 py-2.5">
        <h2 className="truncate text-sm font-semibold text-text-dark" title={t.title}>{t.title}</h2>
        <p className="truncate text-xs text-ink-500">
          {(scope === 'design' ? designSubLabel(t.subcategory) : categoryLabel(t.category)) || categoryLabel(t.category)}
        </p>
      </div>
    </Link>
  );
}

/** One category row of the "সব" view (Canva-style shelves). */
function Shelf({ scope, id, label, language, onMore, href }: {
  scope: Scope; id: string; label: string; language: string; onMore: () => void; href: (slug: string) => string;
}) {
  const q = useQuery({
    queryKey: ['gallery-shelf', scope, id, language],
    queryFn: () => listTemplates(scope === 'design'
      // The row previews the group's lead kind (its first subcategory,
      // e.g. visiting cards for "কার্ড"); "সব দেখুন" opens the whole group.
      ? { category: 'design', subcategory: DESIGN_GROUPS.find((g) => g.id === id)?.subs[0], language: language || undefined, limit: 8 }
      : { category: id, language: language || undefined, limit: 8 }),
    staleTime: 60_000,
  });
  const items = q.data?.data ?? [];
  if (q.isSuccess && items.length === 0) return null;
  return (
    <section aria-labelledby={`shelf-${id}`} className="mt-8 first:mt-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 id={`shelf-${id}`} className="truncate text-base font-semibold text-text-dark">{label}</h2>
        <button type="button" onClick={onMore} className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-sm font-medium text-primary-dark hover:underline">
          সব দেখুন <ChevronRight className="h-4 w-4" aria-hidden />
        </button>
      </div>
      <ul className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 scrollbar-none sm:mx-0 sm:grid sm:grid-cols-3 sm:gap-5 sm:overflow-visible sm:px-0 lg:grid-cols-4">
        {(q.isPending ? Array.from({ length: 4 }, () => null) : items.slice(0, 4)).map((t, i) => (
          <li key={t?.id ?? i} className="w-[44%] shrink-0 snap-start sm:w-auto">
            {t ? <GalleryCard t={t} href={href(t.slug)} scope={scope} /> : (
              <div className="overflow-hidden rounded-xl border border-ink-100 bg-white">
                <div className="aspect-[4/3] animate-pulse bg-ink-50" />
                <div className="space-y-2 p-3"><div className="h-3.5 w-3/4 rounded bg-ink-100" /><div className="h-3 w-1/2 rounded bg-ink-50" /></div>
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * Canva-style customer gallery. Every card is the real template
 * rendered at its true page ratio; cards stay one line of title + one
 * line of meta so the grid is perfectly even.
 */
export function TemplateGallery({ scope }: { scope: Scope }) {
  const params = useSearchParams();
  const kioskId = params.get('kiosk') || params.get('deviceId') || '';
  const kq = kioskId ? `?kiosk=${encodeURIComponent(kioskId)}` : '';

  const initial = params.get('group') ?? params.get('category') ?? '';
  const [filter, setFilter] = useState(
    (scope === 'design' ? DESIGN_GROUPS.map((g) => g.id) : DOC_FILTERS.map((f) => f.id)).includes(initial) ? initial : '',
  );
  const [input, setInput] = useState('');
  const [q, setQ] = useState('');
  const [language, setLanguage] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    const t = setTimeout(() => { setQ(input.trim()); setPage(1); }, 300);
    return () => clearTimeout(t);
  }, [input]);

  const shelves = !filter && !q;
  const list = useQuery({
    enabled: !shelves,
    queryKey: ['gallery', scope, filter, q, language, page],
    queryFn: () => listTemplates(
      scope === 'design'
        ? { category: 'design', subcategory: DESIGN_GROUPS.find((g) => g.id === filter)?.subs.join(','), q, language: language || undefined, page, limit: PAGE }
        : { category: filter || DOC_ALL, q, language: language || undefined, page, limit: PAGE },
    ),
    placeholderData: keepPreviousData,
  });

  const items = list.data?.data ?? [];
  const total = list.data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE));
  const filters = scope === 'design' ? DESIGN_GROUPS.map((g) => ({ id: g.id, label: g.label })) : DOC_FILTERS;
  const href = (slug: string) =>
    scope === 'design' ? `/design/studio/${encodeURIComponent(slug)}${kq}` : `/templates/${encodeURIComponent(slug)}${kq}`;
  const chip = (on: boolean) =>
    `inline-flex min-h-10 shrink-0 items-center whitespace-nowrap rounded-full px-4 text-sm font-medium transition ${
      on ? 'bg-text-dark text-white' : 'bg-white text-ink-600 ring-1 ring-inset ring-ink-200 hover:bg-ink-50'
    }`;
  const go = (p: number) => { setPage(p); window.scrollTo({ top: 0, behavior: 'smooth' }); };

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-10">
      <BackLink href={`/${kq}`} />

      <header className="mt-5 flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary-dark">
          {scope === 'design' ? <Palette className="h-5 w-5" aria-hidden /> : <LayoutTemplate className="h-5 w-5" aria-hidden />}
        </span>
        <div className="min-w-0">
          <h1 className="page-title">{scope === 'design' ? 'ডিজাইন' : 'ডকুমেন্ট টেমপ্লেট'}</h1>
          <p className="mt-1 text-sm text-ink-500">
            {scope === 'design'
              ? 'একটি ডিজাইন বেছে নিন, নিজের লেখা ও ছবি দিন — তারপর ডাউনলোড বা প্রিন্ট।'
              : 'সিভি, আবেদনপত্র, চিঠি — ফর্ম পূরণ করুন, সাথে সাথে প্রিভিউ দেখুন।'}
          </p>
        </div>
      </header>

      <div className="sticky top-0 z-10 -mx-4 mt-6 space-y-3 bg-background/95 px-4 py-3 sm:-mx-6 sm:px-6">
        <div className="flex gap-2">
          <label className="relative min-w-0 flex-1">
            <span className="sr-only">খুঁজুন</span>
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" aria-hidden />
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={scope === 'design' ? 'যেমন: ভিজিটিং কার্ড, ঈদ' : 'যেমন: ব্যাংক, চাকরি'}
              className="h-11 w-full rounded-xl border border-ink-200 bg-white pl-10 pr-3 text-sm text-text-dark outline-none transition placeholder:text-ink-400 focus:border-primary focus:ring-2 focus:ring-primary/20"
            />
          </label>
          <select
            value={language}
            onChange={(e) => { setLanguage(e.target.value); setPage(1); }}
            aria-label="ভাষা"
            className="h-11 shrink-0 rounded-xl border border-ink-200 bg-white px-3 text-sm text-text-dark outline-none focus:border-primary"
          >
            <option value="">সব ভাষা</option>
            <option value="bn">বাংলা</option>
            <option value="en">English</option>
          </select>
        </div>
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 scrollbar-none sm:mx-0 sm:px-0">
          <button type="button" className={chip(!filter)} onClick={() => { setFilter(''); setPage(1); }}>সব</button>
          {filters.map((f) => (
            <button key={f.id} type="button" className={chip(filter === f.id)} onClick={() => { setFilter(f.id); setPage(1); }}>
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {list.isError && (
        <div className="mt-4"><ErrorNotice onRetry={() => list.refetch()}>{friendlyTemplateError(list.error)}</ErrorNotice></div>
      )}

      {shelves ? (
        filters.map((f) => (
          <Shelf key={f.id} scope={scope} id={f.id} label={f.label} language={language} href={href}
            onMore={() => { setFilter(f.id); setPage(1); window.scrollTo({ top: 0, behavior: 'smooth' }); }} />
        ))
      ) : list.isPending ? (
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="overflow-hidden rounded-xl border border-ink-100 bg-white">
              <div className="aspect-[4/3] animate-pulse bg-ink-50" />
              <div className="space-y-2 p-3"><div className="h-3.5 w-3/4 rounded bg-ink-100" /><div className="h-3 w-1/2 rounded bg-ink-50" /></div>
            </div>
          ))}
        </div>
      ) : items.length === 0 && !list.isError ? (
        <div className="mt-6">
          <EmptyState
            title="কিছু পাওয়া যায়নি"
            body={q || filter || language ? 'অন্য শব্দ বা বিভাগ দিয়ে খুঁজে দেখুন।' : 'এখনো কোনো টেমপ্লেট যোগ হয়নি।'}
          />
        </div>
      ) : (
        <>
          <ul className={`mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4 transition-opacity ${list.isPlaceholderData ? 'opacity-60' : ''}`}>
            {items.map((t) => (
              <li key={t.id}><GalleryCard t={t} href={href(t.slug)} scope={scope} /></li>
            ))}
          </ul>

          {pages > 1 && (
            <nav className="mt-8 flex items-center justify-center gap-3" aria-label="পাতা">
              <button type="button" disabled={page <= 1} onClick={() => go(page - 1)} aria-label="আগের পাতা"
                className="flex h-10 w-10 items-center justify-center rounded-lg border border-ink-200 bg-white text-ink-600 hover:bg-ink-50 disabled:opacity-40">
                <ChevronLeft className="h-4 w-4" aria-hidden />
              </button>
              <span className="min-w-20 text-center text-sm tabular-nums text-ink-600">{page} / {pages}</span>
              <button type="button" disabled={page >= pages} onClick={() => go(page + 1)} aria-label="পরের পাতা"
                className="flex h-10 w-10 items-center justify-center rounded-lg border border-ink-200 bg-white text-ink-600 hover:bg-ink-50 disabled:opacity-40">
                <ChevronRight className="h-4 w-4" aria-hidden />
              </button>
            </nav>
          )}
        </>
      )}
    </div>
  );
}
