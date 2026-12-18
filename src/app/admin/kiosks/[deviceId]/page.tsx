'use client';

import { use, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Activity, ArrowLeft, Check, History, Loader2, Lock, LockOpen,
  Printer, RefreshCw, Star,
} from 'lucide-react';
import { apiClient } from '@/lib/apiClient';
import {
  SHOP_FEATURES, SHOP_FEATURE_LABELS, formatBdt, invalidatePricingCache,
  normalizeLockedFeatures, type ShopFeature,
} from '@/lib/pricing';
import {
  asRecord, formatWhen, normalizeFeatureUse, pickNum, pickStr, unwrap,
  type FeatureUse,
} from '@/lib/shopUsage';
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

const TYPE_LABELS: Record<string, string> = {
  photo: 'ছবি', print: 'আপলোড প্রিন্ট', upload: 'আপলোড প্রিন্ট',
  design: 'ডিজাইন', document: 'ডকুমেন্ট', template: 'টেমপ্লেট', reprint: 'আবার প্রিন্ট',
};

function normalizeActivity(raw: unknown, index: number): ActivityItem {
  const o = asRecord(raw);
  const type = (pickStr(o, ['type', 'jobType', 'feature', 'serviceType', 'kind']) ?? '').toLowerCase();
  const token = pickStr(o, ['token', 'orderNumber', 'code']);
  return {
    id: pickStr(o, ['id', 'jobId', 'orderId']) ?? `activity-${index}`,
    label: TYPE_LABELS[type] ?? (type || 'কাজ'),
    detail: pickStr(o, ['fileName', 'title', 'name']) ?? (token ? `টোকেন ${token}` : ''),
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
    softwareVersion: pickStr(o, ['softwareVersion', 'agentVersion', 'version']),
    lastHeartbeat: pickStr(o, ['lastHeartbeat', 'lastSeenAt', 'heartbeatAt', 'updatedAt']),
    ordersToday: pickNum(o, ['ordersToday', 'todayOrders']) ?? pickNum(usage, ['ordersToday']),
    totalOrders: pickNum(o, ['totalOrders', 'ordersTotal']) ?? pickNum(usage, ['totalOrders']),
    revenueToday: pickNum(o, ['revenueToday', 'todayRevenue']) ?? pickNum(usage, ['revenueToday']),
    paperLevel: pickNum(o, ['paperLevel']),
    inkLevel: pickNum(o, ['inkLevel']),
    features: normalizeFeatureUse(o),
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
      aria-checked={locked}
      aria-label={`${label} ${locked ? 'বন্ধ আছে, খুলুন' : 'চালু আছে, বন্ধ করুন'}`}
      disabled={busy}
      onClick={onToggle}
      className={`flex min-h-12 w-full items-center justify-between gap-2 rounded-2xl border-2 px-3 text-sm font-black transition disabled:opacity-50 ${
        locked ? 'border-red-300 bg-red-50 text-red-700' : 'border-white/80 bg-white/60'
      }`}
    >
      <span className="flex items-center gap-1.5">
        {locked ? <Lock size={15} aria-hidden /> : <LockOpen size={15} aria-hidden />}
        {label}
      </span>
      <span className={`rounded-full px-2 py-0.5 text-[11px] ${locked ? 'bg-red-600 text-white' : 'bg-primary/15 text-primary-dark'}`}>
        {locked ? 'বন্ধ' : 'চালু'}
      </span>
    </button>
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

  const [detail, setDetail] = useState<Detail | null>(null);
  const [printers, setPrinters] = useState<PrinterInfo[]>([]);
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    const [d, p, a] = await Promise.allSettled([
      apiClient.get(`${base}/detail`, { timeout: 15_000 }),
      apiClient.get(`${base}/printers`, { timeout: 15_000 }),
      apiClient.get(`${base}/activity`, { timeout: 15_000 }),
    ]);
    if (d.status === 'fulfilled') {
      const normalized = normalizeDetail(d.value.data, deviceId);
      setDetail(normalized);
      const fromEndpoint = p.status === 'fulfilled'
        ? listOf(p.value.data, ['printers', 'items']).map(normalizePrinter)
        : [];
      setPrinters(fromEndpoint.length > 0 ? fromEndpoint : normalized.embeddedPrinters);
      const act = a.status === 'fulfilled'
        ? listOf(a.value.data, ['activity', 'jobs', 'items', 'recentJobs']).map(normalizeActivity)
        : [];
      setActivity(act.length > 0 ? act : normalized.embeddedActivity);
    } else {
      setDetail(null);
      setError(
        (d.reason instanceof Error ? d.reason.message : '') ||
        'দোকানের তথ্য লোড করা যায়নি।',
      );
    }
    setLoading(false);
  }, [base, deviceId]);

  useEffect(() => { load(); }, [load]);

  const fail = (err: unknown, fallback: string) =>
    setNotice({
      type: 'error',
      text: `${fallback}${err instanceof Error && err.message ? ` (${err.message})` : ''}`,
    });

  const patchPrinter = async (printer: PrinterInfo, body: { isDefault?: boolean; role?: string }) => {
    setBusy(`printer-${printer.id}`);
    setNotice(null);
    const prev = printers;
    setPrinters((list) => list.map((x) => ({
      ...x,
      ...(body.isDefault ? { isDefault: x.id === printer.id } : {}),
      ...(x.id === printer.id && body.role ? { role: body.role } : {}),
    })));
    try {
      await apiClient.patch(`${base}/printers/${encodeURIComponent(printer.id)}`, body);
      setNotice({
        type: 'success',
        text: body.isDefault
          ? `${printer.name} এখন প্রধান প্রিন্টার।`
          : `${printer.name}-এর কাজ বদলানো হয়েছে।`,
      });
    } catch (err) {
      setPrinters(prev);
      fail(err, 'প্রিন্টার সেটিংস সংরক্ষণ হয়নি।');
    } finally {
      setBusy('');
    }
  };

  const saveLocks = async (next: Locks, label: string) => {
    if (!detail) return;
    setBusy('locks');
    setNotice(null);
    const prev = detail.locks;
    setDetail({ ...detail, locks: next });
    try {
      await apiClient.patch(`${base}/locks`, next);
      invalidatePricingCache();
      setNotice({ type: 'success', text: `${label} সংরক্ষণ হয়েছে।` });
    } catch (err) {
      setDetail((d) => (d ? { ...d, locks: prev } : d));
      fail(err, 'তালা সংরক্ষণ হয়নি।');
    } finally {
      setBusy('');
    }
  };

  if (loading && !detail) {
    return (
      <div className="glass-card flex h-64 flex-col items-center justify-center p-8" aria-busy="true" aria-label="লোড হচ্ছে">
        <Loader2 className="animate-spin text-primary-dark" size={32} />
      </div>
    );
  }

  if (!detail) {
    return (
      <div className="space-y-4">
        <Link href="/admin/kiosks" className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-white/70 px-3 font-bold text-primary-dark">
          <ArrowLeft size={16} aria-hidden /> সব দোকান
        </Link>
        <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-5 font-bold text-red-700">
          {error || 'দোকানটি পাওয়া যাচ্ছে না।'}
          <button type="button" onClick={load} className="ml-3 min-h-12 px-2 underline underline-offset-2">
            আবার চেষ্টা করুন
          </button>
        </div>
      </div>
    );
  }

  const locks = detail.locks;
  const online = detail.status === 'ONLINE';

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Link href="/admin/kiosks" className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-white/70 px-3 font-bold text-primary-dark">
            <ArrowLeft size={16} aria-hidden /> সব দোকান
          </Link>
          <h1 className="page-title mt-2">{detail.name}</h1>
          <p className="text-[11px] font-black uppercase opacity-70">
            {deviceId}{detail.location ? ` · ${detail.location}` : ''}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-black text-white ${online ? 'bg-primary' : 'bg-ink-400'}`}>
            <span className="h-1.5 w-1.5 rounded-full bg-white" aria-hidden />
            {STATUS_LABELS[detail.status] ?? (detail.status || 'জানা নেই')}
          </span>
          <button type="button" aria-label="আবার লোড করুন" onClick={load}
            className="glass-panel p-3.5 transition-all hover:bg-primary hover:text-white">
            <RefreshCw size={18} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {notice && (
        <p role={notice.type === 'error' ? 'alert' : 'status'}
          className={`rounded-2xl border p-3.5 text-sm font-bold ${
            notice.type === 'success'
              ? 'border-secondary/60 bg-secondary/30 text-primary-dark'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}>
          {notice.text}
        </p>
      )}

      {/* Summary strip */}
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {[
          ['আজ অর্ডার', detail.ordersToday ?? '—'],
          ['আজ আয়', detail.revenueToday === null ? '—' : formatBdt(detail.revenueToday)],
          ['মোট অর্ডার', detail.totalOrders ?? '—'],
          ['সংস্করণ', detail.softwareVersion ?? '—'],
          ['শেষ যোগাযোগ', formatWhen(detail.lastHeartbeat)],
          ['কাগজ / কালি', `${detail.paperLevel ?? '—'}% / ${detail.inkLevel ?? '—'}%`],
        ].map(([label, value]) => (
          <div key={label} className="glass-card px-3 py-3 text-center">
            <dt className="text-[11px] font-black opacity-70">{label}</dt>
            <dd className="truncate text-base font-black text-primary-dark">{value}</dd>
          </div>
        ))}
      </dl>

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
        {/* Printers */}
        <section aria-label="প্রিন্টার" className="glass-card p-5">
          <h2 className="flex items-center gap-2 text-base font-black">
            <Printer size={18} className="text-primary-dark" aria-hidden /> প্রিন্টার ({printers.length})
          </h2>
          {printers.length === 0 ? (
            <p className="mt-3 text-sm font-bold opacity-70">
              কোনো প্রিন্টার পাওয়া যাচ্ছে না — মেশিন চালু হলে এখানে দেখাবে।
            </p>
          ) : (
            <ul className="mt-3 space-y-2.5">
              {printers.map((printer) => {
                const roleKnown = ROLE_OPTIONS.some((r) => r.value === printer.role);
                return (
                  <li key={printer.id} className="rounded-2xl bg-white/50 p-3.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${printer.online ? 'bg-primary' : 'bg-ink-400'}`} aria-hidden />
                      <span className="min-w-0 flex-1 truncate font-black">{printer.name}</span>
                      {printer.isDefault && (
                        <span className="flex items-center gap-1 rounded-full bg-secondary/50 px-2 py-0.5 text-[11px] font-black text-primary-dark">
                          <Star size={11} aria-hidden /> প্রধান
                        </span>
                      )}
                      <span className="text-[11px] font-black opacity-70">
                        {printer.online === null ? 'অবস্থা জানা নেই' : printer.online ? 'চালু' : 'বন্ধ'}
                        {printer.queue !== null ? ` · সারিতে ${printer.queue}` : ''}
                      </span>
                    </div>
                    <p className="mt-1.5 flex flex-wrap gap-1.5 text-[11px] font-black">
                      {printer.color && <span className="rounded-full bg-accent/30 px-2 py-0.5">রঙিন</span>}
                      {printer.bw && <span className="rounded-full bg-ink-200 px-2 py-0.5">সাদা-কালো</span>}
                      {printer.paperSizes.map((size) => (
                        <span key={size} className="rounded-full bg-white/80 px-2 py-0.5">{size}</span>
                      ))}
                    </p>
                    <div className="mt-2.5 flex flex-wrap items-center gap-2">
                      <label className="flex items-center gap-2 text-xs font-black">
                        কাজ
                        <select
                          aria-label={`${printer.name}-এর কাজ`}
                          value={printer.role}
                          disabled={busy === `printer-${printer.id}`}
                          onChange={(e) => patchPrinter(printer, { role: e.target.value })}
                          className="min-h-12 rounded-xl border border-white/80 bg-white/80 px-2.5 text-sm font-bold outline-none focus:border-primary"
                        >
                          {!roleKnown && <option value={printer.role}>{printer.role}</option>}
                          {ROLE_OPTIONS.map((r) => (
                            <option key={r.value} value={r.value}>{r.label}</option>
                          ))}
                        </select>
                      </label>
                      {!printer.isDefault && (
                        <button
                          type="button"
                          disabled={busy === `printer-${printer.id}`}
                          onClick={() => patchPrinter(printer, { isDefault: true })}
                          className="flex min-h-12 items-center gap-1.5 rounded-xl bg-white/80 px-3 text-sm font-black text-primary-dark transition hover:bg-white disabled:opacity-50"
                        >
                          <Check size={15} aria-hidden /> প্রধান করুন
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Locks */}
        <section aria-label="তালা" className="glass-card p-5">
          <h2 className="flex items-center gap-2 text-base font-black">
            <Lock size={18} className="text-primary-dark" aria-hidden /> তালা
          </h2>
          <div className="mt-3 space-y-2">
            <LockToggle
              label="পুরো দোকান"
              locked={locks.shopLocked}
              busy={busy === 'locks'}
              onToggle={() => saveLocks(
                { ...locks, shopLocked: !locks.shopLocked },
                locks.shopLocked ? 'দোকান খোলা' : 'দোকান বন্ধ',
              )}
            />
            <div className="grid grid-cols-2 gap-2">
              {SHOP_FEATURES.map((feature) => (
                <LockToggle
                  key={feature}
                  label={SHOP_FEATURE_LABELS[feature]}
                  locked={locks.featureLocks[feature]}
                  busy={busy === 'locks'}
                  onToggle={() => saveLocks(
                    {
                      ...locks,
                      featureLocks: {
                        ...locks.featureLocks,
                        [feature]: !locks.featureLocks[feature],
                      },
                    },
                    `${SHOP_FEATURE_LABELS[feature]} ${locks.featureLocks[feature] ? 'চালু' : 'বন্ধ'}`,
                  )}
                />
              ))}
              <LockToggle
                label="দাম বদলানো"
                locked={locks.priceEditLocked}
                busy={busy === 'locks'}
                onToggle={() => saveLocks(
                  { ...locks, priceEditLocked: !locks.priceEditLocked },
                  `দাম বদলানো ${locks.priceEditLocked ? 'চালু' : 'বন্ধ'}`,
                )}
              />
              <LockToggle
                label="পেমেন্ট বদলানো"
                locked={locks.paymentEditLocked}
                busy={busy === 'locks'}
                onToggle={() => saveLocks(
                  { ...locks, paymentEditLocked: !locks.paymentEditLocked },
                  `পেমেন্ট বদলানো ${locks.paymentEditLocked ? 'চালু' : 'বন্ধ'}`,
                )}
              />
            </div>
          </div>

          {/* Feature usage */}
          <h2 className="mt-5 flex items-center gap-2 text-base font-black">
            <Activity size={18} className="text-primary-dark" aria-hidden /> সেবা ব্যবহার
          </h2>
          <ul className="mt-3 space-y-1.5">
            {detail.features.map((f) => (
              <li key={f.key} className="flex items-baseline justify-between gap-3 rounded-xl bg-white/40 px-3 py-2">
                <span className="text-sm font-black">{f.label}</span>
                <span className="text-right">
                  <span className="font-black text-primary-dark">{f.count ?? '—'}</span>
                  {f.lastUsedAt && (
                    <span className="block text-[11px] font-bold opacity-70">
                      শেষ {formatWhen(f.lastUsedAt)}
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </section>

        {/* Price / payment settings (moved from kiosk list) */}
        <section aria-label="দাম ও পেমেন্ট সেটিংস" className="glass-card p-5 [&>div]:!mt-0">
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
        </section>

        {/* Recent activity */}
        <section aria-label="সাম্প্রতিক কাজ" className="glass-card p-5">
          <h2 className="flex items-center gap-2 text-base font-black">
            <History size={18} className="text-primary-dark" aria-hidden /> সাম্প্রতিক কাজ
          </h2>
          {activity.length === 0 ? (
            <p className="mt-3 text-sm font-bold opacity-70">এখনো কোনো কাজ নেই।</p>
          ) : (
            <ul className="mt-3 divide-y divide-white/60">
              {activity.slice(0, 20).map((item) => (
                <li key={item.id} className="flex items-baseline justify-between gap-3 py-2.5">
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-black">
                      {item.label}{item.detail ? ` · ${item.detail}` : ''}
                    </span>
                    <span className="block text-[11px] font-bold opacity-70">
                      {formatWhen(item.createdAt)}
                      {item.status ? ` · ${STATUS_LABELS[item.status] ?? item.status}` : ''}
                    </span>
                  </span>
                  <span className="shrink-0 font-black text-primary-dark">
                    {item.amount === null ? '—' : formatBdt(item.amount)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
