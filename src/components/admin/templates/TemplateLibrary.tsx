'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft, ChevronLeft, ChevronRight, Copy, Download, Eye, EyeOff, LayoutTemplate, MoreHorizontal,
  Pencil, Plus, Search, Star, Trash2,
} from 'lucide-react';
import TemplateThumbnail, { retryWhenBusy } from '@/components/TemplateThumbnail';
import { TemplateCollection, TemplateShelf, TileSkeletons, type GalleryView } from '@/components/gallery/TemplateCollection';
import { AdminPage, Badge, btn, Empty, field, QueryError } from '@/components/admin/kit';
import { ConfirmDialog, Modal } from '@/components/admin/Modal';
import { DesignImportModal } from './DesignImportModal';
import { DESIGN_GROUPS, DESIGN_SUBCATEGORIES, orderDesignSubs } from '@/lib/designCatalog';
import { DocumentImportModal, DOCUMENT_CATEGORIES } from './DocumentImportModal';
import {
  deleteTemplate, duplicateTemplate, exportTemplates, getTemplateCategories, listTemplates,
  setTemplateFeatured, updateTemplate, type Template,
} from '@/lib/templates';
import { toast } from '@/lib/toast';

type Scope = 'design' | 'documents';
type Status = 'all' | 'active' | 'inactive';

const DOC_CATS = DOCUMENT_CATEGORIES.map((c) => c.value).join(',');
const PAGE_SIZE = 24;

const subLabel = (t: Template) =>
  DESIGN_SUBCATEGORIES.find((s) => s.value === t.subcategory)?.label ??
  DOCUMENT_CATEGORIES.find((c) => c.value === t.category)?.label ??
  (t.subcategory || t.category);

function useDebounced<T>(value: T, ms = 300) {
  const [v, setV] = useState(value);
  useEffect(() => { const id = setTimeout(() => setV(value), ms); return () => clearTimeout(id); }, [value, ms]);
  return v;
}

function CardMenu({ t, onEdit, onDelete, onDuplicate, onToggleActive, onToggleFeatured }: {
  t: Template; onEdit: () => void; onDelete: () => void; onDuplicate: () => void;
  onToggleActive: () => void; onToggleFeatured: () => void;
}) {
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const open = pos !== null;
  const close = () => setPos(null);
  // Drawn on <body> at fixed coordinates so a scrolling row cannot clip it.
  const toggle = () => {
    const r = trigger.current?.getBoundingClientRect();
    if (open || !r) return close();
    const width = 192;
    const height = 232;
    setPos({
      top: r.bottom + height + 8 > window.innerHeight ? Math.max(8, r.top - height - 4) : r.bottom + 4,
      left: Math.min(window.innerWidth - width - 8, Math.max(8, r.right - width)),
    });
  };
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', onKey);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
    };
  }, [open]);
  const item = 'flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm text-text-dark hover:bg-ink-50';
  const run = (fn: () => void) => () => { close(); fn(); };
  return (
    <>
      <button ref={trigger} type="button" className={`${btn.icon} shadow-sm`} aria-label={`${t.title} — আরও`} aria-expanded={open} onClick={toggle}>
        <MoreHorizontal className="h-4 w-4" aria-hidden />
      </button>
      {pos && createPortal(
        <>
          <button type="button" aria-label="বন্ধ" className="fixed inset-0 z-[60] cursor-default" onClick={close} />
          <div className="fixed z-[61] w-48 overflow-hidden rounded-lg border border-ink-100 bg-white py-1 shadow-lg" style={pos}>
            <button type="button" className={item} onClick={run(onEdit)}><Pencil className="h-4 w-4 text-ink-400" aria-hidden />সেটিংস</button>
            <button type="button" className={item} onClick={run(onToggleActive)}>
              {t.active ? <EyeOff className="h-4 w-4 text-ink-400" aria-hidden /> : <Eye className="h-4 w-4 text-ink-400" aria-hidden />}
              {t.active ? 'গ্রাহকদের থেকে লুকান' : 'গ্রাহকদের দেখান'}
            </button>
            <button type="button" className={item} onClick={run(onToggleFeatured)}>
              <Star className="h-4 w-4 text-ink-400" aria-hidden />{t.featured ? 'প্রথমে দেখানো বন্ধ' : 'প্রথমে দেখান'}
            </button>
            <button type="button" className={item} onClick={run(onDuplicate)}><Copy className="h-4 w-4 text-ink-400" aria-hidden />কপি করুন</button>
            <div className="my-1 border-t border-ink-100" />
            <button type="button" className={`${item} !text-red-700 hover:!bg-red-50`} onClick={run(onDelete)}><Trash2 className="h-4 w-4" aria-hidden />মুছুন</button>
          </div>
        </>,
        document.body,
      )}
    </>
  );
}

