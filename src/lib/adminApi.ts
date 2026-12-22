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
  jobs: (q: string, service: string) => ['admin', 'jobs', q, service] as const,
  dayEnd: (date: string, kioskId: string) => ['admin', 'day-end', date, kioskId] as const,
  users: ['admin', 'users'] as const,
  config: ['admin', 'config'] as const,
  backup: ['admin', 'backup'] as const,
  templates: (kind: string) => ['admin', 'templates', kind] as const,
};

export interface FleetKiosk {
  deviceId: string;
  name: string;
  location?: string | null;
  status: string;
  paperLevel: number;
  inkLevel: number;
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
