'use client';

import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  ChevronLeft, ChevronRight, Loader2, RefreshCw, ScrollText, Search, X,
} from 'lucide-react';
import { apiClient } from '@/lib/apiClient';

/**
 * Audit log (ADMIN / SUPER_ADMIN).
 * GET /v1/auth/audit-log?limit&offset&action ->
 * { total, entries: [{ id, actorEmail, actorRole, action, method,
 *   path, targetType, targetId, statusCode, ip, details, createdAt }] }
 */

interface AuditEntry {
  id: string;
  actorEmail: string | null;
  actorRole: string | null;
  action: string;
  method: string | null;
  path: string | null;
  targetType: string | null;
  targetId: string | null;
  statusCode: number | null;
  ip: string | null;
  details: unknown;
  createdAt: string;
}

const PAGE_SIZE = 20;

function formatWhen(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso || '—';
  return d.toLocaleString('bn-BD', {
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
}

function detailsText(details: unknown): string {
  if (details == null || details === '') return '';
  if (typeof details === 'string') return details;
  try {
    return JSON.stringify(details);
  } catch {
    return String(details);
  }
}

function statusClass(code: number | null): string {
  if (code == null) return 'bg-ink-100 text-text-dark';
  if (code < 300) return 'bg-secondary/30 text-primary-dark';
  if (code < 500) return 'bg-accent/15 text-accent-dark';
  return 'bg-red-50 text-red-700';
}

export default function AdminAuditLogPage() {
  const [offset, setOffset] = useState(0);
  const [actionInput, setActionInput] = useState('');
  const [action, setAction] = useState('');

  const query = useQuery({
    queryKey: ['admin-audit-log', offset, action],
    queryFn: async () => {
      const params = new URLSearchParams({
        limit: String(PAGE_SIZE),
        offset: String(offset),
      });
      if (action) params.set('action', action);
      const res = await apiClient.get(`/v1/auth/audit-log?${params.toString()}`);
      const data = res.data ?? {};
      return {
        entries: (Array.isArray(data.entries) ? data.entries : []) as AuditEntry[],
        total: Number(data.total) || 0,
      };
    },
    placeholderData: keepPreviousData,
  });
  const entries = query.data?.entries ?? [];
  const total = query.data?.total ?? 0;
  const loading = query.isPending;
  const error = query.error
    ? (query.error instanceof Error ? query.error.message : '') || 'অডিট লগ লোড করা যায়নি।'
    : '';

  const applyFilter = (e: React.FormEvent) => {
    e.preventDefault();
    setOffset(0);
    setAction(actionInput.trim());
  };

  const clearFilter = () => {
    setActionInput('');
    setOffset(0);
    setAction('');
  };

  const page = Math.floor(offset / PAGE_SIZE) + 1;
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const from = total === 0 ? 0 : offset + 1;
  const to = Math.min(offset + entries.length, total);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="page-title flex items-center gap-3">
            <ScrollText className="text-primary-dark" size={28} aria-hidden />
            অডিট <span className="text-primary-dark">লগ</span>
          </h1>
          <p className="text-sm font-bold text-ink-500">কে, কখন, কী বদলেছেন</p>
        </div>
        <button
          type="button"
          aria-label="অডিট লগ আবার লোড করুন"
          onClick={() => query.refetch()}
          className="glass-panel p-3 transition hover:bg-ink-50"
        >
          <RefreshCw size={20} className={query.isFetching ? 'animate-spin' : ''} aria-hidden />
        </button>
      </div>

      <form onSubmit={applyFilter} className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 flex-1 sm:max-w-sm">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-500" size={18} aria-hidden />
          <input
            type="text"
            value={actionInput}
            onChange={(e) => setActionInput(e.target.value)}
            placeholder="অ্যাকশন দিয়ে খুঁজুন (যেমন: login, price)"
            aria-label="অ্যাকশন দিয়ে খুঁজুন"
            className="input-field !pl-11"
          />
        </div>
        <button type="submit" className="btn-primary" disabled={loading}>
          <Search size={18} aria-hidden /> খুঁজুন
        </button>
        {action && (
          <button type="button" onClick={clearFilter} className="btn-ghost">
            <X size={18} aria-hidden /> ফিল্টার মুছুন
          </button>
        )}
      </form>

      {error && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm font-bold text-red-700">
          <span>{error}</span>
          <button type="button" onClick={() => query.refetch()} className="min-h-11 shrink-0 px-2 underline underline-offset-2">
            আবার চেষ্টা করুন
          </button>
        </div>
      )}

      <div className="glass-card overflow-hidden">
        {loading ? (
          <div className="flex min-h-40 flex-col items-center justify-center gap-3 p-8">
            <Loader2 className="animate-spin text-primary-dark" size={32} aria-hidden />
            <p className="text-sm font-bold text-ink-500">লোড হচ্ছে…</p>
          </div>
        ) : entries.length === 0 ? (
          <div className="p-10 text-center">
            <ScrollText size={40} className="mx-auto mb-3 opacity-50" aria-hidden />
            <p className="text-sm font-bold text-ink-500">
              {action ? 'এই অ্যাকশনের কোনো লগ নেই।' : 'এখনো কোনো লগ নেই।'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead>
                <tr className="border-b border-ink-100 text-xs font-semibold text-text-dark/70">
                  <th scope="col" className="px-4 py-3">সময়</th>
                  <th scope="col" className="px-4 py-3">কে</th>
                  <th scope="col" className="px-4 py-3">অ্যাকশন</th>
                  <th scope="col" className="px-4 py-3">লক্ষ্য</th>
                  <th scope="col" className="px-4 py-3">ফলাফল</th>
                  <th scope="col" className="px-4 py-3">IP</th>
                </tr>
              </thead>
              <tbody>
                {entries.map((entry) => {
                  const details = detailsText(entry.details);
                  return (
                    <tr key={entry.id} className="border-b border-ink-100 align-top last:border-b-0 hover:bg-ink-50">
                      <td className="whitespace-nowrap px-4 py-3 font-medium">{formatWhen(entry.createdAt)}</td>
                      <td className="px-4 py-3">
                        <span className="font-bold">{entry.actorEmail || '—'}</span>
                        {entry.actorRole && (
                          <span className="block text-xs font-bold text-text-dark/60">{entry.actorRole}</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span className="font-bold">{entry.action}</span>
                        {(entry.method || entry.path) && (
                          <span className="block break-all text-xs font-medium text-text-dark/60">
                            {[entry.method, entry.path].filter(Boolean).join(' ')}
                          </span>
                        )}
                        {details && (
                          <details className="mt-1">
                            <summary className="cursor-pointer text-xs font-bold text-primary-dark">বিস্তারিত</summary>
                            <p className="mt-1 max-w-md break-all text-xs font-medium text-text-dark/70">{details}</p>
                          </details>
                        )}
                      </td>
                      <td className="px-4 py-3 font-medium">
                        {entry.targetType || entry.targetId
                          ? [entry.targetType, entry.targetId].filter(Boolean).join(' · ')
                          : '—'}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`inline-block rounded-md px-2 py-0.5 text-xs font-semibold ${statusClass(entry.statusCode)}`}>
                          {entry.statusCode ?? '—'}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-medium">{entry.ip || '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-bold text-ink-500" aria-live="polite">
          মোট {total}টি · {from}–{to} দেখাচ্ছে · পৃষ্ঠা {page}/{pageCount}
        </p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={loading || offset === 0}
            onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}
            className="btn-ghost disabled:opacity-50"
          >
            <ChevronLeft size={18} aria-hidden /> আগের
          </button>
          <button
            type="button"
            disabled={loading || offset + PAGE_SIZE >= total}
            onClick={() => setOffset(offset + PAGE_SIZE)}
            className="btn-ghost disabled:opacity-50"
          >
            পরের <ChevronRight size={18} aria-hidden />
          </button>
        </div>
      </div>
    </div>
  );
}
