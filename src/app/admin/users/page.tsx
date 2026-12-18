'use client';

import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
   Users, CheckCircle, ShieldAlert,
   Search, Loader2, Mail,
   Clock, Trash2, ShieldCheck, RefreshCw,
   Copy, Check, KeyRound, ShieldOff, X
} from 'lucide-react';
import { apiClient } from '@/lib/apiClient';
import { useAuthStore } from '@/store/useAuthStore';

interface AdminUser {
   id: string;
   name: string;
   email: string;
   role?: string;
   isApproved: boolean;
   createdAt: string;
}

type ConfirmKind = 'revoke' | 'unapprove' | 'role';

export default function AdminUsersPage() {
   const { user: currentUser } = useAuthStore();
   const [users, setUsers] = useState<AdminUser[]>([]);
   const [loading, setLoading] = useState(true);
   const [actionLoading, setActionLoading] = useState<string | null>(null);
   const [search, setSearch] = useState('');
   const [error, setError] = useState('');
   const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
   const [notice, setNotice] = useState('');
   const [confirmAction, setConfirmAction] = useState<{ id: string; kind: ConfirmKind } | null>(null);
   const [pendingRole, setPendingRole] = useState<Record<string, string>>({});
   // Reset link is shown exactly once; closing clears it for good.
   const [resetLink, setResetLink] = useState<{ email: string; url: string; expiresAt: string } | null>(null);
   const [copied, setCopied] = useState(false);

   const fetchUsers = async () => {
      setLoading(true);
      setError('');
      try {
         const res = await apiClient.get('/v1/auth/all-users');
         setUsers(Array.isArray(res.data) ? res.data : []);
      } catch (err) {
         setError((err instanceof Error ? err.message : '') || 'ব্যবহারকারীর তালিকা লোড করা যায়নি।');
      } finally {
         setLoading(false);
      }
   };

   useEffect(() => {
      fetchUsers();
   }, []);

   const handleSetApproved = async (id: string, isApproved: boolean) => {
      setConfirmAction(null);
      setActionLoading(`${id}:approve`);
      setNotice('');
      try {
         // PATCH also revokes that user's tokens server-side.
         await apiClient.patch(`/v1/auth/user/${id}`, { isApproved });
         setUsers(prev => prev.map(u => u.id === id ? { ...u, isApproved } : u));
         setNotice(isApproved ? 'অনুমোদন দেওয়া হয়েছে।' : 'অনুমোদন বাতিল হয়েছে, ওই ব্যবহারকারীর লগইন বন্ধ হয়ে গেছে।');
      } catch (err) {
         setError((err instanceof Error ? err.message : '') || 'অনুমোদন বদলানো যায়নি। আবার চেষ্টা করুন।');
      } finally {
         setActionLoading(null);
      }
   };

   const handleRoleChange = async (u: AdminUser) => {
      const role = pendingRole[u.id];
      if (!role || role === u.role) return;
      setConfirmAction(null);
      setActionLoading(`${u.id}:role`);
      setNotice('');
      try {
         // PATCH role revokes that user's tokens; they log in again
         // with the new role.
         await apiClient.patch(`/v1/auth/user/${u.id}`, { role });
         setUsers(prev => prev.map(x => x.id === u.id ? { ...x, role } : x));
         setNotice(`${u.email}-এর ভূমিকা ${role} করা হয়েছে। তাঁর আগের লগইন বাতিল হয়েছে।`);
      } catch (err) {
         setError((err instanceof Error ? err.message : '') || 'ভূমিকা বদলানো যায়নি। আবার চেষ্টা করুন।');
      } finally {
         setActionLoading(null);
      }
   };

   const handleRevokeSessions = async (u: AdminUser) => {
      setConfirmAction(null);
      setActionLoading(`${u.id}:revoke`);
      setNotice('');
      try {
         await apiClient.post(`/v1/auth/user/${u.id}/revoke-sessions`);
         setNotice(`${u.email}-এর সব ডিভাইসের লগইন বাতিল হয়েছে।`);
      } catch (err) {
         setError((err instanceof Error ? err.message : '') || 'সেশন বাতিল করা যায়নি। আবার চেষ্টা করুন।');
      } finally {
         setActionLoading(null);
      }
   };

   const handleResetLink = async (u: AdminUser) => {
      setActionLoading(`${u.id}:reset`);
      setNotice('');
      setCopied(false);
      try {
         const res = await apiClient.post(`/v1/auth/user/${u.id}/reset-link`);
         const { resetToken, expiresAt } = res.data ?? {};
         if (!resetToken) throw new Error('রিসেট লিংক পাওয়া যায়নি। আবার চেষ্টা করুন।');
         setResetLink({
            email: u.email,
            url: `${window.location.origin}/admin/reset-password?token=${encodeURIComponent(resetToken)}`,
            expiresAt: expiresAt || '',
         });
      } catch (err) {
         setError((err instanceof Error ? err.message : '') || 'রিসেট লিংক বানানো যায়নি। আবার চেষ্টা করুন।');
      } finally {
         setActionLoading(null);
      }
   };

   const copyResetLink = async () => {
      if (!resetLink) return;
      try {
         await navigator.clipboard.writeText(resetLink.url);
         setCopied(true);
      } catch {
         // Clipboard blocked: the readonly field stays selectable.
         setCopied(false);
      }
   };

   const handleDelete = async (id: string) => {
      setDeleteConfirmId(null);
      setActionLoading(id);
      try {
         await apiClient.post(`/v1/auth/delete-user/${id}`);
         setUsers(prev => prev.filter(u => u.id !== id));
      } catch (err) {
         setError((err instanceof Error ? err.message : '') || 'মুছে ফেলা যায়নি। আবার চেষ্টা করুন।');
      } finally {
         setActionLoading(null);
      }
   };

   const filteredUsers = users.filter(u =>
      (u.name || '').toLowerCase().includes(search.toLowerCase()) ||
      (u.email || '').toLowerCase().includes(search.toLowerCase())
   );

   if (currentUser?.role !== 'SUPER_ADMIN') {
      return (
         <div className="flex-1 flex flex-col items-center justify-center p-12 text-center">
            <div className="w-24 h-24 bg-red-100 rounded-2xl flex items-center justify-center mb-8 shadow-inner">
               <ShieldAlert size={56} className="text-red-500" />
            </div>
            <h1 className="page-title">এই পেজে ঢোকার অনুমতি নেই</h1>
            <p className="text-sm font-bold opacity-60 max-w-sm mx-auto leading-relaxed uppercase">
               This sector is reserved for Super Administrators only. Please return to the main dashboard.
            </p>
         </div>
      );
   }

   return (
      <div className="space-y-8">
         <div className="flex flex-col md:flex-row items-center justify-between gap-8">
            <div>
               <h1 className="page-title">ব্যবহারকারী <span className="text-primary-dark">ব্যবস্থাপনা</span></h1>
               <p className="text-[11px] font-black opacity-70">কে অ্যাডমিন হতে পারবেন, ঠিক করুন</p>
            </div>
            <div className="flex items-center gap-4">
               <div className="relative w-full max-w-md">
                  <Search className="absolute left-4 top-1/2 -translate-y-1/2 opacity-60" size={18} />
                  <input 
                     type="text" 
                     placeholder="Search users..." 
                     value={search}
                     onChange={(e) => setSearch(e.target.value)}
                     aria-label="Search users"
                     className="w-full bg-white/60 border border-white/80 rounded-2xl py-4 pl-12 pr-6 text-xs font-black uppercase outline-none focus:border-primary transition-all sm:min-w-[300px]" 
                  />
               </div>
               <button type="button" aria-label="Refresh user list" onClick={fetchUsers} className="p-4 glass-panel hover:bg-white/60 transition-all">
                  <RefreshCw size={20} className={loading ? 'animate-spin' : ''} />
               </button>
            </div>
         </div>

         {error && (
            <div role="alert" className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-xs font-bold flex items-center justify-between gap-3">
               <span>{error}</span>
               <button type="button" onClick={fetchUsers} className="min-h-12 shrink-0 px-3 font-bold underline underline-offset-2">আবার চেষ্টা করুন</button>
            </div>
         )}

         {notice && (
            <div role="status" className="flex items-center gap-2 rounded-lg border border-secondary/60 bg-secondary/30 p-4 text-sm font-bold text-primary-dark">
               <CheckCircle size={18} aria-hidden /> {notice}
            </div>
         )}

         {resetLink && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="পাসওয়ার্ড রিসেট লিংক">
               <button type="button" aria-label="বন্ধ করুন" onClick={() => setResetLink(null)} className="absolute inset-0 h-full w-full cursor-default bg-black/40" />
               <div className="glass-card relative w-full max-w-lg space-y-4 p-6">
                  <div className="flex items-start justify-between gap-3">
                     <h2 className="flex items-center gap-2 text-lg font-extrabold">
                        <KeyRound size={20} className="text-primary-dark" aria-hidden /> রিসেট লিংক
                     </h2>
                     <button type="button" aria-label="বন্ধ করুন" onClick={() => setResetLink(null)}
                        className="flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-ink-200 bg-white hover:bg-ink-50">
                        <X size={18} aria-hidden />
                     </button>
                  </div>
                  <p className="text-sm font-bold">
                     {resetLink.email}-কে এই লিংকটি পাঠান।
                     {resetLink.expiresAt && <> মেয়াদ: {new Date(resetLink.expiresAt).toLocaleString('bn-BD')}।</>}
                  </p>
                  <p role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm font-bold text-amber-900">
                     লিংকটি শুধু একবারই দেখানো হচ্ছে — বন্ধ করলে আর দেখা যাবে না। এখনই কপি করুন।
                  </p>
                  <input readOnly value={resetLink.url} aria-label="রিসেট লিংক"
                     onFocus={(e) => e.target.select()} className="input-field text-sm" />
                  <button type="button" onClick={copyResetLink} className="btn-primary w-full">
                     {copied ? <Check size={18} aria-hidden /> : <Copy size={18} aria-hidden />}
                     {copied ? 'কপি হয়েছে' : 'লিংক কপি করুন'}
                  </button>
               </div>
            </div>
         )}

         <div className="grid grid-cols-1 gap-6">
            <AnimatePresence mode="popLayout">
               {loading ? (
                  Array(3).fill(0).map((_, i) => (
                     <div key={i} className="glass-card p-10 h-32 animate-pulse bg-white/20" />
                  ))
               ) : filteredUsers.length === 0 ? (
                  <div className="glass-card p-20 text-center opacity-70">
                     <Users size={48} className="mx-auto mb-4" />
                     <p className="text-xs font-black">কোনো ব্যবহারকারী পাওয়া যায়নি</p>
                  </div>
               ) : (
                  filteredUsers.map((u, idx) => (
                     <motion.div
                        key={u.id}
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: idx * 0.05 }}
                        className="glass-card p-6 flex flex-col gap-5 hover:bg-ink-50 transition-colors group"
                     >
                        <div className="flex items-center gap-5 flex-1">
                           <div className={`w-16 h-16 rounded-2xl flex items-center justify-center shadow-sm border border-ink-100 shrink-0 ${u.isApproved ? 'bg-secondary/30' : 'bg-accent/15'}`}>
                              {u.isApproved ? <ShieldCheck className="text-primary-dark" size={28} /> : <ShieldAlert className="text-accent-dark" size={28} />}
                           </div>
                           <div className="min-w-0">
                              <div className="flex items-center gap-3 mb-1">
                                 <h3 className="text-xl font-black truncate text-text-dark leading-none">{u.name}</h3>
                                 <span className={`px-2 py-0.5 rounded-lg text-[11px] font-black ${u.isApproved ? 'bg-secondary/30 text-primary-dark' : 'bg-accent/15 text-accent-dark'}`}>
                                    {u.isApproved ? 'অনুমোদিত' : 'অপেক্ষমাণ'}
                                 </span>
                                 {u.role && (
                                    <span className="rounded-lg bg-ink-100 px-2 py-0.5 text-[11px] font-black">{u.role}</span>
                                 )}
                                 {u.id === currentUser?.id && (
                                    <span className="rounded-lg bg-secondary/30 px-2 py-0.5 text-[11px] font-black text-primary-dark">আপনি</span>
                                 )}
                              </div>
                              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                                 <div className="flex items-center gap-1.5 text-text-dark opacity-75 text-[11px] font-black uppercase">
                                    <Mail size={12} /> {u.email}
                                 </div>
                                 <div className="flex items-center gap-1.5 text-text-dark opacity-75 text-[11px] font-black uppercase">
                                    <Clock size={12} /> Registered {new Date(u.createdAt).toLocaleDateString()}
                                 </div>
                              </div>
                           </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-3 w-full">
                           {!u.isApproved && (
                              <button
                                 onClick={() => handleSetApproved(u.id, true)}
                                 disabled={!!actionLoading}
                                 className="flex-1 md:flex-none px-6 py-4 rounded-2xl bg-primary text-white font-black uppercase text-[11px] hover:scale-105 transition-all shadow-lg  flex items-center justify-center gap-2"
                              >
                                 {actionLoading === `${u.id}:approve` ? <Loader2 size={16} className="animate-spin" /> : <><CheckCircle size={16} /> অনুমোদন দিন</>}
                              </button>
                           )}
                           {deleteConfirmId === u.id ? (
                              <>
                                 <span className="text-sm font-bold">মুছে ফেলবেন? ফেরত আনা যাবে না।</span>
                                 <button
                                    type="button"
                                    onClick={() => handleDelete(u.id)}
                                    disabled={!!actionLoading}
                                    className="min-h-12 rounded-2xl bg-red-600 px-4 text-xs font-black text-white disabled:opacity-50"
                                 >
                                    নিশ্চিত মুছুন
                                 </button>
                                 <button
                                    type="button"
                                    onClick={() => setDeleteConfirmId(null)}
                                    className="min-h-12 rounded-2xl border border-white/80 bg-white/70 px-4 text-xs font-bold"
                                 >
                                    বাতিল
                                 </button>
                              </>
                           ) : (
                              <button
                                 type="button"
                                 onClick={() => setDeleteConfirmId(u.id)}
                                 disabled={!!actionLoading}
                                 className="p-4 rounded-2xl bg-red-50 text-red-500 hover:bg-red-500 hover:text-white transition-all flex items-center justify-center gap-2 font-black uppercase text-[11px]"
                                 title="ব্যবহারকারী মুছুন"
                                 aria-label={`${u.name || u.email} ব্যবহারকারী মুছে ফেলুন`}
                              >
                                 {actionLoading === u.id ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={18} />}
                              </button>
                           )}
                        </div>

                        {u.id !== currentUser?.id && (
                           <div className="flex flex-wrap items-center gap-2 border-t border-ink-100 pt-4">
                              <label htmlFor={`role-${u.id}`} className="text-sm font-bold">ভূমিকা</label>
                              <select
                                 id={`role-${u.id}`}
                                 value={pendingRole[u.id] ?? u.role ?? 'ADMIN'}
                                 disabled={!!actionLoading}
                                 onChange={(e) => setPendingRole(prev => ({ ...prev, [u.id]: e.target.value }))}
                                 className="min-h-12 rounded-lg border border-ink-200 bg-white px-3 text-sm font-bold"
                              >
                                 {u.role && u.role !== 'ADMIN' && u.role !== 'SUPER_ADMIN' && (
                                    <option value={u.role}>{u.role}</option>
                                 )}
                                 <option value="ADMIN">ADMIN</option>
                                 <option value="SUPER_ADMIN">SUPER_ADMIN</option>
                              </select>
                              {(pendingRole[u.id] && pendingRole[u.id] !== u.role) && (
                                 confirmAction?.id === u.id && confirmAction.kind === 'role' ? (
                                    <>
                                       <span className="text-sm font-bold">ভূমিকা বদলালে তাঁর লগইন বাতিল হবে।</span>
                                       <button type="button" disabled={!!actionLoading} onClick={() => handleRoleChange(u)}
                                          className="btn-primary !min-h-11 px-4 text-sm">
                                          {actionLoading === `${u.id}:role` ? <Loader2 size={16} className="animate-spin" aria-hidden /> : null}
                                          নিশ্চিত বদলান
                                       </button>
                                       <button type="button" onClick={() => setConfirmAction(null)} className="btn-ghost !min-h-11 px-4 text-sm">বাতিল</button>
                                    </>
                                 ) : (
                                    <button type="button" disabled={!!actionLoading}
                                       onClick={() => setConfirmAction({ id: u.id, kind: 'role' })}
                                       className="btn-ghost !min-h-11 px-4 text-sm">
                                       ভূমিকা বদলান
                                    </button>
                                 )
                              )}

                              {u.isApproved && (
                                 confirmAction?.id === u.id && confirmAction.kind === 'unapprove' ? (
                                    <>
                                       <span className="text-sm font-bold">অনুমোদন বাতিল করলে লগইন বন্ধ হবে।</span>
                                       <button type="button" disabled={!!actionLoading} onClick={() => handleSetApproved(u.id, false)}
                                          className="min-h-11 rounded-lg bg-red-600 px-4 text-sm font-bold text-white disabled:opacity-50">
                                          নিশ্চিত বাতিল
                                       </button>
                                       <button type="button" onClick={() => setConfirmAction(null)} className="btn-ghost !min-h-11 px-4 text-sm">ফিরুন</button>
                                    </>
                                 ) : (
                                    <button type="button" disabled={!!actionLoading}
                                       onClick={() => setConfirmAction({ id: u.id, kind: 'unapprove' })}
                                       className="btn-ghost !min-h-11 px-4 text-sm">
                                       অনুমোদন বাতিল
                                    </button>
                                 )
                              )}

                              {confirmAction?.id === u.id && confirmAction.kind === 'revoke' ? (
                                 <>
                                    <span className="text-sm font-bold">সব ডিভাইস থেকে লগ আউট হবেন।</span>
                                    <button type="button" disabled={!!actionLoading} onClick={() => handleRevokeSessions(u)}
                                       className="min-h-11 rounded-lg bg-red-600 px-4 text-sm font-bold text-white disabled:opacity-50">
                                       {actionLoading === `${u.id}:revoke` ? <Loader2 size={16} className="animate-spin" aria-hidden /> : null}
                                       নিশ্চিত বাতিল
                                    </button>
                                    <button type="button" onClick={() => setConfirmAction(null)} className="btn-ghost !min-h-11 px-4 text-sm">ফিরুন</button>
                                 </>
                              ) : (
                                 <button type="button" disabled={!!actionLoading}
                                    onClick={() => setConfirmAction({ id: u.id, kind: 'revoke' })}
                                    className="btn-ghost !min-h-11 px-4 text-sm">
                                    <ShieldOff size={16} aria-hidden /> সব সেশন বাতিল
                                 </button>
                              )}

                              <button type="button" disabled={!!actionLoading} onClick={() => handleResetLink(u)}
                                 className="btn-ghost !min-h-11 px-4 text-sm">
                                 {actionLoading === `${u.id}:reset`
                                    ? <Loader2 size={16} className="animate-spin" aria-hidden />
                                    : <KeyRound size={16} aria-hidden />}
                                 রিসেট লিংক
                              </button>
                           </div>
                        )}
                     </motion.div>
                  ))
               )}
            </AnimatePresence>
         </div>
      </div>
   );
}
