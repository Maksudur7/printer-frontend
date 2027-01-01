'use client';

import { useMemo, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { FileUp, ImageIcon, Type, UploadCloud } from 'lucide-react';
import TemplatePreview from '@/components/TemplatePreview';
import { Alert } from '@/components/feedback/Alert';
import { Modal } from '@/components/admin/Modal';
import { btn, field } from '@/components/admin/kit';
import { defaultDesignValues, importDesignSvg, type ImportedDesign } from '@/lib/designSvg';
import { createTemplate, slugify } from '@/lib/templates';
import { toast } from '@/lib/toast';
import { DESIGN_SUBCATEGORIES } from '@/lib/designCatalog';


const SIZE_PRESETS = [
  { id: 'auto', label: 'ফাইলের মাপ অনুযায়ী', mm: null },
  { id: 'card', label: 'ভিজিটিং কার্ড — 3.5 × 2 ইঞ্চি', mm: { widthMm: 88.9, heightMm: 50.8 } },
  { id: 'idcard', label: 'আইডি কার্ড — 54 × 86 মিমি', mm: { widthMm: 54, heightMm: 86 } },
  { id: 'a5', label: 'A5 — 148 × 210 মিমি', mm: { widthMm: 148, heightMm: 210 } },
  { id: 'a4', label: 'A4 — 210 × 297 মিমি', mm: { widthMm: 210, heightMm: 297 } },
  { id: 'a3', label: 'A3 পোস্টার — 297 × 420 মিমি', mm: { widthMm: 297, heightMm: 420 } },
] as const;

/** What the picture is meant to be, when the file only knows pixels. */
const SUBCATEGORY_SIZE: Record<string, (typeof SIZE_PRESETS)[number]['id']> = {
  'visiting-card': 'card',
  'id-card-student': 'idcard',
  'id-card-office': 'idcard',
  'id-card-member': 'idcard',
};
const CARD_SHAPE_TOLERANCE = 0.08;

const longToShort = (d: { widthMm: number; heightMm: number }) =>
  Math.max(d.widthMm, d.heightMm) / Math.min(d.widthMm, d.heightMm);

/**
 * Figma / Canva SVG import. The file is parsed in the browser: text
 * layers become editable text, large images become photo slots, size
 * is set to an exact print size. The admin sees the result before
 * saving and can rename what customers will see.
 */
export function DesignImportModal({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [svgText, setSvgText] = useState('');
  const [preset, setPreset] = useState<(typeof SIZE_PRESETS)[number]['id']>('auto');
  const [design, setDesign] = useState<ImportedDesign | null>(null);
  const [parseError, setParseError] = useState('');
  const [title, setTitle] = useState('');
  const [subcategory, setSubcategory] = useState('visiting-card');
  const [language, setLanguage] = useState('bn');
  const [labels, setLabels] = useState<Record<string, string>>({});
  const [active, setActive] = useState(false);
  const [dragOver, setDragOver] = useState(false);

  const reset = () => {
    setFile(null); setSvgText(''); setDesign(null); setParseError(''); setTitle('');
    setLabels({}); setPreset('auto'); setActive(false);
  };
  const close = () => { reset(); onClose(); };

  const parse = async (text: string, presetId = preset, sub = subcategory) => {
    setParseError('');
    try {
      let result = await importDesignSvg(text);
      // A card is charged as a card, so a card-shaped file is printed at card
      // size even when its pixels work out to a much bigger sheet.
      const card = SIZE_PRESETS.find((p) => p.id === SUBCATEGORY_SIZE[sub])?.mm;
      const wanted = SIZE_PRESETS.find((p) => p.id === presetId)?.mm
        ?? (card && Math.abs(longToShort(result) / longToShort(card) - 1) <= CARD_SHAPE_TOLERANCE ? card : null);
      if (wanted) {
        // Keep the file's own direction: a wide design stays wide.
        const turn = (result.widthMm > result.heightMm) !== (wanted.widthMm > wanted.heightMm);
        result = await importDesignSvg(text, turn
          ? { widthMm: wanted.heightMm, heightMm: wanted.widthMm } : wanted);
      }
      setDesign(result);
      setLabels(Object.fromEntries(result.layers.map((l) => [l.key, l.label])));
    } catch (e) {
      setDesign(null);
      setParseError(e instanceof Error ? e.message : 'ফাইলটি পড়া যায়নি।');
    }
  };

  const pick = async (f: File | undefined) => {
    if (!f) return;
    if (!/\.svg$/i.test(f.name) && f.type !== 'image/svg+xml') {
      setParseError('শুধু SVG ফাইল দিন (Figma: Export → SVG, Canva: Download → SVG)।');
      return;
    }
    if (f.size > 25 * 1024 * 1024) { setParseError('ফাইলটি ২৫MB-এর বেশি বড়।'); return; }
    setFile(f);
    if (!title) setTitle(f.name.replace(/\.svg$/i, '').replace(/[_-]+/g, ' '));
    const text = await f.text();
    setSvgText(text);
    await parse(text);
  };

  const previewTemplate = useMemo(() => design && ({
    title, body: design.body, style: design.style, paper: design.paper,
    orientation: design.orientation, margins: { top: 0, right: 0, bottom: 0, left: 0 }, font: 'Hind Siliguri',
  }), [design, title]);
  const previewValues = useMemo(() => (design ? defaultDesignValues(design.fields) : {}), [design]);

  const save = useMutation({
    mutationFn: async () => {
      if (!design) throw new Error('আগে একটি SVG ফাইল দিন।');
      const fields = design.fields.map((f) => {
        const base = f.key.split('__')[0];
        const label = labels[base]?.trim();
        if (!label) return f;
        return f.key === base ? { ...f, label } : { ...f, label: `${label} — ${f.label.split(' — ').pop()}` };
      });
      const slugBase = slugify(title) || `design-${subcategory}`;
      return createTemplate({
        slug: `${slugBase}-${Date.now().toString(36)}`.slice(0, 150),
        category: 'design',
        subcategory,
        language,
        title: title.trim(),
        description: `${design.widthMm} × ${design.heightMm} মিমি`,
        fields,
        body: design.body,
        style: design.style,
        paper: design.paper,
        orientation: design.orientation,
        margins: { top: 0, right: 0, bottom: 0, left: 0 },
        font: 'Hind Siliguri',
        active,
        featured: false,
      } as Parameters<typeof createTemplate>[0]);
    },
    onSuccess: () => {
      toast.success('ডিজাইন যোগ হয়েছে', active ? 'গ্রাহকরা এখন এটি দেখতে পাবেন।' : 'খসড়া হিসেবে রাখা হয়েছে।');
      onSaved();
      close();
    },
  });

  const textLayers = design?.layers.filter((l) => l.kind === 'text') ?? [];
  const photoLayers = design?.layers.filter((l) => l.kind === 'image') ?? [];
  const canSave = Boolean(design && title.trim().length >= 3 && !save.isPending);

  return (
    <Modal
      open={open}
      onClose={close}
      size="xl"
      title="ডিজাইন ইমপোর্ট (Figma / Canva)"
      description="SVG ফাইল দিন — লেখা আর ছবিগুলো স্বয়ংক্রিয়ভাবে গ্রাহকের জন্য সম্পাদনযোগ্য হবে।"
      footer={
        <>
          <button type="button" className={btn.secondary} onClick={close}>বাতিল</button>
          <button type="button" className={btn.primary} disabled={!canSave} onClick={() => save.mutate()}>
            {save.isPending ? 'সংরক্ষণ হচ্ছে…' : 'ডিজাইন সংরক্ষণ'}
          </button>
        </>
      }
    >
      {!design ? (
        <div className="space-y-4">
          <label
            onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => { e.preventDefault(); setDragOver(false); pick(e.dataTransfer.files[0]); }}
            className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-14 text-center transition ${
              dragOver ? 'border-primary bg-primary/5' : 'border-ink-200 hover:border-ink-300 hover:bg-ink-50/50'
            }`}
          >
            <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary-dark">
              <UploadCloud className="h-6 w-6" aria-hidden />
            </span>
            <span className="mt-4 text-sm font-semibold text-text-dark">SVG ফাইল এখানে টেনে আনুন, অথবা ক্লিক করে বেছে নিন</span>
            <span className="mt-1 text-xs text-ink-500">সর্বোচ্চ ২৫MB · ছবিগুলো স্বয়ংক্রিয়ভাবে ছোট করা হবে</span>
            <input type="file" accept=".svg,image/svg+xml" className="sr-only" onChange={(e) => pick(e.target.files?.[0])} />
          </label>
          {parseError && <Alert tone="error">{parseError}</Alert>}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-lg border border-ink-100 p-4">
              <p className="text-sm font-semibold text-text-dark">Figma থেকে</p>
              <p className="mt-1 text-xs leading-5 text-ink-500">Frame সিলেক্ট করুন → Export → SVG। লেখার layer-এর নাম (যেমন «নাম», «মোবাইল») গ্রাহক ফর্মে লেবেল হিসেবে দেখাবে।</p>
            </div>
            <div className="rounded-lg border border-ink-100 p-4">
              <p className="text-sm font-semibold text-text-dark">Canva থেকে</p>
              <p className="mt-1 text-xs leading-5 text-ink-500">Share → Download → SVG। Canva অনেক সময় লেখাকে আকৃতিতে বদলে দেয় — তখন লেখা সম্পাদনযোগ্য হবে না।</p>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
          <div className="space-y-3">
            <div className="flex items-center justify-center rounded-xl bg-ink-50 p-6">
              <div className="w-full max-w-lg bg-white shadow-sm ring-1 ring-ink-100">
                {previewTemplate && <TemplatePreview template={previewTemplate} values={previewValues} />}
              </div>
            </div>
            <p className="flex items-center gap-2 text-xs text-ink-500">
              <FileUp className="h-3.5 w-3.5" aria-hidden /> {file?.name} · {design.widthMm} × {design.heightMm} মিমি
              <button type="button" onClick={reset} className="ml-auto font-medium text-primary-dark hover:underline">অন্য ফাইল</button>
            </p>
            {design.warnings.map((w) => <Alert key={w} tone="warning">{w}</Alert>)}
          </div>

          <div className="space-y-4">
            <div>
              <label htmlFor="d-title" className={field.label}>নাম</label>
              <input id="d-title" value={title} onChange={(e) => setTitle(e.target.value)} className={field.input} placeholder="যেমন: আধুনিক ভিজিটিং কার্ড" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="d-sub" className={field.label}>ধরন</label>
                <select id="d-sub" value={subcategory} onChange={(e) => { setSubcategory(e.target.value); if (svgText) parse(svgText, preset, e.target.value); }} className={field.input}>
                  {DESIGN_SUBCATEGORIES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="d-lang" className={field.label}>ভাষা</label>
                <select id="d-lang" value={language} onChange={(e) => setLanguage(e.target.value)} className={field.input}>
                  <option value="bn">বাংলা</option>
                  <option value="en">English</option>
                </select>
              </div>
            </div>
            <div>
              <label htmlFor="d-size" className={field.label}>প্রিন্টের মাপ</label>
              <select
                id="d-size"
                value={preset}
                onChange={(e) => { const id = e.target.value as typeof preset; setPreset(id); parse(svgText, id); }}
                className={field.input}
              >
                {SIZE_PRESETS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
              </select>
              <p className={field.hint}>{design ? `প্রিন্ট হবে ${design.widthMm} × ${design.heightMm} মিমি মাপে।` : 'ডিজাইনটি এই মাপে হুবহু প্রিন্ট হবে।'}</p>
            </div>

            <div>
              <p className={field.label}>গ্রাহক যা বদলাতে পারবেন ({design.layers.length})</p>
              <ul className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
                {[...textLayers, ...photoLayers].map((l) => (
                  <li key={l.key} className="flex items-center gap-2">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-ink-50 text-ink-500">
                      {l.kind === 'text' ? <Type className="h-4 w-4" aria-hidden /> : <ImageIcon className="h-4 w-4" aria-hidden />}
                    </span>
                    <input
                      aria-label="লেবেল"
                      value={labels[l.key] ?? ''}
                      onChange={(e) => setLabels((m) => ({ ...m, [l.key]: e.target.value }))}
                      className={`${field.input} !min-h-8 !text-xs`}
                    />
                  </li>
                ))}
              </ul>
            </div>

            <label className="flex items-center gap-2.5 text-sm text-text-dark">
              <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} className="h-4 w-4 accent-[var(--color-primary)]" />
              সংরক্ষণের পরই গ্রাহকদের দেখান
            </label>
          </div>
        </div>
      )}
    </Modal>
  );
}
