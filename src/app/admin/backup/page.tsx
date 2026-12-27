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
import { useAuthStore } from '@/store/useAuthStore';

interface BackupItem {
  filename: string;
  sizeMb: string;
  sizeBytes: number;
  createdAt: string;
  type: 'pg_dump' | 'snapshot';
  /** false = empty or cut short (absent on an older backend). */
  usable?: boolean;
}

interface BackupStats {
  count: number;
  latest: BackupItem | null;
  files: BackupItem[];
  lastFailure?: { at: string; message: string } | null;
}

export default function AdminBackupPage() {
  const isSuper = useAuthStore((s) => s.user?.role === 'SUPER_ADMIN');
  if (!isSuper) {
    return (
      <p role="alert" className="max-w-xl rounded-2xl border border-ink-200 bg-white p-6 font-bold">
        ব্যাকআপ শুধু সুপার অ্যাডমিন দেখতে পারেন।
      </p>
    );
  }
  return <BackupManager />;
}

function BackupManager() {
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
      const { data } = await apiClient.post<{
        restored?: Record<string, number>;
        safetyBackup?: string | null;
      }>('/v1/admin/backup/restore', { filename: restoreTarget });
      const total = Object.values(data.restored ?? {}).reduce((sum, n) => sum + n, 0);
      setStatusMessage({
        type: 'success',
        text: `🎉 রিস্টোর হয়েছে: ${restoreTarget}${total ? ` (${total}টি রেকর্ড)` : ''}${
          data.safetyBackup ? ` · আগের অবস্থার কপি: ${data.safetyBackup}` : ''
        }`,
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
          <h1 className="page-title">
            ব্যাকআপ ও <span className="text-primary-dark">পুনরুদ্ধার</span>
          </h1>
          <p className="text-xs font-semibold text-ink-500">
            রাতের স্বয়ংক্রিয় ব্যাকআপ, পুরনো ফাইল মোছা আর ডেটা ফেরত আনা
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={fetchStats}
            disabled={loading}
            className="p-3.5 glass-panel hover:bg-ink-50 transition-all rounded-2xl flex items-center gap-2 text-xs font-semibold"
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
              className="opacity-75 hover:opacity-100 text-xs"
            >
              ✕
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {stats?.lastFailure && (
        <p role="alert" className="rounded-2xl border border-red-300 bg-red-50 p-4 text-sm font-bold text-red-800">
          সর্বশেষ ব্যাকআপ ব্যর্থ হয়েছে ({new Date(stats.lastFailure.at).toLocaleString('bn-BD')}): {stats.lastFailure.message}
        </p>
      )}

      {/* Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        <motion.div
          whileHover={{ y: -3 }}
          className="glass-card p-6 rounded-2xl border border-ink-100 bg-white relative overflow-hidden"
        >
          <div className="flex items-center justify-between mb-4">
            <span className="text-xs font-semibold opacity-75">
              মোট ব্যাকআপ
            </span>
            <div className="w-10 h-10 rounded-2xl bg-primary/10 flex items-center justify-center text-primary-dark">
              <Database size={20} />
            </div>
          </div>
          <div className="page-title">
            {loading ? '...' : stats?.count ?? 0}
          </div>
          <div className="text-xs font-bold text-ink-500">
            সর্বোচ্চ ৩০টি ব্যাকআপ সংরক্ষিত
          </div>
        </motion.div>

        <motion.div
          whileHover={{ y: -3 }}
          className="glass-card p-6 rounded-2xl border border-ink-100 bg-white relative overflow-hidden"
        >
          <div className="flex items-center justify-between mb-4">
            <span className="text-xs font-semibold opacity-75">
              সর্বশেষ ব্যাকআপ
            </span>
            <div className="w-10 h-10 rounded-2xl bg-accent/10 flex items-center justify-center text-accent-dark">
              <Clock size={20} />
            </div>
          </div>
          <div className="text-sm font-semibold tracking-tight mb-1 truncate">
            {loading
              ? '...'
              : stats?.latest
              ? new Date(stats.latest.createdAt).toLocaleString('bn-BD', {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                })
              : 'কোনো ব্যাকআপ নেই'}
          </div>
          <div className="text-xs font-bold text-accent-dark">
            {stats?.latest?.filename || 'প্রথম ব্যাকআপ এখনো হয়নি'}
          </div>
        </motion.div>

        <motion.div
          whileHover={{ y: -3 }}
          className="glass-card p-6 rounded-2xl border border-ink-100 bg-white relative overflow-hidden"
        >
          <div className="flex items-center justify-between mb-4">
            <span className="text-xs font-semibold opacity-75">
              ফাইলের আকার
            </span>
            <div className="w-10 h-10 rounded-2xl bg-amber-500/10 flex items-center justify-center text-amber-600">
              <HardDrive size={20} />
            </div>
          </div>
          <div className="page-title">
            {loading ? '...' : stats?.latest ? `${stats.latest.sizeMb} MB` : '0 MB'}
          </div>
          <div className="text-xs font-bold text-amber-600">
            সংকুচিত করে রাখা
          </div>
        </motion.div>

        <motion.div
          whileHover={{ y: -3 }}
          className="glass-card p-6 rounded-2xl border border-ink-100 bg-white relative overflow-hidden"
        >
          <div className="flex items-center justify-between mb-4">
            <span className="text-xs font-semibold opacity-75">
              রাতের কাজ
            </span>
            <div className="w-10 h-10 rounded-2xl bg-secondary/30 flex items-center justify-center text-primary-dark">
              <FolderSync size={20} />
            </div>
          </div>
          <div className="text-xl font-semibold tracking-tight text-primary-dark mb-1">
            রাত ২টা ও ৩টায়
          </div>
          <div className="text-xs font-bold text-primary-dark">
            নিজে থেকে চালু হয়
          </div>
        </motion.div>
      </div>

      {/* Manual Actions Panel */}
      <div className="glass-card p-8 rounded-2xl border border-ink-100 bg-white flex flex-col md:flex-row items-center justify-between gap-6">
        <div>
          <h2 className="text-xl font-semibold tracking-tight flex items-center gap-2">
            <Layers className="text-primary-dark" size={20} />
            ম্যানুয়াল ব্যাকআপ ও রিটেনশন অ্যাকশন
          </h2>
          <p className="text-xs text-ink-600 mt-1">
            জরুরি প্রয়োজনে বা যেকোনো সিস্টেম আপডেটের পূর্বে এখনই ব্যাকআপ নিন অথবা মেয়াদোত্তীর্ণ ফাইল মুছুন।
          </p>
          <p className="mt-2 text-xs font-bold text-amber-800">
            ব্যাকআপে শুধু ডাটাবেস থাকে — আপলোড করা ছবি, টেমপ্লেট ফাইল ও স্যুট থাকে না। uploads ফোল্ডার আলাদা করে কপি রাখুন।
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
          <button
            onClick={handleCreateBackup}
            disabled={actionLoading !== null}
            className="flex-1 md:flex-initial px-6 py-3.5 bg-primary hover:opacity-90 text-white rounded-2xl font-semibold text-xs shadow-lg flex items-center justify-center gap-2 transition-all disabled:opacity-50"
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
                className="min-h-12 rounded-2xl border border-ink-200 bg-white px-4 font-bold"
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
      <div className="glass-card p-6 rounded-2xl border border-ink-100 bg-white">
        <h3 className="text-xs font-semibold mb-4 flex items-center gap-2 text-ink-700">
          <Info size={16} className="text-primary-dark" />
          সিস্টেম রিটেনশন পলিসি বিবরণ (Retention Rules)
        </h3>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-xs">
          <div className="p-4 rounded-2xl bg-white border border-ink-100">
            <span className="text-xs font-semibold text-red-600">৭ দিন</span>
            <p className="font-bold text-ink-900 mt-1">আসল ছবি</p>
            <p className="text-xs text-ink-500 mt-0.5">গ্রাহকের নিরাপত্তা নিশ্চিত করতে ৭ দিনে ডিলিট হয়।</p>
          </div>
          <div className="p-4 rounded-2xl bg-white border border-ink-100">
            <span className="text-xs font-semibold text-amber-600">৩০ দিন</span>
            <p className="font-bold text-ink-900 mt-1">তৈরি ছবি ও 4R শিট</p>
            <p className="text-xs text-ink-500 mt-0.5">পুনরায় প্রিন্ট নেওয়ার জন্য ৩০ দিন পর্যন্ত রেডি থাকে।</p>
          </div>
          <div className="p-4 rounded-2xl bg-white border border-ink-100">
            <span className="text-xs font-semibold text-primary-dark">৯০ দিন</span>
            <p className="font-bold text-ink-900 mt-1">ডিজাইন ও ডকুমেন্ট ফাইল</p>
            <p className="text-xs text-ink-500 mt-0.5">ডিজাইন ও ডকুমেন্ট প্রিন্ট ফাইল ৯০ দিন সংরক্ষিত থাকে।</p>
          </div>
          <div className="p-4 rounded-2xl bg-white border border-ink-100">
            <span className="text-xs font-semibold text-primary-dark">আজীবন</span>
            <p className="font-bold text-ink-900 mt-1">ডাটাবেসের রেকর্ড</p>
            <p className="text-xs text-ink-500 mt-0.5">সব অডিট লগ, আয় ও অর্ডার হিস্ট্রি স্থায়ীভাবে সুরক্ষিত।</p>
          </div>
        </div>
      </div>

      {/* Backup Archive List */}
      <div className="glass-card rounded-2xl border border-ink-100 bg-white overflow-hidden">
        <div className="p-6 border-b border-ink-100 flex items-center justify-between">
          <div>
            <h3 className="text-lg font-semibold tracking-tight">সংরক্ষিত ব্যাকআপ তালিকা</h3>
            <p className="text-xs font-semibold text-ink-500">
              সর্বশেষ ব্যাকআপ ফাইলসমূহ ও রিস্টোর পয়েন্ট
            </p>
          </div>
          <span className="px-3 py-1 bg-white rounded-xl text-xs font-bold border border-ink-100">
            মোট: {stats?.files?.length || 0}
          </span>
        </div>

        {loading ? (
          <div className="p-12 text-center flex flex-col items-center justify-center">
            <Loader2 className="animate-spin text-primary-dark mb-3" size={32} />
            <span className="text-xs font-semibold text-ink-500">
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
                  <div className="w-12 h-12 rounded-2xl bg-white flex items-center justify-center border border-ink-100 shrink-0">
                    <FileArchive size={22} className="text-primary-dark" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-mono text-xs font-bold text-ink-900 break-all">
                      {file.filename}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-xs text-ink-500 font-medium">
                      <span>📦 {file.sizeMb} MB</span>
                      <span>•</span>
                      <span>
                        📅 {new Date(file.createdAt).toLocaleString('bn-BD', {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        })}
                      </span>
                      <span>•</span>
                      <span className="px-2 py-0.5 rounded bg-ink-200/80 text-xs font-semibold">
                        {file.type}
                      </span>
                      {file.usable === false && (
                        <span className="rounded bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-800">
                          খালি বা নষ্ট — ব্যবহার করা যাবে না
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => handleDownload(file.filename)}
                    className="p-2.5 glass-panel hover:bg-ink-50 text-ink-700 rounded-xl transition-all"
                    title="ডাউনলোড করুন"
                  >
                    <Download size={16} />
                  </button>

                  <button
                    disabled={file.usable === false}
                    onClick={() => {
                      setRestoreTarget(file.filename);
                      setRestoreConfirmText('');
                      setRestoreError('');
                    }}
                    className="px-4 py-2 bg-amber-500/20 hover:bg-amber-500/30 text-amber-900 border border-amber-500/30 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all disabled:opacity-40"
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
                        className="min-h-12 rounded-xl bg-red-600 px-3 text-xs font-semibold text-white"
                      >
                        নিশ্চিত মুছুন
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteConfirm(null)}
                        className="min-h-12 rounded-xl border border-ink-200 bg-white px-3 text-xs font-bold"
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
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              role="dialog"
              aria-modal="true"
              aria-labelledby="modal-restore-title"
              className="bg-white rounded-2xl p-8 max-w-md w-full shadow-sm border border-red-200"
            >
              <div className="w-14 h-14 rounded-2xl bg-red-100 text-red-600 flex items-center justify-center mb-5">
                <ShieldAlert size={32} />
              </div>

              <h3 id="modal-restore-title" className="text-xl font-semibold text-ink-900 tracking-tight mb-2">
                ডাটাবেজ রিস্টোর নিশ্চিতকরণ
              </h3>

              <p className="text-xs text-ink-600 leading-relaxed mb-4">
                আপনি <strong>&quot;{restoreTarget}&quot;</strong> ব্যাকআপ ফাইল থেকে ডাটাবেজ পুনরুদ্ধার করতে যাচ্ছেন। ব্যাকআপে থাকা রেকর্ডগুলো তখনকার অবস্থায় ফিরে যাবে; পরে যোগ হওয়া রেকর্ড থাকবে। শুরুর আগে বর্তমান ডাটার একটি কপি রাখা হবে।
              </p>

              <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 mb-5 text-xs text-amber-900 font-medium">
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
                className="w-full px-4 py-3 border border-ink-300 rounded-xl text-sm font-mono mb-5 focus:outline-none focus:ring-2 focus:ring-red-500"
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
                  className="flex-1 py-3 text-xs font-semibold text-ink-600 hover:bg-ink-100 rounded-xl transition-all"
                >
                  বাতিল
                </button>

                <button
                  onClick={handleExecuteRestore}
                  disabled={
                    restoreConfirmText !== 'RESTORE' ||
                    actionLoading === `restore-${restoreTarget}`
                  }
                  className="flex-1 py-3 bg-red-600 hover:bg-red-700 disabled:opacity-40 text-white text-xs font-semibold rounded-xl transition-all flex items-center justify-center gap-2 shadow-lg shadow-red-900/20"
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
