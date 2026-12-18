'use client';

import { useCallback, useEffect, useState } from 'react';
import { Activity, Loader2, Printer, RefreshCw } from 'lucide-react';
import Link from 'next/link';
import { apiClient } from '@/lib/apiClient';
import { formatBdt } from '@/lib/pricing';
import {
  asRecord, formatWhen, normalizeFeatureUse, pickNum, pickStr, unwrap,
  type FeatureUse,
} from '@/lib/shopUsage';

/**
 * Shop monitoring (read-only): which features each shop's customers
 * actually use, orders/revenue today, agent version, online status.
 * No controls here by design — settings live on the kiosk detail page.
 *
 * Contract: GET /v1/reports/shop-usage (admin) ->
 * { shops: [{ deviceId, name, status, lastHeartbeat, softwareVersion,
 *   ordersToday, totalOrders, revenueToday,
 *   features: { photo, upload, design, document, template,
 *               reprint: { count, lastUsedAt } } }] }
 * Parsed defensively: feature values may be a count or {count,
 * lastUsedAt}; missing numbers show "—", never an invented value.
 */

interface ShopUse {
  deviceId: string;
  name: string;
  status: string;
  lastHeartbeat: string | null;
  softwareVersion: string | null;
  ordersToday: number | null;
  totalOrders: number | null;
  revenueToday: number | null;
  features: FeatureUse[];
}

function normalizeShop(raw: unknown, index: number): ShopUse {
  const o = asRecord(raw);
  const deviceId = pickStr(o, ['deviceId', 'kioskId', 'id']) ?? `shop-${index + 1}`;
  return {
    deviceId,
    name: pickStr(o, ['name', 'shopName', 'kioskName']) ?? deviceId,
    status: (pickStr(o, ['status']) ?? '').toUpperCase(),
    lastHeartbeat: pickStr(o, ['lastHeartbeat', 'lastSeenAt', 'heartbeatAt', 'updatedAt']),
    softwareVersion: pickStr(o, ['softwareVersion', 'agentVersion', 'version']),
    ordersToday: pickNum(o, ['ordersToday', 'todayOrders', 'orders']),
    totalOrders: pickNum(o, ['totalOrders', 'ordersTotal', 'allTimeOrders']),
    revenueToday: pickNum(o, ['revenueToday', 'todayRevenue', 'revenue']),
    features: normalizeFeatureUse(o),
  };
}

function normalizeShops(data: unknown): ShopUse[] {
  const body = unwrap(data);
  const list = Array.isArray(data)
    ? data
    : Array.isArray(body.shops)
      ? body.shops
      : Array.isArray(body.perKiosk)
        ? body.perKiosk
        : Array.isArray(body.kiosks)
          ? body.kiosks
          : [];
  return (list as unknown[]).map(normalizeShop);
}


const isOnline = (status: string) => status === 'ONLINE' || status === 'ACTIVE';

export default function MonitoringPage() {
  const [shops, setShops] = useState<ShopUse[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiClient.get('/v1/reports/shop-usage', { timeout: 15_000 });
      setShops(normalizeShops(res.data));
    } catch (err) {
      setShops(null);
      setError((err instanceof Error ? err.message : '') || 'তথ্য লোড করা যায়নি।');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="page-title">দোকান <span className="text-primary-dark">নজরদারি</span></h1>
          <p className="text-[11px] font-black opacity-70">কোন দোকানে কোন সেবা কতটা চলছে</p>
        </div>
        <button
          type="button"
          aria-label="আবার লোড করুন"
          onClick={load}
          className="p-4 glass-panel hover:bg-primary hover:text-white transition-all"
        >
          <RefreshCw size={20} className={loading ? 'animate-spin' : ''} />
        </button>
      </div>

      {error && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm font-bold text-red-700">
          <span>তথ্য পাওয়া যাচ্ছে না: {error}</span>
          <button type="button" onClick={load} className="min-h-12 shrink-0 px-3 underline underline-offset-2">
            আবার চেষ্টা করুন
          </button>
        </div>
      )}

      {loading && !shops ? (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3" aria-busy="true" aria-label="লোড হচ্ছে">
          {Array(3).fill(0).map((_, i) => (
            <div key={i} className="glass-card flex h-64 animate-pulse flex-col items-center justify-center bg-white/20 p-8">
              <Loader2 className="animate-spin text-primary-dark" size={32} />
            </div>
          ))}
        </div>
      ) : shops && shops.length === 0 && !error ? (
        <div className="glass-card py-20 text-center">
          <Printer size={48} className="mx-auto mb-4 opacity-20" aria-hidden />
          <p className="text-sm font-black opacity-70">এখনো কোনো দোকানের তথ্য নেই</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
          {(shops ?? []).map((shop) => (
            <article key={shop.deviceId} className="glass-card p-6">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="truncate text-lg font-extrabold leading-tight">{shop.name}</h2>
                  <p className="text-[11px] font-black uppercase opacity-70">{shop.deviceId}</p>
                </div>
                <span className={`flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-black text-white ${isOnline(shop.status) ? 'bg-primary' : 'bg-ink-400'}`}>
                  <span className="h-1.5 w-1.5 rounded-full bg-white" aria-hidden />
                  {isOnline(shop.status) ? 'চালু' : shop.status === 'MAINTENANCE' ? 'রক্ষণাবেক্ষণ' : 'বন্ধ'}
                </span>
              </div>

              <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-2xl bg-white/50 px-2 py-3">
                  <dt className="text-[11px] font-black opacity-70">আজ অর্ডার</dt>
                  <dd className="text-xl font-black text-primary-dark">{shop.ordersToday ?? '—'}</dd>
                </div>
                <div className="rounded-2xl bg-white/50 px-2 py-3">
                  <dt className="text-[11px] font-black opacity-70">আজ আয়</dt>
                  <dd className="text-xl font-black text-primary-dark">
                    {shop.revenueToday === null ? '—' : formatBdt(shop.revenueToday)}
                  </dd>
                </div>
                <div className="rounded-2xl bg-white/50 px-2 py-3">
                  <dt className="text-[11px] font-black opacity-70">মোট অর্ডার</dt>
                  <dd className="text-xl font-black text-primary-dark">{shop.totalOrders ?? '—'}</dd>
                </div>
              </dl>

              <ul className="mt-4 space-y-1.5" aria-label={`${shop.name}-এ সেবা ব্যবহার`}>
                {shop.features.map((f) => (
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

              <p className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-white/60 pt-3 text-[11px] font-black opacity-75">
                <span className="flex items-center gap-1">
                  <Activity size={12} aria-hidden /> শেষ যোগাযোগ {formatWhen(shop.lastHeartbeat)}
                </span>
                <span>সংস্করণ {shop.softwareVersion ?? '—'}</span>
                <Link
                  href={`/admin/kiosks/${encodeURIComponent(shop.deviceId)}`}
                  className="ml-auto min-h-12 content-center text-sm font-black text-primary-dark underline underline-offset-2"
                >
                  বিস্তারিত
                </Link>
              </p>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
