'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Banknote, Check, Loader2, RefreshCw, Search, X } from 'lucide-react';
import { apiClient } from '@/lib/apiClient';
import { formatBdt } from '@/lib/pricing';
import { isBdPhone, normalizePhone, toLatinDigits } from '@/lib/phoneSearch';

/**
 * Operator cash-confirm queue.
 *
 * Backend today: POST /v1/payments/cash-confirm {orderId,
 * operatorConfirmed:true} exists (KioskOrAdminGuard, idempotent —
 * an already-paid order returns {success:true, message:'Order
 * already paid'} and never double-dispatches). But there is NO
 * pending-cash list endpoint, and recordCashIntent does not persist
 * the chosen method, so cash orders cannot be told apart from
 * abandoned online-payment orders server-side.
 *
 * This page therefore first tries the list endpoint the backend
 * still needs to add:
 *   GET /v1/payments/cash-pending   (ADMIN/SUPER_ADMIN, or kiosk)
 *   -> { orders: [{ id, orderNumber, serviceType, kioskId,
 *        userPhone, totalAmount, paymentStatus, printStatus,
 *        createdAt }] }
 * (a bare array is also accepted). Until it exists (404), it falls
 * back to the existing admin order list and filters client-side,
 * with an honest banner that the list may include orders whose
 * customer chose online payment but never finished.
 */

interface CashOrder {
  id: string;
  orderNumber: number | null;
  serviceType: string;
  kioskId: string;
  userPhone: string | null;
  totalAmount: number | null;
  paymentStatus: string;
  printStatus: string;
  createdAt: string;
}

const SERVICE_LABELS: Record<string, string> = {
  GENERAL_PRINT: 'ডকুমেন্ট প্রিন্ট',
  PHOTO_STUDIO: 'ছবি',
  DESIGN_STUDIO: 'ডিজাইন',
  DOCUMENT_SERVICE: 'CV / দলিল',
  REPRINT: 'আবার প্রিন্ট',
};

function normalizeOrders(data: unknown): CashOrder[] {
  const list = Array.isArray(data)
    ? data
    : ((data as { orders?: unknown[]; data?: unknown[] })?.orders ??
      (data as { data?: unknown[] })?.data ??
      []);
  if (!Array.isArray(list)) return [];
  return list
    .filter((o): o is Record<string, unknown> => Boolean(o) && typeof o === 'object')
    .map((o) => ({
      id: String(o.id ?? ''),
      orderNumber: typeof o.orderNumber === 'number' ? o.orderNumber : null,
      serviceType: String(o.serviceType ?? ''),
      kioskId: String(o.kioskId ?? ''),
      userPhone: typeof o.userPhone === 'string' ? o.userPhone : null,
      totalAmount: typeof o.totalAmount === 'number' ? o.totalAmount : null,
      paymentStatus: String(o.paymentStatus ?? ''),
      printStatus: String(o.printStatus ?? ''),
      createdAt: String(o.createdAt ?? ''),
    }))
    .filter((o) => o.id);
}

