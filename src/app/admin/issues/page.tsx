'use client';

import { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { AdminPage, Badge, Card, Empty, PageSkeleton, QueryError, RefreshButton, Table, btn, taka, td } from '@/components/admin/kit';
import { adminKeys, useCachedQuery, useInvalidate } from '@/lib/adminApi';
import { apiClient } from '@/lib/apiClient';
import { ISSUE_REASONS, ISSUE_RESOLUTIONS, type StaffIssue } from '@/lib/issues';
import { toast } from '@/lib/toast';

const NO_ISSUES: StaffIssue[] = [];
const when = (iso: string) => new Date(iso).toLocaleString('bn-BD', { dateStyle: 'medium', timeStyle: 'short' });

/** Problems customers reported. The shop answers from its own PC; the
 *  admin sees every shop and can answer when a shop does not. */
export default function AdminIssuesPage() {
  const { data, loading, pending, error, reload } = useCachedQuery(
    adminKeys.issues, async () => (await apiClient.get<StaffIssue[]>('/v1/issues')).data, NO_ISSUES);
  const invalidate = useInvalidate();
  const [showAll, setShowAll] = useState(false);
  const [busy, setBusy] = useState('');

  const resolve = async (id: string, resolution: string) => {
    setBusy(id);
    try {
      await apiClient.post(`/v1/issues/${id}/resolve`, { resolution });
      toast.success('গ্রাহক তার ফোনে উত্তরটি দেখতে পাবেন।');
      await invalidate(adminKeys.issues, adminKeys.insights);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'সংরক্ষণ করা যায়নি।');
    } finally {
      setBusy('');
    }
  };

  if (pending) return <PageSkeleton cards={0} />;
  const open = data.filter((i) => i.status === 'OPEN');
  const rows = showAll ? data : open;

  return (
    <AdminPage
      title="গ্রাহকের সমস্যা"
      description="দোকান নিজের কম্পিউটার থেকেই উত্তর দেয়। কোনো দোকান উত্তর না দিলে তাকে ফোন করুন, বা মিটে গেলে এখান থেকে লিখুন।"
      actions={<RefreshButton onClick={reload} spinning={loading} />}
    >
      {error && <QueryError error={new Error(error)} onRetry={reload} />}
      <div className="flex gap-2" role="group" aria-label="কোনগুলো দেখাবে">
        <button type="button" aria-pressed={!showAll} onClick={() => setShowAll(false)} className={showAll ? btn.secondary : btn.primary}>বাকি ({open.length})</button>
        <button type="button" aria-pressed={showAll} onClick={() => setShowAll(true)} className={showAll ? btn.primary : btn.secondary}>সব ({data.length})</button>
      </div>
      <Card padded={false}>
        {rows.length === 0 ? (
          <Empty icon={CheckCircle2} title={showAll ? 'এখনো কেউ সমস্যা জানায়নি' : 'কোনো সমস্যা বাকি নেই'} />
        ) : (
          <Table head={['অর্ডার', 'সমস্যা', 'দোকান', 'গ্রাহক', 'সমাধান']}>
            {rows.map((i) => (
              <tr key={i.id} className="align-top">
                <td className={`${td} min-w-40`}>
                  <p className="font-semibold">#{i.orderNumber} · {taka(i.totalAmount)}</p>
                  <p className="max-w-48 truncate text-xs text-ink-500">{i.fileName}</p>
                  <p className="text-xs text-ink-500">{when(i.createdAt)}</p>
                </td>
                <td className={`${td} max-w-64`}>
                  <Badge tone={i.status === 'OPEN' ? 'bad' : 'neutral'}>{ISSUE_REASONS[i.reason] ?? i.reason}</Badge>
                  {i.note && <p className="mt-1 whitespace-normal break-words text-sm">{i.note}</p>}
                </td>
                <td className={td}>{i.shopName ?? i.kioskId}</td>
                <td className={td}>
                  {i.customerName && <p>{i.customerName}</p>}
                  {i.phone ? <a href={`tel:${i.phone}`} className="font-medium text-primary-dark hover:underline">{i.phone}</a> : '—'}
                </td>
                <td className={td}>
                  {i.status === 'RESOLVED' ? (
                    <Badge tone="good">{ISSUE_RESOLUTIONS[i.resolution ?? ''] ?? 'মিটেছে'}</Badge>
                  ) : (
                    <select
                      aria-label={`অর্ডার #${i.orderNumber} কীভাবে মিটেছে`} value="" disabled={busy === i.id}
                      onChange={(e) => void resolve(i.id, e.target.value)}
                      className="min-h-10 rounded-lg border border-ink-200 bg-white px-2 text-sm font-medium"
                    >
                      <option value="" disabled>কীভাবে মিটেছে?</option>
                      {Object.entries(ISSUE_RESOLUTIONS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
                    </select>
                  )}
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </AdminPage>
  );
}
