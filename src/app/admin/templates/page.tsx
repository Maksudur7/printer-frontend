'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Check,
  Copy,
  Download,
  Eye,
  LayoutTemplate,
  Loader2,
  Pencil,
  Pin,
  Plus,
  Power,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import TemplatePreview from '@/components/TemplatePreview';
import TemplateAssetUpload from '@/components/admin/TemplateAssetUpload';
import TemplateThumbnail from '@/components/TemplateThumbnail';
import {
  categoryLabel,
  createTemplate,
  deleteTemplate,
  duplicateTemplate,
  exportTemplates,
  extractPlaceholders,
  getTemplateCategories,
  importTemplates,
  languageLabel,
  LANGUAGE_OPTIONS,
  listTemplates,
  PAPER_OPTIONS,
  TEMPLATE_CATEGORIES,
  getTemplateById,
  setTemplateFeatured,
  slugify,
  templateToInput,
  updateTemplate,
  type Template,
  type TemplateCategory,
  type TemplateField,
  type TemplateInput,
  friendlyTemplateError,
} from '@/lib/templates';

const PAGE_LIMIT = 20;
const FIELD_TYPES = [
  { value: 'text', label: 'টেক্সট' },
  { value: 'textarea', label: 'বড় টেক্সট' },
  { value: 'date', label: 'তারিখ' },
  { value: 'number', label: 'সংখ্যা' },
  { value: 'tel', label: 'মোবাইল' },
  { value: 'email', label: 'ইমেইল' },
  { value: 'select', label: 'তালিকা থেকে বাছাই' },
  { value: 'checkbox', label: 'হ্যাঁ/না (চেকবক্স)' },
];

const emptyInput = (): TemplateInput => ({
  slug: '',
  category: 'application',
  subcategory: 'general',
  language: 'bn',
  title: '',
  description: '',
  fields: [{ key: 'applicant_name', label: 'আবেদনকারীর নাম', type: 'text', required: true, placeholder: '' }],
  body: '<h1 style="text-align:center">আবেদনপত্র</h1>\n<p>আমি {{applicant_name}}, বিনীতভাবে আবেদন করছি যে…</p>',
  style: '',
  paper: 'A4',
  orientation: 'portrait',
  margins: { top: 15, right: 15, bottom: 15, left: 15 },
  active: true,
});

/**
 * Admin template library manager. Auth is the existing admin layout
 * guard + apiClient bearer token; every write goes to /v1/templates.
 * The list uses the same GET as customers (with the admin token), so
 * if the backend hides inactive templates from that endpoint, the
 * "বন্ধ" filter below will honestly show none.
 */
