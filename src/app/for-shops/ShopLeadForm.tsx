'use client';

import { useState, type FormEvent } from 'react';
import { CheckCircle2, Loader2 } from 'lucide-react';
import { apiClient } from '@/lib/apiClient';
import { trackEvent } from '@/lib/analytics';
import { isBdPhone, normalizePhone } from '@/lib/phoneSearch';

const FIELDS = [
  { key: 'shopName', label: 'দোকানের নাম', autoComplete: 'organization', max: 120 },
  { key: 'ownerName', label: 'আপনার নাম', autoComplete: 'name', max: 120 },
  { key: 'phone', label: 'মোবাইল নম্বর', autoComplete: 'tel', max: 20 },
  { key: 'area', label: 'এলাকা (থানা, জেলা)', autoComplete: 'address-level2', max: 200 },
] as const;
type Key = (typeof FIELDS)[number]['key'];
const EMPTY: Record<Key, string> = { shopName: '', ownerName: '', phone: '', area: '' };

export default function ShopLeadForm() {
  const [form, setForm] = useState(EMPTY);
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<Partial<Record<Key, string>>>({});
  const [state, setState] = useState<'idle' | 'sending' | 'done'>('idle');
  const [failure, setFailure] = useState('');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (state === 'sending') return;
    const wrong: Partial<Record<Key, string>> = {};
    for (const { key, label } of FIELDS) {
      if (form[key].trim().length < 2) wrong[key] = `${label} লিখুন`;
    }
    if (!wrong.phone && !isBdPhone(normalizePhone(form.phone))) wrong.phone = '১১ সংখ্যার মোবাইল নম্বর লিখুন, যেমন 017XXXXXXXX';
    setErrors(wrong);
    const first = FIELDS.find((f) => wrong[f.key]);
    if (first) { document.getElementById(`lead-${first.key}`)?.focus(); return; }
    setState('sending'); setFailure('');
    try {
      await apiClient.post('/v1/shop-leads', { ...form, phone: normalizePhone(form.phone), note });
      trackEvent('shop_lead');
      setState('done');
    } catch (err) {
      setFailure(err instanceof Error ? err.message : 'পাঠানো যায়নি। আবার চেষ্টা করুন।');
      setState('idle');
    }
  };

  if (state === 'done') {
    return (
      <div role="status" className="rounded-xl bg-primary/10 p-5 text-center">
        <CheckCircle2 className="mx-auto h-10 w-10 text-primary-dark" aria-hidden />
        <p className="mt-2 text-lg font-semibold">আপনার তথ্য পেয়েছি</p>
        <p className="mt-1 text-sm">আমরা {form.phone} নম্বরে ফোন করব।</p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      {FIELDS.map(({ key, label, autoComplete, max }) => (
        <div key={key}>
          <label htmlFor={`lead-${key}`} className="mb-1 block text-sm font-semibold">{label}</label>
          <input
            id={`lead-${key}`} value={form[key]} maxLength={max} autoComplete={autoComplete}
            inputMode={key === 'phone' ? 'tel' : undefined}
            onChange={(e) => setForm({ ...form, [key]: e.target.value })}
            aria-invalid={!!errors[key]} aria-describedby={errors[key] ? `lead-${key}-error` : undefined}
            className="input-field w-full"
          />
          {errors[key] && <p id={`lead-${key}-error`} className="mt-1 text-sm font-medium text-red-700">{errors[key]}</p>}
        </div>
      ))}
      <div>
        <label htmlFor="lead-note" className="mb-1 block text-sm font-semibold">কী কী প্রিন্টার আছে? (না লিখলেও হবে)</label>
        <textarea id="lead-note" value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={500} className="input-field w-full" />
      </div>
      {failure && <p role="alert" className="rounded-lg bg-red-100 p-3 font-medium text-red-800">{failure}</p>}
      <button type="submit" disabled={state === 'sending'} className="btn-primary min-h-14 w-full text-lg">
        {state === 'sending' && <Loader2 className="h-5 w-5 animate-spin" aria-hidden />} আমাকে ফোন করুন
      </button>
    </form>
  );
}
