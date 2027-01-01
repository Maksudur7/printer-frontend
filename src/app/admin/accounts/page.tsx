'use client';

import { useMemo, useState, type FormEvent } from 'react';
import { ArrowDownLeft, ArrowUpRight, Percent, Wallet } from 'lucide-react';
import { Modal } from '@/components/admin/Modal';
import { AdminPage, Badge, Card, Empty, PageSkeleton, QueryError, RefreshButton, StatCard, Table, btn, field, taka, td } from '@/components/admin/kit';
import { adminKeys, useCachedQuery } from '@/lib/adminApi';
import { apiClient } from '@/lib/apiClient';
import { toast } from '@/lib/toast';

interface Account {
  kioskId: string; name: string; removed: boolean; commissionRate: number; orders: number;
  cash: number; online: number; commission: number; paidByShop: number; paidToShop: number;
  /** Above zero the shop owes us; below zero we owe the shop. */
  balance: number;
}
interface Settlement {
  id: string; kioskId: string; direction: 'FROM_SHOP' | 'TO_SHOP'; amount: number;
  method: string; reference: string | null; note: string | null; recordedBy: string | null; createdAt: string;
}
const METHODS: Record<string, string> = { CASH: 'নগদ', BKASH: 'বিকাশ', NAGAD: 'নগদ (Nagad)', BANK: 'ব্যাংক' };
const EMPTY = { accounts: [] as Account[], settlements: [] as Settlement[] };

const load = async () => {
  const [accounts, settlements] = await Promise.all([
    apiClient.get<Account[]>('/v1/reports/shop-accounts'),
    apiClient.get<Settlement[]>('/v1/reports/settlements'),
  ]);
  return { accounts: accounts.data, settlements: settlements.data };
};

function Balance({ value }: { value: number }) {
  if (value === 0) return <Badge tone="good">হিসাব সমান</Badge>;
  return value > 0
    ? <span className="font-semibold text-amber-800">দোকান দেবে {taka(value)}</span>
    : <span className="font-semibold text-sky-700">দোকান পাবে {taka(-value)}</span>;
}

