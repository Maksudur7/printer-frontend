'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight, FileText, LayoutGrid, Palette, Search } from 'lucide-react';
import { BackLink, ErrorNotice } from '@/components/ui';
import TemplateThumbnail, { retryWhenBusy } from '@/components/TemplateThumbnail';
import { TEMPLATE_KINDS, type TemplateKind } from '@/lib/templateKinds';
import { friendlyTemplateError, listTemplatePicks } from '@/lib/templates';
import { TemplateCollection, TileSkeletons, type GalleryView } from './TemplateCollection';

type Scope = keyof typeof TEMPLATE_KINDS;
/** Same page with these settings, keeping the shop. */
export type GalleryLink = (settings: Record<string, string>) => string;

/** "What do you need?": a few big buttons instead of thousands of designs. */
export function StartScreen({ scope, link, kq }: { scope: Scope; link: GalleryLink; kq: string }) {
  const router = useRouter();
  const [q, setQ] = useState('');
  const search = (e: FormEvent) => {
    e.preventDefault();
    if (q.trim()) router.push(link({ all: '1', q: q.trim() }));
  };
  const design = scope === 'design';
  const Other = design ? FileText : Palette;

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-6 sm:py-8">
      <BackLink href={`/${kq}`} />
      <h1 className="page-title mt-5">কী লাগবে?</h1>

      <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {TEMPLATE_KINDS[scope].map(({ id, label, icon: Icon }) => (
          <li key={id}>
            <Link href={link({ kind: id })}
              className="flex h-full min-h-28 flex-col items-center justify-center gap-2 rounded-2xl bg-white p-3 text-center font-semibold text-text-dark ring-1 ring-ink-200 transition hover:ring-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
              <Icon className="h-8 w-8 text-primary-dark" aria-hidden />
              {label}
            </Link>
          </li>
        ))}
      </ul>

      <form onSubmit={search} role="search" className="mt-6 flex gap-2">
        <label className="min-w-0 flex-1">
          <span className="sr-only">অন্য কিছু খুঁজুন</span>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} className="input-field"
            placeholder={design ? 'অন্য কিছু? যেমন: মেনু, ক্যালেন্ডার' : 'অন্য কিছু? যেমন: অভিযোগ, নোটিশ'} />
        </label>
        <button type="submit" aria-label="খুঁজুন" className="btn-primary min-h-12 shrink-0 px-5">
          <Search className="h-5 w-5" aria-hidden />
        </button>
      </form>

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Link href={link({ all: '1' })} className="btn-ghost min-h-12">
          <LayoutGrid className="h-5 w-5" aria-hidden /> {design ? 'সব ডিজাইন দেখুন' : 'সব ফর্ম দেখুন'}
        </Link>
        <Link href={`${design ? '/templates' : '/design'}${kq}`} className="btn-ghost min-h-12">
          <Other className="h-5 w-5" aria-hidden /> {design ? 'সিভি বা আবেদন লাগবে' : 'কার্ড বা ব্যানার লাগবে'}
        </Link>
      </div>
    </div>
  );
}

/** Six hand-picked designs, the first one put forward for people who do not
 *  want to compare. */
export function PicksScreen({ kind, link, view }: { kind: TemplateKind; link: GalleryLink; view: GalleryView }) {
  const [language, setLanguage] = useState<'bn' | 'en'>('bn');
  const picks = useQuery({
    queryKey: ['gallery-picks', kind.id, language],
    queryFn: () => listTemplatePicks(kind.id, language),
    staleTime: 5 * 60_000,
    ...retryWhenBusy,
  });
  const [first, ...rest] = picks.data ?? [];

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:py-8">
      <BackLink href={link({})} label="কী লাগবে?" />
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <h1 className="page-title">{kind.label}</h1>
        <div role="group" aria-label="কোন ভাষায়" className="flex rounded-xl bg-white p-1 ring-1 ring-ink-200">
          {(['bn', 'en'] as const).map((l) => (
            <button key={l} type="button" aria-pressed={language === l} onClick={() => setLanguage(l)}
              className={`min-h-12 rounded-lg px-4 font-semibold ${language === l ? 'bg-primary text-white' : 'text-ink-600'}`}>
              {l === 'bn' ? 'বাংলা' : 'English'}
            </button>
          ))}
        </div>
      </div>

      {picks.isError ? (
        <div className="mt-4"><ErrorNotice onRetry={() => picks.refetch()}>{friendlyTemplateError(picks.error)}</ErrorNotice></div>
      ) : picks.isPending ? (
        <div className="mt-4"><TileSkeletons /></div>
      ) : !first ? (
        <p className="mt-4 rounded-2xl bg-white p-4 font-medium">এই ভাষায় এখনো কিছু নেই। অন্য ভাষা বেছে নিন।</p>
      ) : (
        <>
          <section aria-label="আমাদের পরামর্শ" className="mt-4 rounded-2xl bg-white p-4 ring-2 ring-primary sm:flex sm:items-center sm:gap-6">
            <div className="mx-auto w-full max-w-60 shrink-0 overflow-hidden rounded-lg ring-1 ring-ink-200 sm:mx-0">
              <TemplateThumbnail template={first} />
            </div>
            <div className="mt-4 min-w-0 flex-1 sm:mt-0">
              <h2 className="text-xl font-semibold text-text-dark">বুঝতে পারছেন না? এটা নিন</h2>
              <p className="mt-1 text-ink-600">{first.title}</p>
              <Link href={view.href!(first)} className="btn-primary mt-4 min-h-14 w-full sm:w-auto sm:px-8">এটা নিয়ে শুরু করুন</Link>
            </div>
          </section>
          {rest.length > 0 && (
            <>
              <h2 className="mt-8 text-lg font-semibold text-text-dark">বাছাই করা আরও {rest.length.toLocaleString('bn-BD')}টি</h2>
              <TemplateCollection items={rest} view={view} className="mt-3" />
            </>
          )}
        </>
      )}

      <Link href={link({ kind: kind.id, all: '1' })} className="btn-ghost mt-8 min-h-14 w-full">
        আরও দেখুন <ChevronRight className="h-5 w-5" aria-hidden />
      </Link>
    </div>
  );
}