function waitingLabel(createdAt: string): string {
  const then = new Date(createdAt).getTime();
  if (!Number.isFinite(then)) return '';
  const mins = Math.max(0, Math.floor((Date.now() - then) / 60000));
  if (mins < 1) return 'এইমাত্র';
  if (mins < 60) return `${mins} মিনিট আগে`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} ঘণ্টা আগে`;
  return `${Math.floor(hours / 24)} দিন আগে`;
}

export default function AdminCashPage() {
  const [orders, setOrders] = useState<CashOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [usingFallback, setUsingFallback] = useState(false);
  const [search, setSearch] = useState('');
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [doneIds, setDoneIds] = useState<ReadonlySet<string>>(new Set());
  const busyRef = useRef<string | null>(null);

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    setError('');
    try {
      const res = await apiClient.get('/v1/payments/cash-pending');
      setOrders(normalizeOrders(res.data));
      setUsingFallback(false);
    } catch (err) {
      const status = (err as Error & { status?: number }).status;
      if (status !== 404) {
        setError(
          (err instanceof Error ? err.message : '') ||
            'নগদ পেমেন্টের তালিকা লোড করা যাচ্ছে না। আবার চেষ্টা করুন।',
        );
        return;
      }
      // Endpoint not built yet: admin order list, filtered here.
      try {
        const res = await apiClient.get('/v1/order', {
          params: { page: 1, limit: 100 },
        });
        setOrders(
          normalizeOrders(res.data).filter(
            (o) =>
              (o.paymentStatus === 'PENDING' || o.paymentStatus === 'PARTIAL') &&
              o.printStatus === 'WAITING_FOR_PAYMENT',
          ),
        );
        setUsingFallback(true);
      } catch (fallbackErr) {
        setError(
          (fallbackErr instanceof Error ? fallbackErr.message : '') ||
            'নগদ পেমেন্টের তালিকা লোড করা যাচ্ছে না। আবার চেষ্টা করুন।',
        );
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Initial queue fetch on mount (loading starts true, so quiet).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load(true);
    // Operator screen: keep the queue fresh, but never reload under
    // an in-flight confirmation.
    const timer = setInterval(() => {
      if (!busyRef.current) load(true);
    }, 30000);
    return () => clearInterval(timer);
  }, [load]);

  const confirmCash = async (order: CashOrder) => {
    // Idempotent UI: one in-flight confirm at a time, and a confirmed
    // order can never be confirmed again from this screen. The
    // backend claim is atomic too, so even a double-tap or a second
    // operator cannot double-pay or double-print.
    if (busyRef.current || doneIds.has(order.id)) return;
    busyRef.current = order.id;
    setBusyId(order.id);
    setError('');
    setNotice('');
    const label = order.orderNumber ? `অর্ডার #${order.orderNumber}` : 'অর্ডারটি';
    try {
      const res = await apiClient.post('/v1/payments/cash-confirm', {
        orderId: order.id,
        operatorConfirmed: true,
      });
      setDoneIds((prev) => new Set(prev).add(order.id));
      setOrders((prev) => prev.filter((o) => o.id !== order.id));
      setConfirmId(null);
      const alreadyPaid = /already paid/i.test(String(res.data?.message ?? ''));
      setNotice(
        alreadyPaid
          ? `${label} আগেই পরিশোধিত ছিল — দ্বিতীয়বার টাকা বা প্রিন্ট নেওয়া হয়নি।`
          : res.data?.dispatched
            ? `${label}: নগদ নিশ্চিত হয়েছে, প্রিন্ট পাঠানো হয়েছে।`
            : `${label}: নগদ নিশ্চিত হয়েছে। মেশিন অফলাইন থাকলে অনলাইন হলেই প্রিন্ট হবে।`,
      );
    } catch (err) {
      setError(
        (err instanceof Error ? err.message : '') ||
          `${label} নিশ্চিত করা যায়নি। তালিকা রিফ্রেশ করে আবার চেষ্টা করুন।`,
      );
      load(true);
    } finally {
      busyRef.current = null;
      setBusyId(null);
    }
  };

  const rawQuery = search.trim().toLowerCase();
  // Operator may type +880 / spaces / Bengali digits for a phone.
  const query = isBdPhone(rawQuery) ? normalizePhone(rawQuery) : toLatinDigits(rawQuery);
  const visible = orders.filter(
    (o) =>
      !query ||
      (o.userPhone ?? '').includes(query) ||
      String(o.orderNumber ?? '').includes(query) ||
      o.id.toLowerCase().includes(query),
  );

  return (
    <div className="mx-auto w-full max-w-5xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold">
            <Banknote className="h-7 w-7 text-primary-dark" aria-hidden />
            নগদ পেমেন্ট নিশ্চিত করুন
          </h1>
          <p className="mt-1 font-medium text-text-dark/75">
            কাস্টমারের কাছ থেকে টাকা হাতে পেলেই নিশ্চিত করুন — তবেই প্রিন্ট হবে।
          </p>
        </div>
        <button
          type="button"
          onClick={() => load()}
          disabled={loading}
          className="flex min-h-12 items-center gap-2 rounded-2xl border border-ink-200 bg-white px-4 font-bold text-primary-dark shadow-sm disabled:opacity-50"
        >
          <RefreshCw className={`h-5 w-5 ${loading ? 'animate-spin' : ''}`} aria-hidden />
          রিফ্রেশ
        </button>
      </div>

      {usingFallback && (
        <p role="note" className="mt-4 rounded-2xl bg-amber-100 p-4 font-bold text-amber-900">
          সার্ভারে এখনো আলাদা “নগদ বাকি” তালিকা নেই, তাই পেমেন্ট বাকি থাকা সব
          অর্ডার দেখানো হচ্ছে। এর মধ্যে অনলাইন পেমেন্ট শুরু করে শেষ না করা
          অর্ডারও থাকতে পারে — টাকা হাতে পাওয়ার পরই নিশ্চিত করুন।
        </p>
      )}
      {notice && (
        <p role="status" className="mt-4 rounded-2xl bg-green-100 p-4 font-bold text-green-900">
          {notice}
        </p>
      )}
      {error && (
        <div role="alert" className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-red-100 p-4 font-bold text-red-800">
          <span>{error}</span>
          <button type="button" onClick={() => load()} className="min-h-12 px-3 underline underline-offset-2">
            আবার চেষ্টা করুন
          </button>
        </div>
      )}

      <div className="relative mt-5">
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-ink-500" size={18} aria-hidden />
        <label htmlFor="cash-search" className="sr-only">
          মোবাইল নম্বর বা অর্ডার নম্বর দিয়ে খুঁজুন
        </label>
        <input
          id="cash-search"
          type="search"
          inputMode="numeric"
          placeholder="মোবাইল নম্বর / অর্ডার নম্বর দিয়ে খুঁজুন"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="input-field w-full pl-12"
        />
      </div>

      {loading ? (
        <p className="mt-8 flex items-center gap-2 font-bold" aria-live="polite">
          <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> তালিকা লোড হচ্ছে…
        </p>
      ) : visible.length === 0 ? (
        <div className="empty-state mt-6">
          <p className="text-base font-semibold text-text-dark">
            {query ? 'এই খোঁজে কোনো অর্ডার পাওয়া যায়নি' : 'নগদ পেমেন্ট বাকি কোনো অর্ডার নেই'}
          </p>
          <p className="mt-1 text-sm font-medium text-text-dark/75">
            নতুন অর্ডার এলে এখানে দেখা যাবে (৩০ সেকেন্ড পরপর নিজে থেকে রিফ্রেশ হয়)।
          </p>
        </div>
      ) : (
        <ul className="mt-5 space-y-3">
          {visible.map((order) => {
            const busy = busyId === order.id;
            const done = doneIds.has(order.id);
            const confirming = confirmId === order.id;
            return (
              <li key={order.id} className="glass-card p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-lg font-semibold">
                      {order.orderNumber ? `অর্ডার #${order.orderNumber}` : 'অর্ডার'}
                      <span className="ml-2 text-sm font-bold text-primary-dark">
                        {SERVICE_LABELS[order.serviceType] ?? order.serviceType}
                      </span>
                    </p>
                    <p className="mt-1 text-sm font-medium text-text-dark/75">
                      {order.userPhone ? `মোবাইল: ${order.userPhone} • ` : ''}
                      {order.kioskId ? `মেশিন: ${order.kioskId} • ` : ''}
                      {waitingLabel(order.createdAt)}
                    </p>
                  </div>
                  <p className="text-2xl font-semibold text-primary-dark">
                    {order.totalAmount === null ? 'দাম জানা নেই' : formatBdt(order.totalAmount)}
                  </p>
                </div>

                {confirming ? (
                  <div className="mt-4 rounded-2xl bg-amber-100 p-4">
                    <p className="font-semibold text-amber-900">
                      {order.totalAmount === null
                        ? 'টাকা হাতে পেয়েছেন?'
                        : `${formatBdt(order.totalAmount)} হাতে পেয়েছেন?`}{' '}
                      নিশ্চিত করলেই প্রিন্ট শুরু হবে।
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={busy || done}
                        onClick={() => confirmCash(order)}
                        className="btn-primary min-h-12 px-5 disabled:opacity-50"
                      >
                        {busy ? (
                          <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
                        ) : (
                          <Check className="h-5 w-5" aria-hidden />
                        )}
                        {busy ? 'নিশ্চিত হচ্ছে…' : 'হ্যাঁ, টাকা পেয়েছি'}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setConfirmId(null)}
                        className="flex min-h-12 items-center gap-2 rounded-2xl border border-ink-200 bg-white px-5 font-bold disabled:opacity-50"
                      >
                        <X className="h-5 w-5" aria-hidden /> বাতিল
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={busy || done}
                    onClick={() => setConfirmId(order.id)}
                    className="btn-primary mt-4 min-h-12 w-full px-5 disabled:opacity-50 sm:w-auto"
                  >
                    <Banknote className="h-5 w-5" aria-hidden />
                    {done ? 'নিশ্চিত হয়েছে' : 'টাকা পেয়েছি — নিশ্চিত করুন'}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
