'use client';

import { use, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Activity, Check, History, KeyRound, Lock, LockOpen, Printer, Star, Percent } from 'lucide-react';
import { apiClient } from '@/lib/apiClient';
import { toast } from '@/lib/toast';
import { serviceLabel } from '@/lib/serviceLabels';
import { adminKeys, KIOSK_STATUS, useInvalidate, useKioskFleet } from '@/lib/adminApi';
import {
  AdminPage, Badge, btn, Card, Empty, field, PageSkeleton, QueryError, RefreshButton,
} from '@/components/admin/kit';
import {
  SHOP_FEATURES, SHOP_FEATURE_LABELS, formatBdt, invalidatePricingCache,
  normalizeLockedFeatures, type ShopFeature,
} from '@/lib/pricing';
import {
  asRecord, formatWhen, normalizeFeatureUse, pickNum, pickStr, unwrap,
  type FeatureUse,
} from '@/lib/shopUsage';
import { ConfirmDialog } from '@/components/admin/Modal';
import { ShopKeyDialog, type ShopKey } from '@/components/admin/ShopKeyDialog';
import ShopSettingsPanel, { type ShopPriceOverrides } from '@/components/admin/ShopSettingsPanel';

/**
 * Kiosk detail: printers + routing, locks, feature usage, recent
 * activity, price/payment settings.
 *
 * Contracts (all parsed defensively — envelopes and field aliases):
 *   GET   /v1/kiosks/:deviceId/detail
 *   GET   /v1/kiosks/:deviceId/printers
 *   PATCH /v1/kiosks/:deviceId/printers/:id { isDefault?, role? }
 *   PATCH /v1/kiosks/:deviceId/locks
 *         { shopLocked, featureLocks: {photo,upload,design,document,
 *           template,reprint}, priceEditLocked, paymentEditLocked }
 *   GET   /v1/kiosks/:deviceId/activity
 * Detail may embed printers/activity/features/locks/priceOverrides/
 * paymentMethods; dedicated endpoints win when they return data.
 */

interface PrinterInfo {
  id: string;
  name: string;
  online: boolean | null;
  color: boolean | null;
  bw: boolean | null;
  paperSizes: string[];
  isDefault: boolean;
  role: string;
  queue: number | null;
}

interface Locks {
  shopLocked: boolean;
  featureLocks: Record<ShopFeature, boolean>;
  priceEditLocked: boolean;
  paymentEditLocked: boolean;
}

interface ActivityItem {
  id: string;
  label: string;
  detail: string;
  status: string;
  amount: number | null;
  createdAt: string | null;
}

interface Detail {
  name: string;
  status: string;
  location: string | null;
  contactPhone: string | null;
  softwareVersion: string | null;
  lastHeartbeat: string | null;
  ordersToday: number | null;
  totalOrders: number | null;
  revenueToday: number | null;
  paperLevel: number | null;
  inkLevel: number | null;
  features: FeatureUse[];
  locks: Locks;
  priceOverrides: ShopPriceOverrides | null;
  paymentMethods: unknown;
  embeddedPrinters: PrinterInfo[];
  embeddedActivity: ActivityItem[];
}

const ROLE_OPTIONS: { value: string; label: string }[] = [
  { value: 'AUTO', label: 'স্বয়ংক্রিয়' },
  { value: 'GENERAL', label: 'সব কাজ' },
  { value: 'PHOTO', label: 'ছবি' },
  { value: 'UPLOAD', label: 'আপলোড প্রিন্ট' },
  { value: 'DOCUMENT', label: 'ডকুমেন্ট' },
  { value: 'DESIGN', label: 'ডিজাইন' },
  { value: 'TEMPLATE', label: 'টেমপ্লেট' },
  { value: 'BW', label: 'সাদা-কালো' },
  { value: 'COLOR', label: 'রঙিন' },
];

const boolOrNull = (...vals: unknown[]): boolean | null => {
  for (const v of vals) if (typeof v === 'boolean') return v;
  return null;
};

const listOf = (data: unknown, keys: string[]): unknown[] => {
  if (Array.isArray(data)) return data;
  const body = unwrap(data);
  for (const k of keys) if (Array.isArray(body[k])) return body[k] as unknown[];
  return [];
};

