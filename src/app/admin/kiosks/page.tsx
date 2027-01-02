'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useMutation } from '@tanstack/react-query';
import { Download, Plus, Printer, Search, Trash2, Wifi, Cable } from 'lucide-react';
import { apiClient } from '@/lib/apiClient';
import { toast } from '@/lib/toast';
import { adminKeys, KIOSK_STATUS, useInvalidate, useKioskFleet, type FleetKiosk } from '@/lib/adminApi';
import {
  AdminPage, Badge, btn, Card, Empty, field, PageSkeleton, Phone, QueryError, RefreshButton, Table, td,
} from '@/components/admin/kit';
import { ConfirmDialog, Modal } from '@/components/admin/Modal';
import { ShopKeyDialog, type ShopKey } from '@/components/admin/ShopKeyDialog';

function pct(v: unknown) {
  if (v == null) return <span className="text-ink-400">—</span>;
  const n = Math.max(0, Math.min(100, Number(v) || 0));
  return <span className={`tabular-nums ${n < 20 ? 'font-semibold text-red-600' : 'text-ink-600'}`}>{n}%</span>;
}

async function downloadQR(url: string, deviceId: string) {
  try {
    const blob = await (await fetch(url)).blob();
    const href = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement('a'), { href, download: `smartprint-${deviceId}-qr.png` });
    a.click();
    URL.revokeObjectURL(href);
  } catch {
    window.open(url, '_blank', 'noopener');
  }
}

const EMPTY_FORM = { name: '', deviceId: '', contactPhone: '', location: '', commission: '0' };

