'use client';

import { Store } from 'lucide-react';
import { AdminPage, Badge, Card, Empty, PageSkeleton, QueryError, RefreshButton, Table, td } from '@/components/admin/kit';
import { adminKeys, useCachedQuery } from '@/lib/adminApi';
import { apiClient } from '@/lib/apiClient';
import { toast } from '@/lib/toast';

interface Lead {
  id: string; shopName: string; ownerName: string; phone: string; area: string;
  note: string | null; status: string; createdAt: string;
}
const STATUS: Record<string, { label: string; tone: 'info' | 'warn' | 'good' | 'neutral' }> = {
  NEW: { label: 'নতুন', tone: 'info' },
  CONTACTED: { label: 'কথা হয়েছে', tone: 'warn' },
  JOINED: { label: 'চালু হয়েছে', tone: 'good' },
  CLOSED: { label: 'আগ্রহী নয়', tone: 'neutral' },
};
const NO_LEADS: Lead[] = [];

/** Shops that asked to join from /for-shops. */
export default function AdminLeadsPage() {
  const { data, setData, loading, pending, error, reload } = useCachedQuery(
    adminKeys.leads, async () => (await apiClient.get<Lead[]>('/v1/shop-leads')).data, NO_LEADS);

  const setStatus = async (id: string, status: string) => {
    try {
      const { data: saved } = await apiClient.patch<Lead>(`/v1/shop-leads/${id}`, { status });
      setData((prev) => prev.map((l) => (l.id === id ? saved : l)));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'সংরক্ষণ করা যায়নি।');
    }
  };

  if (pending) return <PageSkeleton cards={0} />;
  return (
    <AdminPage
      title="নতুন দোকানের আবেদন"
      description="“দোকানদারদের জন্য” পেজ থেকে আসা আবেদন। ফোন করে কথা বলুন, তারপর অবস্থা বদলে দিন।"
      actions={<RefreshButton onClick={reload} spinning={loading} />}
    >
      {error && <QueryError error={new Error(error)} onRetry={reload} />}
      <Card padded={false}>
        {data.length === 0 ? (
          <Empty icon={Store} title="এখনো কোনো আবেদন নেই" body="দোকানদারদের /for-shops লিংকটি পাঠান।" />
        ) : (
          <Table head={['দোকান', 'ফোন', 'এলাকা', 'প্রিন্টার / মন্তব্য', 'অবস্থা']}>
            {data.map((l) => (
              <tr key={l.id}>
                <td className={td}>
                  <p className="font-semibold">{l.shopName}</p>
                  <p className="text-xs text-ink-500">{l.ownerName} · {new Date(l.createdAt).toLocaleDateString('bn-BD')}</p>
                </td>
                <td className={td}><a href={`tel:${l.phone}`} className="font-medium text-primary-dark hover:underline">{l.phone}</a></td>
                <td className={td}>{l.area}</td>
                <td className={`${td} max-w-64 break-words`}>{l.note || '—'}</td>
                <td className={td}>
                  <span className="flex items-center gap-2">
                    <Badge tone={STATUS[l.status]?.tone}>{STATUS[l.status]?.label ?? l.status}</Badge>
                    <select aria-label={`${l.shopName}: অবস্থা বদলান`} value={l.status} onChange={(e) => void setStatus(l.id, e.target.value)}
                      className="min-h-10 rounded-lg border border-ink-200 bg-white px-2 text-sm">
                      {Object.entries(STATUS).map(([k, s]) => <option key={k} value={k}>{s.label}</option>)}
                    </select>
                  </span>
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </AdminPage>
  );
}
