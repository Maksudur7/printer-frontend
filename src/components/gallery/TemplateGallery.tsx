'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ArrowLeft, ChevronLeft, ChevronRight, LayoutTemplate, Palette, Search, Star } from 'lucide-react';
import { retryWhenBusy } from '@/components/TemplateThumbnail';
import { TemplateCollection, TemplateShelf, TileSkeletons, type GalleryView } from './TemplateCollection';
import { BackLink, EmptyState, ErrorNotice } from '@/components/ui';
import { DESIGN_GROUPS, designSubLabel, orderDesignSubs } from '@/lib/designCatalog';
import { TEMPLATE_KINDS, type TemplateKind } from '@/lib/templateKinds';
import { PicksScreen, StartScreen, type GalleryLink } from './KindScreens';
import { categoryLabel, friendlyTemplateError, getTemplateCategories, listTemplates, type Template } from '@/lib/templates';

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

/**
 * First "what do you need?", then six picks, and the whole library only for
 * those who ask. Each is its own address, so the phone's back button works.
 */
export function TemplateGallery({ scope }: { scope: Scope }) {
  const params = useSearchParams();
  const kioskId = params.get('kiosk') || params.get('deviceId') || '';
  const kq = kioskId ? `?kiosk=${encodeURIComponent(kioskId)}` : '';
  const kind = TEMPLATE_KINDS[scope].find((k) => k.id === params.get('kind'));
  const everything = ['all', 'group', 'category'].some((name) => params.get(name));

  const link: GalleryLink = (settings) => {
    const query = new URLSearchParams({ ...(kioskId ? { kiosk: kioskId } : {}), ...settings }).toString();
    return `${scope === 'design' ? '/design' : '/templates'}${query ? `?${query}` : ''}`;
  };
  const href = (slug: string) =>
    scope === 'design' ? `/design/studio/${encodeURIComponent(slug)}${kq}` : `/templates/${encodeURIComponent(slug)}${kq}`;
  const view: GalleryView = {
    meta: (t: Template) => (scope === 'design' ? designSubLabel(t.subcategory) : '') || categoryLabel(t.category),
    href: (t) => href(t.slug),
    badges: (t) => t.featured && (
      <span className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-xs font-medium text-amber-700 shadow-sm">
        <Star className="h-3 w-3 fill-current" aria-hidden /> জনপ্রিয়
      </span>
    ),
    actions: (t) => (
      <Link href={href(t.slug)} className="inline-flex min-h-12 w-full items-center justify-center rounded-lg bg-primary px-6 text-base font-semibold text-white transition hover:bg-primary-dark sm:w-auto">
        {scope === 'design' ? 'এই ডিজাইনটি ব্যবহার করুন' : 'ফর্ম পূরণ করুন'}
      </Link>
    ),
  };

  if (everything) {
    return <FullGallery key={kind?.id ?? ''} scope={scope} kind={kind} view={view} back={link(kind ? { kind: kind.id } : {})} />;
  }
  if (kind) return <PicksScreen key={kind.id} kind={kind} link={link} view={view} />;
  return <StartScreen scope={scope} link={link} kq={kq} />;
}

/**
 * Canva-style: full width, one row per kind with "সব দেখুন", and every tile
 * is the real template at its true page ratio. Tapping one opens it full
 * screen. With `kind`, only the designs for that need.
 */