export default function KiosksPage() {
  const fleet = useKioskFleet();
  const invalidate = useInvalidate();
  const [search, setSearch] = useState('');
  const [registerOpen, setRegisterOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [toDelete, setToDelete] = useState<FleetKiosk | null>(null);
  const [newKey, setNewKey] = useState<ShopKey | null>(null);

  const register = useMutation({
    mutationFn: () => {
      const { commission, ...shop } = form;
      return apiClient.post<ShopKey>('/v1/kiosk/register', { ...shop, commissionRate: Number(commission) });
    },
    onSuccess: async ({ data }) => {
      toast.success('নতুন দোকান যোগ হয়েছে', form.name);
      setNewKey(data);
      setRegisterOpen(false);
      setForm(EMPTY_FORM);
      await invalidate(adminKeys.fleet);
    },
  });

  const remove = useMutation({
    mutationFn: (deviceId: string) =>
      apiClient.post<{ unprintedPaidOrders?: number }>(`/v1/kiosk/admin/delete/${encodeURIComponent(deviceId)}`),
    onSuccess: async (res) => {
      const unprinted = res.data?.unprintedPaidOrders ?? 0;
      toast.success(
        'দোকান সরানো হয়েছে',
        unprinted ? `${unprinted}টি পেইড অর্ডার এখনো প্রিন্ট হয়নি — রিফান্ড বা প্রিন্টের ব্যবস্থা নিন।` : undefined,
      );
      setToDelete(null);
      await invalidate(adminKeys.fleet);
    },
  });

  const list = useMemo(() => {
    const q = search.trim().toLowerCase();
    const all = fleet.data?.devices ?? [];
    return q ? all.filter((k) => `${k.name} ${k.deviceId} ${k.location ?? ''} ${k.contactPhone ?? ''}`.toLowerCase().includes(q)) : all;
  }, [fleet.data, search]);

  if (fleet.isPending) return <PageSkeleton cards={0} />;

  const commission = Number(form.commission);
  const commissionOk = form.commission.trim() !== '' && commission >= 0 && commission <= 100;
  const canSubmit = form.name.trim() && form.deviceId.trim() && commissionOk && !register.isPending;

  return (
    <AdminPage
      title="দোকান / মেশিন"
      description="প্রতিটি দোকানের মেশিন, QR কোড আর অবস্থা। বিস্তারিত সেটিংসের জন্য দোকানে ক্লিক করুন।"
      actions={
        <>
          <RefreshButton onClick={() => fleet.refetch()} spinning={fleet.isFetching} />
          <button type="button" className={btn.primary} onClick={() => setRegisterOpen(true)}>
            <Plus className="h-4 w-4" aria-hidden /> নতুন দোকান
          </button>
        </>
      }
    >
      {fleet.error && <QueryError error={fleet.error} onRetry={() => fleet.refetch()} />}

      <Card padded={false}>
        <div className="border-b border-ink-100 p-4">
          <label className="relative block max-w-sm">
            <span className="sr-only">দোকান খুঁজুন</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" aria-hidden />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="নাম, মেশিন নম্বর, ফোন বা ঠিকানা"
              className={`${field.input} pl-9`}
            />
          </label>
        </div>

        {list.length === 0 ? (
          <Empty
            icon={Printer}
            title={search ? 'কোনো দোকান মেলেনি' : 'এখনো কোনো দোকান নেই'}
            body={search ? 'অন্য শব্দ দিয়ে খুঁজে দেখুন।' : 'প্রথম দোকান যোগ করলে এখানে দেখাবে।'}
            action={!search && (
              <button type="button" className={btn.primary} onClick={() => setRegisterOpen(true)}>
                <Plus className="h-4 w-4" aria-hidden /> নতুন দোকান
              </button>
            )}
          />
        ) : (
          <Table head={['দোকান', 'অবস্থা', 'ফোন', 'সংযোগ', 'কাগজ', 'কালি', 'কমিশন', '']}>
            {list.map((k) => {
              const s = KIOSK_STATUS[k.status] ?? { label: k.status, tone: 'neutral' as const };
              const href = `/admin/kiosks/${encodeURIComponent(k.deviceId)}`;
              return (
                <tr key={k.deviceId} className="hover:bg-ink-50/50">
                  <td className={td}>
                    <Link href={href} className="font-medium text-text-dark hover:text-primary-dark hover:underline">{k.name}</Link>
                    <p className="text-xs text-ink-500">{k.deviceId}{k.location ? ` · ${k.location}` : ''}</p>
                  </td>
                  <td className={td}><Badge tone={s.tone}>{s.label}</Badge></td>
                  <td className={td}><Phone number={k.contactPhone} /></td>
                  <td className={`${td} text-ink-600`}>
                    <span className="inline-flex items-center gap-1.5 text-xs">
                      {k.connectionType === 'ETHERNET'
                        ? <><Cable className="h-3.5 w-3.5" aria-hidden /> LAN</>
                        : <><Wifi className="h-3.5 w-3.5" aria-hidden /> {k.wifiSsid || 'Wi-Fi'}</>}
                    </span>
                  </td>
                  <td className={td}>{pct(k.paperLevel)}</td>
                  <td className={td}>{pct(k.inkLevel)}</td>
                  <td className={`${td} tabular-nums text-ink-600`}>{k.commissionRate != null ? `${Number(k.commissionRate)}%` : '—'}</td>
                  <td className={td}>
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        className={btn.icon}
                        disabled={!k.qrCodeUrl}
                        onClick={() => k.qrCodeUrl && downloadQR(k.qrCodeUrl, k.deviceId)}
                        aria-label={`${k.name}-এর QR কোড ডাউনলোড`}
                        title="QR কোড ডাউনলোড"
                      >
                        <Download className="h-4 w-4" aria-hidden />
                      </button>
                      <button
                        type="button"
                        className={`${btn.icon} hover:!border-red-200 hover:!bg-red-50 hover:!text-red-700`}
                        onClick={() => setToDelete(k)}
                        aria-label={`${k.name} সরান`}
                        title="সরান"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden />
                      </button>
                      <Link href={href} className={`${btn.secondary} !min-h-9 !px-3`}>বিস্তারিত</Link>
                    </div>
                  </td>
                </tr>
              );
            })}
          </Table>
        )}
      </Card>

      <Modal
        open={registerOpen}
        onClose={() => setRegisterOpen(false)}
        title="নতুন দোকান যোগ করুন"
        description="মেশিনের সিরিয়াল নম্বর দোকানের PC-র SmartPrint Agent-এ দেখা যায়।"
        footer={
          <>
            <button type="button" className={btn.secondary} onClick={() => setRegisterOpen(false)}>বাতিল</button>
            <button type="submit" form="register-kiosk" className={btn.primary} disabled={!canSubmit}>
              {register.isPending ? 'যোগ হচ্ছে…' : 'দোকান যোগ করুন'}
            </button>
          </>
        }
      >
        <form
          id="register-kiosk"
          className="space-y-4"
          onSubmit={(e) => { e.preventDefault(); if (canSubmit) register.mutate(); }}
        >
          {([
            ['name', 'দোকানের নাম', 'যেমন: নিউ মার্কেট প্রিন্ট পয়েন্ট', true],
            ['deviceId', 'মেশিনের সিরিয়াল নম্বর', 'যেমন: KSK-2026-001', true],
            ['contactPhone', 'দোকানদারের মোবাইল (ঐচ্ছিক)', 'যেমন: 01712345678', false],
            ['location', 'ঠিকানা (ঐচ্ছিক)', 'যেমন: নিউ মার্কেট, ঢাকা', false],
          ] as const).map(([key, label, ph, req]) => (
            <div key={key}>
              <label htmlFor={`k-${key}`} className={field.label}>{label}</label>
              <input
                id={`k-${key}`}
                required={req}
                type={key === 'contactPhone' ? 'tel' : 'text'}
                value={form[key]}
                placeholder={ph}
                onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
                className={field.input}
              />
            </div>
          ))}
          <div>
            <label htmlFor="k-commission" className={field.label}>প্ল্যাটফর্ম কমিশন (%)</label>
            <input
              id="k-commission"
              required
              inputMode="decimal"
              value={form.commission}
              onChange={(e) => setForm((f) => ({ ...f, commission: e.target.value }))}
              className={field.input}
              aria-invalid={!commissionOk}
            />
          </div>
        </form>
      </Modal>

      <ShopKeyDialog shop={newKey} onClose={() => setNewKey(null)} />

      <ConfirmDialog
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        onConfirm={() => toDelete && remove.mutate(toDelete.deviceId)}
        busy={remove.isPending}
        danger
        title="দোকানটি সরিয়ে ফেলবেন?"
        confirmLabel="হ্যাঁ, সরান"
        body={<>«{toDelete?.name}» তালিকা থেকে সরে যাবে, নতুন অর্ডার নেবে না এবং দোকানের PC-র সংযোগ বন্ধ হবে। অর্ডার ও পেমেন্টের ইতিহাস থাকবে। একই মেশিন নম্বর আবার যোগ করলে দোকান ফিরে আসবে।</>}
      />
    </AdminPage>
  );
}