function normalizePrinter(raw: unknown, index: number): PrinterInfo {
  const o = asRecord(raw);
  const caps = asRecord(o.capabilities ?? o.caps);
  const status = (pickStr(o, ['status', 'state']) ?? '').toUpperCase();
  const sizesRaw = o.paperSizes ?? o.papers ?? o.sizes ?? caps.paperSizes;
  const paperSizes = Array.isArray(sizesRaw)
    ? sizesRaw.map(String).filter(Boolean)
    : typeof sizesRaw === 'string' && sizesRaw
      ? sizesRaw.split(/[,\s]+/).filter(Boolean)
      : [];
  const name = pickStr(o, ['name', 'printerName', 'displayName']) ?? `প্রিন্টার ${index + 1}`;
  return {
    id: pickStr(o, ['id', 'printerId', 'uid']) ?? name,
    name,
    online: boolOrNull(o.online, o.isOnline, o.connected)
      ?? (status ? status === 'ONLINE' || status === 'READY' || status === 'IDLE' : null),
    color: boolOrNull(o.color, o.isColor, o.supportsColor, o.colour, caps.color, caps.supportsColor),
    bw: boolOrNull(o.bw, o.isBw, o.supportsBw, o.mono, caps.bw, caps.supportsBw),
    paperSizes,
    isDefault: boolOrNull(o.isDefault, o.default, o.is_default) ?? false,
    role: (pickStr(o, ['role', 'routingRole', 'purpose']) ?? 'AUTO').toUpperCase(),
    queue: pickNum(o, ['queueLength', 'queue', 'pendingJobs', 'jobsInQueue', 'queued']),
  };
}

function normalizeLocks(detail: Record<string, unknown>): Locks {
  const locks = asRecord(detail.locks ?? detail.lockSettings);
  const lockedFeatures = normalizeLockedFeatures(detail, locks);
  const featureLocks = Object.fromEntries(
    SHOP_FEATURES.map((f) => [f, lockedFeatures.includes(f)]),
  ) as Record<ShopFeature, boolean>;
  const flag = (...vals: unknown[]) => vals.some((v) => v === true);
  return {
    shopLocked: flag(
      detail.locked, detail.shopLocked, detail.isLocked,
      locks.shopLocked, locks.locked, locks.shop,
    ),
    featureLocks,
    priceEditLocked: flag(
      detail.priceEditLocked, detail.priceLocked,
      locks.priceEditLocked, locks.priceLocked, locks.priceEdit, locks.prices,
    ),
    paymentEditLocked: flag(
      detail.paymentEditLocked, detail.paymentLocked,
      locks.paymentEditLocked, locks.paymentLocked, locks.paymentEdit, locks.payments,
    ),
  };
}

function normalizeActivity(raw: unknown, index: number): ActivityItem {
  const o = asRecord(raw);
  const type = (pickStr(o, ['type', 'jobType', 'feature', 'serviceType', 'kind']) ?? '').toLowerCase();
  const token = pickStr(o, ['token', 'code']);
  // Plain file prints have no token, only the order number.
  const orderNumber = pickNum(o, ['orderNumber']);
  const reference = token ? `টোকেন ${token}` : orderNumber ? `অর্ডার #${orderNumber}` : '';
  return {
    id: pickStr(o, ['id', 'jobId', 'orderId']) ?? `activity-${index}`,
    label: serviceLabel(type),
    detail: pickStr(o, ['fileName', 'title', 'name']) ?? reference,
    status: (pickStr(o, ['status', 'printStatus', 'state']) ?? '').toUpperCase(),
    amount: pickNum(o, ['totalAmount', 'amount', 'price']),
    createdAt: pickStr(o, ['createdAt', 'time', 'at', 'updatedAt']),
  };
}

