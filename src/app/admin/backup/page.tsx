'use client';

import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Database,
  HardDrive,
  ShieldAlert,
  Clock,
  Download,
  RotateCcw,
  Trash2,
  RefreshCw,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  FolderSync,
  Layers,
  FileArchive,
  Info,
} from 'lucide-react';
import { apiClient } from '@/lib/apiClient';

interface BackupItem {
  filename: string;
  sizeMb: string;
  sizeBytes: number;
  createdAt: string;
  type: 'pg_dump' | 'snapshot';
}

interface BackupStats {
  count: number;
  latest: BackupItem | null;
  files: BackupItem[];
}

export default function AdminBackupPage() {
  const [stats, setStats] = useState<BackupStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Restore Modal State
  const [restoreTarget, setRestoreTarget] = useState<string | null>(null);
  const [restoreConfirmText, setRestoreConfirmText] = useState('');
  const [restoreError, setRestoreError] = useState('');
  const [cleanupConfirm, setCleanupConfirm] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);

  const fetchStats = async () => {
    setLoading(true);
    try {
      const res = await apiClient.get('/v1/admin/backup/stats');
      setStats(res.data);
    } catch (err) {
      const e = err as Error;
      console.error('Failed to load backup stats:', e);
      setStatusMessage({
        type: 'error',
        text: e.message || 'ব্যর্থ হয়েছে: ব্যাকআপ স্ট্যাটাস লোড করা যায়নি',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStats();
  }, []);

  const handleCreateBackup = async () => {
    setActionLoading('backup');
    setStatusMessage(null);
    try {
      const res = await apiClient.post('/v1/admin/backup/run');
      setStatusMessage({
        type: 'success',
        text: `✅ নতুন ব্যাকআপ সফলভাবে তৈরি হয়েছে: ${res.data.latest?.filename || ''}`,
      });
      await fetchStats();
    } catch (err) {
      const e = err as Error;
      console.error('Backup trigger failed:', e);
      setStatusMessage({
        type: 'error',
        text: `❌ ব্যাকআপ তৈরি ব্যর্থ: ${e.message}`,
      });
    } finally {
      setActionLoading(null);
    }
  };

  const handleRunCleanup = async () => {
    setCleanupConfirm(false);

    setActionLoading('cleanup');
    setStatusMessage(null);
    try {
      const res = await apiClient.post('/v1/admin/backup/cleanup');
      setStatusMessage({
        type: 'success',
        text: `🧹 ফাইল ক্লিনআপ সফল: ${res.data.totalDeletedFiles}টি ফাইল মুছে ফেলা হয়েছে।`,
      });
      await fetchStats();
    } catch (err) {
      const e = err as Error;
      console.error('Cleanup trigger failed:', e);
      setStatusMessage({
        type: 'error',
        text: `❌ ফাইল ক্লিনআপ ব্যর্থ: ${e.message}`,
      });
    } finally {
      setActionLoading(null);
    }
  };

  const handleDownload = async (filename: string) => {
    try {
      const res = await apiClient.get(`/v1/admin/backup/download/${encodeURIComponent(filename)}`, {
        responseType: 'blob',
      });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', filename);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      const e = err as Error;
      setStatusMessage({ type: 'error', text: `ডাউনলোড ব্যর্থ: ${e.message}` });
    }
  };

  const handleDelete = async (filename: string) => {
    setDeleteConfirm(null);

    try {
      await apiClient.delete(`/v1/admin/backup/${encodeURIComponent(filename)}`);
      setStatusMessage({
        type: 'success',
        text: `🗑️ ব্যাকআপ ${filename} সফলভাবে মুছে ফেলা হয়েছে`,
      });
      await fetchStats();
    } catch (err) {
      const e = err as Error;
      setStatusMessage({
        type: 'error',
        text: `❌ ফাইল মুছা যায়নি: ${e.message}`,
      });
    }
  };

  const handleExecuteRestore = async () => {
    if (!restoreTarget) return;
    if (restoreConfirmText !== 'RESTORE') {
      setRestoreError('নিশ্চিত করার জন্য ইনপুট বক্সে "RESTORE" লিখুন');
      return;
    }
    setRestoreError('');

    setActionLoading(`restore-${restoreTarget}`);
    setStatusMessage(null);
    try {
      await apiClient.post('/v1/admin/backup/restore', {
        filename: restoreTarget,
      });
      setStatusMessage({
        type: 'success',
        text: `🎉 ডাটাবেজ সফলভাবে রিস্টোর করা হয়েছে: ${restoreTarget}`,
      });
      setRestoreTarget(null);
      setRestoreConfirmText('');
      await fetchStats();
    } catch (err) {
      const e = err as Error;
      console.error('Restore failed:', e);
      setStatusMessage({
        type: 'error',
        text: `❌ ডাটাবেজ রিস্টোর ব্যর্থ: ${e.message}`,
      });
    } finally {
      setActionLoading(null);
    }
  };

  return (
    <div className="space-y-8 max-w-6xl pb-12">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-4xl font-black uppercase tracking-tighter">
            ব্যাকআপ ও <span className="text-primary-dark">পুনরুদ্ধার</span>
          </h1>
          <p className="text-[11px] font-black uppercase tracking-[0.35em] opacity-70">
            Automated Nightly Backups, Cross-Layer Retention & Disaster Recovery
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={fetchStats}
            disabled={loading}
            className="p-3.5 glass-panel hover:bg-white/40 transition-all rounded-2xl flex items-center gap-2 text-xs font-black uppercase"
          >
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
            <span className="hidden sm:inline">হালনাগাদ করুন</span>
          </button>
        </div>
      </div>

      {/* Alert Notifications */}
      <AnimatePresence>
        {statusMessage && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className={`p-4 rounded-2xl border flex items-center justify-between gap-3 text-xs font-bold ${
              statusMessage.type === 'success'
                ? 'bg-secondary/30 border-primary/30 text-primary-dark'
                : 'bg-red-500/10 border-red-500/30 text-red-800'
            }`}
          >
            <div className="flex items-center gap-3">
              {statusMessage.type === 'success' ? (
                <CheckCircle2 size={18} className="text-primary-dark shrink-0" />
              ) : (
                <AlertTriangle size={18} className="text-red-600 shrink-0" />
              )}
              <span>{statusMessage.text}</span>
            </div>
            <button
              onClick={() => setStatusMessage(null)}
              className="opacity-75 hover:opacity-100 text-xs uppercase"
            >
              ✕
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        <motion.div
          whileHover={{ y: -3 }}
          className="glass-card p-6 rounded-3xl border border-white/60 bg-white/40 backdrop-blur-xl relative overflow-hidden"
        >
          <div className="flex items-center justify-between mb-4">
            <span className="text-[11px] font-black uppercase opacity-75">
              Total Snapshots
            </span>
            <div className="w-10 h-10 rounded-2xl bg-primary/10 flex items-center justify-center text-primary-dark">
              <Database size={20} />
            </div>
          </div>
          <div className="text-3xl font-black tracking-tight mb-1">
            {loading ? '...' : stats?.count ?? 0}
          </div>
          <div className="text-[11px] font-bold text-ink-500">
            সর্বোচ্চ ৩০টি ব্যাকআপ সংরক্ষিত
          </div>
        </motion.div>

        <motion.div
          whileHover={{ y: -3 }}
          className="glass-card p-6 rounded-3xl border border-white/60 bg-white/40 backdrop-blur-xl relative overflow-hidden"
        >
          <div className="flex items-center justify-between mb-4">
            <span className="text-[11px] font-black uppercase opacity-75">
              Latest Backup
            </span>
            <div className="w-10 h-10 rounded-2xl bg-accent/10 flex items-center justify-center text-accent-dark">
              <Clock size={20} />
            </div>
          </div>
          <div className="text-sm font-black tracking-tight mb-1 truncate">
            {loading
              ? '...'
              : stats?.latest
              ? new Date(stats.latest.createdAt).toLocaleString('bn-BD', {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                })
              : 'কোনো ব্যাকআপ নেই'}
          </div>
          <div className="text-[11px] font-bold text-accent-dark">
            {stats?.latest?.filename || 'Pending first run'}
          </div>
        </motion.div>

        <motion.div
          whileHover={{ y: -3 }}
          className="glass-card p-6 rounded-3xl border border-white/60 bg-white/40 backdrop-blur-xl relative overflow-hidden"
        >
          <div className="flex items-center justify-between mb-4">
            <span className="text-[11px] font-black uppercase opacity-75">
              Archive Size
            </span>
            <div className="w-10 h-10 rounded-2xl bg-amber-500/10 flex items-center justify-center text-amber-600">
              <HardDrive size={20} />
            </div>
          </div>
          <div className="text-3xl font-black tracking-tight mb-1">
            {loading ? '...' : stats?.latest ? `${stats.latest.sizeMb} MB` : '0 MB'}
          </div>
          <div className="text-[11px] font-bold text-amber-600">
            Gzip Level 9 Compressed
          </div>
        </motion.div>

        <motion.div
          whileHover={{ y: -3 }}
          className="glass-card p-6 rounded-3xl border border-white/60 bg-white/40 backdrop-blur-xl relative overflow-hidden"
        >
          <div className="flex items-center justify-between mb-4">
            <span className="text-[11px] font-black uppercase opacity-75">
              Cron Health
            </span>
            <div className="w-10 h-10 rounded-2xl bg-secondary/30 flex items-center justify-center text-primary-dark">
              <FolderSync size={20} />
            </div>
          </div>
          <div className="text-xl font-black tracking-tight text-primary-dark mb-1">
            Active 02:00 & 03:00
          </div>
          <div className="text-[11px] font-bold text-primary-dark">
            Nightly Cron Job সচল আছে
          </div>
        </motion.div>
      </div>

      {/* Manual Actions Panel */}
      <div className="glass-card p-8 rounded-3xl border border-white/60 bg-white/40 backdrop-blur-xl flex flex-col md:flex-row items-center justify-between gap-6">
        <div>
          <h2 className="text-xl font-black uppercase tracking-tight flex items-center gap-2">
            <Layers className="text-primary-dark" size={20} />
            ম্যানুয়াল ব্যাকআপ ও রিটেনশন অ্যাকশন
          </h2>
          <p className="text-xs text-ink-600 mt-1">
            জরুরি প্রয়োজনে বা যেকোনো সিস্টেম আপডেটের পূর্বে এখনই ব্যাকআপ নিন অথবা মেয়াদোত্তীর্ণ ফাইল মুছুন।
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
          <button
            onClick={handleCreateBackup}
            disabled={actionLoading !== null}
            className="flex-1 md:flex-initial px-6 py-3.5 bg-primary hover:opacity-90 text-white rounded-2xl font-black text-xs uppercase shadow-lg shadow-primary/10 flex items-center justify-center gap-2 transition-all disabled:opacity-50"
          >
            {actionLoading === 'backup' ? (
              <Loader2 className="animate-spin" size={16} />
            ) : (
              <Database size={16} />
            )}
            এখনই ব্যাকআপ নিন
          </button>

          {cleanupConfirm ? (
            <span className="flex flex-1 flex-wrap items-center gap-2 md:flex-initial">
              <span className="text-sm font-bold">
                মেয়াদোত্তীর্ণ ফাইল মুছবেন? (মূল ছবি ৭ দিন, তৈরি ছবি ৩০ দিন, ডিজাইন/ডকুমেন্ট ৯০ দিনের পুরনো)
              </span>
              <button
                type="button"
                onClick={handleRunCleanup}
                disabled={actionLoading !== null}
                className="btn-accent min-h-12 disabled:opacity-50"
              >
                {actionLoading === 'cleanup' ? <Loader2 className="animate-spin" size={16} /> : <Trash2 size={16} />}
                হ্যাঁ, মুছুন
              </button>
              <button
                type="button"
                onClick={() => setCleanupConfirm(false)}
                className="min-h-12 rounded-2xl border border-white/80 bg-white/70 px-4 font-bold"
              >
                বাতিল
              </button>
            </span>
          ) : (
            <button
              type="button"
              onClick={() => setCleanupConfirm(true)}
              disabled={actionLoading !== null}
              className="btn-accent flex-1 md:flex-initial"
            >
              <Trash2 size={16} />
              ফাইল ক্লিনআপ চালান
            </button>
          )}
        </div>
      </div>

      {/* Retention Policy Matrix */}
      <div className="glass-card p-6 rounded-3xl border border-white/60 bg-white/30 backdrop-blur-md">
        <h3 className="text-xs font-black uppercase mb-4 flex items-center gap-2 text-ink-700">
          <Info size={16} className="text-primary-dark" />
          সিস্টেম রিটেনশন পলিসি বিবরণ (Retention Rules)
        </h3>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-xs">
          <div className="p-4 rounded-2xl bg-white/50 border border-white/60">
            <span className="text-[11px] font-black uppercase text-red-600">Privacy (৭ দিন)</span>
            <p className="font-bold text-ink-900 mt-1">আসল ছবি</p>
            <p className="text-[11px] text-ink-500 mt-0.5">গ্রাহকের নিরাপত্তা নিশ্চিত করতে ৭ দিনে ডিলিট হয়।</p>
          </div>
          <div className="p-4 rounded-2xl bg-white/50 border border-white/60">
            <span className="text-[11px] font-black uppercase text-amber-600">Reprint (৩০ দিন)</span>
            <p className="font-bold text-ink-900 mt-1">Processed Photos & 4R</p>
            <p className="text-[11px] text-ink-500 mt-0.5">পুনরায় প্রিন্ট নেওয়ার জন্য ৩০ দিন পর্যন্ত রেডি থাকে।</p>
          </div>
          <div className="p-4 rounded-2xl bg-white/50 border border-white/60">
            <span className="text-[11px] font-black uppercase text-primary-dark">Design/Doc (৯০ দিন)</span>
            <p className="font-bold text-ink-900 mt-1">PDF & High-Res Prints</p>
            <p className="text-[11px] text-ink-500 mt-0.5">ডিজাইন ও ডকুমেন্ট প্রিন্ট ফাইল ৯০ দিন সংরক্ষিত থাকে।</p>
          </div>
          <div className="p-4 rounded-2xl bg-white/50 border border-white/60">
            <span className="text-[11px] font-black uppercase text-primary-dark">Permanent (আজীবন)</span>
            <p className="font-bold text-ink-900 mt-1">ডাটাবেসের রেকর্ড</p>
            <p className="text-[11px] text-ink-500 mt-0.5">সব অডিট লগ, আয় ও অর্ডার হিস্ট্রি স্থায়ীভাবে সুরক্ষিত।</p>
          </div>
        </div>
      </div>

      {/* Backup Archive List */}
      <div className="glass-card rounded-3xl border border-white/60 bg-white/40 backdrop-blur-xl overflow-hidden">
        <div className="p-6 border-b border-white/60 flex items-center justify-between">
          <div>
            <h3 className="text-lg font-black uppercase tracking-tight">সংরক্ষিত ব্যাকআপ তালিকা</h3>
            <p className="text-[11px] font-black uppercase opacity-70">
              সর্বশেষ ব্যাকআপ ফাইলসমূহ ও রিস্টোর পয়েন্ট
            </p>
          </div>
          <span className="px-3 py-1 bg-white/80 rounded-xl text-xs font-bold border border-white/60">
            মোট: {stats?.files?.length || 0}
          </span>
        </div>

        {loading ? (
          <div className="p-12 text-center flex flex-col items-center justify-center">
            <Loader2 className="animate-spin text-primary-dark mb-3" size={32} />
            <span className="text-xs font-black uppercase opacity-70">
              লোড হচ্ছে...
            </span>
          </div>
        ) : !stats?.files?.length ? (
          <div className="p-12 text-center text-ink-500 text-xs font-bold">
            এখনও কোনো ব্যাকআপ তৈরি করা হয়নি। উপরের বোতাম চেপে প্রথম ব্যাকআপ তৈরি করুন।
          </div>
        ) : (
          <div className="divide-y divide-white/60">
            {stats.files.map((file) => (
              <div
                key={file.filename}
                className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-white/30 transition-all"
              >
                <div className="flex items-center gap-4 min-w-0">
                  <div className="w-12 h-12 rounded-2xl bg-white/80 flex items-center justify-center border border-white/60 shrink-0">
                    <FileArchive size={22} className="text-primary-dark" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-mono text-xs font-bold text-ink-900 truncate">
                      {file.filename}
                    </div>
                    <div className="flex items-center gap-3 mt-1 text-[11px] text-ink-500 font-medium">
                      <span>📦 {file.sizeMb} MB</span>
                      <span>•</span>
                      <span>
                        📅 {new Date(file.createdAt).toLocaleString('bn-BD', {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        })}
                      </span>
                      <span>•</span>
                      <span className="uppercase px-2 py-0.5 rounded bg-ink-200/80 text-[11px] font-black">
                        {file.type}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => handleDownload(file.filename)}
                    className="p-2.5 glass-panel hover:bg-white/80 text-ink-700 rounded-xl transition-all"
                    title="ডাউনলোড করুন"
                  >
                    <Download size={16} />
                  </button>

                  <button
                    onClick={() => {
                      setRestoreTarget(file.filename);
                      setRestoreConfirmText('');
                      setRestoreError('');
                    }}
                    className="px-4 py-2 bg-amber-500/20 hover:bg-amber-500/30 text-amber-900 border border-amber-500/30 rounded-xl text-xs font-black uppercase flex items-center gap-1.5 transition-all"
                    title="রিস্টোর করুন"
                  >
                    <RotateCcw size={14} />
                    রিস্টোর
                  </button>

                  {deleteConfirm === file.filename ? (
                    <span className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleDelete(file.filename)}
                        className="min-h-12 rounded-xl bg-red-600 px-3 text-xs font-black text-white"
                      >
                        নিশ্চিত মুছুন
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteConfirm(null)}
                        className="min-h-12 rounded-xl border border-white/80 bg-white/70 px-3 text-xs font-bold"
                      >
                        বাতিল
                      </button>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setDeleteConfirm(file.filename)}
                      className="p-2.5 hover:bg-red-500/20 text-red-600 rounded-xl transition-all"
                      title="মুছে ফেলুন"
                      aria-label={`ব্যাকআপ ${file.filename} মুছে ফেলুন`}
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Restore Confirmation Modal */}
      <AnimatePresence>
        {restoreTarget && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              role="dialog"
              aria-modal="true"
              aria-labelledby="modal-restore-title"
              className="bg-white rounded-3xl p-8 max-w-md w-full shadow-2xl border border-red-200"
            >
              <div className="w-14 h-14 rounded-2xl bg-red-100 text-red-600 flex items-center justify-center mb-5">
                <ShieldAlert size={32} />
              </div>

              <h3 id="modal-restore-title" className="text-xl font-black text-ink-900 uppercase tracking-tight mb-2">
                ডাটাবেজ রিস্টোর নিশ্চিতকরণ
              </h3>

              <p className="text-xs text-ink-600 leading-relaxed mb-4">
                আপনি <strong>&quot;{restoreTarget}&quot;</strong> ব্যাকআপ ফাইল থেকে ডাটাবেজ পুনরুদ্ধার করতে যাচ্ছেন। এর ফলে বর্তমান ডাটার উপর ব্যাকআপের ডাটা ওভাররাইট হতে পারে।
              </p>

              <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 mb-5 text-[11px] text-amber-900 font-medium">
                <label htmlFor="restore-confirm-text">
                  নিশ্চিত করতে নিচে <strong>RESTORE</strong> শব্দটি লিখুন:
                </label>
              </div>

              <input
                id="restore-confirm-text"
                type="text"
                value={restoreConfirmText}
                onChange={(e) => { setRestoreConfirmText(e.target.value); setRestoreError(''); }}
                placeholder="RESTORE লিখুন"
                className="w-full px-4 py-3 border border-ink-300 rounded-xl text-sm font-mono uppercase mb-5 focus:outline-none focus:ring-2 focus:ring-red-500"
              />

              {restoreError && (
                <p role="alert" className="mb-4 rounded-xl bg-red-50 p-3 text-sm font-bold text-red-700">
                  {restoreError}
                </p>
              )}

              <div className="flex items-center gap-3">
                <button
                  onClick={() => {
                    setRestoreTarget(null);
                    setRestoreConfirmText('');
                    setRestoreError('');
                  }}
                  className="flex-1 py-3 text-xs font-black uppercase text-ink-600 hover:bg-ink-100 rounded-xl transition-all"
                >
                  বাতিল
                </button>

                <button
                  onClick={handleExecuteRestore}
                  disabled={
                    restoreConfirmText !== 'RESTORE' ||
                    actionLoading === `restore-${restoreTarget}`
                  }
                  className="flex-1 py-3 bg-red-600 hover:bg-red-700 disabled:opacity-40 text-white text-xs font-black uppercase rounded-xl transition-all flex items-center justify-center gap-2 shadow-lg shadow-red-900/20"
                >
                  {actionLoading === `restore-${restoreTarget}` ? (
                    <Loader2 className="animate-spin" size={16} />
                  ) : (
                    <RotateCcw size={16} />
                  )}
                  রিস্টোর নিশ্চিত
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
