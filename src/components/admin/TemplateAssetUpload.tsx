'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, Plus, Trash2, UploadCloud } from 'lucide-react';
import {
  LANGUAGE_OPTIONS,
  PAPER_OPTIONS,
  TEMPLATE_CATEGORIES,
  categoryLabel,
  extractPlaceholders,
  slugify,
  uploadTemplateAsset,
  type TemplateField,
} from '@/lib/templates';

/**
 * Admin design-asset upload: PNG/JPG/PDF/SVG/HTML/JSON exported from
 * Figma/Canva becomes a publishable template with category, paper and
 * customer fill-in fields, with a local preview before publishing.
 *
 * Publish: POST /v1/templates/upload (multipart file + title +
 * category + paper + fields + ...). On error the form is kept and
 * the server message shown — nothing is faked as published.
 */

const ACCEPT =
  '.png,.jpg,.jpeg,.pdf,.svg,.html,.htm,.json,image/png,image/jpeg,application/pdf,image/svg+xml,text/html,application/json';
const MAX_MB = 20; // backend upload limit

type AssetKind = 'image' | 'pdf' | 'svg' | 'html' | 'json' | 'other';

function assetKind(file: File): AssetKind {
  const name = file.name.toLowerCase();
  if (file.type.startsWith('image/') && !name.endsWith('.svg')) return 'image';
  if (name.endsWith('.svg') || file.type === 'image/svg+xml') return 'svg';
  if (name.endsWith('.pdf') || file.type === 'application/pdf') return 'pdf';
  if (name.endsWith('.html') || name.endsWith('.htm') || file.type === 'text/html') return 'html';
  if (name.endsWith('.json') || file.type === 'application/json') return 'json';
  return 'other';
}

