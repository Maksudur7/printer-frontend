'use client';

import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
   Users, CheckCircle, ShieldAlert,
   Search, Loader2, Mail,
   Clock, Trash2, ShieldCheck, RefreshCw
} from 'lucide-react';
import { apiClient } from '@/lib/apiClient';
import { useAuthStore } from '@/store/useAuthStore';

interface AdminUser {
   id: string;
   name: string;
   email: string;
   isApproved: boolean;
   createdAt: string;
}

export default function AdminUsersPage() {
   const { user: currentUser } = useAuthStore();
   const [users, setUsers] = useState<AdminUser[]>([]);
   const [loading, setLoading] = useState(true);
   const [actionLoading, setActionLoading] = useState<string | null>(null);
   const [search, setSearch] = useState('');
   const [error, setError] = useState('');
   const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

   const fetchUsers = async () => {
      setLoading(true);
      setError('');
      try {
         const res = await apiClient.get('/v1/auth/all-users');
         setUsers(Array.isArray(res.data) ? res.data : []);
      } catch (err) {
         setError((err instanceof Error ? err.message : '') || 'Failed to load users.');
      } finally {
         setLoading(false);
      }
   };

   useEffect(() => {
      fetchUsers();
   }, []);

   const handleApprove = async (id: string) => {
      setActionLoading(id);
      try {
         await apiClient.patch(`/v1/auth/user/${id}`, { isApproved: true });
         setUsers(prev => prev.map(u => u.id === id ? { ...u, isApproved: true } : u));
      } catch (err) {
         setError((err instanceof Error ? err.message : '') || 'Approval failed. Please retry.');
      } finally {
         setActionLoading(null);
      }
   };

   const handleDelete = async (id: string) => {
      setDeleteConfirmId(null);
      setActionLoading(id);
      try {
         await apiClient.post(`/v1/auth/delete-user/${id}`);
         setUsers(prev => prev.filter(u => u.id !== id));
      } catch (err) {
         setError((err instanceof Error ? err.message : '') || 'Delete failed. Please retry.');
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
            <div className="w-24 h-24 bg-red-100 rounded-[2.5rem] flex items-center justify-center mb-8 shadow-inner">
               <ShieldAlert size={56} className="text-red-500" />
            </div>
            <h1 className="text-4xl font-black uppercase tracking-tighter mb-4 text-red-700">এই পেজে ঢোকার অনুমতি নেই</h1>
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
               <h1 className="text-4xl font-black uppercase tracking-tighter mb-2">ব্যবহারকারী <span className="text-primary-dark">ব্যবস্থাপনা</span></h1>
               <p className="text-[11px] font-black uppercase opacity-70">কে অ্যাডমিন হতে পারবেন, ঠিক করুন</p>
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

         <div className="grid grid-cols-1 gap-6">
            <AnimatePresence mode="popLayout">
               {loading ? (
                  Array(3).fill(0).map((_, i) => (
                     <div key={i} className="glass-card p-10 h-32 animate-pulse bg-white/20" />
                  ))
               ) : filteredUsers.length === 0 ? (
                  <div className="glass-card p-20 text-center opacity-70">
                     <Users size={48} className="mx-auto mb-4" />
                     <p className="text-xs font-black uppercase">কোনো ব্যবহারকারী পাওয়া যায়নি</p>
                  </div>
               ) : (
                  filteredUsers.map((u, idx) => (
                     <motion.div
                        key={u.id}
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: idx * 0.05 }}
                        className="glass-card p-6 flex flex-col md:flex-row items-center justify-between gap-6 hover:bg-white/40 transition-colors group"
                     >
                        <div className="flex items-center gap-5 flex-1">
                           <div className={`w-16 h-16 rounded-2xl flex items-center justify-center shadow-sm border border-white/60 shrink-0 ${u.isApproved ? 'bg-secondary/30' : 'bg-accent/15'}`}>
                              {u.isApproved ? <ShieldCheck className="text-primary-dark" size={28} /> : <ShieldAlert className="text-accent-dark" size={28} />}
                           </div>
                           <div className="min-w-0">
                              <div className="flex items-center gap-3 mb-1">
                                 <h3 className="text-xl font-black truncate text-text-dark leading-none">{u.name}</h3>
                                 <span className={`px-2 py-0.5 rounded-lg text-[11px] font-black uppercase ${u.isApproved ? 'bg-secondary/30 text-primary-dark' : 'bg-accent/15 text-accent-dark'}`}>
                                    {u.isApproved ? 'Approved' : 'Pending'}
                                 </span>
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

                        <div className="flex items-center gap-3 w-full md:w-auto">
                           {!u.isApproved && (
                              <button
                                 onClick={() => handleApprove(u.id)}
                                 disabled={!!actionLoading}
                                 className="flex-1 md:flex-none px-6 py-4 rounded-2xl bg-primary text-white font-black uppercase text-[11px] hover:scale-105 transition-all shadow-lg shadow-primary/10 flex items-center justify-center gap-2"
                              >
                                 {actionLoading === u.id ? <Loader2 size={16} className="animate-spin" /> : <><CheckCircle size={16} /> অনুমোদন দিন</>}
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
                     </motion.div>
                  ))
               )}
            </AnimatePresence>
         </div>
      </div>
   );
}
