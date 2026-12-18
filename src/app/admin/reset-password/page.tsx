'use client';

import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { motion } from 'framer-motion';
import { CheckCircle2, Eye, EyeOff, KeyRound, Loader2, ShieldAlert } from 'lucide-react';
import { apiClient } from '@/lib/apiClient';

/**
 * /admin/reset-password?token=… — from the forgot-password email or a
 * SUPER_ADMIN-generated reset link. POST /v1/auth/reset-password
 * { token, newPassword }. Opened logged-out; middleware + admin
 * layout treat it as an auth page.
 */
function ResetPasswordContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get('token') || '';
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (newPassword.length < 8) {
      setError('নতুন পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('নতুন পাসওয়ার্ড দুইবার একই হয়নি।');
      return;
    }
    setSaving(true);
    try {
      await apiClient.post('/v1/auth/reset-password', { token, newPassword });
      setDone(true);
    } catch (err) {
      setError(
        (err instanceof Error ? err.message : '') ||
          'রিসেট হয়নি। লিংকটির মেয়াদ শেষ হয়ে থাকতে পারে — নতুন লিংক চান।',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center px-6 py-12">
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-md">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-xl bg-primary">
            <KeyRound size={32} className="text-white" aria-hidden />
          </div>
          <h1 className="page-title">নতুন <span className="text-primary-dark">পাসওয়ার্ড</span></h1>
        </div>

        <div className="glass-card p-6 sm:p-8">
          {!token ? (
            <div className="space-y-5 text-center">
              <ShieldAlert size={40} className="mx-auto text-accent-dark" aria-hidden />
              <p role="alert" className="text-sm font-bold">
                এই লিংকে রিসেট টোকেন নেই। ইমেইলের পুরো লিংকটি খুলুন, বা নতুন লিংক চান।
              </p>
              <button type="button" onClick={() => router.push('/admin/login')} className="btn-primary w-full">
                লগইনে যান
              </button>
            </div>
          ) : done ? (
            <div className="space-y-5 text-center">
              <CheckCircle2 size={40} className="mx-auto text-primary-dark" aria-hidden />
              <p role="status" className="text-sm font-bold">
                পাসওয়ার্ড বদল হয়েছে। নতুন পাসওয়ার্ড দিয়ে লগইন করুন।
              </p>
              <button type="button" onClick={() => router.push('/admin/login')} className="btn-primary w-full">
                লগইন করুন
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="flex items-center justify-between">
                <p className="text-sm font-bold opacity-75">কমপক্ষে ৮ অক্ষর</p>
                <button
                  type="button"
                  onClick={() => setShow((v) => !v)}
                  aria-label={show ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
                  aria-pressed={show}
                  className="flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-ink-200 bg-white transition hover:bg-ink-50"
                >
                  {show ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
                </button>
              </div>
              <div className="space-y-1.5">
                <label htmlFor="reset-new-password" className="field-label">নতুন পাসওয়ার্ড</label>
                <input
                  id="reset-new-password"
                  type={show ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="input-field"
                  placeholder="••••••••"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="reset-confirm-password" className="field-label">নতুন পাসওয়ার্ড আবার</label>
                <input
                  id="reset-confirm-password"
                  type={show ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="input-field"
                  placeholder="••••••••"
                />
              </div>
              {error && (
                <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-center text-sm font-bold text-red-700">
                  {error}
                </p>
              )}
              <button type="submit" disabled={saving} className="btn-primary w-full">
                {saving ? <Loader2 className="animate-spin" size={22} aria-hidden /> : <KeyRound size={18} aria-hidden />}
                {saving ? 'সংরক্ষণ হচ্ছে…' : 'পাসওয়ার্ড সেট করুন'}
              </button>
            </form>
          )}
        </div>
      </motion.div>
    </div>
  );
}

export default function AdminResetPasswordPage() {
  return (
    <Suspense fallback={null}>
      <ResetPasswordContent />
    </Suspense>
  );
}
