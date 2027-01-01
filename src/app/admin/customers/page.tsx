'use client';

import { useState, type FormEvent } from 'react';
import { Download, Search, Trash2 } from 'lucide-react';
import { ConfirmDialog } from '@/components/admin/Modal';
import { AdminPage, Card, btn, field } from '@/components/admin/kit';
import { adminKeys, useInvalidate } from '@/lib/adminApi';
import { apiClient } from '@/lib/apiClient';
import { toast } from '@/lib/toast';

interface Kept {
  id: string;
  name: string | null;
  maskedPhone: string;
  orders: number;
  files: number;
  firstOrderAt: string | null;
  lastOrderAt: string | null;
  runningOrders: number[];
}

const bn = (n: number) => n.toLocaleString('bn-BD');
const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('bn-BD', { dateStyle: 'medium' }) : '—');
const said = (err: unknown) => (err instanceof Error ? err.message : 'কাজটি হয়নি। আবার চেষ্টা করুন।');

/** What the privacy page promises: a customer can ask what we keep, or have it deleted. */
export default function AdminCustomersPage() {
  const invalidate = useInvalidate();
  const [phone, setPhone] = useState('');
  const [kept, setKept] = useState<Kept | null>(null);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);

  const look = async () => {
    setBusy(true);
    setProblem('');
    setKept(null);
    try {
      setKept((await apiClient.get<Kept>(`/v1/customers/phone/${encodeURIComponent(phone.trim())}/summary`)).data);
    } catch (err) {
      setProblem(said(err));
    } finally {
      setBusy(false);
    }
  };

  const download = async (id: string) => {
    setBusy(true);
    try {
      const { data } = await apiClient.get(`/v1/customers/${id}/export`);
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `customer-${id.slice(0, 8)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      toast.error(said(err));
    } finally {
      setBusy(false);
    }
  };

  const erase = async (id: string) => {
    setBusy(true);
    try {
      const { data } = await apiClient.post<{ deletedFiles: number }>(`/v1/customers/${id}/erase`);
      toast.success(`মুছে ফেলা হয়েছে। ফাইল: ${bn(data.deletedFiles)}টি।`);
      setKept(null);
      setPhone('');
      await invalidate(adminKeys.issues, adminKeys.refunds);
    } catch (err) {
      toast.error(said(err));
    } finally {
      setAsking(false);
      setBusy(false);
    }
  };

  return (
    <AdminPage title="গ্রাহকের তথ্য" description="গ্রাহক জানতে চাইলে তাঁর কী তথ্য আছে দেখুন, বা মুছে দিন।">
      <Card>
        <form
          onSubmit={(e: FormEvent) => { e.preventDefault(); void look(); }}
          className="flex flex-wrap items-end gap-3"
        >
          <label className="min-w-56 flex-1 text-sm font-medium sm:max-w-xs">মোবাইল নম্বর
            <input required type="tel" inputMode="tel" autoComplete="off" value={phone} placeholder="01XXXXXXXXX"
              onChange={(e) => setPhone(e.target.value)} className={`${field.input} mt-1`} />
          </label>
          <button type="submit" disabled={busy || !phone.trim()} className={btn.primary}>
            <Search className="h-4 w-4" aria-hidden /> খুঁজুন
          </button>
        </form>
        {problem && <p role="alert" className="mt-4 text-sm font-medium text-red-700">{problem}</p>}
      </Card>

      {kept && (
        <Card title={kept.name || kept.maskedPhone} description={kept.name ? kept.maskedPhone : undefined}>
          <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {[['অর্ডার', `${bn(kept.orders)}টি`], ['জমা ফাইল', `${bn(kept.files)}টি`],
              ['প্রথম অর্ডার', day(kept.firstOrderAt)], ['শেষ অর্ডার', day(kept.lastOrderAt)]].map(([label, value]) => (
              <div key={label}>
                <dt className="text-sm text-ink-500">{label}</dt>
                <dd className="mt-0.5 font-semibold">{value}</dd>
              </div>
            ))}
          </dl>
          {kept.runningOrders.length > 0 && (
            <p className="mt-4 text-sm font-medium text-amber-800">
              অর্ডার {kept.runningOrders.map((n) => `#${n}`).join(', ')} এখনো চলছে। শেষ হলে মুছতে পারবেন।
            </p>
          )}
          <div className="mt-5 flex flex-wrap gap-3">
            <button type="button" disabled={busy} onClick={() => void download(kept.id)} className={btn.secondary}>
              <Download className="h-4 w-4" aria-hidden /> তথ্যের কপি নামান
            </button>
            <button type="button" disabled={busy || kept.runningOrders.length > 0} onClick={() => setAsking(true)} className={btn.danger}>
              <Trash2 className="h-4 w-4" aria-hidden /> সব মুছে ফেলুন
            </button>
          </div>
        </Card>
      )}

      <ConfirmDialog
        open={asking && !!kept}
        title="এই গ্রাহকের সব তথ্য মুছবেন?"
        body="নাম, নম্বর, ছবি, ফাইল আর লেখা তথ্য মুছে যাবে। আর ফেরত আনা যাবে না। হিসাবের জন্য শুধু অর্ডার নম্বর, তারিখ ও টাকা থাকবে। আগে নিশ্চিত হোন, নম্বরটি এই গ্রাহকেরই।"
        confirmLabel="মুছে ফেলুন"
        danger
        busy={busy}
        onConfirm={() => kept && void erase(kept.id)}
        onClose={() => setAsking(false)}
      />
    </AdminPage>
  );
}