function FullGallery({ scope, kind, view, back }: { scope: Scope; kind?: TemplateKind; view: GalleryView; back: string }) {
  const params = useSearchParams();
  const initial = params.get('group') ?? params.get('category') ?? '';
  const [filter, setFilter] = useState(
    (scope === 'design' ? DESIGN_GROUPS.map((g) => g.id) : DOC_FILTERS.map((f) => f.id)).includes(initial) ? initial : '',
  );
  const [input, setInput] = useState(params.get('q') ?? '');
  const [q, setQ] = useState(input.trim());
  const [language, setLanguage] = useState('');
  const [page, setPage] = useState(1);
  // Design only: one kind (e.g. visiting cards) opened with "সব দেখুন".
  const [sub, setSub] = useState('');

  useEffect(() => {
    const t = setTimeout(() => { setQ(input.trim()); setPage(1); }, 300);
    return () => clearTimeout(t);
  }, [input]);

  const design = scope === 'design';
  const group = DESIGN_GROUPS.find((g) => g.id === filter);
  const shelves = !kind && !q && (design ? !sub : !filter);
  const list = useQuery({
    enabled: !shelves,
    queryKey: ['gallery', scope, kind?.id, filter, sub, q, language, page],
    queryFn: () => listTemplates(
      kind ? { kind: kind.id, q, language: language || undefined, page, limit: PAGE } : design
        ? { category: 'design', subcategory: sub || group?.subs.join(','), q, language: language || undefined, page, limit: PAGE }
        : { category: filter || DOC_ALL, q, language: language || undefined, page, limit: PAGE },
    ),
    placeholderData: keepPreviousData,
  });
  const categories = useQuery({
    enabled: design && !kind,
    queryKey: ['gallery-categories'],
    queryFn: () => getTemplateCategories(),
    staleTime: 5 * 60_000,
    ...retryWhenBusy,
  });
  const present = categories.data?.find((c) => c.category === 'design')?.subcategories.map((x) => x.subcategory) ?? [];
  const designShelves = orderDesignSubs(present).filter((v) => !group || group.subs.includes(v));

  const items = list.data?.data ?? [];
  const total = list.data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE));
  const filters = design ? DESIGN_GROUPS.map((g) => ({ id: g.id, label: g.label })) : DOC_FILTERS;
  const toTop = () => window.scrollTo({ top: 0, behavior: 'smooth' });
  const pick = (id: string) => { setFilter(id); setSub(''); setPage(1); };
  const openSub = (value: string) => { setSub(value); setPage(1); toTop(); };
  const chip = (on: boolean) =>
    `inline-flex min-h-10 shrink-0 items-center whitespace-nowrap rounded-full px-4 text-sm font-medium transition ${
      on ? 'bg-text-dark text-white' : 'bg-white text-ink-600 ring-1 ring-inset ring-ink-200 hover:bg-ink-50'
    }`;
  const go = (p: number) => { setPage(p); window.scrollTo({ top: 0, behavior: 'smooth' }); };

  return (
    <div className="w-full px-4 py-6 sm:px-6 sm:py-8 lg:px-10">
      <BackLink href={back} label={kind?.label ?? 'কী লাগবে?'} />

      <header className="mt-5 flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary-dark">
          {scope === 'design' ? <Palette className="h-5 w-5" aria-hidden /> : <LayoutTemplate className="h-5 w-5" aria-hidden />}
        </span>
        <div className="min-w-0">
          <h1 className="page-title">{kind?.label ?? (scope === 'design' ? 'সব ডিজাইন' : 'সব ফর্ম')}</h1>
          <p className="mt-1 text-sm text-ink-500">
            {scope === 'design'
              ? 'একটি ডিজাইন বেছে নিন, নিজের লেখা ও ছবি দিন — তারপর ডাউনলোড বা প্রিন্ট।'
              : 'সিভি, আবেদনপত্র, চিঠি — ফর্ম পূরণ করুন, সাথে সাথে প্রিভিউ দেখুন।'}
          </p>
        </div>
      </header>

      <div className="sticky top-0 z-10 -mx-4 mt-6 space-y-3 bg-background/95 px-4 py-3 sm:-mx-6 sm:px-6 lg:-mx-10 lg:px-10">
        <div className="flex max-w-3xl gap-2">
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
        {!kind && <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 scrollbar-none sm:mx-0 sm:px-0">
          <button type="button" className={chip(!filter)} onClick={() => pick('')}>সব</button>
          {filters.map((f) => (
            <button key={f.id} type="button" className={chip(filter === f.id)} onClick={() => pick(f.id)}>
              {f.label}
            </button>
          ))}
        </div>}
      </div>

      {list.isError && !shelves && (
        <div className="mt-4"><ErrorNotice onRetry={() => list.refetch()}>{friendlyTemplateError(list.error)}</ErrorNotice></div>
      )}
      {categories.isError && shelves && (
        <div className="mt-4"><ErrorNotice onRetry={() => categories.refetch()}>{friendlyTemplateError(categories.error)}</ErrorNotice></div>
      )}

      {sub && !q && (
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1">
          <button type="button" onClick={() => setSub('')} className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-primary-dark hover:underline">
            <ArrowLeft className="h-4 w-4" aria-hidden /> সব ধরন
          </button>
          <h2 className="text-lg font-semibold text-text-dark">{designSubLabel(sub) || sub}</h2>
        </div>
      )}

      {shelves ? (
        <div className="mt-4 space-y-8">
          {!design ? (
            filters.filter((f) => !filter || f.id === filter).map((f) => (
              <TemplateShelf key={f.id} title={f.label} view={view}
                queryKey={['gallery-shelf', scope, f.id, language]}
                params={{ category: f.id, language: language || undefined }}
                onMore={() => { pick(f.id); toTop(); }} />
            ))
          ) : categories.isPending ? (
            <TileSkeletons layout="row" />
          ) : designShelves.length === 0 && !categories.isError ? (
            <EmptyState title="কিছু পাওয়া যায়নি" body="এখনো কোনো টেমপ্লেট যোগ হয়নি।" />
          ) : (
            designShelves.map((v) => (
              <TemplateShelf key={v} title={designSubLabel(v) || v} view={view}
                queryKey={['gallery-shelf', scope, v, language]}
                params={{ category: 'design', subcategory: v, language: language || undefined }}
                onMore={() => openSub(v)} />
            ))
          )}
        </div>
      ) : list.isPending ? (
        <div className="mt-4"><TileSkeletons /></div>
      ) : items.length === 0 && !list.isError ? (
        <div className="mt-6">
          <EmptyState
            title="কিছু পাওয়া যায়নি"
            body={q || filter || language ? 'অন্য শব্দ বা বিভাগ দিয়ে খুঁজে দেখুন।' : 'এখনো কোনো টেমপ্লেট যোগ হয়নি।'}
          />
        </div>
      ) : (
        <>
          <TemplateCollection items={items} view={view} className={`mt-4 transition-opacity ${list.isPlaceholderData ? 'opacity-60' : ''}`} />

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
