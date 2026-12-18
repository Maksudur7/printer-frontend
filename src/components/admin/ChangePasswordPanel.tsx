'use client';

import { useState } from 'react';
import { CheckCircle2, Eye, EyeOff, KeyRound, Loader2 } from 'lucide-react';
import { apiClient } from '@/lib/apiClient';
import { useAuthStore } from '@/store/useAuthStore';

/**
 * Change own password: POST /v1/auth/change-password
 * { currentPassword, newPassword } -> { token, user }.
 * The returned fresh token replaces the stored one (old sessions are
 * revoked server-side), so this device stays logged in.
 */
export default function ChangePasswordPanel() {
  const setAuth = useAuthStore((s) => s.setAuth);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setDone(false);
    if (newPassword.length < 8) {
      setError('নতুন পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('নতুন পাসওয়ার্ড দুইবার একই হয়নি।');
      return;
    }
    if (newPassword === currentPassword) {
      setError('নতুন পাসওয়ার্ড আগেরটার থেকে আলাদা হতে হবে।');
      return;
    }
    setSaving(true);
    try {
      const res = await apiClient.post('/v1/auth/change-password', {
        currentPassword,
        newPassword,
      });
      const { token, user } = res.data ?? {};
      if (token && user) setAuth(user, token);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setDone(true);
    } catch (err) {
      setError(
        (err instanceof Error ? err.message : '') ||
          'পাসওয়ার্ড বদলানো যায়নি। বর্তমান পাসওয়ার্ড ঠিক আছে কিনা দেখুন।',
      );
    } finally {
      setSaving(false);
    }
  };

  const field = (
    id: string,
    label: string,
    value: string,
    onChange: (v: string) => void,
    autoComplete: string,
  ) => (
    <div className="space-y-1.5">
      <label htmlFor={id} className="field-label">{label}</label>
      <input
        id={id}
        type={show ? 'text' : 'password'}
        autoComplete={autoComplete}
        required
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="input-field"
        placeholder="••••••••"
      />
    </div>
  );

  return (
    <section id="password" aria-label="পাসওয়ার্ড বদল" className="glass-card space-y-5 p-6 sm:p-8">
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-3 text-xl font-extrabold tracking-tight">
          <KeyRound className="text-primary-dark" size={24} aria-hidden />
          আমার পাসওয়ার্ড
        </h2>
        <button
          type="button"
          onClick={() => setShow((v) => !v)}
          aria-label={show ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
          aria-pressed={show}
          className="flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-ink-200 bg-white text-text-dark transition hover:bg-ink-50"
        >
          {show ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {field('current-password', 'বর্তমান পাসওয়ার্ড', currentPassword, setCurrentPassword, 'current-password')}
          {field('new-password', 'নতুন পাসওয়ার্ড', newPassword, setNewPassword, 'new-password')}
          {field('confirm-password', 'নতুন পাসওয়ার্ড আবার', confirmPassword, setConfirmPassword, 'new-password')}
        </div>
        <p className="text-sm font-medium text-text-dark/75">
          কমপক্ষে ৮ অক্ষর। বদলালে অন্য সব ডিভাইস থেকে লগ আউট হয়ে যাবে, এই ডিভাইসে লগইন থাকবেন।
        </p>
        {error && (
          <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm font-bold text-red-700">
            {error}
          </p>
        )}
        {done && (
          <p role="status" className="flex items-center gap-2 rounded-lg border border-secondary/60 bg-secondary/30 p-3 text-sm font-bold text-primary-dark">
            <CheckCircle2 size={18} aria-hidden /> পাসওয়ার্ড বদল হয়েছে।
          </p>
        )}
        <button type="submit" disabled={saving} className="btn-primary">
          {saving ? <Loader2 className="animate-spin" size={20} aria-hidden /> : <KeyRound size={18} aria-hidden />}
          {saving ? 'বদল হচ্ছে…' : 'পাসওয়ার্ড বদলান'}
        </button>
      </form>
    </section>
  );
}