export default function TemplateAssetUpload({
  onPublished,
}: {
  onPublished: (notice: string) => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [textContent, setTextContent] = useState('');
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [category, setCategory] = useState('design');
  const [subcategory, setSubcategory] = useState('general');
  const [language, setLanguage] = useState('bn');
  const [description, setDescription] = useState('');
  const [paper, setPaper] = useState('A4');
  const [orientation, setOrientation] = useState('portrait');
  const [fields, setFields] = useState<TemplateField[]>([]);
  const [publish, setPublish] = useState(true);
  const [featured, setFeatured] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const kind = file ? assetKind(file) : null;

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const pick = async (f: File | undefined) => {
    if (!f) return;
    setError('');
    if (assetKind(f) === 'other') {
      setError('শুধু PNG, JPG, PDF, SVG, HTML বা JSON ফাইল দেওয়া যাবে।');
      return;
    }
    if (f.size > MAX_MB * 1024 * 1024) {
      setError(`ফাইল ${MAX_MB} MB-এর বেশি হতে পারবে না।`);
      return;
    }
    setFile(f);
    setPreviewUrl(URL.createObjectURL(f));
    const baseTitle = f.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim();
    if (!title) setTitle(baseTitle);
    if (!slugTouched) setSlug(slugify(baseTitle) || slugify(f.name));
    const k = assetKind(f);
    if (k === 'html' || k === 'svg' || k === 'json') {
      const text = await f.text();
      setTextContent(text);
      // Offer the {{placeholders}} already in the design as fields.
      const keys = extractPlaceholders(text);
      if (keys.length > 0) {
        setFields(
          keys.map((key) => ({ key, label: key, type: 'text', required: true, placeholder: '' })),
        );
      }
    } else {
      setTextContent('');
    }
  };

  const cleanFields = useMemo(
    () =>
      fields
        .map((f) => ({ ...f, key: f.key.trim(), label: f.label.trim() || f.key.trim() }))
        .filter((f) => f.key),
    [fields],
  );

  const handlePublish = async () => {
    if (!file || !kind) {
      setError('আগে ডিজাইনের ফাইল বেছে নিন।');
      return;
    }
    if (!title.trim() || !slug.trim() || !subcategory.trim()) {
      setError('শিরোনাম, Slug আর উপবিভাগ লাগবে।');
      return;
    }
    setPublishing(true);
    setError('');
    const meta = {
      title: title.trim(),
      slug: slug.trim().toLowerCase(),
      category,
      subcategory: subcategory.trim().toLowerCase(),
      language,
      description: description.trim(),
      paper,
      orientation,
      fields: cleanFields,
      active: publish,
      featured,
    };
    try {
      const created = await uploadTemplateAsset({ file, ...meta });
      onPublished(
        `"${created.title || meta.title}" টেমপ্লেট ${publish ? 'প্রকাশিত' : 'ড্রাফট হিসেবে সংরক্ষিত'} হয়েছে।`,
      );
      setFile(null);
      setPreviewUrl('');
      setTextContent('');
      setTitle('');
      setSlug('');
      setSlugTouched(false);
      setFields([]);
      if (fileRef.current) fileRef.current.value = '';
    } catch (err) {
      setError(
        (err instanceof Error ? err.message : '') ||
          'প্রকাশ করা যায়নি। আবার চেষ্টা করুন।',
      );
    } finally {
      setPublishing(false);
    }
  };

  return (
    <section aria-label="ডিজাইন ফাইল আপলোড" className="glass-card mt-6 space-y-4 p-5 sm:p-6">
      <h2 className="section-title flex items-center gap-2">
        <UploadCloud className="h-6 w-6 text-primary-dark" aria-hidden />
        ডিজাইন ফাইল আপলোড করে টেমপ্লেট বানান
      </h2>
      <p className="font-medium opacity-80">
        Figma বা Canva থেকে ডিজাইন Export করে PNG, JPG, PDF, SVG বা HTML ফাইল এখানে দিন।
        কাস্টমারের তথ্য বসানোর জায়গা থাকলে HTML/SVG-তে{' '}
        <code className="font-mono font-bold">{'{{নাম}}'}</code> এভাবে লিখে রাখুন — নিচে
        ফিল্ড হিসেবে যোগ হয়ে যাবে। সর্বোচ্চ {MAX_MB} MB।
      </p>

      {error && (
        <p role="alert" className="rounded-2xl bg-red-100 p-4 font-bold text-red-800">
          {error}
        </p>
      )}

      <input
        ref={fileRef}
        type="file"
        accept={ACCEPT}
        className="hidden"
        aria-label="ডিজাইন ফাইল বেছে নিন"
        onChange={(e) => pick(e.target.files?.[0])}
      />
      <button
        type="button"
        onClick={() => fileRef.current?.click()}
        className="flex min-h-16 w-full flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-primary/40 bg-white p-4 font-semibold text-primary-dark transition hover:bg-white"
      >
        <UploadCloud className="h-8 w-8" aria-hidden />
        {file ? file.name : 'PNG / JPG / PDF / SVG / HTML / JSON ফাইল বেছে নিন'}
        {file && (
          <span className="text-sm font-bold text-ink-500">
            {(file.size / 1024 / 1024).toFixed(2)} MB — বদলাতে আবার চাপুন
          </span>
        )}
      </button>

      {file && previewUrl && (
        <div aria-label="ফাইলের প্রিভিউ" className="overflow-hidden rounded-2xl border border-ink-200 bg-white">
          {(kind === 'image' || kind === 'svg') && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={previewUrl} alt="আপলোড করা ডিজাইনের প্রিভিউ" className="mx-auto max-h-96 object-contain" />
          )}
          {kind === 'pdf' && (
            <iframe src={previewUrl} title="PDF প্রিভিউ" className="h-96 w-full" />
          )}
          {kind === 'html' && (
            <iframe
              srcDoc={textContent}
              title="HTML ডিজাইনের প্রিভিউ"
              sandbox=""
              className="h-96 w-full bg-white"
            />
          )}
          {kind === 'json' && (
            <pre className="max-h-64 overflow-auto p-4 text-xs">{textContent.slice(0, 4000)}</pre>
          )}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="asset-title" className="field-label">শিরোনাম *</label>
          <input
            id="asset-title"
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              if (!slugTouched) setSlug(slugify(e.target.value));
            }}
            placeholder="যেমন: লাল ভিজিটিং কার্ড"
            className="input-field"
          />
        </div>
        <div>
          <label htmlFor="asset-slug" className="field-label">Slug (URL) *</label>
          <input
            id="asset-slug"
            value={slug}
            onChange={(e) => {
              setSlug(e.target.value);
              setSlugTouched(true);
            }}
            placeholder="red-visiting-card"
            className="input-field"
          />
        </div>
        <div>
          <label htmlFor="asset-category" className="field-label">বিভাগ</label>
          <select
            id="asset-category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="input-field"
          >
            {TEMPLATE_CATEGORIES.map((c) => (
              <option key={c} value={c}>{categoryLabel(c)}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="asset-subcategory" className="field-label">উপবিভাগ *</label>
          <input
            id="asset-subcategory"
            value={subcategory}
            onChange={(e) => setSubcategory(e.target.value)}
            placeholder="visiting-card"
            className="input-field"
          />
        </div>
        <div>
          <label htmlFor="asset-paper" className="field-label">কাগজ</label>
          <select
            id="asset-paper"
            value={paper}
            onChange={(e) => setPaper(e.target.value)}
            className="input-field"
          >
            {PAPER_OPTIONS.map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="asset-orientation" className="field-label">দিক</label>
          <select
            id="asset-orientation"
            value={orientation}
            onChange={(e) => setOrientation(e.target.value)}
            className="input-field"
          >
            <option value="portrait">লম্বালম্বি</option>
            <option value="landscape">আড়াআড়ি</option>
          </select>
        </div>
        <div>
          <label htmlFor="asset-language" className="field-label">ভাষা</label>
          <select
            id="asset-language"
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            className="input-field"
          >
            {LANGUAGE_OPTIONS.map((l) => (
              <option key={l.value} value={l.value}>{l.label}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="asset-description" className="field-label">বিবরণ</label>
          <input
            id="asset-description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="input-field"
          />
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between">
          <h3 className="font-semibold">কাস্টমার যা যা বসাবে (ফিল্ড)</h3>
          <button
            type="button"
            onClick={() =>
              setFields([...fields, { key: '', label: '', type: 'text', required: true, placeholder: '' }])
            }
            className="flex min-h-12 items-center gap-1 rounded-2xl bg-white px-3 font-semibold"
          >
            <Plus className="h-4 w-4" aria-hidden /> ফিল্ড যোগ
          </button>
        </div>
        {fields.length === 0 && (
          <p className="mt-1 font-medium text-ink-500">
            ফিল্ড না থাকলে ডিজাইন যেমন আছে তেমনই প্রিন্ট হবে।
          </p>
        )}
        <div className="mt-2 space-y-2">
          {fields.map((f, i) => (
            <div key={i} className="flex flex-wrap items-center gap-2">
              <input
                aria-label={`ফিল্ড ${i + 1}-এর key`}
                value={f.key}
                onChange={(e) =>
                  setFields(fields.map((x, j) => (j === i ? { ...x, key: e.target.value } : x)))
                }
                placeholder="key (যেমন: name)"
                className="input-field !w-40"
              />
              <input
                aria-label={`ফিল্ড ${i + 1}-এর নাম`}
                value={f.label}
                onChange={(e) =>
                  setFields(fields.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))
                }
                placeholder="কাস্টমার যা দেখবে (যেমন: আপনার নাম)"
                className="input-field min-w-48 flex-1"
              />
              <select
                aria-label={`ফিল্ড ${i + 1}-এর ধরন`}
                value={f.type}
                onChange={(e) =>
                  setFields(fields.map((x, j) => (j === i ? { ...x, type: e.target.value } : x)))
                }
                className="input-field !w-auto"
              >
                <option value="text">টেক্সট</option>
                <option value="textarea">বড় টেক্সট</option>
                <option value="tel">মোবাইল</option>
                <option value="email">ইমেইল</option>
                <option value="date">তারিখ</option>
                <option value="number">সংখ্যা</option>
              </select>
              <label className="flex min-h-12 items-center gap-2 font-bold">
                <input
                  type="checkbox"
                  checked={Boolean(f.required)}
                  onChange={(e) =>
                    setFields(fields.map((x, j) => (j === i ? { ...x, required: e.target.checked } : x)))
                  }
                  className="h-5 w-5 accent-primary"
                />
                আবশ্যক
              </label>
              <button
                type="button"
                aria-label={`ফিল্ড ${i + 1} মুছুন`}
                onClick={() => setFields(fields.filter((_, j) => j !== i))}
                className="flex min-h-12 min-w-12 items-center justify-center rounded-2xl bg-red-50 text-red-700"
              >
                <Trash2 className="h-4 w-4" aria-hidden />
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-6">
        <label className="flex min-h-12 items-center gap-2 font-semibold">
          <input
            type="checkbox"
            checked={publish}
            onChange={(e) => setPublish(e.target.checked)}
            className="h-5 w-5 accent-primary"
          />
          এখনই প্রকাশ করুন (কাস্টমার দেখতে পাবে)
        </label>
        <label className="flex min-h-12 items-center gap-2 font-semibold">
          <input
            type="checkbox"
            checked={featured}
            onChange={(e) => setFeatured(e.target.checked)}
            className="h-5 w-5 accent-primary"
          />
          পিন করে সবার আগে দেখান
        </label>
      </div>

      <button
        type="button"
        onClick={handlePublish}
        disabled={publishing || !file}
        className="btn-primary min-h-14 w-full disabled:opacity-50"
      >
        {publishing ? (
          <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
        ) : (
          <UploadCloud className="h-5 w-5" aria-hidden />
        )}
        {publishing ? 'প্রকাশ হচ্ছে…' : publish ? 'টেমপ্লেট প্রকাশ করুন' : 'ড্রাফট সংরক্ষণ করুন'}
      </button>
      {!file && <p className="font-medium">আগে উপরে ডিজাইনের ফাইল বেছে নিন।</p>}
    </section>
  );
}