export default function AdminTemplatesPage() {
  const [page, setPage] = useState(1);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const queryClient = useQueryClient();

  const [searchInput, setSearchInput] = useState('');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [language, setLanguage] = useState('');
  const [status, setStatus] = useState<'' | 'active' | 'inactive'>('');

  const [editing, setEditing] = useState<Template | 'new' | null>(null);
  const [form, setForm] = useState<TemplateInput>(emptyInput());
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [previewTemplate, setPreviewTemplate] = useState<Template | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmToggleId, setConfirmToggleId] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setQuery(searchInput.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [searchInput]);

  const categoriesQuery = useQuery({
    queryKey: ['template-categories', 'admin'],
    queryFn: () => getTemplateCategories(true),
    staleTime: 60_000,
  });
  const categories: TemplateCategory[] = categoriesQuery.data ?? [];

  const listQuery = useQuery({
    queryKey: ['admin-templates', { category, language, status, query, page }],
    queryFn: () =>
      listTemplates({
        category: category || undefined,
        language: language || undefined,
        q: query || undefined,
        page,
        limit: PAGE_LIMIT,
        includeInactive: true,
        active: status === '' ? undefined : status === 'active',
      }),
    placeholderData: (prev) => prev,
  });
  const templates = listQuery.data?.data ?? [];
  const total = listQuery.data?.total ?? 0;
  const loading = listQuery.isLoading;
  const listError = listQuery.isError
    ? friendlyTemplateError(listQuery.error)
    : '';

  const refreshAll = () => {
    queryClient.invalidateQueries({ queryKey: ['admin-templates'] });
    queryClient.invalidateQueries({ queryKey: ['templates'] });
    queryClient.invalidateQueries({ queryKey: ['template-categories'] });
    queryClient.invalidateQueries({ queryKey: ['template-detail'] });
  };
  const load = () => listQuery.refetch();

  const visible = templates;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_LIMIT));

  /* ── Form ─────────────────────────────────────────────────────────── */

  const openNew = () => {
    setEditing('new');
    setForm(emptyInput());
    setFormError('');
    setShowPreview(false);
  };

  const openEdit = async (t: Template) => {
    // List rows omit body/fields/style — fetch the full template first,
    // otherwise saving would wipe the document.
    setError('');
    setNotice('');
    setBusyId(t.id);
    try {
      const full = await getTemplateById(t.id);
      setEditing(full);
      setForm({
        ...templateToInput(full),
        fields: full.fields.length
          ? full.fields.map((f) => ({ ...f, placeholder: f.placeholder ?? '' }))
          : [],
      });
      setFormError('');
      setShowPreview(false);
    } catch (err) {
      setError(
        (err instanceof Error ? err.message : '') ||
          'টেমপ্লেটের পুরো তথ্য লোড করা যায়নি — সম্পাদনা খোলা হয়নি।',
      );
    } finally {
      setBusyId(null);
    }
  };

  const togglePreview = async (t: Template) => {
    if (previewTemplate?.id === t.id) {
      setPreviewTemplate(null);
      return;
    }
    setBusyId(t.id);
    setError('');
    try {
      setPreviewTemplate(await getTemplateById(t.id));
    } catch (err) {
      setError(
        (err instanceof Error ? err.message : '') || 'প্রিভিউ লোড করা যায়নি।',
      );
    } finally {
      setBusyId(null);
    }
  };

  const setField = (index: number, patch: Partial<TemplateField>) =>
    setForm((prev) => ({
      ...prev,
      fields: prev.fields.map((f, i) => (i === index ? { ...f, ...patch } : f)),
    }));

  const marginValue = form.margins.top;

  const bodyPlaceholders = useMemo(() => extractPlaceholders(form.body), [form.body]);
  const missingPlaceholders = bodyPlaceholders.filter(
    (key) => !form.fields.some((f) => f.key === key),
  );
  const unusedFields = form.fields.filter(
    (f) => f.key && !bodyPlaceholders.includes(f.key),
  );

  const validateForm = (): string => {
    if (form.title.trim().length < 3) return 'টেমপ্লেটের শিরোনাম অন্তত ৩ অক্ষরের দিন।';
    const slug = form.slug.trim() || slugify(form.title);
    if (!slug) return 'Slug দিন (ইংরেজি অক্ষর, সংখ্যা ও হাইফেন) — বাংলা শিরোনাম থেকে slug তৈরি হয় না।';
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
      return 'Slug শুধু ছোট ইংরেজি অক্ষর, সংখ্যা ও হাইফেন দিয়ে হবে (যেমন: leave-application)।';
    }
    if (!TEMPLATE_CATEGORIES.includes(form.category)) {
      return `বিভাগ হতে হবে: ${TEMPLATE_CATEGORIES.join(', ')}।`;
    }
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(form.subcategory.trim())) {
      return 'উপ-বিভাগ আবশ্যক, ছোট ইংরেজি অক্ষর ও হাইফেন দিয়ে (যেমন: bank-job, leave)।';
    }
    if (form.body.trim().length < 20) return 'ডকুমেন্টের মূল লেখা (body HTML) অন্তত ২০ অক্ষরের দিন।';
    const realFields = form.fields.filter((f) => f.key.trim() || f.label.trim());
    if (realFields.length === 0) return 'অন্তত একটি তথ্যের ঘর (field) যোগ করুন।';
    const keys = new Set<string>();
    for (const f of realFields) {
      if (!/^[a-z][a-z0-9_]*$/.test(f.key.trim())) {
        return `ঘরের key "${f.key}" ঠিক নয় — ছোট ইংরেজি অক্ষর দিয়ে শুরু, শুধু অক্ষর/সংখ্যা/_ হবে (যেমন: applicant_name)।`;
      }
      if (keys.has(f.key.trim())) return `ঘরের key "${f.key}" দুইবার আছে — প্রতিটি key আলাদা হতে হবে।`;
      keys.add(f.key.trim());
      if (!f.label.trim()) return `"${f.key}" ঘরের লেবেল দিন।`;
      if (f.type === 'select' && !(f.options ?? []).some((o) => o.trim())) {
        return `"${f.key}" তালিকা-ঘরের জন্য অপশন দিন (কমা দিয়ে আলাদা করে)।`;
      }
    }
    if (missingPlaceholders.length > 0) {
      return `মূল লেখার ${missingPlaceholders.map((k) => `{{${k}}}`).join(', ')}-এর জন্য ঘর তৈরি করুন — নইলে সার্ভার সংরক্ষণ করবে না।`;
    }
    return '';
  };

  const save = async () => {
    const problem = validateForm();
    if (problem) {
      setFormError(problem);
      return;
    }
    const input: TemplateInput = {
      ...form,
      slug: form.slug.trim() || slugify(form.title),
      title: form.title.trim(),
      category: form.category.trim(),
      subcategory: form.subcategory.trim(),
      description: form.description?.trim() ?? '',
      style: form.style?.trim() ?? '',
      ...(form.font?.trim() ? { font: form.font.trim() } : {}),
      fields: form.fields
        .filter((f) => f.key.trim() || f.label.trim())
        .map((f) => ({
          key: f.key.trim(),
          label: f.label.trim(),
          type: f.type,
          required: Boolean(f.required),
          placeholder: f.placeholder?.trim() || undefined,
          ...(f.type === 'select'
            ? { options: (f.options ?? []).map((o) => o.trim()).filter(Boolean) }
            : {}),
        })),
    };
    setSaving(true);
    setFormError('');
    setError('');
    setNotice('');
    try {
      if (editing === 'new') {
        await createTemplate(input);
        setNotice(`"${input.title}" টেমপ্লেট তৈরি হয়েছে।`);
      } else if (editing) {
        await updateTemplate(editing.id, input);
        setNotice(`"${input.title}" টেমপ্লেট হালনাগাদ হয়েছে।`);
      }
      setEditing(null);
      refreshAll();
    } catch (err) {
      setFormError(
        (err instanceof Error ? err.message : '') ||
          'টেমপ্লেট সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।',
      );
    } finally {
      setSaving(false);
    }
  };

  /* ── Row actions ──────────────────────────────────────────────────── */

  const act = async (t: Template, action: 'duplicate' | 'toggle' | 'delete' | 'pin') => {
    if (busyId) return;
    setBusyId(t.id);
    setError('');
    setNotice('');
    try {
      if (action === 'duplicate') {
        const copy = await duplicateTemplate(t.id);
        setNotice(
          `"${t.title}"-এর কপি তৈরি হয়েছে${copy.slug ? ` (/${copy.slug})` : ''}। কপিটি বন্ধ (ড্রাফট) অবস্থায় এই তালিকাতেই আছে — সম্পাদনা করে চালু করুন।`,
        );
      } else if (action === 'pin') {
        await setTemplateFeatured(t.id, !t.featured);
        setNotice(
          t.featured
            ? `"${t.title}"-এর পিন সরানো হয়েছে।`
            : `"${t.title}" পিন করা হয়েছে — কাস্টমারের তালিকায় সবার আগে দেখা যাবে।`,
        );
      } else if (action === 'toggle') {
        await updateTemplate(t.id, { active: !t.active });
        setNotice(
          t.active
            ? `"${t.title}" বন্ধ করা হয়েছে — কাস্টমার আর দেখতে পাবে না, তবে এই তালিকায় বন্ধ অবস্থায় থাকবে।`
            : `"${t.title}" চালু করা হয়েছে।`,
        );
      } else {
        await deleteTemplate(t.id);
        setConfirmDeleteId(null);
        if (editing !== 'new' && editing?.id === t.id) setEditing(null);
        setNotice(`"${t.title}" মুছে ফেলা হয়েছে।`);
      }
      refreshAll();
    } catch (err) {
      setError(
        (err instanceof Error ? err.message : '') ||
          'কাজটি করা যায়নি। তালিকা রিফ্রেশ করে আবার চেষ্টা করুন।',
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleExport = async () => {
    setExporting(true);
    setError('');
    setNotice('');
    try {
      const payload = await exportTemplates();
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `smartprint-templates-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setNotice('সব টেমপ্লেট JSON ফাইলে এক্সপোর্ট হয়েছে।');
    } catch (err) {
      setError(
        (err instanceof Error ? err.message : '') || 'এক্সপোর্ট করা যায়নি।',
      );
    } finally {
      setExporting(false);
    }
  };

  const handleImportFile = async (file: File) => {
    setImporting(true);
    setError('');
    setNotice('');
    try {
      const text = await file.text();
      let payload: unknown;
      try {
        payload = JSON.parse(text);
      } catch {
        throw new Error('ফাইলটি সঠিক JSON নয় — এক্সপোর্ট করা ফাইলটিই বেছে নিন।');
      }
      const result = await importTemplates(payload);
      setNotice(
        `ইমপোর্ট সম্পন্ন: ${result.imported}টি (নতুন ${result.created}, হালনাগাদ ${result.updated})` +
          (result.failed
            ? ` — ${result.failed}টি ব্যর্থ${result.errors[0]?.slug ? ` (যেমন: ${result.errors[0].slug}: ${result.errors[0].errors[0] ?? ''})` : ''}।`
            : '।'),
      );
      setPage(1);
      refreshAll();
    } catch (err) {
      setError(
        (err instanceof Error ? err.message : '') || 'ইমপোর্ট করা যায়নি।',
      );
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const sampleValues = (fields: TemplateField[]) =>
    Object.fromEntries(fields.map((f) => [f.key, f.label || f.key]));

  return (
    <div className="mx-auto w-full max-w-6xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-black">
            <LayoutTemplate className="h-7 w-7 text-primary-dark" aria-hidden />
            টেমপ্লেট
          </h1>
          <p className="mt-1 font-medium opacity-70">
            আবেদন / চিঠি / দলিলের টেমপ্লেট তৈরি, সম্পাদনা ও চালু-বন্ধ করুন। চালু টেমপ্লেটই কাস্টমার দেখতে পায়।
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={refreshAll}
            disabled={loading}
            className="flex min-h-12 items-center gap-2 rounded-2xl bg-white/70 px-4 font-black disabled:opacity-50"
          >
            <RefreshCw className={`h-5 w-5 ${loading ? 'animate-spin' : ''}`} aria-hidden />
            রিফ্রেশ
          </button>
          <button
            type="button"
            onClick={handleExport}
            disabled={exporting}
            className="flex min-h-12 items-center gap-2 rounded-2xl bg-white/70 px-4 font-black disabled:opacity-50"
          >
            <Download className="h-5 w-5" aria-hidden />
            {exporting ? 'এক্সপোর্ট হচ্ছে…' : 'এক্সপোর্ট JSON'}
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={importing}
            className="flex min-h-12 items-center gap-2 rounded-2xl bg-white/70 px-4 font-black disabled:opacity-50"
          >
            <Upload className="h-5 w-5" aria-hidden />
            {importing ? 'ইমপোর্ট হচ্ছে…' : 'ইমপোর্ট JSON'}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            aria-label="টেমপ্লেট JSON ফাইল বেছে নিন"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) handleImportFile(file);
            }}
          />
          <button type="button" onClick={openNew} className="btn-primary">
            <Plus className="h-5 w-5" aria-hidden />
            নতুন টেমপ্লেট
          </button>
        </div>
      </div>

      {notice && (
        <p role="status" className="mt-4 rounded-2xl bg-secondary/30 p-4 font-bold text-primary-dark">
          {notice}
        </p>
      )}
      {(error || listError) && (
        <div role="alert" className="mt-4 rounded-2xl bg-red-100 p-4 font-bold text-red-800">
          {error || listError}
          <button
            type="button"
            onClick={load}
            className="ml-2 min-h-12 rounded-xl bg-white px-4 font-black underline"
          >
            আবার চেষ্টা করুন
          </button>
        </div>
      )}

      <TemplateAssetUpload
        onPublished={(text) => {
          setNotice(text);
          setError('');
          refreshAll();
        }}
      />

      {/* ── Create / edit form ─────────────────────────────────────── */}
      {editing && (
        <section
          aria-label={editing === 'new' ? 'নতুন টেমপ্লেট' : 'টেমপ্লেট সম্পাদনা'}
          className="glass-card mt-6 space-y-4 p-5 sm:p-6"
        >
          <div className="flex items-center justify-between gap-3">
            <h2 className="section-title">
              {editing === 'new' ? 'নতুন টেমপ্লেট তৈরি' : `সম্পাদনা: ${editing.title}`}
            </h2>
            <button
              type="button"
              onClick={() => setEditing(null)}
              aria-label="ফর্ম বন্ধ করুন"
              className="flex min-h-12 min-w-12 items-center justify-center rounded-2xl bg-white/70"
            >
              <X className="h-5 w-5" aria-hidden />
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="tpl-title" className="field-label">শিরোনাম *</label>
              <input
                id="tpl-title"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="যেমন: ছুটির আবেদনপত্র"
                className="input-field"
              />
            </div>
            <div>
              <label htmlFor="tpl-slug" className="field-label">Slug (URL) *</label>
              <input
                id="tpl-slug"
                value={form.slug}
                onChange={(e) => setForm({ ...form, slug: e.target.value })}
                placeholder="leave-application"
                className="input-field"
              />
              <p className="hint">কাস্টমার লিংক: /templates/{form.slug.trim() || slugify(form.title) || '…'}</p>
            </div>
            <div>
              <label htmlFor="tpl-category" className="field-label">বিভাগ (category) *</label>
              <select
                id="tpl-category"
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="input-field"
              >
                {TEMPLATE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {categoryLabel(c)} ({c})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="tpl-subcategory" className="field-label">উপ-বিভাগ / স্টাইল *</label>
              <input
                id="tpl-subcategory"
                value={form.subcategory ?? ''}
                onChange={(e) => setForm({ ...form, subcategory: e.target.value })}
                placeholder="bank-job / leave / visiting-card"
                className="input-field"
              />
            </div>
            <div>
              <label htmlFor="tpl-language" className="field-label">ভাষা</label>
              <select
                id="tpl-language"
                value={form.language}
                onChange={(e) => setForm({ ...form, language: e.target.value })}
                className="input-field"
              >
                {LANGUAGE_OPTIONS.map((l) => (
                  <option key={l.value} value={l.value}>{l.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="tpl-paper" className="field-label">পেপার</label>
              <div className="flex gap-2">
                <select
                  id="tpl-paper"
                  value={form.paper}
                  onChange={(e) => setForm({ ...form, paper: e.target.value })}
                  className="input-field"
                >
                  {PAPER_OPTIONS.map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
                <select
                  aria-label="পেপারের দিক"
                  value={form.orientation}
                  onChange={(e) => setForm({ ...form, orientation: e.target.value })}
                  className="input-field"
                >
                  <option value="portrait">লম্বালম্বি</option>
                  <option value="landscape">আড়াআড়ি</option>
                </select>
              </div>
            </div>
            <div>
              <label htmlFor="tpl-margins" className="field-label">মার্জিন (mm, সব দিকে)</label>
              <input
                id="tpl-margins"
                type="number"
                min={0}
                max={60}
                value={marginValue}
                onChange={(e) =>
                  setForm({
                    ...form,
                    margins: (() => {
                      const v = Math.min(60, Math.max(0, Number(e.target.value) || 0));
                      return { top: v, right: v, bottom: v, left: v };
                    })(),
                  })
                }
                className="input-field"
              />
            </div>
            <div>
              <label htmlFor="tpl-font" className="field-label">ফন্ট (ঐচ্ছিক)</label>
              <input
                id="tpl-font"
                value={form.font ?? ''}
                onChange={(e) => setForm({ ...form, font: e.target.value })}
                placeholder="Hind Siliguri"
                className="input-field"
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="tpl-description" className="field-label">বিবরণ</label>
              <input
                id="tpl-description"
                value={form.description ?? ''}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="কাস্টমার কার্ডে যা দেখা যাবে"
                className="input-field"
              />
            </div>
          </div>

          {/* Fields builder */}
          <div>
            <h3 className="section-title mb-1">তথ্যের ঘর (fields)</h3>
            <p className="hint mb-3">
              প্রতিটি ঘরের key মূল লেখায় {'{{key}}'} আকারে বসবে। কাস্টমার এই ঘরগুলোই পূরণ করবে।
            </p>
            <div className="space-y-3">
              {form.fields.map((f, i) => (
                <div
                  key={i}
                  className="grid gap-2 rounded-2xl bg-white/50 p-3 sm:grid-cols-[1fr_1fr_auto_auto_auto]"
                >
                  <div>
                    <label htmlFor={`field-key-${i}`} className="field-label">key</label>
                    <input
                      id={`field-key-${i}`}
                      value={f.key}
                      onChange={(e) => setField(i, { key: e.target.value })}
                      placeholder="applicantName"
                      className="input-field"
                    />
                  </div>
                  <div>
                    <label htmlFor={`field-label-${i}`} className="field-label">লেবেল</label>
                    <input
                      id={`field-label-${i}`}
                      value={f.label}
                      onChange={(e) => setField(i, { label: e.target.value })}
                      placeholder="আবেদনকারীর নাম"
                      className="input-field"
                    />
                  </div>
                  <div>
                    <label htmlFor={`field-type-${i}`} className="field-label">ধরন</label>
                    <select
                      id={`field-type-${i}`}
                      value={f.type}
                      onChange={(e) => setField(i, { type: e.target.value })}
                      className="input-field !w-auto"
                    >
                      {FIELD_TYPES.map((t) => (
                        <option key={t.value} value={t.value}>{t.label}</option>
                      ))}
                    </select>
                  </div>
                  <label className="flex min-h-12 items-center gap-2 self-end font-bold">
                    <input
                      type="checkbox"
                      checked={Boolean(f.required)}
                      onChange={(e) => setField(i, { required: e.target.checked })}
                      className="h-5 w-5"
                    />
                    আবশ্যক
                  </label>
                  <button
                    type="button"
                    aria-label={`ঘর ${i + 1} মুছুন`}
                    onClick={() =>
                      setForm((prev) => ({
                        ...prev,
                        fields: prev.fields.filter((_, j) => j !== i),
                      }))
                    }
                    className="flex min-h-12 min-w-12 items-center justify-center self-end rounded-2xl bg-red-50 text-red-700"
                  >
                    <Trash2 className="h-5 w-5" aria-hidden />
                  </button>
                  <div className="sm:col-span-5">
                    <label htmlFor={`field-placeholder-${i}`} className="field-label">
                      উদাহরণ / placeholder
                    </label>
                    <input
                      id={`field-placeholder-${i}`}
                      value={f.placeholder ?? ''}
                      onChange={(e) => setField(i, { placeholder: e.target.value })}
                      placeholder="যেমন: মোঃ রহিম উদ্দিন"
                      className="input-field"
                    />
                  </div>
                  {f.type === 'select' && (
                    <div className="sm:col-span-5">
                      <label htmlFor={`field-options-${i}`} className="field-label">
                        অপশন (কমা দিয়ে আলাদা করুন) *
                      </label>
                      <input
                        id={`field-options-${i}`}
                        value={(f.options ?? []).join(', ')}
                        onChange={(e) =>
                          setField(i, { options: e.target.value.split(',') })
                        }
                        placeholder="ঢাকা, চট্টগ্রাম, খুলনা"
                        className="input-field"
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={() =>
                setForm((prev) => ({
                  ...prev,
                  fields: [
                    ...prev.fields,
                    { key: '', label: '', type: 'text', required: false, placeholder: '' },
                  ],
                }))
              }
              className="btn-ghost mt-3"
            >
              <Plus className="h-5 w-5" aria-hidden />
              ঘর যোগ করুন
            </button>
          </div>

          {/* Body + style */}
          <div>
            <label htmlFor="tpl-body" className="field-label">
              মূল লেখা (body HTML) *
            </label>
            <textarea
              id="tpl-body"
              value={form.body}
              onChange={(e) => setForm({ ...form, body: e.target.value })}
              rows={10}
              spellCheck={false}
              className="input-field font-mono text-sm"
            />
            {form.fields.some((f) => f.key.trim()) && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                <span className="text-sm font-bold text-text-dark/75">ঘর বসান:</span>
                {form.fields
                  .filter((f) => f.key.trim())
                  .map((f) => (
                    <button
                      key={f.key}
                      type="button"
                      onClick={() =>
                        setForm((prev) => ({
                          ...prev,
                          body: `${prev.body}{{${f.key.trim()}}}`,
                        }))
                      }
                      className="min-h-12 rounded-xl bg-white/70 px-3 font-mono text-sm font-bold"
                    >
                      {`{{${f.key.trim()}}}`}
                    </button>
                  ))}
              </div>
            )}
            {missingPlaceholders.length > 0 && (
              <p role="alert" className="error-text">
                মূল লেখায় আছে কিন্তু ঘর তৈরি হয়নি:{' '}
                {missingPlaceholders.map((k) => `{{${k}}}`).join(', ')} — ঘর তৈরি না
                করলে সংরক্ষণ হবে না।
              </p>
            )}
            {unusedFields.length > 0 && (
              <p className="hint">
                ঘর আছে কিন্তু মূল লেখায় বসানো হয়নি:{' '}
                {unusedFields.map((f) => f.key).join(', ')}
              </p>
            )}
          </div>
          <div>
            <label htmlFor="tpl-style" className="field-label">স্টাইল (CSS, ঐচ্ছিক)</label>
            <textarea
              id="tpl-style"
              value={form.style ?? ''}
              onChange={(e) => setForm({ ...form, style: e.target.value })}
              rows={4}
              spellCheck={false}
              placeholder={'h1 { font-size: 18pt; }\np { text-align: justify; }'}
              className="input-field font-mono text-sm"
            />
          </div>

          <label className="flex min-h-12 items-center gap-2 font-bold">
            <input
              type="checkbox"
              checked={form.active}
              onChange={(e) => setForm({ ...form, active: e.target.checked })}
              className="h-5 w-5"
            />
            চালু রাখুন (কাস্টমার দেখতে পাবে)
          </label>

          {showPreview && (
            <div className="mx-auto max-w-xl">
              <h3 className="section-title mb-2 text-center">প্রিভিউ (নমুনা তথ্যে)</h3>
              <TemplatePreview
                template={{ ...form, title: form.title || 'টেমপ্লেট' }}
                values={sampleValues(form.fields.filter((f) => f.key.trim()))}
              />
            </div>
          )}

          {formError && (
            <div role="alert" className="rounded-2xl bg-red-100 p-4 font-bold text-red-800">
              {formError}
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={save} disabled={saving} className="btn-primary">
              {saving ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
                  সংরক্ষণ হচ্ছে…
                </>
              ) : (
                <>
                  <Check className="h-5 w-5" aria-hidden />
                  {editing === 'new' ? 'টেমপ্লেট তৈরি করুন' : 'পরিবর্তন সংরক্ষণ করুন'}
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => setShowPreview((v) => !v)}
              aria-expanded={showPreview}
              className="btn-ghost"
            >
              <Eye className="h-5 w-5" aria-hidden />
              {showPreview ? 'প্রিভিউ লুকান' : 'প্রিভিউ দেখুন'}
            </button>
            <button type="button" onClick={() => setEditing(null)} className="btn-ghost">
              বাতিল
            </button>
          </div>
        </section>
      )}

      {/* ── Filters ────────────────────────────────────────────────── */}
      <div className="mt-6 flex flex-wrap items-center gap-2">
        <div className="relative min-w-56 flex-1">
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="শিরোনাম / slug দিয়ে খুঁজুন"
            aria-label="টেমপ্লেট খুঁজুন"
            className="input-field !pl-11"
          />
          <Search
            className="absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-primary-dark opacity-75"
            aria-hidden
          />
        </div>
        <label className="sr-only" htmlFor="admin-tpl-category">বিভাগ</label>
        <select
          id="admin-tpl-category"
          value={category}
          onChange={(e) => { setCategory(e.target.value); setPage(1); }}
          className="input-field !w-auto font-bold"
        >
          <option value="">সব বিভাগ</option>
          {categories.map((c) => (
            <option key={c.category} value={c.category}>
              {categoryLabel(c.category)}
            </option>
          ))}
        </select>
        <label className="sr-only" htmlFor="admin-tpl-language">ভাষা</label>
        <select
          id="admin-tpl-language"
          value={language}
          onChange={(e) => { setLanguage(e.target.value); setPage(1); }}
          className="input-field !w-auto font-bold"
        >
          <option value="">সব ভাষা</option>
          {LANGUAGE_OPTIONS.map((l) => (
            <option key={l.value} value={l.value}>{l.label}</option>
          ))}
        </select>
        <label className="sr-only" htmlFor="admin-tpl-status">অবস্থা</label>
        <select
          id="admin-tpl-status"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value as '' | 'active' | 'inactive');
            setPage(1);
          }}
          className="input-field !w-auto font-bold"
        >
          <option value="">সব অবস্থা</option>
          <option value="active">চালু</option>
          <option value="inactive">বন্ধ / ড্রাফট</option>
        </select>
      </div>

      {/* ── List ───────────────────────────────────────────────────── */}
      {loading ? (
        <p role="status" className="mt-8 flex items-center gap-2 font-bold">
          <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
          টেমপ্লেট লোড হচ্ছে…
        </p>
      ) : visible.length === 0 && !error && !listError ? (
        <div className="glass-card mt-8 p-8 text-center">
          <LayoutTemplate className="mx-auto h-12 w-12 text-primary-dark" aria-hidden />
          <p className="mt-2 text-lg font-black">
            {total === 0 ? 'এখনো কোনো টেমপ্লেট নেই' : 'এই ফিল্টারে কোনো টেমপ্লেট নেই'}
          </p>
          <p className="font-medium opacity-70">
            {total === 0
              ? '“নতুন টেমপ্লেট” দিয়ে প্রথমটি তৈরি করুন, অথবা JSON ইমপোর্ট করুন।'
              : 'ফিল্টার বদলে আবার দেখুন।'}
          </p>
        </div>
      ) : (
        <>
          <p role="status" className="mt-4 text-sm font-bold opacity-70">
            মোট {total}টি টেমপ্লেট
          </p>
          <div className="mt-3 space-y-3">
            {visible.map((t) => (
              <article key={t.id || t.slug} className="glass-card group p-4 sm:p-5">
                <div className="flex flex-wrap items-start gap-4">
                  <div className="hidden w-36 shrink-0 sm:block">
                    <TemplateThumbnail template={t} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h2 className="flex flex-wrap items-center gap-2 text-lg font-black">
                      {t.title}
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-black ${
                          t.active
                            ? 'bg-secondary/40 text-primary-dark'
                            : 'bg-red-100 text-red-800'
                        }`}
                      >
                        {t.active ? 'চালু' : 'বন্ধ'}
                      </span>
                      {t.featured && (
                        <span className="rounded-full bg-accent px-2.5 py-0.5 text-xs font-black text-text-dark">
                          📌 পিন করা
                        </span>
                      )}
                    </h2>
                    <p className="mt-1 break-all text-sm font-medium opacity-70">
                      /templates/{t.slug} · {categoryLabel(t.category)}
                      {t.subcategory ? ` / ${t.subcategory}` : ''} ·{' '}
                      {languageLabel(t.language)} · {t.paper}{' '}
                      {String(t.orientation).toLowerCase() === 'landscape'
                        ? 'আড়াআড়ি'
                        : 'লম্বালম্বি'}{' '}
                      {typeof t.version === 'number' ? ` · v${t.version}` : ''}
                      {t.source ? ` · ${t.source}` : ''}
                    </p>
                    {t.description && (
                      <p className="mt-1 line-clamp-2 text-sm font-medium opacity-70">
                        {t.description}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      disabled={busyId === t.id}
                      onClick={() => act(t, 'pin')}
                      aria-pressed={Boolean(t.featured)}
                      className={`flex min-h-12 items-center gap-1.5 rounded-2xl px-3 font-black disabled:opacity-50 ${
                        t.featured ? 'bg-accent text-text-dark' : 'bg-white/70'
                      }`}
                    >
                      <Pin className="h-4 w-4" aria-hidden />
                      {t.featured ? 'পিন সরান' : 'পিন করুন'}
                    </button>
                    <button
                      type="button"
                      onClick={() => togglePreview(t)}
                      aria-expanded={previewTemplate?.id === t.id}
                      className="flex min-h-12 items-center gap-1.5 rounded-2xl bg-white/70 px-3 font-black"
                    >
                      <Eye className="h-4 w-4" aria-hidden /> প্রিভিউ
                    </button>
                    <button
                      type="button"
                      onClick={() => openEdit(t)}
                      className="flex min-h-12 items-center gap-1.5 rounded-2xl bg-white/70 px-3 font-black"
                    >
                      <Pencil className="h-4 w-4" aria-hidden /> সম্পাদনা
                    </button>
                    <button
                      type="button"
                      disabled={busyId === t.id}
                      onClick={() => act(t, 'duplicate')}
                      className="flex min-h-12 items-center gap-1.5 rounded-2xl bg-white/70 px-3 font-black disabled:opacity-50"
                    >
                      <Copy className="h-4 w-4" aria-hidden /> কপি
                    </button>
                    {confirmToggleId === t.id ? (
                      <>
                        <button
                          type="button"
                          disabled={busyId === t.id}
                          onClick={() => { setConfirmToggleId(null); act(t, 'toggle'); }}
                          className="flex min-h-12 items-center gap-1.5 rounded-2xl bg-amber-600 px-3 font-black text-white disabled:opacity-50"
                        >
                          <Power className="h-4 w-4" aria-hidden />
                          সত্যিই বন্ধ করুন
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmToggleId(null)}
                          className="flex min-h-12 items-center rounded-2xl bg-white/70 px-3 font-black"
                        >
                          না
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        disabled={busyId === t.id}
                        onClick={() =>
                          t.active ? setConfirmToggleId(t.id) : act(t, 'toggle')
                        }
                        className="flex min-h-12 items-center gap-1.5 rounded-2xl bg-white/70 px-3 font-black disabled:opacity-50"
                      >
                        <Power className="h-4 w-4" aria-hidden />
                        {t.active ? 'বন্ধ করুন' : 'চালু করুন'}
                      </button>
                    )}
                    {confirmDeleteId === t.id ? (
                      <>
                        <button
                          type="button"
                          disabled={busyId === t.id}
                          onClick={() => act(t, 'delete')}
                          className="flex min-h-12 items-center gap-1.5 rounded-2xl bg-red-700 px-3 font-black text-white disabled:opacity-50"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden /> সত্যিই মুছুন
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="flex min-h-12 items-center rounded-2xl bg-white/70 px-3 font-black"
                        >
                          না
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        disabled={busyId === t.id}
                        onClick={() => setConfirmDeleteId(t.id)}
                        className="flex min-h-12 items-center gap-1.5 rounded-2xl bg-red-50 px-3 font-black text-red-700 disabled:opacity-50"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden /> মুছুন
                      </button>
                    )}
                  </div>
                </div>
                {previewTemplate?.id === t.id && (
                  <div className="mx-auto mt-4 max-w-xl">
                    <TemplatePreview
                      template={previewTemplate}
                      values={sampleValues(previewTemplate.fields)}
                    />
                  </div>
                )}
              </article>
            ))}
          </div>

          {totalPages > 1 && (
            <nav aria-label="টেমপ্লেটের পৃষ্ঠা" className="mt-6 flex items-center justify-center gap-3">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="btn-ghost !px-4 disabled:opacity-50"
              >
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
              </button>
            </nav>
          )}
        </>
      )}
    </div>
  );
}
