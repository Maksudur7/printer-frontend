'use client';

import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Loader2, MessageSquareWarning } from 'lucide-react';
import { apiClient } from '@/lib/apiClient';
import { ISSUE_REASONS, ISSUE_RESOLUTIONS, type OrderIssue } from '@/lib/issues';

/** "Something is wrong": goes to the shop's own screen and to the admin. */
export default function ReportProblem({ orderId, paid }: { orderId: string; paid: boolean }) {
  const qc = useQueryClient();
  const key = ['order-issue', orderId];
  const path = `/v1/issues/order/${encodeURIComponent(orderId)}`;
  const { data: issue, isPending } = useQuery({
    queryKey: key,
    queryFn: async () => (await apiClient.get<{ issue: OrderIssue | null }>(path)).data.issue,
    // Waiting for the shop's answer.
    refetchInterval: (q) => (q.state.data?.status === 'OPEN' ? 20_000 : false),
    retry: false,
  });
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  // The long form is replaced by a short answer: bring that into view.
  const answer = useRef<HTMLElement>(null);
  const [sentAt, setSentAt] = useState(0);
  useEffect(() => {
    if (sentAt) answer.current?.scrollIntoView({ block: 'center' });
  }, [sentAt]);

  const send = async () => {
    if (!reason || sending) return;
    setSending(true); setError('');
    try {
      const res = await apiClient.post<{ issue: OrderIssue }>(path, { reason, note });
      qc.setQueryData(key, res.data.issue);
      setOpen(false); setReason(''); setNote(''); setSentAt(Date.now());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'পাঠানো যায়নি। আবার চেষ্টা করুন।');
    } finally {
      setSending(false);
    }
  };

  if (isPending) return null;

  if (issue && !open) {
    const solved = issue.status === 'RESOLVED';
    return (
      <section ref={answer} aria-label="আপনার জানানো সমস্যা" className="glass-card p-5" role="status">
        <p className="flex items-center gap-2 font-semibold">
          {solved
            ? <CheckCircle2 className="h-5 w-5 shrink-0 text-primary-dark" aria-hidden />
            : <MessageSquareWarning className="h-5 w-5 shrink-0 text-accent-dark" aria-hidden />}
          {solved
            ? ISSUE_RESOLUTIONS[issue.resolution ?? ''] ?? 'দোকান সমাধান করেছে'
            : 'দোকানকে জানানো হয়েছে'}
        </p>
        <p className="mt-1 text-sm text-text-dark/75">
          {solved
            ? 'এখনো ঠিক না হলে আবার জানান।'
            : `সমস্যা: ${ISSUE_REASONS[issue.reason] ?? ISSUE_REASONS.OTHER}। কাউন্টারে অর্ডার নম্বরটি বলুন।`}
        </p>
        {solved && (
          <button type="button" onClick={() => setOpen(true)} className="btn-ghost mt-3 min-h-12 w-full">আবার জানান</button>
        )}
      </section>
    );
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="btn-ghost min-h-14 w-full">
        <MessageSquareWarning className="h-5 w-5" aria-hidden /> {paid ? 'প্রিন্টে সমস্যা? জানান' : 'টাকা কেটেছে কিন্তু এখানে বাকি দেখাচ্ছে?'}
      </button>
    );
  }

  const reasons = Object.entries(ISSUE_REASONS).filter(([k]) => paid || k === 'PAYMENT');
  return (
    <section aria-label="সমস্যা জানান" className="glass-card p-5">
      <fieldset>
        <legend className="text-lg font-semibold">কী সমস্যা হয়েছে?</legend>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {reasons.map(([value, label]) => (
            <label key={value} className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border px-3 font-medium ${reason === value ? 'border-primary bg-primary/10' : 'border-ink-200 bg-white'}`}>
              <input type="radio" name="reason" value={value} checked={reason === value} onChange={() => setReason(value)} className="h-5 w-5 accent-primary" />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
      <label htmlFor="issue-note" className="mt-4 block text-sm font-semibold">আরও কিছু বলতে চাইলে (না লিখলেও হবে)</label>
      <textarea id="issue-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} rows={2} className="input-field mt-1 w-full" />
      {error && <p role="alert" className="mt-3 rounded-lg bg-red-100 p-3 font-medium text-red-800">{error}</p>}
      <div className="mt-4 flex gap-2">
        <button type="button" onClick={() => setOpen(false)} disabled={sending} className="btn-ghost min-h-14 flex-1">থাক</button>
        <button type="button" onClick={send} disabled={!reason || sending} className="btn-primary min-h-14 flex-1">
          {sending && <Loader2 className="h-5 w-5 animate-spin" aria-hidden />} দোকানকে জানান
        </button>
      </div>
    </section>
  );
}
