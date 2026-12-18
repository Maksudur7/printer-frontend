'use client';

import { useCallback, useEffect, useState } from 'react';
import { CalendarDays, Loader2, Printer, RefreshCw } from 'lucide-react';
import { apiClient } from '@/lib/apiClient';
import { formatBdt } from '@/lib/pricing';

/**
 * Day-end report: date + optional kiosk, cash / gateway / commission /
 * shop-due totals, print or save-as-PDF via window.print().
 *
 * Exact contract: GET /v1/reports/day-end?date=YYYY-MM-DD&kioskId=
 * -> { cashCollected, gatewayCollected, grossCollected,
 *      commissionAmount, shopDue, platformDueToShop, perKiosk, ... }
 * shopDue = shop pays platform today; platformDueToShop = platform
 * pays shop. Missing numbers show "—", never an invented total.
 */

interface DayEndRow {
  label: string;
  orders: number | null;
  cash: number | null;
  gateway: number | null;
  total: number | null;
  commission: number | null;
  shopDue: number | null;
}

interface DayEndReport extends DayEndRow {
  platformDueToShop: number | null;
  rows: DayEndRow[];
}

const num = (v: unknown): number | null => {
  const n = Number(v);
  return v !== undefined && v !== null && v !== '' && Number.isFinite(n) ? n : null;
};

const pick = (obj: Record<string, unknown>, keys: string[]): number | null => {
  for (const k of keys) {
    const v = num(obj[k]);
    if (v !== null) return v;
  }
  return null;
};

function normalizeRow(raw: unknown, fallbackLabel: string): DayEndRow {
  const o = (raw ?? {}) as Record<string, unknown>;
  const cash = pick(o, ['cashCollected', 'cashTotal', 'cash']);
  const gateway = pick(o, ['gatewayCollected', 'gatewayTotal', 'gateway']);
  let total = pick(o, ['grossCollected', 'totalSales', 'total']);
  if (total === null && cash !== null && gateway !== null) total = cash + gateway;
  return {
    label: String(o.kioskName ?? o.name ?? o.label ?? o.deviceId ?? o.kioskId ?? fallbackLabel),
    orders: pick(o, ['ordersPaid', 'orderCount', 'orders']),
    cash,
    gateway,
    total,
    commission: pick(o, ['commissionAmount', 'commissionTotal', 'commission']),
    shopDue: pick(o, ['shopDue']),
  };
}

function normalizeReport(data: unknown): DayEndReport {
  const root = (data ?? {}) as Record<string, unknown>;
  const body = ((root.report ?? root.data ?? root) ?? {}) as Record<string, unknown>;
  const totalsRaw =
    (body.totals as Record<string, unknown> | undefined) ??
    (body.summary as Record<string, unknown> | undefined) ??
    body;
  const rowsRaw = Array.isArray(body.perKiosk) ? body.perKiosk : [];
  return {
    ...normalizeRow(totalsRaw, 'সব দোকান'),
    platformDueToShop: pick(totalsRaw, ['platformDueToShop']),
    rows: (rowsRaw as unknown[]).map((r, i) => normalizeRow(r, `দোকান ${i + 1}`)),
  };
}