function normalizeDetail(data: unknown, deviceId: string): Detail {
  const o = unwrap(data);
  const usage = asRecord(o.usage ?? o.stats);
  return {
    name: pickStr(o, ['name', 'shopName', 'kioskName']) ?? deviceId,
    status: (pickStr(o, ['status']) ?? '').toUpperCase(),
    location: pickStr(o, ['location', 'address']),
    contactPhone: pickStr(o, ['contactPhone']),
    softwareVersion: pickStr(o, ['softwareVersion', 'agentVersion', 'version']),
    lastHeartbeat: pickStr(o, ['lastHeartbeat', 'lastSeenAt', 'heartbeatAt', 'updatedAt']),
    ordersToday: pickNum(o, ['ordersToday', 'todayOrders']) ?? pickNum(usage, ['ordersToday']),
    totalOrders: pickNum(o, ['totalOrders', 'ordersTotal']) ?? pickNum(usage, ['totalOrders']),
    revenueToday: pickNum(o, ['revenueToday', 'todayRevenue']) ?? pickNum(usage, ['revenueToday']),
    paperLevel: pickNum(o, ['paperLevel']),
    inkLevel: pickNum(o, ['inkLevel']),
    // The detail response keeps the counts in its `usage` row.
    features: normalizeFeatureUse(o.usage ?? o),
    locks: normalizeLocks(o),
    priceOverrides: (o.priceOverrides ?? null) as ShopPriceOverrides | null,
    paymentMethods: o.paymentMethods,
    embeddedPrinters: listOf(o.printers, []).map(normalizePrinter),
    embeddedActivity: listOf(o.activity ?? o.recentJobs ?? o.recentActivity, []).map(normalizeActivity),
  };
}

const STATUS_LABELS: Record<string, string> = {
  ONLINE: 'চালু', OFFLINE: 'বন্ধ', MAINTENANCE: 'রক্ষণাবেক্ষণ',
  OUT_OF_PAPER: 'কাগজ নেই', OUT_OF_INK: 'কালি নেই', SYSTEM_ERROR: 'ত্রুটি',
  COMPLETED: 'হয়ে গেছে', PRINTING: 'প্রিন্ট হচ্ছে', QUEUED: 'অপেক্ষায়',
  WAITING_FOR_PAYMENT: 'পেমেন্ট বাকি', FAILED: 'হয়নি', PENDING: 'অপেক্ষায়',
};

