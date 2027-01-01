'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { ChevronLeft, ChevronRight, History, Search } from 'lucide-react';
import { AdminPage, Badge, Card, Empty, PageSkeleton, Phone, QueryError, RefreshButton, Table, btn, field, taka, td } from '@/components/admin/kit';
import { adminKeys, useCachedQuery, useKioskFleet } from '@/lib/adminApi';
import { apiClient } from '@/lib/apiClient';
import { jobStatusLabel } from '@/lib/jobStatus';
import { isBdPhone, normalizePhone, normalizeTokenInput } from '@/lib/phoneSearch';
import { serviceLabel } from '@/lib/serviceLabels';
import { formatWhen } from '@/lib/shopUsage';

interface Job {
  orderId: string;
  /** The short number the customer was shown. */
  orderNumber: number | null;
  token: string | null;
  fileName: string | null;
  serviceType: string;
  kioskId: string;
  kioskName: string | null;
  kioskPhone: string | null;
  phone: string | null;
  totalAmount: number | string;
  paymentStatus: string;
  printStatus: string;
  createdAt: string;
}
interface JobPage { data: Job[]; total: number; page: number; totalPages: number }
const NONE: JobPage = { data: [], total: 0, page: 1, totalPages: 1 };

const SERVICES = ['PHOTO_STUDIO', 'GENERAL_PRINT', 'DESIGN_STUDIO', 'DOCUMENT_SERVICE', 'TEMPLATE_STUDIO'];
const STATUSES = ['WAITING_FOR_PAYMENT', 'QUEUED', 'PRINTING', 'COMPLETED', 'FAILED'];
const PAYMENT: Record<string, { label: string; tone: 'good' | 'warn' | 'neutral' }> = {
  COMPLETED: { label: 'দেওয়া হয়েছে', tone: 'good' },
  REFUNDED: { label: 'ফেরত', tone: 'neutral' },
};

/** One box for everything: what was typed decides what it is matched with. */
function searchParam(typed: string): Record<string, string> {
  if (!typed) return {};
  if (isBdPhone(typed)) return { phone: normalizePhone(typed) };
  const token = normalizeTokenInput(typed);
  return /^#?\d{1,9}$|^[A-Z]{2,3}-\d{8}-/.test(token) ? { token } : { fileName: typed };
}