const todayLocal = () => {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const show = (v: number | null) => (v === null ? '—' : formatBdt(v));

export default function DayEndReportPage() {
  const [date, setDate] = useState(todayLocal());
  const [kioskId, setKioskId] = useState('');
  const [kiosks, setKiosks] = useState<{ deviceId: string; name: string }[]>([]);
  const [report, setReport] = useState<DayEndReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    apiClient
      .get('/v1/kiosk/admin/stats')
      .then((res) => {
        const devices = res.data.devices || res.data.kioskFleet || [];
        setKiosks(
          devices.map((d: { deviceId: string; name?: string }) => ({
            deviceId: d.deviceId,
            name: d.name || d.deviceId,
          })),
        );
      })
      .catch(() => setKiosks([]));
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiClient.get('/v1/reports/day-end', {
        params: { date, ...(kioskId ? { kioskId } : {}) },
        timeout: 15_000,
      });
      setReport(normalizeReport(res.data));
    } catch (err) {
      setReport(null);
      setError(
        `দিনের হিসাব লোড করা যায়নি${err instanceof Error && err.message ? ` (${err.message})` : ''}। আবার চেষ্টা করুন।`,
      );
    } finally {
      setLoading(false);
    }
  }, [date, kioskId]);

  useEffect(() => {
    load();
  }, [load]);

  const cards = report
    ? [
        { label: 'মোট বিক্রি', value: show(report.total) },
        { label: 'নগদ (দোকানে)', value: show(report.cash) },
        { label: 'গেটওয়ে (বিকাশ/কার্ড)', value: show(report.gateway) },
        { label: 'কমিশন', value: show(report.commission) },
        { label: 'দোকান প্ল্যাটফর্মকে দেবে', value: show(report.shopDue) },
        { label: 'প্ল্যাটফর্ম দোকানকে দেবে', value: show(report.platformDueToShop) },
        {
          label: 'মোট অর্ডার',
          value: report.orders === null ? '—' : `${report.orders}টি`,
        },
      ]
    : [];

  return (
    <div className="max-w-5xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div>
          <h1 className="page-title">দিনের <span className="text-primary-dark">হিসাব</span></h1>
          <p className="text-[11px] font-black opacity-70">তারিখ ও দোকান অনুযায়ী নগদ, গেটওয়ে, কমিশন ও দোকানের পাওনা</p>
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          disabled={!report}
          className="btn-primary flex min-h-12 items-center gap-2 px-5 disabled:opacity-50"
        >
          <Printer size={18} aria-hidden /> প্রিন্ট / PDF
        </button>
      </div>

      <div className="glass-card flex flex-wrap items-end gap-4 p-5 print:hidden">
        <div>
          <label htmlFor="report-date" className="field-label flex items-center gap-1">
            <CalendarDays size={16} aria-hidden /> তারিখ
          </label>
          <input
            id="report-date"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="input-field"
          />
        </div>
        <div>
          <label htmlFor="report-kiosk" className="field-label">দোকান</label>
          <select
            id="report-kiosk"
            value={kioskId}
            onChange={(e) => setKioskId(e.target.value)}
            className="input-field"
          >
            <option value="">সব দোকান</option>
            {kiosks.map((k) => (
              <option key={k.deviceId} value={k.deviceId}>{k.name}</option>
            ))}
          </select>
        </div>
        <button
          type="button"
          onClick={load}
          disabled={loading}
          className="flex min-h-12 items-center gap-2 rounded-2xl bg-white/70 px-4 font-black disabled:opacity-50"
        >
          <RefreshCw size={18} className={loading ? 'animate-spin' : ''} aria-hidden />
          হিসাব দেখুন
        </button>
      </div>

      {/* Printable report body */}
      <div className="print-area space-y-6">
        <div className="hidden print:block">
          <h1 className="text-2xl font-black">SmartPrint — দিনের হিসাব</h1>
          <p className="font-bold">
            তারিখ: {date}
            {kioskId ? ` · দোকান: ${kiosks.find((k) => k.deviceId === kioskId)?.name ?? kioskId}` : ' · সব দোকান'}
          </p>
        </div>

        {loading && (
          <p role="status" className="flex items-center gap-2 font-bold print:hidden">
            <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> হিসাব লোড হচ্ছে…
          </p>
        )}
        {error && !loading && (
          <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-4 font-bold text-red-700 print:hidden">
            {error}
            <button type="button" onClick={load} className="ml-2 min-h-12 px-3 font-black underline underline-offset-2">
              আবার চেষ্টা করুন
            </button>
          </div>
        )}

        {report && !loading && (
          <>
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
              {cards.map((c) => (
                <div key={c.label} className="glass-card p-5 print:border print:border-gray-300 print:bg-white">
                  <p className="text-sm font-black opacity-70">{c.label}</p>
                  <p className="mt-1 text-3xl font-black text-primary-dark">{c.value}</p>
                </div>
              ))}
            </div>

            {report.rows.length > 0 && (
              <div className="glass-card overflow-x-auto p-5 print:border print:border-gray-300 print:bg-white">
                <h2 className="mb-4 text-lg font-black">দোকান অনুযায়ী</h2>
                <table className="w-full min-w-[640px] text-left">
                  <thead>
                    <tr className="border-b border-white/60 print:border-gray-300">
                      {['দোকান', 'অর্ডার', 'নগদ', 'গেটওয়ে', 'মোট', 'কমিশন', 'দোকান দেবে'].map((h) => (
                        <th key={h} className="pb-3 pr-3 text-sm font-black opacity-70">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/40 print:divide-gray-200">
                    {report.rows.map((r, i) => (
                      <tr key={`${r.label}-${i}`}>
                        <td className="py-3 pr-3 font-black">{r.label}</td>
                        <td className="py-3 pr-3 font-bold">{r.orders === null ? '—' : r.orders}</td>
                        <td className="py-3 pr-3 font-bold">{show(r.cash)}</td>
                        <td className="py-3 pr-3 font-bold">{show(r.gateway)}</td>
                        <td className="py-3 pr-3 font-black">{show(r.total)}</td>
                        <td className="py-3 pr-3 font-bold">{show(r.commission)}</td>
                        <td className="py-3 font-black text-primary-dark">{show(r.shopDue)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="text-sm font-bold opacity-70">
              “—” মানে সার্ভার ওই সংখ্যাটি এখনো পাঠায়নি — অনুমান করে বসানো হয়নি।
            </p>
          </>
        )}
      </div>
    </div>
  );
}
