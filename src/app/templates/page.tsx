'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  LayoutTemplate,
  Loader2,
  Search,
} from 'lucide-react';
import LoadingSpinner from '@/components/LoadingSpinner';
import TemplateThumbnail from '@/components/TemplateThumbnail';
import { BackLink, EmptyState, ErrorNotice, PageHeader } from '@/components/ui';
import {
  categoryLabel,
  getTemplateCategories,
  languageLabel,
  LANGUAGE_OPTIONS,
  friendlyTemplateError,
  listTemplates,
} from '@/lib/templates';

const PAGE_LIMIT = 12;

/**
 * Customer template library (Canva-style gallery): live-rendered
 * thumbnails from each template's real HTML layout, search +
 * category/subcategory/language filters with counts, server
 * pagination. No local fallback list — an unreachable backend or an
 * empty library is shown as exactly that.
 */
function TemplatesGalleryContent() {
  const searchParams = useSearchParams();
  const kioskId = searchParams.get('kiosk') || searchParams.get('deviceId');

  const [searchInput, setSearchInput] = useState('');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState(searchParams.get('category') ?? '');
  const [subcategory, setSubcategory] = useState(
    searchParams.get('subcategory') ?? '',
  );
  const [language, setLanguage] = useState('');
  const [page, setPage] = useState(1);

  // Debounce search; any filter change restarts at page 1.
  useEffect(() => {
    const t = setTimeout(() => {
      setQuery(searchInput.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [searchInput]);

  const categoriesQuery = useQuery({
    queryKey: ['template-categories'],
    queryFn: () => getTemplateCategories(),
    staleTime: 60_000,
  });
  const categories = categoriesQuery.data ?? [];

  const listQuery = useQuery({
    queryKey: ['templates', { category, subcategory, language, query, page }],
    queryFn: () =>
      listTemplates({
        category: category || undefined,
        subcategory: subcategory || undefined,
        language: language || undefined,
        q: query || undefined,
        page,
        limit: PAGE_LIMIT,
      }),
    placeholderData: (prev) => prev,
  });
  // Featured (admin-pinned) templates first within the page; the
  // backend may also sort them first globally when it supports it.
  const templates = [...(listQuery.data?.data ?? [])].sort(
    (a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)),
  );
  const total = listQuery.data?.total ?? 0;
  const countsByCategory = listQuery.data?.countsByCategory ?? {};
  const totalPages = Math.max(1, Math.ceil(total / PAGE_LIMIT));
  const subcategories =
    categories.find((c) => c.category === category)?.subcategories ?? [];
  const hasFilters = Boolean(query || category || subcategory || language);

  const clearFilters = () => {
    setSearchInput('');
    setQuery('');
    setCategory('');
    setSubcategory('');
    setLanguage('');
    setPage(1);
  };

  const detailHref = (slug: string) =>
    `/templates/${encodeURIComponent(slug)}${kioskId ? `?kiosk=${encodeURIComponent(kioskId)}` : ''}`;

  const chipClass = (active: boolean) =>
    `min-h-12 rounded-2xl px-4 text-sm font-bold transition ${
      active
        ? 'bg-primary text-white shadow-md shadow-primary/10'
        : 'border border-white/70 bg-white/60 text-text-dark/70 hover:bg-white'
    }`;

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
      <div className="mb-6 flex items-center justify-between">
        <BackLink href={`/${kioskId ? `?kiosk=${encodeURIComponent(kioskId)}` : ''}`} />
      </div>

      <PageHeader
        icon={LayoutTemplate}
        title={<>টেমপ্লেট</>}
      />

      {/* Search + filters */}
      <div className="mb-6 space-y-3">
        <div className="relative mx-auto max-w-xl">
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="টেমপ্লেট খুঁজুন (যেমন: ছুটির আবেদন)"
            aria-label="টেমপ্লেট খুঁজুন"
            className="input-field !pl-11"
          />
          <Search
            className="absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-primary-dark opacity-75"
            aria-hidden
          />
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            aria-pressed={category === ''}
            onClick={() => { setCategory(''); setSubcategory(''); setPage(1); }}
            className={chipClass(category === '')}
          >
            সব টেমপ্লেট
          </button>
          {categories.map((c) => {
            const count = countsByCategory[c.category] ?? c.count;
            return (
              <button
                key={c.category}
                type="button"
                aria-pressed={category === c.category}
                onClick={() => { setCategory(c.category); setSubcategory(''); setPage(1); }}
                className={chipClass(category === c.category)}
              >
                {categoryLabel(c.category)}
                {typeof count === 'number' ? ` (${count})` : ''}
              </button>
            );
          })}
          <label className="sr-only" htmlFor="template-language">ভাষা</label>
          <select
            id="template-language"
            value={language}
            onChange={(e) => { setLanguage(e.target.value); setPage(1); }}
            className="input-field !w-auto rounded-2xl text-sm font-bold"
          >
            <option value="">সব ভাষা</option>
            {LANGUAGE_OPTIONS.map((l) => (
              <option key={l.value} value={l.value}>{l.label}</option>
            ))}
          </select>
        </div>

        {/* Subcategory = style/theme dimension (e.g. bank-job, visiting-card) */}
        {subcategories.length > 0 && (
          <div
            className="flex flex-wrap items-center justify-center gap-1.5"
            aria-label="উপ-বিভাগ / স্টাইল"
          >
            <button
              type="button"
              aria-pressed={subcategory === ''}
              onClick={() => { setSubcategory(''); setPage(1); }}
              className={`min-h-12 rounded-full px-3.5 text-sm font-bold transition ${
                subcategory === ''
                  ? 'bg-accent text-text-dark shadow'
                  : 'bg-white/50 text-text-dark/70 hover:bg-white'
              }`}
            >
              সব স্টাইল
            </button>
            {subcategories.map((s) => (
              <button
                key={s.subcategory}
                type="button"
                aria-pressed={subcategory === s.subcategory}
                onClick={() => { setSubcategory(s.subcategory); setPage(1); }}
                className={`min-h-12 rounded-full px-3.5 text-sm font-bold transition ${
                  subcategory === s.subcategory
                    ? 'bg-accent text-text-dark shadow'
                    : 'bg-white/50 text-text-dark/70 hover:bg-white'
                }`}
              >
                {s.subcategory}
                {typeof s.count === 'number' ? ` (${s.count})` : ''}
              </button>
            ))}
          </div>
        )}
        {categoriesQuery.isError && (
          <p role="status" className="text-center text-sm font-bold text-text-dark/75">
            বিভাগের তালিকা লোড হয়নি — খুঁজে টেমপ্লেট বের করতে পারবেন।
          </p>
        )}
      </div>

      {/* Results */}
      {listQuery.isError ? (
        <div className="space-y-4">
          <ErrorNotice>
            {friendlyTemplateError(listQuery.error)}
          </ErrorNotice>
          <div className="text-center">
            <button type="button" onClick={() => listQuery.refetch()} className="btn-primary">
              আবার চেষ্টা করুন
            </button>
          </div>
        </div>
      ) : listQuery.isLoading ? (
        <p role="status" className="flex items-center justify-center gap-2 py-10 font-bold">
          <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
          টেমপ্লেট লোড হচ্ছে…
        </p>
      ) : templates.length === 0 ? (
        <EmptyState
          title={hasFilters ? 'কোনো টেমপ্লেট পাওয়া যায়নি' : 'এখনো কোনো টেমপ্লেট যোগ হয়নি'}
          body={
            hasFilters
              ? 'অন্য নামে খুঁজুন, অথবা ফিল্টার সরিয়ে সব টেমপ্লেট দেখুন।'
              : 'টেমপ্লেট যোগ হলে এখানেই দেখা যাবে। ততক্ষণে ডকুমেন্ট সার্ভিস ব্যবহার করুন।'
          }
        >
          {hasFilters ? (
            <button type="button" onClick={clearFilters} className="btn-primary mt-4">
              সব টেমপ্লেট দেখুন
            </button>
          ) : (
            <Link
              href={`/documents/cv${kioskId ? `?kiosk=${encodeURIComponent(kioskId)}` : ''}`}
              className="btn-primary mt-4"
            >
              ডকুমেন্ট সার্ভিসে যান
            </Link>
          )}
        </EmptyState>
      ) : (
        <>
          <p role="status" className="mb-4 text-center text-sm font-bold text-text-dark/75">
            মোট {total}টি টেমপ্লেট
            {listQuery.isFetching ? ' · হালনাগাদ হচ্ছে…' : ''}
          </p>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {templates.map((t) => (
              <article
                key={t.id || t.slug}
                className="glass-card group flex flex-col p-3 shadow-glass transition hover:-translate-y-0.5 hover:shadow-xl"
              >
                <Link
                  href={detailHref(t.slug)}
                  aria-label={`${t.title} — প্রিন্ট করুন`}
                  className="block rounded-2xl"
                >
                  <TemplateThumbnail template={t} />
                </Link>
                <div className="flex flex-1 flex-col px-1.5 pb-1.5 pt-3">
                  <div className="mb-1.5 flex flex-wrap gap-1.5">
                    {t.featured && (
                      <span className="badge !bg-accent font-black text-text-dark">📌 বিশেষ</span>
                    )}
                    <span className="badge">{categoryLabel(t.category)}</span>
                    {t.subcategory && <span className="badge">{t.subcategory}</span>}
                    <span className="badge">{languageLabel(t.language)}</span>
                  </div>
                  <h2 className="line-clamp-2 font-black leading-snug text-text-dark">
                    {t.title}
                  </h2>
                  {t.description && (
                    <p className="mt-1 line-clamp-2 text-sm font-medium text-text-dark/75">
                      {t.description}
                    </p>
                  )}
                  <Link href={detailHref(t.slug)} className="btn-primary mt-4 w-full !min-h-12">
                    <span>প্রিন্ট করুন</span>
                    <ArrowRight className="h-4 w-4" aria-hidden />
                  </Link>
                </div>
              </article>
            ))}
          </div>

          {totalPages > 1 && (
            <nav
              aria-label="টেমপ্লেটের পৃষ্ঠা"
              className="mt-8 flex items-center justify-center gap-3"
            >
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="btn-ghost !px-4 disabled:opacity-50"
              >
                <ChevronLeft className="h-5 w-5" aria-hidden />
                আগের
              </button>
              <span className="text-sm font-black" aria-live="polite">
                পৃষ্ঠা {page} / {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="btn-ghost !px-4 disabled:opacity-50"
              >
                পরের
                <ChevronRight className="h-5 w-5" aria-hidden />
              </button>
            </nav>
          )}
        </>
      )}
    </div>
  );
}

export default function TemplatesPage() {
  return (
    <Suspense fallback={<LoadingSpinner fullPage message="টেমপ্লেট লোড হচ্ছে…" />}>
      <TemplatesGalleryContent />
    </Suspense>
  );
}