/** Every order of every shop. The dashboard links here with filters set. */
function JobHistory() {
  const link = useSearchParams();
  const shops = useKioskFleet().data?.devices ?? [];
  const [typed, setTyped] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState({
    status: link.get('status') ?? '', kioskId: link.get('kioskId') ?? '',
    from: link.get('from') ?? '', to: '', serviceType: '',
  });
  const set = (change: Partial<typeof filters>) => { setFilters((f) => ({ ...f, ...change })); setPage(1); };

  useEffect(() => {
    const t = setTimeout(() => { setQuery(typed.trim()); setPage(1); }, 350);
    return () => clearTimeout(t);
  }, [typed]);

  const params = {
    ...Object.fromEntries(Object.entries(filters).filter(([, v]) => v)),
    ...searchParam(query), page, limit: 50,
  };
  const { data: jobs, loading, pending, error, reload } = useCachedQuery<JobPage>(
    adminKeys.jobs(params),
    async () => (await apiClient.get<JobPage>('/v1/jobs/history', { params, timeout: 15_000 })).data,
    NONE,
  );

  return (
    <AdminPage
      title="কাজের ইতিহাস"
      description="সব দোকানের সব অর্ডার। দোকান, তারিখ বা অবস্থা দিয়ে বাছুন, অথবা খুঁজুন।"
      actions={<RefreshButton onClick={reload} spinning={loading} />}
    >
      <Card padded={false}>
        <div className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label htmlFor="jobs-search" className={field.label}>খুঁজুন</label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" aria-hidden />
              <input id="jobs-search" type="search" value={typed} onChange={(e) => setTyped(e.target.value)}
                placeholder="অর্ডার নম্বর, টোকেন, মোবাইল বা ফাইলের নাম" className={`${field.input} pl-9`} />
            </div>
          </div>
          <div>
            <label htmlFor="jobs-status" className={field.label}>অবস্থা</label>
            <select id="jobs-status" value={filters.status} onChange={(e) => set({ status: e.target.value })} className={field.input}>
              <option value="">সব অবস্থা</option>
              <option value="STUCK">টাকা দিয়েও আটকে</option>
              {STATUSES.map((s) => <option key={s} value={s}>{jobStatusLabel(s)}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="jobs-shop" className={field.label}>দোকান</label>
            <select id="jobs-shop" value={filters.kioskId} onChange={(e) => set({ kioskId: e.target.value })} className={field.input}>
              <option value="">সব দোকান</option>
              {shops.map((k) => <option key={k.deviceId} value={k.deviceId}>{k.name}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="jobs-from" className={field.label}>কবে থেকে</label>
            <input id="jobs-from" type="date" value={filters.from} max={filters.to || undefined} onChange={(e) => set({ from: e.target.value })} className={field.input} />
          </div>
          <div>
            <label htmlFor="jobs-to" className={field.label}>কবে পর্যন্ত</label>
            <input id="jobs-to" type="date" value={filters.to} min={filters.from || undefined} onChange={(e) => set({ to: e.target.value })} className={field.input} />
          </div>
          <div>
            <label htmlFor="jobs-service" className={field.label}>সার্ভিস</label>
            <select id="jobs-service" value={filters.serviceType} onChange={(e) => set({ serviceType: e.target.value })} className={field.input}>
              <option value="">সব সার্ভিস</option>
              {SERVICES.map((s) => <option key={s} value={s}>{serviceLabel(s)}</option>)}
            </select>
          </div>
        </div>
      </Card>

      {error && <QueryError error={new Error(error)} onRetry={reload} />}
      {pending && <PageSkeleton cards={0} />}
      {!pending && !error && (
        <Card
          padded={false}
          title={`মোট ${jobs.total}টি অর্ডার`}
          description={filters.status === 'STUCK' ? 'টাকা নেওয়া হয়েছে, কিন্তু প্রিন্ট হয়নি বা এক ঘণ্টার বেশি আটকে আছে। দোকানে ফোন করুন।' : undefined}
          actions={jobs.totalPages > 1 && (
            <div className="flex items-center gap-2 text-sm tabular-nums text-ink-600">
              <button type="button" className={btn.icon} disabled={page <= 1} onClick={() => setPage(page - 1)} aria-label="আগের পাতা"><ChevronLeft className="h-4 w-4" aria-hidden /></button>
              {page} / {jobs.totalPages}
              <button type="button" className={btn.icon} disabled={page >= jobs.totalPages} onClick={() => setPage(page + 1)} aria-label="পরের পাতা"><ChevronRight className="h-4 w-4" aria-hidden /></button>
            </div>
          )}
        >
          {jobs.data.length === 0 ? <Empty icon={History} title="কোনো অর্ডার পাওয়া যায়নি" body="অন্য তারিখ, দোকান বা নম্বর দিয়ে দেখুন।" /> : (
            <Table head={['অর্ডার', 'সার্ভিস', 'অবস্থা', 'পেমেন্ট', 'দাম', 'গ্রাহক', 'দোকান', 'তারিখ']}>
              {jobs.data.map((j) => {
                const payment = PAYMENT[j.paymentStatus] ?? { label: 'বাকি', tone: 'warn' as const };
                return (
                  <tr key={j.orderId}>
                    <td className={td}>
                      <p className="font-semibold">{j.orderNumber == null ? '—' : `#${j.orderNumber}`}</p>
                      <p className="max-w-52 truncate text-xs text-ink-500">{j.token ?? j.fileName}</p>
                    </td>
                    <td className={td}>{serviceLabel(j.serviceType)}</td>
                    <td className={`${td} whitespace-nowrap`}>{jobStatusLabel(j.printStatus)}</td>
                    <td className={td}><Badge tone={payment.tone}>{payment.label}</Badge></td>
                    <td className={`${td} tabular-nums`}>{taka(j.totalAmount)}</td>
                    <td className={td}><Phone number={j.phone} /></td>
                    <td className={td}>
                      <p>{j.kioskName ?? j.kioskId}</p>
                      {j.kioskPhone && <p className="text-xs"><Phone number={j.kioskPhone} /></p>}
                    </td>
                    <td className={`${td} whitespace-nowrap text-ink-600`}>{formatWhen(j.createdAt)}</td>
                  </tr>
                );
              })}
            </Table>
          )}
        </Card>
      )}
    </AdminPage>
  );
}

export default function AdminJobsPage() {
  return <Suspense fallback={<PageSkeleton cards={0} />}><JobHistory /></Suspense>;
}
