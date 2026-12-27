'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { Clock, ShieldCheck, LogOut, RefreshCw, Loader2, Sparkles } from 'lucide-react';
import { apiClient } from '@/lib/apiClient';
import { useAuthStore } from '@/store/useAuthStore';
import { logoutFromServer } from '@/lib/authActions';

export default function AdminPendingPage() {
  const { user, setAuth } = useAuthStore();
  const [checking, setChecking] = useState(false);
  const [statusNote, setStatusNote] = useState('');
  const router = useRouter();

  // Signing in again after approval can land here (the login link remembers
  // this page), and a signed-out visitor has nothing to wait for. Read from
  // the store directly: during hydration `user` is still empty.
  useEffect(() => {
    const current = useAuthStore.getState().user;
    if (!current) router.replace('/admin/login');
    else if (current.isApproved || current.role === 'SUPER_ADMIN') router.replace('/admin/dashboard');
  }, [user, router]);

  const checkStatus = async () => {
    if (!user) return;
    setChecking(true);
    try {
      const res = await apiClient.get(`/v1/auth/me`);
      const updatedUser = res.data;
      
      if (updatedUser.isApproved) {
        // The layout reads user.isApproved: replace the whole user.
        setAuth(updatedUser);
        router.push('/admin/dashboard');
      } else {
        setStatusNote('এখনো অনুমোদন হয়নি। আধ মিনিট পরপর নিজে থেকেই দেখা হয়।');
      }
    } catch (err) {
      setStatusNote((err instanceof Error ? err.message : '') || 'অবস্থা দেখা যায়নি। আবার চেষ্টা করুন।');
    } finally {
      setChecking(false);
    }
  };

  useEffect(() => {
    const interval = setInterval(() => { if (!document.hidden) checkStatus(); }, 30000); // Every half minute
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="min-h-screen flex items-center justify-center px-6 py-12 relative overflow-hidden bg-background">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_50%,var(--color-secondary)_0%,transparent_70%)] opacity-20" />
      
      <motion.div
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        className="w-full max-w-md relative z-10"
      >
        <div className="glass-card p-12 text-center relative overflow-hidden">
          
          <motion.div
            animate={{ rotate: [0, 360] }}
            transition={{ repeat: Infinity, duration: 20, ease: 'linear' }}
            className="w-32 h-32 border-4 border-dashed border-primary/20 rounded-xl flex items-center justify-center mx-auto mb-10 relative"
          >
            <div className="w-24 h-24 bg-white rounded-xl flex items-center justify-center shadow-inner">
               <Clock size={48} className="text-primary-dark animate-pulse" />
            </div>
            <div className="absolute -bottom-2 -right-2 w-10 h-10 bg-white rounded-2xl flex items-center justify-center shadow-lg border border-white">
               <Loader2 size={20} className="text-primary-dark animate-spin" />
            </div>
          </motion.div>

          <h1 className="page-title">অনুমোদনের <span className="text-primary-dark">অপেক্ষায়</span></h1>
          
          <div className="space-y-4 mb-10">
            <p className="text-sm font-bold text-text-dark text-ink-500 leading-relaxed">
              <span className="text-primary-dark">{user?.name}</span>, আপনার অ্যাকাউন্ট যাচাই করা হচ্ছে। সুপার অ্যাডমিন অনুমোদন দিলে ঢুকতে পারবেন।
            </p>
            <div className="glass-panel py-3 px-4 inline-flex items-center gap-2">
               <ShieldCheck size={16} className="text-primary-dark" />
               <span className="text-xs font-semibold text-text-dark text-ink-500">অবস্থা: যাচাই চলছে</span>
            </div>
          </div>

          <div className="space-y-4">
            <button
              onClick={checkStatus}
              disabled={checking}
              className="btn-primary w-full py-5 text-lg"
            >
              {checking ? <Loader2 className="animate-spin" size={24} /> : <><RefreshCw size={20} /> অবস্থা আবার দেখুন</>}
            </button>
            
            {statusNote && (
              <p role="status" className="text-xs font-bold text-text-dark text-ink-500">{statusNote}</p>
            )}
            <button
              onClick={async () => { await logoutFromServer(); router.push('/admin/login'); }}
              className="btn-ghost w-full py-4 text-xs font-semibold text-red-600 hover:text-red-700"
            >
              <LogOut size={18} /> লগ আউট
            </button>
          </div>

          <div className="mt-12 flex items-center justify-center gap-2 opacity-20">
             <Sparkles size={16} />
          </div>
        </div>
      </motion.div>
    </div>
  );
}
