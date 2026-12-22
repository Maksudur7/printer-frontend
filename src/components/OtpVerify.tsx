'use client';

import { useState } from 'react';
import { Loader2, MessageSquareLock } from 'lucide-react';
import { normalizePhone, requestSearchOtp, toLatinDigits, verifySearchOtp } from '@/lib/phoneSearch';

/**
 * OTP gate for phone-number history search (backend requires it so one
 * customer cannot read another's history by typing their number).
 * Shared by /search and /history — previously neither sent a token and
 * phone search always failed. If SMS is not configured on the backend,
 * the server error is shown honestly; token search still works.
 */
export default function OtpVerify({
  phone,
  onVerified,
}: {
  phone: string;
  onVerified: (token: string) => void;
}) {
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const send = async () => {
    setBusy(true);
    setError('');
    try {
      await requestSearchOtp(phone);
      setSent(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      setError(
        /not configured|SMS/i.test(msg)
          ? 'SMS কোড পাঠানো এখন চালু নেই। টোকেন নম্বর দিয়ে খুঁজুন, বা দোকানের সহায়তা নিন।'
          : msg || 'কোড পাঠানো যায়নি। আবার চেষ্টা করুন।',
      );
    } finally {
      setBusy(false);
    }
  };

  const verify = async () => {
    setBusy(true);
    setError('');
    try {
      const token = await verifySearchOtp(phone, code);
      onVerified(token);
    } catch (err) {
      setError((err instanceof Error ? err.message : '') || 'কোড মেলেনি। আবার চেষ্টা করুন।');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="glass-card mt-4 p-5">
      <h2 className="flex items-center gap-2 text-base font-semibold">
        <MessageSquareLock className="h-5 w-5 text-primary-dark" aria-hidden />
        মোবাইলে পাঠানো কোড দিন
      </h2>
      <p className="mt-1 text-sm font-medium">
        আপনার ইতিহাস অন্য কেউ যাতে দেখতে না পারে, তাই {normalizePhone(phone)} নম্বরে ৬ ডিজিটের কোড পাঠানো হবে।
      </p>
      {!sent ? (
        <button type="button" onClick={send} disabled={busy} className="btn-primary mt-4 min-h-14 w-full">
          {busy ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : null}
          {busy ? 'কোড পাঠানো হচ্ছে…' : 'SMS কোড পাঠান'}
        </button>
      ) : (
        <div className="mt-4 space-y-3">
          <label className="block font-semibold" htmlFor="otp-code">৬ ডিজিটের কোড</label>
          <input
            id="otp-code"
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            autoComplete="one-time-code"
            maxLength={6}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? 'otp-error' : undefined}
            value={code}
            onChange={(e) => setCode(toLatinDigits(e.target.value).replace(/\D/g, '').slice(0, 6))}
            onKeyDown={(e) => e.key === 'Enter' && code.length === 6 && verify()}
            className="input-field font-mono"
            placeholder="------"
          />
          <button
            type="button"
            onClick={verify}
            disabled={busy || code.length !== 6}
            className="btn-primary min-h-14 w-full"
          >
            {busy ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : null}
            {busy ? 'যাচাই হচ্ছে…' : 'কোড যাচাই করে ইতিহাস দেখুন'}
          </button>
          <button type="button" onClick={send} disabled={busy} className="btn-ghost min-h-12 w-full">
            আবার কোড পাঠান
          </button>
        </div>
      )}
      {error && (
        <p id="otp-error" role="alert" className="mt-3 rounded-2xl bg-red-100 p-3 text-sm font-bold text-red-800">
          {error}
        </p>
      )}
    </div>
  );
}
