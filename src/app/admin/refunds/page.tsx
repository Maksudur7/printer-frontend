'use client';

import { useState, type FormEvent } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { AdminPage, Badge, Card, Empty, PageSkeleton, QueryError, RefreshButton, Table, btn, field, taka, td } from '@/components/admin/kit';
import { adminKeys, useCachedQuery, useInvalidate } from '@/lib/adminApi';
import { apiClient } from '@/lib/apiClient';
import { toast } from '@/lib/toast';

interface Refund {
  id: string;
  orderNumber?: number;
  fileName?: string | null;
  shopName?: string | null;
  phone?: string | null;
  transactionId?: string | null;
  amount: number | string;
  method: string;
  status: 'REQUESTED' | 'APPROVED' | 'PROCESSING' | 'MANUAL' | 'COMPLETED' | 'FAILED';
  reason: string | null;
  note: string | null;
  gatewayRef: string | null;
  createdAt: string;
}

const NONE: Refund[] = [];
const METHODS: Record<string, string> = { BKASH: 'bKash', NAGAD: 'Nagad', SSLCOMMERZ: 'SSLCommerz', STRIPE: 'কার্ড (Stripe)', CASH: 'নগদ' };
const DONE = new Set(['COMPLETED', 'FAILED']);
const when = (iso: string) => new Date(iso).toLocaleString('bn-BD', { dateStyle: 'medium', timeStyle: 'short' });
const digits = (s: string) => s.replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d))).replace(/[^\d.]/g, '');

/**
 * Money paid online, given back. bKash and SSLCommerz refunds are made in
 * their own merchant portals: this page keeps track and only calls an order
 * refunded once somebody says the money really went.
 */
