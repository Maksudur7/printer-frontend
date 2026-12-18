'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { History, Loader2, RefreshCw, Search } from 'lucide-react';
import { apiClient } from '@/lib/apiClient';
import { formatBdt } from '@/lib/pricing';
import { jobStatusLabel } from '@/lib/jobStatus';
import { isBdPhone, normalizePhone, normalizeTokenInput } from '@/lib/phoneSearch';

/**
 * Admin job-history search: token / phone / file name, service and
 * status filters.
 *
 * Exact contract: GET /v1/jobs/history?token=&phone=&date=&from=&to=
 * &kioskId=&serviceType=&page=&limit= -> { data, total, page, limit }
 * A phone-looking query goes as phone=, anything else as token=;
 * status narrowing is client-side (no status param on the backend).
 */

interface AdminJob {
  id: string;
  token: string;
  service: string;
  status: string;
  paymentStatus: string;
  amount: number | null;
  phone: string;
  kiosk: string;
  fileName: string;
  createdAt: string;
}

const SERVICE_LABELS: Record<string, string> = {
  PHOTO_STUDIO: 'ছবি',
  DESIGN_STUDIO: 'ডিজাইন',
  DOCUMENT_SERVICE: 'ডকুমেন্ট',
  GENERAL_PRINT: 'ফাইল প্রিন্ট',
  TEMPLATE: 'টেমপ্লেট',
  photo: 'ছবি',
  design: 'ডিজাইন',
  document: 'ডকুমেন্ট',
  print: 'ফাইল প্রিন্ট',
  template: 'টেমপ্লেট',
};

function normalizeJob(raw: unknown, i: number): AdminJob {
  const o = (raw ?? {}) as Record<string, unknown>;
  const amount = Number(o.totalAmount ?? o.amount ?? o.price);
  return {
    id: String(o.orderId ?? o.id ?? i),
    token: String(o.token ?? o.orderNumber ?? ''),
    service: String(o.serviceType ?? o.type ?? o.service ?? ''),
    status: String(o.printStatus ?? o.jobStatus ?? o.status ?? ''),
    paymentStatus: String(o.paymentStatus ?? ''),
    amount: Number.isFinite(amount) ? amount : null,
    phone: String(o.phone ?? o.userPhone ?? o.customerPhone ?? ''),
    kiosk: String(o.kioskName ?? o.kioskId ?? o.deviceId ?? ''),
    fileName: String(o.fileName ?? o.title ?? ''),
    createdAt: String(o.createdAt ?? ''),
  };
}

function normalizeJobs(data: unknown): AdminJob[] {
  const root = (data ?? {}) as Record<string, unknown>;
  const list =
    (Array.isArray(data) && data) ||
    (Array.isArray(root.jobs) && root.jobs) ||
    (Array.isArray(root.data) && root.data) ||
    (Array.isArray(root.items) && root.items) ||
    (Array.isArray(root.results) && root.results) ||
    (Array.isArray(root.orders) && root.orders) ||
    [];
  return (list as unknown[]).map(normalizeJob);
}

