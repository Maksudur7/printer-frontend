'use client';

import { useState } from 'react';
import { Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { motion } from 'framer-motion';
import { Shield, Mail, Lock, Loader2, ArrowRight, ArrowLeft, KeyRound, CheckCircle2 } from 'lucide-react';
import { apiClient } from '@/lib/apiClient';
import { useAuthStore } from '@/store/useAuthStore';

function AdminLoginContent() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  // 'login' | 'forgot' — forgot posts to /v1/auth/forgot-password,
  // which answers generically whether or not the email exists.
  const [mode, setMode] = useState<'login' | 'forgot'>('login');
  const [forgotSent, setForgotSent] = useState(false);
  const [mailEnabled, setMailEnabled] = useState(true);
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectParam = searchParams.get('redirect') || '';
  // Only same-site admin paths; never an open redirect.
  const safeRedirect =
    redirectParam.startsWith('/admin/') &&
    !redirectParam.startsWith('/admin/login') &&
    !redirectParam.startsWith('/admin/register') &&
    !redirectParam.startsWith('/admin/reset-password')
      ? redirectParam
      : '/admin/dashboard';
  const setAuth = useAuthStore((state) => state.setAuth);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const res = await apiClient.post('/v1/auth/login', { email: email.trim(), password });
      const { user } = res.data;
      if (user.role !== 'ADMIN' && user.role !== 'SUPER_ADMIN') {
        throw new Error('শুধু অ্যাডমিন ঢুকতে পারবেন।');
      }
      setAuth(user);
      if (user.role === 'ADMIN' && !user.isApproved) {
        router.push('/admin/pending');
      } else {
        router.push(safeRedirect);
      }
    } catch (err) {
      setError((err instanceof Error ? err.message : '') || 'লগইন হয়নি। ইমেইল ও পাসওয়ার্ড দেখুন।');
    } finally {
      setLoading(false);
    }
  };

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const res = await apiClient.post('/v1/auth/forgot-password', { email: email.trim() });
      setMailEnabled(res.data?.emailEnabled !== false);
      setForgotSent(true);
    } catch (err) {
      setError((err instanceof Error ? err.message : '') || 'অনুরোধ পাঠানো যায়নি। আবার চেষ্টা করুন।');
    } finally {
      setLoading(false);
    }
  };

  const switchMode = (next: 'login' | 'forgot') => {
    setMode(next);
    setError('');
    setForgotSent(false);
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-6 py-12">
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="w-16 h-16 bg-primary rounded-xl flex items-center justify-center mx-auto mb-4">
            <Shield size={32} className="text-white" aria-hidden />
          </div>
          <h1 className="page-title">
            {mode === 'login' ? <>অ্যাডমিন <span className="text-primary-dark">লগইন</span></> : <>পাসওয়ার্ড <span className="text-primary-dark">রিসেট</span></>}
          </h1>
          <p className="text-sm font-bold opacity-75">
            {mode === 'login' ? 'শুধু অনুমোদিত অ্যাডমিনের জন্য' : 'আপনার অ্যাডমিন ইমেইল দিন'}
          </p>
        </div>

        <div className="glass-card p-6 sm:p-8">
          {mode === 'forgot' && forgotSent ? (
            <div className="space-y-5 text-center">
              {mailEnabled && <CheckCircle2 size={40} className="mx-auto text-primary-dark" aria-hidden />}
              <p role="status" className="text-sm font-bold">
                {mailEnabled
                  ? 'এই ইমেইলে অ্যাকাউন্ট থাকলে রিসেট লিংক পাঠানো হয়েছে। ইনবক্স (স্প্যামসহ) দেখুন।'
                  : 'ইমেইল পাঠানো এখনো চালু হয়নি, তাই কোনো লিংক যায়নি। সুপার অ্যাডমিনকে বলুন — তিনি “ব্যবহারকারী” পেজ থেকে রিসেট লিংক দিতে পারবেন।'}
              </p>
              <button type="button" onClick={() => switchMode('login')} className="btn-primary w-full">
                <ArrowLeft size={18} aria-hidden /> লগইনে ফিরুন
              </button>
            </div>
          ) : (
            <form onSubmit={mode === 'login' ? handleLogin : handleForgot} className="space-y-5">
              <div className="space-y-1.5">
                <label htmlFor="admin-email" className="field-label">ইমেইল</label>
                <div className="relative">
                  <Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-primary-dark" size={18} aria-hidden />
                  <input id="admin-email" type="email" autoComplete="email" required value={email}
                    onChange={(e) => setEmail(e.target.value)} className="input-field !pl-12"
                    placeholder="admin@smartprint.com" />
                </div>
              </div>

              {mode === 'login' && (
                <div className="space-y-1.5">
                  <label htmlFor="admin-password" className="field-label">পাসওয়ার্ড</label>
                  <div className="relative">
                    <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-primary-dark" size={18} aria-hidden />
                    <input id="admin-password" type="password" autoComplete="current-password" required value={password}
                      onChange={(e) => setPassword(e.target.value)} className="input-field !pl-12"
                      placeholder="••••••••" />
                  </div>
                </div>
              )}

              {error && (
                <motion.p role="alert" initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                  className="rounded-lg border border-red-200 bg-red-50 p-3 text-center text-sm font-bold text-red-700">
                  {error}
                </motion.p>
              )}

              <button type="submit" disabled={loading} className="btn-primary w-full">
                {loading ? <Loader2 className="animate-spin" size={22} aria-hidden />
                  : mode === 'login' ? <>লগইন করুন <ArrowRight size={18} aria-hidden /></>
                  : <><KeyRound size={18} aria-hidden /> রিসেট লিংক পাঠান</>}
              </button>

              <div className="text-center">
                {mode === 'login' ? (
                  <button type="button" onClick={() => switchMode('forgot')}
                    className="min-h-11 px-2 text-sm font-bold text-primary-dark underline-offset-4 hover:underline">
                    পাসওয়ার্ড ভুলে গেছেন?
                  </button>
                ) : (
                  <button type="button" onClick={() => switchMode('login')}
                    className="inline-flex min-h-11 items-center gap-1.5 px-2 text-sm font-bold text-primary-dark underline-offset-4 hover:underline">
                    <ArrowLeft size={16} aria-hidden /> লগইনে ফিরুন
                  </button>
                )}
              </div>
            </form>
          )}

          {mode === 'login' && (
            <div className="mt-6 border-t border-ink-100 pt-5 text-center">
              <p className="mb-1 text-sm font-bold text-ink-500">নতুন অ্যাডমিন?</p>
              <button type="button" onClick={() => router.push('/admin/register')}
                className="min-h-11 px-2 text-sm font-semibold text-primary-dark underline-offset-4 hover:underline">
                অ্যাক্সেসের অনুরোধ করুন
              </button>
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
}

export default function AdminLoginPage() {
  return (
    <Suspense fallback={null}>
      <AdminLoginContent />
    </Suspense>
  );
}
