'use client';

import { useState } from 'react';
import { Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { motion } from 'framer-motion';
import { Shield, Mail, Lock, Loader2, ArrowRight, Sparkles } from 'lucide-react';
import { apiClient } from '@/lib/apiClient';
import { useAuthStore } from '@/store/useAuthStore';

function AdminLoginContent() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectParam = searchParams.get('redirect') || '';
  // Only same-site admin paths; never an open redirect.
  const safeRedirect =
    redirectParam.startsWith('/admin/') &&
    !redirectParam.startsWith('/admin/login') &&
    !redirectParam.startsWith('/admin/register')
      ? redirectParam
      : '/admin/dashboard';
  const setAuth = useAuthStore((state) => state.setAuth);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const res = await apiClient.post('/v1/auth/login', { email: email.trim(), password });
      const { user, token } = res.data;

      if (user.role !== 'ADMIN' && user.role !== 'SUPER_ADMIN') {
        throw new Error('Access denied. Admin only.');
      }

      setAuth(user, token);

      if (user.role === 'ADMIN' && !user.isApproved) {
        router.push('/admin/pending');
      } else {
        router.push(safeRedirect);
      }
    } catch (err) {
      setError((err instanceof Error ? err.message : '') || 'Login failed. Please check your credentials.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-6 py-12 relative overflow-hidden">
      {/* Background Orbs */}
      <div className="absolute top-0 left-0 w-full h-full pointer-events-none">
         <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-primary/10 rounded-full blur-[120px]" />
         <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-accent/10 rounded-full blur-[120px]" />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md relative z-10"
      >
        <div className="text-center mb-10">
          <div className="w-20 h-20 bg-gradient-to-br from-primary to-secondary rounded-[2rem] flex items-center justify-center mx-auto mb-6 shadow-2xl shadow-primary/20">
            <Shield size={40} className="text-white" />
          </div>
          <h1 className="text-4xl font-black uppercase tracking-tighter mb-2">অ্যাডমিন <span className="text-primary-dark">লগইন</span></h1>
          <p className="text-sm font-bold opacity-75 uppercase">শুধু অনুমোদিত অ্যাডমিনের জন্য</p>
        </div>

        <div className="glass-card p-10">
          <form onSubmit={handleLogin} className="space-y-6">
            <div className="space-y-2">
              <label htmlFor="admin-email" className="field-label">ইমেইল</label>
              <div className="relative">
                <Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-primary-dark" size={18} />
                <input
                  id="admin-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="input-field !pl-12"
                  placeholder="admin@smartprint.com"
                />
              </div>
            </div>

            <div className="space-y-2">
              <label htmlFor="admin-password" className="field-label">পাসওয়ার্ড</label>
              <div className="relative">
                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-primary-dark" size={18} />
                <input
                  id="admin-password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="input-field !pl-12"
                  placeholder="••••••••"
                />
              </div>
            </div>

            {error && (
              <motion.p role="alert" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-xs font-bold text-red-600 bg-red-50 p-3 rounded-xl border border-red-100 text-center">
                {error}
              </motion.p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="btn-primary w-full py-5 text-lg shadow-2xl shadow-primary/20"
            >
              {loading ? <Loader2 className="animate-spin" size={24} /> : <><Sparkles size={20} /> লগইন করুন <ArrowRight size={20} /></>}
            </button>
          </form>

          <div className="mt-10 pt-8 border-t border-white/40 text-center">
            <p className="text-xs font-bold opacity-70 mb-4">New admin joining the fleet?</p>
            <button
              onClick={() => router.push('/admin/register')}
              className="text-primary-dark font-black uppercase text-xs hover:underline underline-offset-4"
            >
              Request Administrative Access
            </button>
          </div>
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