function SettingsModal({ t, scope, onClose, onSaved }: { t: Template | null; scope: Scope; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({ title: '', description: '', subcategory: '', category: '', language: 'bn' });
  useEffect(() => {
    if (t) setForm({ title: t.title, description: t.description ?? '', subcategory: t.subcategory ?? '', category: t.category, language: t.language });
  }, [t]);
  const save = useMutation({
    mutationFn: () => updateTemplate(t!.id, {
      title: form.title.trim(), description: form.description, subcategory: form.subcategory,
      category: form.category, language: form.language,
    }),
    onSuccess: () => { toast.success('সংরক্ষিত হয়েছে'); onSaved(); onClose(); },
  });
  return (
    <Modal
      open={!!t}
      onClose={onClose}
      title="টেমপ্লেট সেটিংস"
      footer={
        <>
          <button type="button" className={btn.secondary} onClick={onClose}>বাতিল</button>
          <button type="button" className={btn.primary} disabled={form.title.trim().length < 3 || save.isPending} onClick={() => save.mutate()}>
            {save.isPending ? 'সংরক্ষণ…' : 'সংরক্ষণ'}
          </button>
        </>
      }
    >
      {t && (
        <div className="grid gap-4 sm:grid-cols-[180px_1fr]">
          <div className="self-start overflow-hidden rounded-lg border border-ink-100"><TemplateThumbnail template={t} admin /></div>
          <div className="space-y-4">
            <div>
              <label htmlFor="s-title" className={field.label}>নাম</label>
              <input id="s-title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className={field.input} />
            </div>
            <div>
              <label htmlFor="s-desc" className={field.label}>বর্ণনা</label>
              <input id="s-desc" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className={field.input} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              {scope === 'design' ? (
                <div>
                  <label htmlFor="s-sub" className={field.label}>ধরন</label>
                  <select id="s-sub" value={form.subcategory} onChange={(e) => setForm({ ...form, subcategory: e.target.value })} className={field.input}>
                    {!DESIGN_SUBCATEGORIES.some((s) => s.value === form.subcategory) && <option value={form.subcategory}>{form.subcategory}</option>}
                    {DESIGN_SUBCATEGORIES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                  </select>
                </div>
              ) : (
                <div>
                  <label htmlFor="s-cat" className={field.label}>বিভাগ</label>
                  <select id="s-cat" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className={field.input}>
                    {DOCUMENT_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                  </select>
                </div>
              )}
              <div>
                <label htmlFor="s-lang" className={field.label}>ভাষা</label>
                <select id="s-lang" value={form.language} onChange={(e) => setForm({ ...form, language: e.target.value })} className={field.input}>
                  <option value="bn">বাংলা</option>
                  <option value="en">English</option>
                </select>
              </div>
            </div>
            <p className={field.hint}>{t.paper} · {t.fields.filter((f) => f.type !== 'style').length}টি ঘর · slug: {t.slug}</p>
          </div>
        </div>
      )}
    </Modal>
  );
}

/**
 * Admin template library — one component, two independent routes:
 *  /admin/templates/design     → category "design" (cards, banners, …)
 *  /admin/templates/documents  → cv / application / letter / legal / official
 */
export function TemplateLibrary({ scope }: { scope: Scope }) {
  const qc = useQueryClient();
  const [q, setQ] = useState('');
  const [sub, setSub] = useState('');
  const [status, setStatus] = useState<Status>('all');
  const [page, setPage] = useState(1);
  const [importOpen, setImportOpen] = useState(false);
  const [editing, setEditing] = useState<Template | null>(null);
  const [deleting, setDeleting] = useState<Template | null>(null);
  // Design only: one kind (e.g. admission form) opened with "সব দেখুন".
  const [kind, setKind] = useState('');
  const search = useDebounced(q);

  useEffect(() => setPage(1), [search, sub, status, kind]);

  const design = scope === 'design';
  const group = design ? DESIGN_GROUPS.find((g) => g.id === sub) : undefined;
  // Browsing shows one row per kind; searching or filtering shows a grid.
  const shelves = !search && status === 'all' && (design ? !kind : !sub);
  const category = design ? 'design' : sub || DOC_CATS;
  const list = useQuery({
    enabled: !shelves,
    queryKey: ['admin', 'templates', scope, search, sub, kind, status, page],
    queryFn: () => listTemplates({
      category,
      subcategory: design ? kind || group?.subs.join(',') : undefined,
      q: search, page, limit: PAGE_SIZE, includeInactive: true,
      active: status === 'all' ? undefined : status === 'active',
    }),
    placeholderData: keepPreviousData,
  });
  const categories = useQuery({
    queryKey: ['admin', 'templates', scope, 'categories'],
    queryFn: () => getTemplateCategories(true),
    staleTime: 60_000,
    ...retryWhenBusy,
  });
  const shelfList = design
    ? orderDesignSubs(categories.data?.find((c) => c.category === 'design')?.subcategories.map((x) => x.subcategory) ?? [])
        .filter((v) => !group || group.subs.includes(v))
        .map((v) => ({ id: v, label: DESIGN_SUBCATEGORIES.find((s) => s.value === v)?.label ?? v, params: { category: 'design', subcategory: v } }))
    : DOCUMENT_CATEGORIES.filter((c) => categories.data?.some((x) => x.category === c.value))
        .map((c) => ({ id: c.value, label: c.label, params: { category: c.value, subcategory: undefined } }));
  const openShelf = (id: string) => {
    if (design) setKind(id); else setSub(id);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const pickFilter = (value: string) => { setSub(value); setKind(''); };

  const refresh = () => qc.invalidateQueries({ queryKey: ['admin', 'templates', scope] });
  const onChanged = (msg: string) => () => {
    toast.success(msg);
    refresh();
    // The sheets themselves did not change: mark stale, refetch on next view.
    qc.invalidateQueries({ queryKey: ['template-admin'], refetchType: 'none' });
  };
  const toggleActive = useMutation({
    mutationFn: (t: Template) => updateTemplate(t.id, { active: !t.active }),
    onSuccess: onChanged('অবস্থা বদলানো হয়েছে'),
  });
  const toggleFeatured = useMutation({
    mutationFn: (t: Template) => setTemplateFeatured(t.id, !t.featured),
    onSuccess: onChanged('সংরক্ষিত হয়েছে'),
  });
  const duplicate = useMutation({
    mutationFn: (t: Template) => duplicateTemplate(t.id),
    onSuccess: onChanged('কপি তৈরি হয়েছে (খসড়া)'),
  });
  const remove = useMutation({
    mutationFn: (t: Template) => deleteTemplate(t.id),
    onSuccess: () => { toast.success('মুছে ফেলা হয়েছে'); setDeleting(null); refresh(); },
  });

  const exportAll = async () => {
    try {
      const data = await exportTemplates();
      const href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
      Object.assign(document.createElement('a'), { href, download: `smartprint-templates-${new Date().toISOString().slice(0, 10)}.json` }).click();
      URL.revokeObjectURL(href);
    } catch (e) { toast.error(e); }
  };

  const filters = scope === 'design'
    ? [{ value: '', label: 'সব' }, ...DESIGN_GROUPS.map((g) => ({ value: g.id, label: g.label }))]
    : [{ value: '', label: 'সব' }, ...DOCUMENT_CATEGORIES];
  const total = list.data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const view: GalleryView = {
    admin: true,
    suspended: !!editing || !!deleting,
    meta: (t) => `${subLabel(t)} · ${t.language === 'en' ? 'EN' : 'বাংলা'}`,
    badges: (t) => (!t.active || t.featured) && (
      <>
        {!t.active && <Badge tone="warn">খসড়া</Badge>}
        {t.featured && <Badge tone="info"><Star className="mr-1 h-3 w-3" aria-hidden />প্রথমে</Badge>}
      </>
    ),
    menu: (t) => (
      <CardMenu
        t={t}
        onEdit={() => setEditing(t)}
        onDelete={() => setDeleting(t)}
        onDuplicate={() => duplicate.mutate(t)}
        onToggleActive={() => toggleActive.mutate(t)}
        onToggleFeatured={() => toggleFeatured.mutate(t)}
      />
    ),
    actions: (t) => (
      <>
        <button type="button" className={btn.primary} onClick={() => setEditing(t)}><Pencil className="h-4 w-4" aria-hidden />সেটিংস</button>
        <button type="button" className={btn.secondary} disabled={toggleActive.isPending} onClick={() => toggleActive.mutate(t)}>
          {t.active ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}
          {t.active ? 'গ্রাহকদের থেকে লুকান' : 'গ্রাহকদের দেখান'}
        </button>
        <button type="button" className={btn.secondary} disabled={toggleFeatured.isPending} onClick={() => toggleFeatured.mutate(t)}>
          <Star className={`h-4 w-4 ${t.featured ? 'fill-current text-amber-600' : ''}`} aria-hidden />
          {t.featured ? 'প্রথমে দেখানো বন্ধ' : 'প্রথমে দেখান'}
        </button>
        <button type="button" className={btn.secondary} disabled={duplicate.isPending} onClick={() => duplicate.mutate(t)}><Copy className="h-4 w-4" aria-hidden />কপি করুন</button>
        <button type="button" className={btn.danger} onClick={() => setDeleting(t)}><Trash2 className="h-4 w-4" aria-hidden />মুছুন</button>
      </>
    ),
  };

  return (
    <AdminPage
      wide
      title={scope === 'design' ? 'ডিজাইন টেমপ্লেট' : 'ডকুমেন্ট টেমপ্লেট'}
      description={scope === 'design'
        ? 'ভিজিটিং কার্ড, আইডি কার্ড, পোস্টার, ব্যানার — Figma বা Canva থেকে SVG ইমপোর্ট করুন, গ্রাহক নিজের মতো সাজিয়ে প্রিন্ট করবেন।'
        : 'সিভি, আবেদনপত্র, চিঠি ও দলিল — গ্রাহক ফর্ম পূরণ করবেন, লাইভ প্রিভিউ দেখে প্রিন্ট করবেন।'}
      actions={
        <>
          <button type="button" className={btn.secondary} onClick={exportAll}><Download className="h-4 w-4" aria-hidden /> এক্সপোর্ট</button>
          <button type="button" className={btn.primary} onClick={() => setImportOpen(true)}>
            <Plus className="h-4 w-4" aria-hidden /> {scope === 'design' ? 'ডিজাইন ইমপোর্ট' : 'টেমপ্লেট ইমপোর্ট'}
          </button>
        </>
      }
    >
      <div className="space-y-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <label className="relative block min-w-0 flex-1 sm:max-w-sm">
          <span className="sr-only">খুঁজুন</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" aria-hidden />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="নাম দিয়ে খুঁজুন" className={`${field.input} pl-9`} />
        </label>
        <select value={status} onChange={(e) => setStatus(e.target.value as Status)} className={`${field.input} sm:ml-auto sm:!w-48`} aria-label="অবস্থা">
          <option value="all">সব অবস্থা</option>
          <option value="active">গ্রাহকরা দেখছেন</option>
          <option value="inactive">খসড়া / লুকানো</option>
        </select>
      </div>
      <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 scrollbar-none">
        {filters.map((f) => (
          <button
            key={f.value || 'all'}
            type="button"
            onClick={() => pickFilter(f.value)}
            className={`min-h-9 shrink-0 whitespace-nowrap rounded-lg px-3 text-sm font-medium transition ${
              sub === f.value ? 'bg-text-dark text-white' : 'bg-white text-ink-600 ring-1 ring-inset ring-ink-200 hover:bg-ink-50'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>
      </div>

      {!shelves && list.error && <QueryError error={list.error} onRetry={() => list.refetch()} />}
      {shelves && categories.error && <QueryError error={categories.error} onRetry={() => categories.refetch()} />}

      {design && kind && !search && status === 'all' && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <button type="button" onClick={() => setKind('')} className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-primary-dark hover:underline">
            <ArrowLeft className="h-4 w-4" aria-hidden /> সব ধরন
          </button>
          <h2 className="text-lg font-semibold text-text-dark">{DESIGN_SUBCATEGORIES.find((s) => s.value === kind)?.label ?? kind}</h2>
        </div>
      )}

      {shelves ? (
        categories.isPending ? <TileSkeletons layout="row" />
        : categories.error ? null
        : shelfList.length === 0 ? (
          <div className="rounded-xl border border-ink-100 bg-white">
            <Empty
              icon={LayoutTemplate}
              title={sub ? 'কিছু পাওয়া যায়নি' : 'এখনো কোনো টেমপ্লেট নেই'}
              body={sub ? 'ফিল্টার বদলে দেখুন।' : 'প্রথম টেমপ্লেটটি ইমপোর্ট করুন।'}
              action={<button type="button" className={btn.primary} onClick={() => setImportOpen(true)}><Plus className="h-4 w-4" aria-hidden /> ইমপোর্ট</button>}
            />
          </div>
        ) : (
          <div className="space-y-8">
            {shelfList.map((shelf) => (
              <TemplateShelf
                key={shelf.id}
                title={shelf.label}
                view={view}
                queryKey={['admin', 'templates', scope, 'shelf', shelf.id]}
                params={{ ...shelf.params, includeInactive: true }}
                onMore={() => openShelf(shelf.id)}
              />
            ))}
          </div>
        )
      ) : list.isPending ? (
        <TileSkeletons />
      ) : list.error ? null : (list.data?.data.length ?? 0) === 0 ? (
        <div className="rounded-xl border border-ink-100 bg-white">
          <Empty icon={LayoutTemplate} title="কিছু পাওয়া যায়নি" body="ফিল্টার বদলে দেখুন।" />
        </div>
      ) : (
        <>
          <TemplateCollection
            items={list.data!.data}
            view={view}
            className={`transition-opacity ${list.isPlaceholderData ? 'opacity-60' : ''}`}
          />

          <div className="flex items-center justify-between text-sm text-ink-500">
            <span>মোট {total.toLocaleString('bn-BD')}টি</span>
            <div className="flex items-center gap-2">
              <button type="button" className={btn.icon} disabled={page <= 1} onClick={() => setPage((p) => p - 1)} aria-label="আগের পাতা"><ChevronLeft className="h-4 w-4" aria-hidden /></button>
              <span className="tabular-nums">{page} / {pages}</span>
              <button type="button" className={btn.icon} disabled={page >= pages} onClick={() => setPage((p) => p + 1)} aria-label="পরের পাতা"><ChevronRight className="h-4 w-4" aria-hidden /></button>
            </div>
          </div>
        </>
      )}

      {scope === 'design'
        ? <DesignImportModal open={importOpen} onClose={() => setImportOpen(false)} onSaved={refresh} />
        : <DocumentImportModal open={importOpen} onClose={() => setImportOpen(false)} onSaved={refresh} />}

      <SettingsModal t={editing} scope={scope} onClose={() => setEditing(null)} onSaved={refresh} />

      <ConfirmDialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && remove.mutate(deleting)}
        busy={remove.isPending}
        danger
        title="টেমপ্লেটটি মুছে ফেলবেন?"
        confirmLabel="হ্যাঁ, মুছুন"
        body={<>«{deleting?.title}» আর গ্রাহকরা দেখতে পাবেন না। আগের অর্ডারগুলো ঠিক থাকবে।</>}
      />
    </AdminPage>
  );
}
