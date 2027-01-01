'use client';

import Link from 'next/link';
import {
  AlertTriangle, ArrowRight, Banknote, CircleDollarSign, Printer, ShieldCheck, Wifi,
} from 'lucide-react';
import {
  AdminPage, Badge, Card, Empty, PageSkeleton, Phone, QueryError, RefreshButton, StatCard, Table, td, taka,
} from '@/components/admin/kit';
import {
  EMPTY_REVIEW_QUEUE, KIOSK_STATUS, adminKeys, fetchReviewQueue, useCachedQuery, useInsights, useKioskFleet,
  type Insights,
} from '@/lib/adminApi';
import { formatWhen } from '@/lib/shopUsage';

function Level({ value }: { value: number | null }) {
  if (value == null) return <span className="text-ink-400">—</span>;
  const v = Math.max(0, Math.min(100, Number(value) || 0));
  const color = v < 20 ? 'bg-red-500' : v < 40 ? 'bg-amber-500' : 'bg-primary';
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 w-20 overflow-hidden rounded-full bg-ink-100">
        <div className={`h-full ${color}`} style={{ width: `${v}%` }} />
      </div>
      <span className="w-9 text-xs tabular-nums text-ink-500">{v}%</span>
    </div>
  );
}

const percent = (part: number, whole: number) => (whole ? `${Math.round((part / whole) * 100)}%` : '—');