function LockToggle({
  label, locked, busy, onToggle,
}: {
  label: string;
  locked: boolean;
  busy: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={!locked}
      aria-label={`${label} ${locked ? 'বন্ধ আছে, চালু করুন' : 'চালু আছে, বন্ধ করুন'}`}
      disabled={busy}
      onClick={onToggle}
      className="flex min-h-11 w-full items-center justify-between gap-3 rounded-lg border border-ink-100 bg-white px-3 text-left text-sm transition hover:bg-ink-50/60 disabled:opacity-50"
    >
      <span className="flex min-w-0 items-center gap-2 font-medium text-text-dark">
        {locked
          ? <Lock className="h-4 w-4 shrink-0 text-red-600" aria-hidden />
          : <LockOpen className="h-4 w-4 shrink-0 text-ink-400" aria-hidden />}
        <span className="min-w-0 leading-snug">{label}</span>
      </span>
      <span className={`relative h-5 w-9 shrink-0 rounded-full transition ${locked ? 'bg-ink-200' : 'bg-primary'}`} aria-hidden>
        <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition-all ${locked ? 'left-0.5' : 'left-[18px]'}`} />
      </span>
    </button>
  );
}

interface KioskBundle {
  detail: Detail;
  printers: PrinterInfo[];
  activity: ActivityItem[];
}

async function fetchKiosk(deviceId: string): Promise<KioskBundle> {
  const base = `/v1/kiosks/${encodeURIComponent(deviceId)}`;
  const [d, p, a] = await Promise.allSettled([
    apiClient.get(`${base}/detail`, { timeout: 15_000 }),
    apiClient.get(`${base}/printers`, { timeout: 15_000 }),
    apiClient.get(`${base}/activity`, { timeout: 15_000 }),
  ]);
  if (d.status === 'rejected') {
    throw d.reason instanceof Error ? d.reason : new Error('দোকানের তথ্য লোড করা যায়নি।');
  }
  const detail = normalizeDetail(d.value.data, deviceId);
  const printers = p.status === 'fulfilled'
    ? listOf(p.value.data, ['printers', 'items']).map(normalizePrinter)
    : [];
  const activity = a.status === 'fulfilled'
    ? listOf(a.value.data, ['activity', 'jobs', 'items', 'recentJobs']).map(normalizeActivity)
    : [];
  return {
    detail,
    printers: printers.length ? printers : detail.embeddedPrinters,
    activity: activity.length ? activity : detail.embeddedActivity,
  };
}

function CommissionEditor({ deviceId, name }: { deviceId: string; name: string }) {
  const fleet = useKioskFleet();
  const invalidate = useInvalidate();
  const current = fleet.data?.devices.find((k) => k.deviceId === deviceId)?.commissionRate;
  const [draft, setDraft] = useState<string | null>(null);
  const value = draft ?? (current != null ? String(Number(current)) : '');
  const save = useMutation({
    mutationFn: (rate: number) =>
      apiClient.patch(`/v1/kiosk/admin/commission/${encodeURIComponent(deviceId)}`, { commissionRate: rate }),
    onSuccess: async (_r, rate) => {
      toast.success('কমিশন সংরক্ষিত হয়েছে', `${name}: ${rate}%`);
      setDraft(null);
      await invalidate(adminKeys.fleet);
    },
  });
  const rate = Number(value);
  const valid = value.trim() !== '' && Number.isFinite(rate) && rate >= 0 && rate <= 100;
  return (
    <form
      className="flex items-end gap-2"
      onSubmit={(e) => { e.preventDefault(); if (valid) save.mutate(rate); }}
    >
      <div className="flex-1">
        <label htmlFor="commission" className={field.label}>প্ল্যাটফর্ম কমিশন</label>
        <div className="relative">
          <input
            id="commission"
            inputMode="decimal"
            value={value}
            placeholder="15"
            onChange={(e) => setDraft(e.target.value)}
            className={`${field.input} pr-9`}
            aria-invalid={value !== '' && !valid}
          />
          <Percent className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" aria-hidden />
        </div>
      </div>
      <button type="submit" className={btn.primary} disabled={!valid || save.isPending || draft === null}>
        {save.isPending ? 'সংরক্ষণ…' : 'সংরক্ষণ'}
      </button>
    </form>
  );
}

/** Name and address as customers see them, and the secret the shop PC logs in with. */
function ShopIdentity({ deviceId, name, location, contactPhone }: { deviceId: string; name: string; location: string; contactPhone: string }) {
  const invalidate = useInvalidate();
  const [draft, setDraft] = useState({ name, location, contactPhone });
  const [asking, setAsking] = useState(false);
  const [newKey, setNewKey] = useState<ShopKey | null>(null);
  const save = useMutation({
    mutationFn: () => apiClient.patch(`/v1/kiosk/admin/update/${encodeURIComponent(deviceId)}`, draft),
    onSuccess: async () => {
      toast.success('দোকানের তথ্য সংরক্ষিত হয়েছে');
      await invalidate(adminKeys.fleet, adminKeys.kiosk(deviceId));
    },
  });
  const renew = useMutation({
    mutationFn: () => apiClient.post<ShopKey>(`/v1/kiosk/admin/rotate-secret/${encodeURIComponent(deviceId)}`),
    onSuccess: ({ data }) => setNewKey(data),
    onSettled: () => setAsking(false),
  });
  const changed = draft.name.trim() !== name || draft.location.trim() !== location || draft.contactPhone.trim() !== contactPhone;
  return (
    <div className="space-y-5">
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
        {([['name', 'দোকানের নাম'], ['contactPhone', 'দোকানদারের মোবাইল'], ['location', 'ঠিকানা']] as const).map(([k, label]) => (
          <div key={k}>
            <label htmlFor={`shop-${k}`} className={field.label}>{label}</label>
            <input id={`shop-${k}`} type={k === 'contactPhone' ? 'tel' : 'text'} required={k === 'name'} maxLength={200} value={draft[k]}
              onChange={(e) => setDraft((d) => ({ ...d, [k]: e.target.value }))} className={field.input} />
          </div>
        ))}
        <button type="submit" className={btn.primary} disabled={!changed || !draft.name.trim() || save.isPending}>
          {save.isPending ? 'সংরক্ষণ…' : 'সংরক্ষণ'}
        </button>
      </form>
      <div className="border-t border-ink-100 pt-5">
        <p className={field.label}>কিয়স্ক সিক্রেট</p>
        <p className="mb-3 text-sm leading-6 text-ink-500">এটি দিয়েই দোকানের PC সার্ভারে ঢোকে। হারিয়ে গেলে বা অন্য কেউ জেনে গেলে নতুন বানান।</p>
        <button type="button" className={btn.secondary} onClick={() => setAsking(true)}>
          <KeyRound className="h-4 w-4" aria-hidden /> নতুন সিক্রেট বানান
        </button>
      </div>
      <ConfirmDialog
        open={asking}
        onClose={() => setAsking(false)}
        onConfirm={() => renew.mutate()}
        busy={renew.isPending}
        danger
        title="নতুন সিক্রেট বানাবেন?"
        confirmLabel="নতুন বানান"
        body="পুরনো সিক্রেট সঙ্গে সঙ্গে বাতিল হবে। দোকানের PC-তে নতুনটি না বসানো পর্যন্ত প্রিন্ট বন্ধ থাকবে।"
      />
      <ShopKeyDialog shop={newKey} onClose={() => setNewKey(null)} />
    </div>
  );
}

export default function KioskDetailPage({
  params,
}: {
  params: Promise<{ deviceId: string }>;
}) {
  const { deviceId: rawId } = use(params);
  const deviceId = decodeURIComponent(rawId);
  const base = `/v1/kiosks/${encodeURIComponent(deviceId)}`;
  const qc = useQueryClient();
  const key = adminKeys.kiosk(deviceId);

  // Cached per shop: going back to the list and in again shows the
  // last data instantly while it refreshes in the background.
  const { data, error, isPending, isFetching, refetch } = useQuery({
    queryKey: key,
    queryFn: () => fetchKiosk(deviceId),
  });

  const setBundle = (fn: (b: KioskBundle) => KioskBundle) =>
    qc.setQueryData<KioskBundle>(key, (b) => (b ? fn(b) : b));

  const printerMut = useMutation({
    mutationFn: ({ printer, body }: { printer: PrinterInfo; body: { isDefault?: boolean; role?: string } }) =>
      apiClient.patch(`${base}/printers/${encodeURIComponent(printer.id)}`, body),
    onMutate: ({ printer, body }) => {
      const prev = qc.getQueryData<KioskBundle>(key);
      setBundle((b) => ({
        ...b,
        printers: b.printers.map((x) => ({
          ...x,
          ...(body.isDefault ? { isDefault: x.id === printer.id } : {}),
          ...(x.id === printer.id && body.role ? { role: body.role } : {}),
        })),
      }));
      return { prev };
    },
    onError: (_e, _v, ctx) => { if (ctx?.prev) qc.setQueryData(key, ctx.prev); },
    onSuccess: (_r, { printer, body }) =>
      toast.success(body.isDefault ? `${printer.name} এখন প্রধান প্রিন্টার` : `${printer.name}-এর কাজ বদলানো হয়েছে`),
  });

  const lockMut = useMutation({
    mutationFn: ({ next }: { next: Locks; label: string }) => apiClient.patch(`${base}/locks`, next),
    onMutate: ({ next }) => {
      const prev = qc.getQueryData<KioskBundle>(key);
      setBundle((b) => ({ ...b, detail: { ...b.detail, locks: next } }));
      return { prev };
    },
    onError: (_e, _v, ctx) => { if (ctx?.prev) qc.setQueryData(key, ctx.prev); },
    onSuccess: (_r, { label }) => { invalidatePricingCache(); toast.success(`${label} — সংরক্ষিত`); },
  });

  if (isPending) return <PageSkeleton cards={4} rows={5} />;

  if (!data) {
    return (
      <AdminPage title="দোকান" back={{ href: '/admin/kiosks', label: 'সব দোকান' }}>
        <QueryError error={error} onRetry={() => refetch()} />
      </AdminPage>
    );
  }

  const { detail, printers, activity } = data;
  const locks = detail.locks;
  const status = KIOSK_STATUS[detail.status] ?? { label: STATUS_LABELS[detail.status] ?? (detail.status || 'জানা নেই'), tone: 'neutral' as const };
  const busyLocks = lockMut.isPending;
  const toggle = (next: Locks, label: string) => lockMut.mutate({ next, label });

  const stats: [string, string | number][] = [
    ['আজ অর্ডার', detail.ordersToday ?? '—'],
    ['আজ বিক্রি', detail.revenueToday === null ? '—' : formatBdt(detail.revenueToday)],
    ['মোট অর্ডার', detail.totalOrders ?? '—'],
    ['কাগজ / কালি', [detail.paperLevel, detail.inkLevel].map((v) => (v == null ? '—' : `${v}%`)).join(' / ')],
    ['শেষ যোগাযোগ', formatWhen(detail.lastHeartbeat)],
    ['সফটওয়্যার', detail.softwareVersion ?? '—'],
  ];

  return (
    <AdminPage
      back={{ href: '/admin/kiosks', label: 'সব দোকান' }}
      title={
        <span className="flex flex-wrap items-center gap-3">
          {detail.name}
          <Badge tone={status.tone}>{status.label}</Badge>
        </span>
      }
      description={`${deviceId}${detail.location ? ` · ${detail.location}` : ''}`}
      actions={<RefreshButton onClick={() => refetch()} spinning={isFetching} />}
    >
      {error && <QueryError error={error} onRetry={() => refetch()} />}

      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-ink-100 bg-ink-100 sm:grid-cols-3 lg:grid-cols-6">
        {stats.map(([label, value]) => (
          <div key={label} className="bg-white px-4 py-3.5">
            <dt className="truncate text-xs text-ink-500">{label}</dt>
            <dd className="mt-1 truncate text-base font-semibold tabular-nums text-text-dark">{value}</dd>
          </div>
        ))}
      </dl>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Card title={`প্রিন্টার (${printers.length})`} description="কোন প্রিন্টারে কোন কাজ যাবে তা ঠিক করুন" padded={false}>
          {printers.length === 0 ? (
            <Empty icon={Printer} title="কোনো প্রিন্টার পাওয়া যায়নি" body="দোকানের PC-তে Agent চালু হলে প্রিন্টারগুলো এখানে দেখাবে।" />
          ) : (
            <ul className="divide-y divide-ink-100">
              {printers.map((printer) => {
                const roleKnown = ROLE_OPTIONS.some((r) => r.value === printer.role);
                const busy = printerMut.isPending && printerMut.variables?.printer.id === printer.id;
                return (
                  <li key={printer.id} className="px-5 py-4">
                    <div className="flex items-center gap-2">
                      <span className={`h-2 w-2 shrink-0 rounded-full ${printer.online ? 'bg-emerald-500' : 'bg-ink-300'}`} aria-hidden />
                      <span className="min-w-0 flex-1 truncate text-sm font-semibold text-text-dark">{printer.name}</span>
                      {printer.isDefault && <Badge tone="info"><Star className="mr-1 h-3 w-3" aria-hidden />প্রধান</Badge>}
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-1.5 pl-4">
                      <span className="text-xs text-ink-500">
                        {printer.online === null ? 'অবস্থা জানা নেই' : printer.online ? 'চালু' : 'বন্ধ'}
                        {printer.queue !== null ? ` · সারিতে ${printer.queue}` : ''}
                      </span>
                      {printer.color && <Badge>রঙিন</Badge>}
                      {printer.bw && <Badge>সাদা-কালো</Badge>}
                      {printer.paperSizes.map((size) => <Badge key={size}>{size}</Badge>)}
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-2 pl-4">
                      <select
                        aria-label={`${printer.name}-এর কাজ`}
                        value={printer.role}
                        disabled={busy}
                        onChange={(e) => printerMut.mutate({ printer, body: { role: e.target.value } })}
                        className={`${field.input} !w-auto min-w-44`}
                      >
                        {!roleKnown && <option value={printer.role}>{printer.role}</option>}
                        {ROLE_OPTIONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                      </select>
                      {!printer.isDefault && (
                        <button type="button" disabled={busy} className={btn.secondary}
                          onClick={() => printerMut.mutate({ printer, body: { isDefault: true } })}>
                          <Check className="h-4 w-4" aria-hidden /> প্রধান করুন
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <Card title="সেবা চালু / বন্ধ" description="বন্ধ করা সেবা এই দোকানের গ্রাহকরা দেখবেন না">
          <div className="space-y-2">
            <LockToggle
              label="পুরো দোকান"
              locked={locks.shopLocked}
              busy={busyLocks}
              onToggle={() => toggle({ ...locks, shopLocked: !locks.shopLocked }, locks.shopLocked ? 'দোকান চালু' : 'দোকান বন্ধ')}
            />
            <div className="grid gap-2 sm:grid-cols-2">
              {SHOP_FEATURES.map((feature) => (
                <LockToggle
                  key={feature}
                  label={SHOP_FEATURE_LABELS[feature]}
                  locked={locks.featureLocks[feature]}
                  busy={busyLocks}
                  onToggle={() => toggle(
                    { ...locks, featureLocks: { ...locks.featureLocks, [feature]: !locks.featureLocks[feature] } },
                    `${SHOP_FEATURE_LABELS[feature]} ${locks.featureLocks[feature] ? 'চালু' : 'বন্ধ'}`,
                  )}
                />
              ))}
              <LockToggle label="দোকান দাম বদলাতে পারবে" locked={locks.priceEditLocked} busy={busyLocks}
                onToggle={() => toggle({ ...locks, priceEditLocked: !locks.priceEditLocked }, 'দাম বদলানোর অনুমতি')} />
              <LockToggle label="দোকান পেমেন্ট বদলাতে পারবে" locked={locks.paymentEditLocked} busy={busyLocks}
                onToggle={() => toggle({ ...locks, paymentEditLocked: !locks.paymentEditLocked }, 'পেমেন্ট বদলানোর অনুমতি')} />
            </div>
          </div>
        </Card>

        <Card title="দাম, পেমেন্ট ও কমিশন" description="খালি রাখলে সাধারণ সেটিংসের দাম প্রযোজ্য">
          <div className="space-y-6">
            <CommissionEditor deviceId={deviceId} name={detail.name} />
            <div className="border-t border-ink-100 pt-5 [&>div]:!mt-0">
              <ShopSettingsPanel
                key={`${deviceId}-${detail.priceOverrides ? 'overrides' : 'global'}`}
                deviceId={deviceId}
                name={detail.name}
                initialOverrides={detail.priceOverrides}
                initialMethods={detail.paymentMethods}
                defaultOpen
                priceLocked={locks.priceEditLocked}
                paymentLocked={locks.paymentEditLocked}
              />
            </div>
          </div>
        </Card>

        <Card title="দোকানের তথ্য ও PC-র সংযোগ">
          <ShopIdentity key={`${detail.name}|${detail.location ?? ''}|${detail.contactPhone ?? ''}`} deviceId={deviceId} name={detail.name}
            location={detail.location ?? ''} contactPhone={detail.contactPhone ?? ''} />
        </Card>

        <div className="space-y-6">
          <Card title="সেবা ব্যবহার" padded={false}>
            <ul className="divide-y divide-ink-100">
              {detail.features.map((f) => (
                <li key={f.key} className="flex items-center justify-between gap-3 px-5 py-3">
                  <span className="flex items-center gap-2 text-sm text-text-dark">
                    <Activity className="h-4 w-4 text-ink-400" aria-hidden />{f.label}
                  </span>
                  <span className="text-right">
                    <span className="text-sm font-semibold tabular-nums">{f.count ?? '—'}</span>
                    {f.lastUsedAt && <span className="block text-xs text-ink-500">শেষ {formatWhen(f.lastUsedAt)}</span>}
                  </span>
                </li>
              ))}
            </ul>
          </Card>

          <Card title="সাম্প্রতিক কাজ" padded={false}>
            {activity.length === 0 ? (
              <Empty icon={History} title="এখনো কোনো কাজ নেই" />
            ) : (
              <ul className="divide-y divide-ink-100">
                {activity.slice(0, 20).map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-3 px-5 py-3">
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium text-text-dark">
                        {item.label}{item.detail ? ` · ${item.detail}` : ''}
                      </span>
                      <span className="block text-xs text-ink-500">
                        {formatWhen(item.createdAt)}
                        {item.status ? ` · ${STATUS_LABELS[item.status] ?? item.status}` : ''}
                      </span>
                    </span>
                    <span className="shrink-0 text-sm font-semibold tabular-nums">
                      {item.amount === null ? '—' : formatBdt(item.amount)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </AdminPage>
  );
}
