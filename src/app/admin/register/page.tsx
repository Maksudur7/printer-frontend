'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { ShieldPlus, Mail, Lock, User, Loader2, ArrowRight, Info } from 'lucide-react';
import { apiClient } from '@/lib/apiClient';

export default function AdminRegisterPage() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const router = useRouter();

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      // Backend RegisterDto is {name,email,password} with
      // forbidNonWhitelisted: sending role:'ADMIN' was rejected (400).
      // The server always creates an unapproved ADMIN.
      await apiClient.post('/v1/auth/register', {
        name: name.trim(),
        email: email.trim(),
        password,
      });
      setSuccess(true);
      setTimeout(() => router.push('/admin/login'), 5000);
    } catch (err) {
      const e = err as Error;
      setError(e.message || 'Registration failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  if (success) {
    return (
      <div className="min-h-screen flex items-center justify-center px-6">
        <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="glass-card p-12 text-center max-w-md w-full">
          <div className="w-24 h-24 bg-secondary/30 rounded-[2.5rem] flex items-center justify-center mx-auto mb-8 shadow-inner">
             <ShieldPlus size={56} className="text-primary-dark" />
          </div>
          <h2 className="text-3xl font-black uppercase tracking-tighter mb-4 text-primary-dark">আবেদন পাঠানো হয়েছে!</h2>
          <p className="text-sm font-bold opacity-70 mb-10 leading-relaxed">
            Your administrative access request has been received. <br/>
            <strong>Note:</strong> A Super Admin must approve your account before you can log in.
          </p>
          <div className="flex items-center justify-center gap-3 text-xs font-black text-primary-dark bg-secondary/30 py-4 rounded-2xl animate-pulse">
            <Loader2 size={18} className="animate-spin" /> Redirecting to Login...
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-6 py-12 relative overflow-hidden">
      {/* Background Orbs */}
      <div className="absolute top-0 left-0 w-full h-full pointer-events-none">
         <div className="absolute top-[-10%] right-[-10%] w-[40%] h-[40%] bg-secondary/10 rounded-full blur-[120px]" />
         <div className="absolute bottom-[-10%] left-[-10%] w-[40%] h-[40%] bg-primary/10 rounded-full blur-[120px]" />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md relative z-10"
      >
        <div className="text-center mb-10">
          <div className="w-20 h-20 bg-gradient-to-br from-accent to-secondary rounded-[2rem] flex items-center justify-center mx-auto mb-6 shadow-2xl shadow-accent/20">
            <ShieldPlus size={40} className="text-white" />
          </div>
          <h1 className="text-4xl font-black uppercase tracking-tighter mb-2">অ্যাডমিন <span className="text-accent-dark">আবেদন</span></h1>
          <p className="text-sm font-bold opacity-75 uppercase">নতুন অ্যাডমিনের আবেদন</p>
        </div>

        <div className="glass-card p-10">
          <form onSubmit={handleRegister} className="space-y-5">
            <div className="space-y-2">
              <label htmlFor="register-name" className="field-label">পুরো নাম</label>
              <div className="relative">
                <User className="absolute left-4 top-1/2 -translate-y-1/2 text-primary-dark" size={18} />
                <input
                  type="text"
                  id="register-name" autoComplete="name"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="input-field !pl-12"
                  placeholder="Manager Name"
                />
              </div>
            </div>

            <div className="space-y-2">
              <label htmlFor="register-email" className="field-label">ইমেইল</label>
              <div className="relative">
                <Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-primary-dark" size={18} />
                <input
                  type="email"
                  id="register-email" autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="input-field !pl-12"
                  placeholder="name@smartprint.com"
                />
              </div>
            </div>

            <div className="space-y-2">
              <label htmlFor="register-password" className="field-label">পাসওয়ার্ড</label>
              <div className="relative">
                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-primary-dark" size={18} />
                <input
                  type="password"
                  id="register-password" autoComplete="new-password"
                  minLength={8}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="input-field !pl-12"
                  placeholder="At least 8 characters"
                />
              </div>
            </div>

            <div className="bg-white/40 p-4 rounded-2xl border border-white/60 flex gap-3">
               <Info size={20} className="text-primary-dark shrink-0" />
               <p className="text-[11px] font-bold opacity-60 leading-relaxed uppercase tracking-tighter">
                 By registering, you request access to the management dashboard. Account approval takes 24-48 hours.
               </p>
            </div>

            {error && (
              <p role="alert" className="text-xs font-bold text-red-600 bg-red-50 p-3 rounded-xl border border-red-100 text-center">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="btn-primary w-full py-5 text-lg shadow-2xl shadow-accent/20"
            >
              {loading ? <Loader2 className="animate-spin" size={24} /> : <><ShieldPlus size={20} /> আবেদন পাঠান <ArrowRight size={20} /></>}
            </button>
          </form>

          <div className="mt-8 text-center">
             <button onClick={() => router.push('/admin/login')} className="text-xs font-black text-text-dark opacity-70 hover:opacity-100 transition-opacity">
                Already have an account? Log In
             </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