export default function AdminRefundsPage() {
  const { data, loading, pending, error, reload } = useCachedQuery(
    adminKeys.refunds, async () => (await apiClient.get<Refund[]>('/v1/payments/refunds')).data, NONE);
  const invalidate = useInvalidate();
  const [order, setOrder] = useState('');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState('');
  const [reference, setReference] = useState<Record<string, string>>({});

  const run = async (id: string, work: () => Promise<unknown>, done: string) => {
    setBusy(id);
    try {
      await work();
      toast.success(done);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'কাজটি হয়নি। আবার চেষ্টা করুন।');
    } finally {
      await invalidate(adminKeys.refunds, adminKeys.insights);
      setBusy('');
    }
  };

  const start = (e: FormEvent) => {
    e.preventDefault();
    void run('new', async () => {
      const { data: made } = await apiClient.post<Refund>('/v1/payments/refunds', {
        orderNumber: Number(digits(order)), reason: reason.trim() || undefined,
        amount: amount ? Number(digits(amount)) : undefined, onlineOnly: true,
      });
      await apiClient.post(`/v1/payments/refunds/${made.id}/approve`);
      setOrder(''); setAmount(''); setReason('');
    }, 'তালিকায় যোগ হয়েছে। এবার নিচের নির্দেশ দেখুন।');
  };
  const given = (r: Refund) => run(r.id, () => apiClient.post(`/v1/payments/refunds/${r.id}/manual-confirm`, {
    confirmed: true, reference: reference[r.id]?.trim() || undefined,
  }), 'ফেরত দেওয়া হয়েছে বলে লেখা হলো।');
  const cancel = (r: Refund) => run(r.id, () => apiClient.post(`/v1/payments/refunds/${r.id}/fail`, { note: 'অ্যাডমিন বাতিল করেছেন' }), 'ফেরত বাতিল হয়েছে।');

  if (pending) return <PageSkeleton cards={0} />;
  const open = data.filter((r) => !DONE.has(r.status)).length;

  return (
    <AdminPage
      title="টাকা ফেরত"
      description="শুধু অনলাইনে দেওয়া টাকার জন্য। নগদ টাকা দোকান নিজেই ফেরত দেয়।"
      actions={<RefreshButton onClick={reload} spinning={loading} />}
    >
      {error && <QueryError error={new Error(error)} onRetry={reload} />}
      <Card>
        <form onSubmit={start} className="grid items-end gap-3 sm:grid-cols-[10rem_10rem_1fr_auto]">
          <label className="text-sm font-medium">অর্ডার নম্বর
            <input required inputMode="numeric" value={order} onChange={(e) => setOrder(e.target.value)} className={`${field.input} mt-1`} />
          </label>
          <label className="text-sm font-medium">কত টাকা
            <input inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="পুরো টাকা" className={`${field.input} mt-1`} />
          </label>
          <label className="text-sm font-medium">কেন
            <input value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} placeholder="যেমন: প্রিন্ট হয়নি" className={`${field.input} mt-1`} />
          </label>
          <button type="submit" disabled={busy === 'new' || !digits(order)} className={btn.primary}>ফেরত শুরু করুন</button>
        </form>
      </Card>
      <Card padded={false}>
        {data.length === 0 ? (
          <Empty icon={CheckCircle2} title="কোনো ফেরত নেই" />
        ) : (
          <>
            <p className="px-5 pt-4 text-sm font-medium text-ink-600">বাকি: {open.toLocaleString('bn-BD')}টি</p>
            <Table head={['অর্ডার', 'টাকা', 'গ্রাহক', 'অবস্থা']}>
              {data.map((r) => (
                <tr key={r.id} className="align-top">
                  <td className={`${td} min-w-40`}>
                    <p className="font-semibold">#{r.orderNumber}</p>
                    <p className="text-xs text-ink-500">{r.shopName}</p>
                    <p className="text-xs text-ink-500">{when(r.createdAt)}</p>
                    {r.reason && <p className="mt-1 max-w-56 whitespace-normal break-words text-sm">{r.reason}</p>}
                  </td>
                  <td className={td}>
                    <p className="font-semibold">{taka(r.amount)}</p>
                    <p className="text-xs text-ink-500">{METHODS[r.method] ?? r.method}</p>
                    {r.transactionId && <p className="max-w-40 truncate text-xs text-ink-500" title={r.transactionId}>{r.transactionId}</p>}
                  </td>
                  <td className={td}>
                    {r.phone ? <a href={`tel:${r.phone}`} className="font-medium text-primary-dark hover:underline">{r.phone}</a> : '—'}
                  </td>
                  <td className={`${td} min-w-64`}>
                    {r.status === 'COMPLETED' ? <><Badge tone="good">ফেরত দেওয়া হয়েছে</Badge>{r.gatewayRef && <p className="mt-1 text-xs text-ink-500">{r.gatewayRef}</p>}</>
                      : r.status === 'FAILED' ? <Badge tone="neutral">বাতিল</Badge>
                      : r.status === 'PROCESSING' ? <Badge tone="info">ফেরত যাচ্ছে</Badge>
                      : r.status === 'MANUAL' ? (
                        <div className="space-y-2">
                          <p className="whitespace-normal text-sm">{METHODS[r.method] ?? r.method}-এর মার্চেন্ট পোর্টাল থেকে {taka(r.amount)} ফেরত দিন। তারপর নিচে লিখুন।</p>
                          <input aria-label={`অর্ডার #${r.orderNumber} ফেরতের লেনদেন নম্বর`} placeholder="ফেরতের লেনদেন নম্বর"
                            value={reference[r.id] ?? ''} onChange={(e) => setReference((v) => ({ ...v, [r.id]: e.target.value }))} className={field.input} />
                          <div className="flex flex-wrap gap-2">
                            <button type="button" disabled={busy === r.id || !reference[r.id]?.trim()} onClick={() => void given(r)} className={btn.primary}>টাকা ফেরত দিয়েছি</button>
                            <button type="button" disabled={busy === r.id} onClick={() => void cancel(r)} className={btn.secondary}>বাতিল</button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          <button type="button" disabled={busy === r.id || r.status !== 'REQUESTED'} className={btn.primary}
                            onClick={() => void run(r.id, () => apiClient.post(`/v1/payments/refunds/${r.id}/approve`), 'এবার নির্দেশ দেখুন।')}>এগিয়ে যান</button>
                          <button type="button" disabled={busy === r.id} onClick={() => void cancel(r)} className={btn.secondary}>বাতিল</button>
                        </div>
                      )}
                  </td>
                </tr>
              ))}
            </Table>
          </>
        )}
      </Card>
    </AdminPage>
  );
}