function SettleModal({ shop, onClose, onSaved }: { shop: Account; onClose: () => void; onSaved: () => void }) {
  const [direction, setDirection] = useState<'FROM_SHOP' | 'TO_SHOP'>(shop.balance < 0 ? 'TO_SHOP' : 'FROM_SHOP');
  const [amount, setAmount] = useState(shop.balance ? String(Math.abs(shop.balance)) : '');
  const [method, setMethod] = useState('BKASH');
  const [reference, setReference] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    if (!(Number(amount) > 0)) { setError('টাকার পরিমাণ লিখুন।'); return; }
    setSaving(true); setError('');
    try {
      await apiClient.post('/v1/reports/settlements', { kioskId: shop.kioskId, direction, amount: Number(amount), method, reference });
      toast.success('হিসাবে লেখা হয়েছে।');
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'সংরক্ষণ করা যায়নি।');
      setSaving(false);
    }
  };

  return (
    <Modal open onClose={onClose} title={`${shop.name}: লেনদেন লিখুন`} description="টাকা হাতবদল হওয়ার পর এখানে লিখুন। এখান থেকে কোনো টাকা পাঠানো হয় না।">
      <form id="settle" onSubmit={save} className="space-y-4">
        <div>
          <label htmlFor="s-dir" className={field.label}>কে দিয়েছে?</label>
          <select id="s-dir" value={direction} onChange={(e) => setDirection(e.target.value as typeof direction)} className={field.input}>
            <option value="FROM_SHOP">দোকান আমাদের দিয়েছে</option>
            <option value="TO_SHOP">আমরা দোকানকে দিয়েছি</option>
          </select>
        </div>
        <div>
          <label htmlFor="s-amount" className={field.label}>কত টাকা?</label>
          <input id="s-amount" type="number" inputMode="decimal" min="0.01" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} className={field.input} />
        </div>
        <div>
          <label htmlFor="s-method" className={field.label}>কীভাবে?</label>
          <select id="s-method" value={method} onChange={(e) => setMethod(e.target.value)} className={field.input}>
            {Object.entries(METHODS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="s-ref" className={field.label}>লেনদেন নম্বর বা মন্তব্য</label>
          <input id="s-ref" value={reference} maxLength={100} onChange={(e) => setReference(e.target.value)} className={field.input} />
          <p className={field.hint}>ভুল লিখলে মোছা যায় না। একই টাকা উল্টো দিকে লিখে ঠিক করুন।</p>
        </div>
        {error && <p role="alert" className="text-sm font-medium text-red-700">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={btn.secondary}>থাক</button>
          <button type="submit" disabled={saving} className={btn.primary}>হিসাবে লিখুন</button>
        </div>
      </form>
    </Modal>
  );
}

/** What each shop owes the platform, or is owed, since it joined. */
export default function AdminAccountsPage() {
  const { data, loading, pending, error, reload } = useCachedQuery(adminKeys.accounts, load, EMPTY);
  const [shop, setShop] = useState<Account | null>(null);
  const totals = useMemo(() => ({
    commission: data.accounts.reduce((n, a) => n + a.commission, 0),
    receive: data.accounts.reduce((n, a) => n + Math.max(0, a.balance), 0),
    pay: data.accounts.reduce((n, a) => n + Math.max(0, -a.balance), 0),
  }), [data.accounts]);
  const nameOf = (id: string) => data.accounts.find((a) => a.kioskId === id)?.name ?? id;

  if (pending) return <PageSkeleton cards={3} />;
  return (
    <AdminPage
      title="কমিশন ও দেনা-পাওনা"
      description="নগদ টাকা দোকানের কাছে থাকে, তাই দোকান কমিশন দেয়। অনলাইনের টাকা আপনার কাছে আসে, তাই কমিশন কেটে দোকানকে দিতে হয়।"
      actions={<RefreshButton onClick={reload} spinning={loading} />}
    >
      {error && <QueryError error={new Error(error)} onRetry={reload} />}
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="মোট কমিশন" value={taka(totals.commission)} icon={Percent} />
        <StatCard label="দোকানগুলো দেবে" value={taka(totals.receive)} icon={ArrowDownLeft} tone={totals.receive ? 'warn' : 'good'} />
        <StatCard label="দোকানগুলো পাবে" value={taka(totals.pay)} icon={ArrowUpRight} tone={totals.pay ? 'warn' : 'good'} />
      </div>
      <Card title="দোকান অনুযায়ী" padded={false}>
        {data.accounts.length === 0 ? <Empty icon={Wallet} title="এখনো কোনো দোকান নেই" /> : (
          <Table head={['দোকান', 'নগদ বিক্রি', 'অনলাইন বিক্রি', 'কমিশন', 'এখন হিসাব', '']}>
            {data.accounts.map((a) => (
              <tr key={a.kioskId}>
                <td className={td}>
                  <p className="font-semibold">{a.name}{a.removed && ' (সরানো হয়েছে)'}</p>
                  <p className="text-xs text-ink-500">{a.orders}টি অর্ডার · এখনকার হার {Number(a.commissionRate)}%</p>
                </td>
                <td className={`${td} tabular-nums`}>{taka(a.cash)}</td>
                <td className={`${td} tabular-nums`}>{taka(a.online)}</td>
                <td className={`${td} tabular-nums`}>{taka(a.commission)}</td>
                <td className={td}><Balance value={a.balance} /></td>
                <td className={`${td} text-right`}><button type="button" onClick={() => setShop(a)} className={btn.secondary}>লেনদেন লিখুন</button></td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
      <Card title="সাম্প্রতিক লেনদেন" padded={false}>
        {data.settlements.length === 0 ? <Empty title="এখনো কোনো লেনদেন লেখা হয়নি" /> : (
          <Table head={['তারিখ', 'দোকান', 'টাকা', 'মাধ্যম', 'নম্বর / মন্তব্য', 'কে লিখেছে']}>
            {data.settlements.map((s) => (
              <tr key={s.id}>
                <td className={td}>{new Date(s.createdAt).toLocaleDateString('bn-BD')}</td>
                <td className={td}>{nameOf(s.kioskId)}</td>
                <td className={`${td} tabular-nums`}>{s.direction === 'FROM_SHOP' ? 'দোকান দিয়েছে' : 'আমরা দিয়েছি'} {taka(s.amount)}</td>
                <td className={td}>{METHODS[s.method] ?? s.method}</td>
                <td className={td}>{s.reference ?? '—'}</td>
                <td className={td}>{s.recordedBy ?? '—'}</td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
      {shop && <SettleModal shop={shop} onClose={() => setShop(null)} onSaved={() => { setShop(null); reload(); }} />}
    </AdminPage>
  );
}