export default function AdminJobsPage() {
  const [queryInput, setQueryInput] = useState('');
  const [query, setQuery] = useState('');
  const [service, setService] = useState('');
  const [status, setStatus] = useState('');
  const [jobs, setJobs] = useState<AdminJob[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const t = setTimeout(() => setQuery(queryInput.trim()), 350);
    return () => clearTimeout(t);
  }, [queryInput]);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    // +880 / spaces / Bengali digits classify as phone too, and go
    // to the backend canonicalised; tokens of any length likewise.
    const isPhone = isBdPhone(query);
    const params = {
      ...(query
        ? isPhone
          ? { phone: normalizePhone(query) }
          : { token: normalizeTokenInput(query) }
        : {}),
      ...(service ? { serviceType: service } : {}),
      page: 1,
      limit: 100,
    };
    try {
      const res = await apiClient.get('/v1/jobs/history', {
        params,
        timeout: 15_000,
      });
      setJobs(normalizeJobs(res.data));
    } catch (err) {
      setJobs(null);
      setError(
        `কাজের ইতিহাস লোড করা যায়নি${err instanceof Error && err.message ? ` (${err.message})` : ''}। আবার চেষ্টা করুন।`,
      );
    } finally {
      setLoading(false);
    }
  }, [query, service]);

  useEffect(() => {
    load();
  }, [load]);

  // Client-side narrowing as a safety net when the backend ignores
  // filter params and returns the full list.
  const visible = useMemo(() => {
    if (!jobs) return [];
    const q = (isBdPhone(query) ? normalizePhone(query) : normalizeTokenInput(query)).toLowerCase();
    return jobs.filter((j) => {
      if (q && ![j.token, j.phone, j.fileName, j.id].some((v) => v.toLowerCase().includes(q))) {
        return false;
      }
      if (service && j.service && j.service !== service) return false;
      if (status && j.status && j.status !== status) return false;
      return true;
    });
  }, [jobs, query, service, status]);

  return (
    <div className="max-w-5xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="page-title flex items-center gap-2">
            <History className="h-8 w-8 text-primary-dark" aria-hidden />
            কাজের <span className="text-primary-dark">ইতিহাস</span>
          </h1>
          <p className="text-[11px] font-black opacity-70">টোকেন, মোবাইল নম্বর বা ফাইলের নাম দিয়ে খুঁজুন</p>
        </div>
        <button
          type="button"
          onClick={load}
          disabled={loading}
          className="flex min-h-12 items-center gap-2 rounded-2xl bg-white/70 px-4 font-black disabled:opacity-50"
        >
          <RefreshCw size={18} className={loading ? 'animate-spin' : ''} aria-hidden />
          রিফ্রেশ
        </button>
      </div>

      <div className="glass-card flex flex-wrap items-end gap-4 p-5">
        <div className="min-w-64 flex-1">
          <label htmlFor="jobs-search" className="field-label">খুঁজুন</label>
          <div className="relative">
            <input
              id="jobs-search"
              type="search"
              value={queryInput}
              onChange={(e) => setQueryInput(e.target.value)}
              placeholder="টোকেন / মোবাইল / ফাইলের নাম"
              className="input-field !pl-11"
            />
            <Search className="absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-primary-dark opacity-75" aria-hidden />
          </div>
        </div>
        <div>
          <label htmlFor="jobs-service" className="field-label">সার্ভিস</label>
          <select
            id="jobs-service"
            value={service}
            onChange={(e) => setService(e.target.value)}
            className="input-field"
          >
            <option value="">সব সার্ভিস</option>
            <option value="PHOTO_STUDIO">ছবি</option>
            <option value="DESIGN_STUDIO">ডিজাইন</option>
            <option value="DOCUMENT_SERVICE">ডকুমেন্ট</option>
            <option value="GENERAL_PRINT">ফাইল প্রিন্ট</option>
            <option value="TEMPLATE">টেমপ্লেট</option>
          </select>
        </div>
        <div>
          <label htmlFor="jobs-status" className="field-label">অবস্থা</label>
          <select
            id="jobs-status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="input-field"
          >
            <option value="">সব অবস্থা</option>
            <option value="WAITING_FOR_PAYMENT">পেমেন্ট বাকি</option>
            <option value="QUEUED">লাইনে আছে</option>
            <option value="PRINTING">প্রিন্ট হচ্ছে</option>
            <option value="COMPLETED">তৈরি</option>
            <option value="FAILED">হয়নি</option>
          </select>
        </div>
      </div>

      {loading && (
        <p role="status" className="flex items-center gap-2 font-bold">
          <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> কাজের তালিকা লোড হচ্ছে…
        </p>
      )}
      {error && !loading && (
        <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-4 font-bold text-red-700">
          {error}
          <button type="button" onClick={load} className="ml-2 min-h-12 px-3 font-black underline underline-offset-2">
            আবার চেষ্টা করুন
          </button>
        </div>
      )}

      {jobs && !loading && (
        visible.length === 0 ? (
          <div className="glass-card p-8 text-center">
            <History className="mx-auto h-12 w-12 text-primary-dark" aria-hidden />
            <p className="mt-2 text-lg font-black">
              {jobs.length === 0 ? 'এখনো কোনো কাজ নেই' : 'এই খোঁজে কোনো কাজ পাওয়া যায়নি'}
            </p>
            <p className="font-medium opacity-70">টোকেন বা নম্বর ঠিক আছে কিনা দেখে আবার খুঁজুন।</p>
          </div>
        ) : (
          <>
            <p role="status" className="text-sm font-bold opacity-70">মোট {visible.length}টি কাজ</p>
            <div className="glass-card overflow-x-auto p-5">
              <table className="w-full min-w-[760px] text-left">
                <thead>
                  <tr className="border-b border-ink-100">
                    {['টোকেন / ফাইল', 'সার্ভিস', 'অবস্থা', 'পেমেন্ট', 'দাম', 'মোবাইল', 'দোকান', 'তারিখ'].map((h) => (
                      <th key={h} className="pb-3 pr-3 text-sm font-black opacity-70">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/40">
                  {visible.map((j) => (
                    <tr key={j.id}>
                      <td className="py-3 pr-3">
                        <span className="block font-black">{j.token || j.fileName || j.id}</span>
                        {j.token && j.fileName && (
                          <span className="block text-sm font-medium opacity-70">{j.fileName}</span>
                        )}
                      </td>
                      <td className="py-3 pr-3 font-bold">{SERVICE_LABELS[j.service] ?? j.service ?? '—'}</td>
                      <td className="py-3 pr-3 font-bold">{jobStatusLabel(j.status)}</td>
                      <td className="py-3 pr-3 font-bold">
                        {j.paymentStatus === 'COMPLETED'
                          ? 'দেওয়া হয়েছে'
                          : j.paymentStatus
                            ? 'বাকি'
                            : '—'}
                      </td>
                      <td className="py-3 pr-3 font-black">
                        {j.amount === null ? '—' : formatBdt(j.amount)}
                      </td>
                      <td className="py-3 pr-3 font-bold">{j.phone || '—'}</td>
                      <td className="py-3 pr-3 font-bold">{j.kiosk || '—'}</td>
                      <td className="py-3 font-bold">
                        {j.createdAt
                          ? new Date(j.createdAt).toLocaleString('bn-BD', {
                              day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit',
                            })
                          : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )
      )}
    </div>
  );
}
