'use client';

import { useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { apiClient } from './apiClient';

/**
 * One place for admin data. Every screen reads through these hooks so
 * the same endpoint is fetched once and shared (e.g. dashboard and the
 * shop list both use `useKioskFleet`), cached between page visits, and
 * refreshed by invalidating its key after a change — no page keeps its
 * own copy in useState.
 */

export const adminKeys = {
  fleet: ['admin', 'kiosk-fleet'] as const,
  kiosk: (deviceId: string) => ['admin', 'kiosk', deviceId] as const,
  shopUsage: ['admin', 'shop-usage'] as const,
  review: ['admin', 'photo-review'] as const,
  cashPending: ['admin', 'cash-pending'] as const,
  jobs: (params: Record<string, string | number>) => ['admin', 'jobs', params] as const,
  dayEnd: (date: string, kioskId: string) => ['admin', 'day-end', date, kioskId] as const,
  month: (month: string, kioskId: string) => ['admin', 'month', month, kioskId] as const,
  issues: ['admin', 'issues'] as const,
  accounts: ['admin', 'shop-accounts'] as const,
  refunds: ['admin', 'refunds'] as const,
  leads: ['admin', 'shop-leads'] as const,
  insights: ['admin', 'insights'] as const,
  users: ['admin', 'users'] as const,
  config: ['admin', 'config'] as const,
  backup: ['admin', 'backup'] as const,
  templates: (kind: string) => ['admin', 'templates', kind] as const,
};

export interface FleetKiosk {
  deviceId: string;
  name: string;
  location?: string | null;
  contactPhone?: string | null;
  status: string;
  /** null until the shop PC has reported. */
  paperLevel: number | null;
  inkLevel: number | null;
  lastHeartbeat?: string;
  qrCodeUrl?: string | null;
  commissionRate?: number | string | null;
  connectionType?: string | null;
  wifiSsid?: string | null;
  totalRevenue?: number | string;
}

export interface Fleet {
  totalDevices: number;
  onlineCount: number;
  errorCount: number;
  totalRevenue: number;
  devices: FleetKiosk[];
}

export function useKioskFleet() {
  return useQuery({
    queryKey: adminKeys.fleet,
    // A shop can go off while this page stays open.
    refetchInterval: 60_000,
    queryFn: async (): Promise<Fleet> => {
      const { data } = await apiClient.get('/v1/kiosk/admin/stats');
      const d = data ?? {};
      return {
        totalDevices: Number(d.totalDevices ?? 0),
        onlineCount: Number(d.onlineCount ?? 0),
        errorCount: Number(d.errorCount ?? 0),
        totalRevenue: Number(d.totalRevenue ?? 0),
        devices: Array.isArray(d.devices) ? d.devices : [],
      };
    },
  });
}

/** Is the product working? The last 30 days over every shop. */
export interface Insights {
  /** First day counted, YYYY-MM-DD. */
  from: string;
  days: number; created: number; paid: number; printed: number; stuck: number;
  /** What customers paid; most of it belongs to the shops. */
  sales: number;
  /** The platform's own share, since the beginning. */
  commission: number;
  openIssues: number; issues: number; customers: number; returning: number;
}

export function useInsights() {
  return useQuery({
    queryKey: adminKeys.insights,
    refetchInterval: 60_000,
    queryFn: async () => (await apiClient.get<Insights>('/v1/reports/insights?days=30')).data,
  });
}

/** Shorthand used after mutations: refetch everything under a key. */
export function useInvalidate() {
  const qc = useQueryClient();
  return (...keys: QueryKey[]) => Promise.all(keys.map((k) => qc.invalidateQueries({ queryKey: k })));
}

export const KIOSK_STATUS: Record<string, { label: string; tone: 'good' | 'warn' | 'bad' | 'neutral' }> = {
  ONLINE: { label: 'চালু', tone: 'good' },
  OFFLINE: { label: 'বন্ধ', tone: 'neutral' },
  MAINTENANCE: { label: 'রক্ষণাবেক্ষণ', tone: 'warn' },
  OUT_OF_PAPER: { label: 'কাগজ নেই', tone: 'bad' },
  OUT_OF_INK: { label: 'কালি নেই', tone: 'bad' },
  SYSTEM_ERROR: { label: 'সমস্যা', tone: 'bad' },
};

/**
 * Drop-in replacement for the old `useState + useEffect(load)` pattern:
 * data lives in the React Query cache (instant on revisit, shared by
 * key), `setData` edits the cached copy after a mutation, `reload`
 * refetches. `pending` is true only before the very first result.
 */
export function useCachedQuery<T>(key: QueryKey, fn: () => Promise<T>, initial: T, enabled = true) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: key, queryFn: fn, enabled });
  const setData = (v: T | ((prev: T) => T)) =>
    qc.setQueryData<T>(key, (prev) =>
      typeof v === 'function' ? (v as (p: T) => T)(prev ?? initial) : v);
  return {
    data: (q.data ?? initial) as T,
    setData,
    loading: q.isFetching,
    pending: q.isPending && enabled,
    error: q.error ? (q.error instanceof Error ? q.error.message : 'তথ্য লোড করা যায়নি।') : '',
    reload: () => { void q.refetch(); },
  };
}

/** Photo jobs staff must look at: flagged ones, and paid ones whose sheet
 *  never arrived (failed, or unfinished for too long). */
export interface ReviewJob {
  id: string;
  token: string;
  status: string;
  kioskId: string;
  preset: string;
  copyCount: number;
  totalAmount: number;
  customerName: string | null;
  customerPhone: string | null;
  orderNumber: number | null;
  paymentStatus: string | null;
  previewUrl: string | null;
  processedUrl: string | null;
  originalUrl: string | null;
  /** Unprocessed crop behind a flagged preview, when one was kept. */
  restoreUrl: string | null;
  bgColor: string;
  /** false: originalUrl is already the finished single picture. */
  bgRemoved: boolean;
  createdAt: string;
}

export interface ReviewQueue {
  jobs: ReviewJob[];
  stalled: ReviewJob[];
}

export const EMPTY_REVIEW_QUEUE: ReviewQueue = { jobs: [], stalled: [] };

export async function fetchReviewQueue(): Promise<ReviewQueue> {
  const { data } = await apiClient.get<Partial<ReviewQueue>>('/v1/photo-studio/review');
  return { jobs: data.jobs ?? [], stalled: data.stalled ?? [] };
}
