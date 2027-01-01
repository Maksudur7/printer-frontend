'use client';

import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { FileCode2, Files, UploadCloud } from 'lucide-react';
import { Alert } from '@/components/feedback/Alert';
import { Modal } from '@/components/admin/Modal';
import { btn, field } from '@/components/admin/kit';
import {
  extractPlaceholders, importTemplates, slugify, uploadTemplateAsset, type TemplateField,
} from '@/lib/templates';
import { toast } from '@/lib/toast';

export const DOCUMENT_CATEGORIES = [
  { value: 'cv', label: 'সিভি / রেজিউমে' },
  { value: 'application', label: 'আবেদনপত্র' },
  { value: 'letter', label: 'চিঠি' },
  { value: 'legal', label: 'আইনি দলিল' },
  { value: 'official', label: 'অফিসিয়াল' },
];

type Mode = 'single' | 'bulk';

/**
 * Document templates: one HTML file with {{placeholders}} (each becomes
 * a form field automatically), or a bulk JSON library export.
 */
export function DocumentImportModal({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: () => void }) {
  const [mode, setMode] = useState<Mode>('single');
  const [file, setFile] = useState<File | null>(null);
  const [placeholders, setPlaceholders] = useState<string[]>([]);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('cv');
  const [subcategory, setSubcategory] = useState('general');
  const [language, setLanguage] = useState('bn');
  const [paper, setPaper] = useState('A4');
  const [error, setError] = useState('');

  const close = () => {
    setFile(null); setPlaceholders([]); setTitle(''); setError('');
    onClose();
  };

  const pick = async (f: File | undefined) => {
    setError('');
    if (!f) return;
    const isJson = /\.json$/i.test(f.name);
    const isHtml = /\.html?$/i.test(f.name);
    if (mode === 'bulk' ? !isJson : !(isHtml || isJson)) {
      setError(mode === 'bulk' ? 'এক্সপোর্ট করা .json ফাইল দিন।' : '.html বা .json ফাইল দিন।');
      return;
    }
    setFile(f);
    if (mode === 'single') {
      const text = await f.text();
      setPlaceholders(extractPlaceholders(text));
      if (!title) setTitle(f.name.replace(/\.(html?|json)$/i, '').replace(/[_-]+/g, ' '));
    }
  };

  const save = useMutation({
    mutationFn: async () => {
      if (!file) throw new Error('আগে একটি ফাইল দিন।');
      if (mode === 'bulk') {
        let payload: unknown;
        try { payload = JSON.parse(await file.text()); } catch { throw new Error('JSON ফাইলটি পড়া যাচ্ছে না।'); }
        return { bulk: await importTemplates(payload) };
      }
      const fields: TemplateField[] = placeholders.map((key) => ({
        key, label: key.replace(/_/g, ' '), type: /address|details|summary|body/.test(key) ? 'textarea' : 'text',
        required: false, placeholder: '',
      }));
      await uploadTemplateAsset({
        file, title: title.trim(), slug: `${slugify(title) || category}-${Date.now().toString(36)}`,
        category, subcategory: slugify(subcategory) || 'general', language, description: '',
        paper, orientation: 'portrait', fields, active: false, featured: false,
      });
      return { bulk: null };
    },
    onSuccess: ({ bulk }) => {
      if (bulk) {
        toast.success('ইমপোর্ট সম্পন্ন', `নতুন ${bulk.created}টি (খসড়া), আপডেট ${bulk.updated}টি${bulk.failed ? `, ব্যর্থ ${bulk.failed}টি` : ''}`);
      } else {
        toast.success('খসড়া হিসেবে রাখা হয়েছে', `${title} — যাচাই করে «গ্রাহকদের দেখান» চাপুন।`);
      }
      onSaved();
      close();
    },
  });

  const canSave = Boolean(file && (mode === 'bulk' || title.trim().length >= 3) && !save.isPending);

  return (
    <Modal
      open={open}
      onClose={close}
      size="lg"
      title="ডকুমেন্ট টেমপ্লেট ইমপোর্ট"
      description="সিভি, আবেদনপত্র, চিঠি বা দলিলের টেমপ্লেট যোগ করুন। নতুন টেমপ্লেট খসড়া হিসেবে থাকে; আপনি দেখালে তবেই গ্রাহক পাবেন।"
      footer={
        <>
          <button type="button" className={btn.secondary} onClick={close}>বাতিল</button>
          <button type="button" className={btn.primary} disabled={!canSave} onClick={() => save.mutate()}>
            {save.isPending ? 'ইমপোর্ট হচ্ছে…' : 'ইমপোর্ট করুন'}
          </button>
        </>
      }
    >
      <div className="space-y-5">
        <div className="grid grid-cols-2 gap-2 rounded-lg bg-ink-50 p-1">
          {([
            ['single', FileCode2, 'একটি টেমপ্লেট (HTML)'],
            ['bulk', Files, 'অনেকগুলো (JSON)'],
          ] as const).map(([m, Icon, label]) => (
            <button
              key={m}
              type="button"
              onClick={() => { setMode(m); setFile(null); setError(''); }}
              className={`flex min-h-9 items-center justify-center gap-2 rounded-md text-sm font-medium transition ${
                mode === m ? 'bg-white text-text-dark shadow-sm' : 'text-ink-500 hover:text-text-dark'
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden /> {label}
            </button>
          ))}
        </div>

        <label className="flex cursor-pointer items-center gap-4 rounded-xl border-2 border-dashed border-ink-200 px-5 py-6 transition hover:border-ink-300 hover:bg-ink-50/50">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary-dark">
            <UploadCloud className="h-5 w-5" aria-hidden />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold text-text-dark">{file ? file.name : 'ফাইল বেছে নিন'}</span>
            <span className="block text-xs leading-5 text-ink-500">
              {mode === 'single'
                ? 'HTML-এ {{full_name}}, {{phone}}-এর মতো জায়গাগুলো গ্রাহকের ফর্মের ঘর হবে।'
                : '«সব এক্সপোর্ট» থেকে পাওয়া JSON — একই slug থাকলে আপডেট হবে।'}
            </span>
          </span>
          <input type="file" accept={mode === 'bulk' ? '.json' : '.html,.htm,.json'} className="sr-only" onChange={(e) => pick(e.target.files?.[0])} />
        </label>

        {error && <Alert tone="error">{error}</Alert>}

        {mode === 'single' && file && (
          <>
            {placeholders.length > 0 ? (
              <Alert tone="info" title={`${placeholders.length}টি ঘর পাওয়া গেছে`}>
                {placeholders.slice(0, 12).join(', ')}{placeholders.length > 12 ? ' …' : ''}
              </Alert>
            ) : (
              <Alert tone="warning">ফাইলে কোনো {'{{ঘর}}'} নেই — গ্রাহক কিছু লিখতে পারবেন না, শুধু প্রিন্ট করতে পারবেন।</Alert>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label htmlFor="doc-title" className={field.label}>নাম</label>
                <input id="doc-title" value={title} onChange={(e) => setTitle(e.target.value)} className={field.input} />
              </div>
              <div>
                <label htmlFor="doc-cat" className={field.label}>বিভাগ</label>
                <select id="doc-cat" value={category} onChange={(e) => setCategory(e.target.value)} className={field.input}>
                  {DOCUMENT_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="doc-sub" className={field.label}>উপবিভাগ</label>
                <input id="doc-sub" value={subcategory} onChange={(e) => setSubcategory(e.target.value)} className={field.input} placeholder="যেমন: bank-job" />
              </div>
              <div>
                <label htmlFor="doc-lang" className={field.label}>ভাষা</label>
                <select id="doc-lang" value={language} onChange={(e) => setLanguage(e.target.value)} className={field.input}>
                  <option value="bn">বাংলা</option>
                  <option value="en">English</option>
                </select>
              </div>
              <div>
                <label htmlFor="doc-paper" className={field.label}>কাগজ</label>
                <select id="doc-paper" value={paper} onChange={(e) => setPaper(e.target.value)} className={field.input}>
                  {['A4', 'Legal', 'Letter', 'A5'].map((p) => <option key={p} value={p}>{p}</option>)}
                </select>
              </div>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