function LastMonth({ data: d }: { data: Insights }) {
  const rows = [
    { label: 'অর্ডার এসেছে', value: d.created, hint: `${percent(d.paid, d.created)} টাকা দিয়েছে` },
    { label: 'টাকা দেওয়া অর্ডার', value: d.paid, hint: `${taka(d.sales)} বিক্রি` },
    { label: 'প্রিন্ট হয়েছে', value: d.printed, hint: `টাকা দেওয়াদের ${percent(d.printed, d.paid)}` },
    { label: 'টাকা দিয়েও আটকে', value: d.stuck, hint: 'কেউ আটকে নেই', stuck: d.stuck > 0 },
    { label: 'আবার এসেছেন', value: d.returning, hint: `নম্বর দেওয়া ${d.customers} জনের ${percent(d.returning, d.customers)}` },
  ];
  return (
    <Card title="গত ৩০ দিন" description="কতজন অর্ডার করে, টাকা দেয়, প্রিন্ট পায় আর ফিরে আসে" padded={false}>
      <dl className="grid grid-cols-2 gap-px bg-ink-100 md:grid-cols-5">
        {rows.map((r) => (
          <div key={r.label} className="bg-white p-5 last:col-span-2 md:last:col-span-1">
            <dt className="text-sm text-ink-500">{r.label}</dt>
            <dd className={`mt-1 text-2xl font-bold tabular-nums ${r.stuck ? 'text-red-700' : ''}`}>{r.value}</dd>
            <dd className="mt-1 text-xs text-ink-500">
              {r.stuck
                ? <Link href={`/admin/jobs?status=STUCK&from=${d.from}`} className="font-semibold text-red-700 underline underline-offset-2">কোনগুলো, দেখুন</Link>
                : r.hint}
            </dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

const QUICK = [
  { href: '/admin/review', icon: ShieldCheck, title: 'ছবি যাচাই', body: 'AI-র অনিশ্চিত ছবি অনুমোদন করুন' },
  { href: '/admin/cash', icon: Banknote, title: 'নগদ বাকি', body: 'কোন দোকানে কোন অর্ডারের টাকা বাকি' },
  { href: '/admin/templates/design', icon: Printer, title: 'টেমপ্লেট', body: 'নতুন ডিজাইন বা ডকুমেন্ট যোগ করুন' },
];

export default function AdminDashboardPage() {
  const { data, error, isPending, isFetching, refetch } = useKioskFleet();
  const { data: review } = useCachedQuery(adminKeys.review, fetchReviewQueue, EMPTY_REVIEW_QUEUE);

  const insights = useInsights();

  if (isPending) return <PageSkeleton />;

  const attention = (data?.devices ?? []).filter(
    (k) => k.status !== 'ONLINE' || (k.paperLevel ?? 100) < 20 || (k.inkLevel ?? 100) < 20,
  );

  return (
    <AdminPage
      title="ড্যাশবোর্ড"
      description="আপনার আয়, মেশিনের অবস্থা আর যেগুলোতে নজর দরকার — এক জায়গায়।"
      actions={<RefreshButton onClick={() => refetch()} spinning={isFetching} />}
    >
      {error && <QueryError error={error} onRetry={() => refetch()} />}

      {review.stalled.length > 0 && (
        <Link href="/admin/review" role="alert" className="flex items-center gap-3 rounded-2xl border-2 border-red-300 bg-red-50 p-4 font-semibold text-red-800">
          <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden />
          {review.stalled.length}টি টাকা-দেওয়া ছবি আটকে আছে — প্রিন্ট হয়নি। এখানে দেখুন।
        </Link>
      )}

      {insights.data && insights.data.openIssues > 0 && (
        <Link href="/admin/issues" className="flex items-center gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 font-semibold text-amber-900">
          <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden />
          {insights.data.openIssues} জন গ্রাহকের সমস্যার উত্তর বাকি। এখানে দেখুন।
        </Link>
      )}

      {data && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="আপনার আয় (কমিশন)"
              value={insights.data ? taka(insights.data.commission) : '—'}
              icon={CircleDollarSign}
              hint={`সব দোকানের মোট বিক্রি ${taka(data.totalRevenue)}`}
            />
            <StatCard label="মোট দোকান" value={data.totalDevices} icon={Printer} />
            <StatCard
              label="চালু আছে"
              value={`${data.onlineCount}/${data.totalDevices}`}
              icon={Wifi}
              tone={data.onlineCount === data.totalDevices ? 'good' : 'warn'}
            />
            <StatCard
              label="সমস্যা"
              value={data.errorCount}
              icon={AlertTriangle}
              tone={data.errorCount > 0 ? 'bad' : 'good'}
              hint={data.errorCount > 0 ? 'কাগজ/কালি শেষ বা মেশিনে ত্রুটি' : 'কাগজ, কালি বা মেশিনের ত্রুটি নেই'}
            />
          </div>

          {insights.data && <LastMonth data={insights.data} />}
          {insights.error && <QueryError error={insights.error} onRetry={() => insights.refetch()} />}

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <Card
              className="lg:col-span-2"
              padded={false}
              title="নজর দরকার"
              description="বন্ধ, ত্রুটি, বা কাগজ/কালি ২০%-এর নিচে"
              actions={<Link href="/admin/kiosks" className="text-sm font-medium text-primary-dark hover:underline">সব দোকান</Link>}
            >
              {attention.length === 0 ? (
                <Empty icon={ShieldCheck} title="সব দোকান ঠিকঠাক চলছে" body="কোনো দোকানে এখন নজর দেওয়ার কিছু নেই।" />
              ) : (
                <Table head={['দোকান', 'অবস্থা', 'ফোন', 'কাগজ', 'কালি', '']}>
                  {attention.slice(0, 8).map((k) => {
                    const s = KIOSK_STATUS[k.status] ?? { label: k.status, tone: 'neutral' as const };
                    return (
                      <tr key={k.deviceId} className="hover:bg-ink-50/50">
                        <td className={td}>
                          <p className="font-medium">{k.name}</p>
                          <p className="text-xs text-ink-500">{k.deviceId}</p>
                        </td>
                        <td className={td}>
                          <Badge tone={s.tone}>{s.label}</Badge>
                          {k.status === 'OFFLINE' && (
                            <p className="mt-1 whitespace-nowrap text-xs text-ink-500">
                              {k.lastHeartbeat ? `শেষ সাড়া ${formatWhen(k.lastHeartbeat)}` : 'এখনো চালু হয়নি'}
                            </p>
                          )}
                        </td>
                        <td className={td}><Phone number={k.contactPhone} /></td>
                        <td className={td}><Level value={k.paperLevel} /></td>
                        <td className={td}><Level value={k.inkLevel} /></td>
                        <td className={`${td} text-right`}>
                          <Link href={`/admin/kiosks/${encodeURIComponent(k.deviceId)}`} className="text-sm font-medium text-primary-dark hover:underline">
                            দেখুন
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </Table>
              )}
            </Card>

            <Card title="দ্রুত কাজ" padded={false}>
              <ul className="divide-y divide-ink-100">
                {QUICK.map((q) => (
                  <li key={q.href}>
                    <Link href={q.href} className="group flex items-center gap-3 px-5 py-4 transition hover:bg-ink-50/60">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary-dark">
                        <q.icon className="h-[18px] w-[18px]" aria-hidden />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold text-text-dark">{q.title}</span>
                        <span className="block text-xs text-ink-500">{q.body}</span>
                      </span>
                      <ArrowRight className="h-4 w-4 shrink-0 text-ink-300 transition group-hover:translate-x-0.5 group-hover:text-ink-500" aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        </>
      )}
    </AdminPage>
  );
}
