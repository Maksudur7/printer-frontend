'use client';

import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Printer, Plus, Search, RefreshCw, MapPin, Loader2, X, Download, QrCode, Trash2
} from 'lucide-react';
import { apiClient } from '@/lib/apiClient';
import Link from 'next/link';

interface Kiosk {
  deviceId: string;
  name: string;
  location: string;
  status: 'ONLINE' | 'OFFLINE' | 'MAINTENANCE' | 'OUT_OF_PAPER' | 'OUT_OF_INK' | 'SYSTEM_ERROR';
  paperLevel: number;
  inkLevel: number;
  lastHeartbeat: string;
  qrCodeUrl: string; // Backend generated QR code
  commissionRate?: number | null;
  commissionPercent?: number | null;
  connectionType?: string;
  wifiSsid?: string;
  localIp?: string;
}

export default function KiosksPage() {
  const [kiosks, setKiosks] = useState<Kiosk[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [error, setError] = useState('');
  
  // Registration Form State
  const [newName, setNewName] = useState('');
  const [newDeviceId, setNewDeviceId] = useState('');
  const [newLocation, setNewLocation] = useState('');
  const [regLoading, setRegLoading] = useState(false);
  const [regError, setRegError] = useState('');
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  // Commission % per kiosk (shop's platform commission). Drafts keyed
  // by deviceId; absent backend value shows the 15% pilot default as
  // placeholder only — never presented as already saved.
  const [commissionDrafts, setCommissionDrafts] = useState<Record<string, string>>({});
  const [commissionBusyId, setCommissionBusyId] = useState<string | null>(null);
  const [commissionNotice, setCommissionNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const fetchKiosks = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiClient.get('/v1/kiosk/admin/stats');
      setKiosks(res.data.devices || res.data.kioskFleet || []);
    } catch (err) {
      setError((err instanceof Error ? err.message : '') || 'Failed to load kiosks.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchKiosks();
  }, []);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegError('');
    setRegLoading(true);
    try {
      await apiClient.post('/v1/kiosk/register', {
        name: newName,
        deviceId: newDeviceId,
        location: newLocation
      });
      setShowModal(false);
      setNewName('');
      setNewDeviceId('');
      setNewLocation('');
      fetchKiosks();
    } catch (err) {
      setRegError((err instanceof Error ? err.message : '') || 'দোকান যোগ করা যায়নি। আবার চেষ্টা করুন।');
    } finally {
      setRegLoading(false);
    }
  };

  const handleDelete = async (deviceId: string) => {
    setDeleteConfirmId(null);
    try {
      await apiClient.post(`/v1/kiosk/admin/delete/${encodeURIComponent(deviceId)}`);
      fetchKiosks();
    } catch (err) {
      setError((err instanceof Error ? err.message : '') || 'মেশিন মুছে ফেলা যায়নি। আবার চেষ্টা করুন।');
    }
  };

  const commissionOf = (k: Kiosk): number | null => {
    const v = k.commissionRate ?? k.commissionPercent;
    return typeof v === 'number' && Number.isFinite(v) ? v : null;
  };

  const handleSaveCommission = async (kiosk: Kiosk) => {
    const raw = commissionDrafts[kiosk.deviceId] ?? String(commissionOf(kiosk) ?? '');
    const rate = Number(raw);
    if (!Number.isFinite(rate) || rate < 0 || rate > 100) {
      setCommissionNotice({ type: 'error', text: 'কমিশন ০–১০০%-এর মধ্যে হতে হবে।' });
      return;
    }
    setCommissionBusyId(kiosk.deviceId);
    setCommissionNotice(null);
    // Exact contract: PATCH /v1/kiosk/admin/commission/:deviceId
    // { commissionRate }. Verified by re-reading stats.
    let lastError: unknown = null;
    {
      try {
        await apiClient.patch(
          `/v1/kiosk/admin/commission/${encodeURIComponent(kiosk.deviceId)}`,
          { commissionRate: rate },
        );
        const res = await apiClient.get('/v1/kiosk/admin/stats');
        const devices: Kiosk[] = res.data.devices || res.data.kioskFleet || [];
        setKiosks(devices);
        const saved = devices.find((d) => d.deviceId === kiosk.deviceId);
        if (saved && commissionOf(saved) === rate) {
          setCommissionNotice({ type: 'success', text: `${kiosk.name}-এর কমিশন ${rate}% সংরক্ষণ হয়েছে।` });
          setCommissionBusyId(null);
          return;
        }
      } catch (err) {
        lastError = err;
      }
    }
    setCommissionNotice({
      type: 'error',
      text: `কমিশন এখনো সার্ভারে সেভ হচ্ছে না${lastError instanceof Error && lastError.message ? ` (${lastError.message})` : ''}। ব্যাকএন্ডে commissionRate ফিল্ড চালু হলে এখান থেকেই বসানো যাবে।`,
    });
    setCommissionBusyId(null);
  };

  const downloadQR = async (qrDataUrl: string, deviceId: string) => {
    if (!qrDataUrl) return;
    try {
      const response = await fetch(qrDataUrl);
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `kiosk-${deviceId}-qr.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Failed to download QR code:', err);
      // Fallback: open in new tab if direct download fails
      window.open(qrDataUrl, '_blank');
    }
  };

  const filteredKiosks = kiosks.filter(k => 
    (k.name || '').toLowerCase().includes(search.toLowerCase()) || 
    (k.deviceId || '').toLowerCase().includes(search.toLowerCase())
  );

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'ONLINE': return 'bg-primary';
      case 'OFFLINE': return 'bg-ink-400';
      case 'MAINTENANCE': return 'bg-accent';
      default: return 'bg-red-500';
    }
  };

  return (
    <div className="space-y-8">
      {/* Header Actions */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
           <h1 className="page-title">দোকান / <span className="text-primary-dark">মেশিন</span></h1>
           <p className="text-[11px] font-black opacity-70">মেশিন যোগ ও অবস্থা দেখুন</p>
        </div>
        
        <div className="flex items-center gap-4">
           <div className="relative">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 opacity-60" size={18} />
              <input 
                type="text" 
                placeholder="Search device..." 
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                aria-label="Search kiosks"
                className="w-full sm:w-auto bg-white/60 border border-white/80 rounded-2xl py-4 pl-12 pr-6 text-xs font-black uppercase outline-none focus:border-primary transition-all sm:min-w-[280px]" 
              />
           </div>
           <button
             type="button"
             aria-label="Refresh kiosk list"
             onClick={fetchKiosks}
             className="p-4 glass-panel hover:bg-primary hover:text-white transition-all"
           >
              <RefreshCw size={20} className={loading ? 'animate-spin' : ''} />
           </button>
           <button onClick={() => setShowModal(true)} className="btn-primary px-8 py-4 flex items-center gap-2 shadow-xl shadow-primary/10">
              <Plus size={20} /> Register New
           </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-xs font-bold flex items-center justify-between gap-3">
          <span>Could not load kiosks: {error}</span>
          <button type="button" onClick={fetchKiosks} className="min-h-12 shrink-0 px-3 font-bold underline underline-offset-2">আবার চেষ্টা করুন</button>
        </div>
      )}

      {commissionNotice && (
        <div role={commissionNotice.type === 'error' ? 'alert' : 'status'} className={`rounded-2xl border p-4 text-sm font-bold ${commissionNotice.type === 'success' ? 'border-secondary/60 bg-secondary/30 text-primary-dark' : 'border-red-200 bg-red-50 text-red-700'}`}>
          {commissionNotice.text}
        </div>
      )}

      {/* Kiosk Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
        {loading ? (
          Array(3).fill(0).map((_, i) => (
            <div key={i} className="glass-card p-8 h-80 animate-pulse bg-white/20 flex flex-col justify-center items-center">
               <Loader2 className="animate-spin text-primary-dark mb-4" size={32} />
               <p className="text-[11px] font-black uppercase opacity-70">Scanning Network...</p>
            </div>
          ))
        ) : filteredKiosks.length === 0 ? (
          <div className="col-span-full py-20 text-center glass-card">
             <Printer size={48} className="mx-auto mb-4 opacity-20" />
             <p className="text-xs font-black uppercase opacity-70">{error ? 'Kiosk list unavailable' : search ? 'No devices found matching your search' : 'No kiosks registered yet'}</p>
          </div>
        ) : (
          filteredKiosks.map((kiosk) => (
            <motion.div 
              key={kiosk.deviceId}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="glass-card p-8 hover:scale-[1.02] transition-all group relative overflow-hidden"
            >
              <div className="flex items-start justify-between mb-8">
                 <div className="flex items-center gap-4">
                    <div className="w-14 h-14 bg-white rounded-2xl flex items-center justify-center shadow-sm border border-white/60">
                       <Printer size={28} className="text-primary-dark" />
                    </div>
                    <div>
                       <h3 className="text-xl font-extrabold tracking-tight leading-none mb-1">{kiosk.name || 'Device'}</h3>
                       <div className="flex items-center gap-2">
                          <p className="text-[11px] font-black uppercase opacity-70">{kiosk.deviceId}</p>
                          {kiosk.wifiSsid ? (
                             <span className="text-[11px] font-bold text-primary-dark bg-secondary/30 px-2 py-0.5 rounded-full border border-secondary/60">
                                📶 {kiosk.wifiSsid}
                             </span>
                          ) : kiosk.connectionType === 'ETHERNET' ? (
                             <span className="text-[11px] font-bold text-primary-dark bg-primary/10 px-2 py-0.5 rounded-full border border-primary/20">
                                🌐 LAN
                             </span>
                          ) : null}
                       </div>
                    </div>
                 </div>
                 <div className={`px-4 py-1.5 rounded-full flex items-center gap-2 text-[11px] font-black uppercase text-white ${getStatusColor(kiosk.status)} shadow-lg`}>
                    <div className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                    {kiosk.status || 'OFFLINE'}
                 </div>
              </div>

              {/* QR Code Section (Using Backend Data URL) */}
              <div className="mb-8 flex items-center gap-6 p-4 bg-white/40 rounded-3xl border border-white/60 group-hover:bg-white/60 transition-colors">
                 <div className="bg-white p-2 rounded-xl shadow-inner shrink-0">
                    {kiosk.qrCodeUrl ? (
                      <img 
                        src={kiosk.qrCodeUrl} 
                        alt="Kiosk QR"
                        className="w-16 h-16"
                      />
                    ) : (
                      <div className="w-16 h-16 flex items-center justify-center bg-ink-100 rounded-lg">
                        <QrCode className="opacity-20" size={24} />
                      </div>
                    )}
                 </div>
                 <div className="flex-1">
                    <p className="text-[11px] font-black opacity-70 mb-2">দোকানের QR কোড</p>
                    <button
                      type="button"
                      disabled={!kiosk.qrCodeUrl}
                      onClick={() => downloadQR(kiosk.qrCodeUrl, kiosk.deviceId)}
                      className="flex items-center gap-2 text-[11px] font-black uppercase text-primary-dark hover:underline disabled:opacity-40 disabled:no-underline disabled:cursor-not-allowed"
                    >
                       <Download size={14} /> Download
                    </button>
                 </div>
              </div>

              <div className="space-y-6">
                 {/* Paper Level */}
                 <div className="space-y-2">
                    <div className="flex justify-between text-[11px] font-black uppercase">
                       <span className="opacity-75">কাগজ</span>
                       <span className={kiosk.paperLevel < 20 ? 'text-red-500' : 'text-primary-dark'}>{Number(kiosk.paperLevel) || 0}%</span>
                    </div>
                    <div className="h-2 bg-white/40 rounded-full overflow-hidden">
                       <motion.div 
                         initial={{ width: 0 }}
                         animate={{ width: `${Math.min(100, Math.max(0, Number(kiosk.paperLevel) || 0))}%` }}
                         className={`h-full rounded-full ${kiosk.paperLevel < 20 ? 'bg-red-500' : 'bg-secondary'}`} 
                       />
                    </div>
                 </div>

                 {/* Ink Level */}
                 <div className="space-y-2">
                    <div className="flex justify-between text-[11px] font-black uppercase">
                       <span className="opacity-75">কালি</span>
                       <span className={kiosk.inkLevel < 20 ? 'text-red-500' : 'text-accent-dark'}>{Number(kiosk.inkLevel) || 0}%</span>
                    </div>
                    <div className="h-2 bg-white/40 rounded-full overflow-hidden">
                       <motion.div 
                         initial={{ width: 0 }}
                         animate={{ width: `${Math.min(100, Math.max(0, Number(kiosk.inkLevel) || 0))}%` }}
                         className={`h-full rounded-full ${kiosk.inkLevel < 20 ? 'bg-red-500' : 'bg-accent'}`} 
                       />
                    </div>
                 </div>
              </div>

               <div className="mt-6 rounded-2xl border border-white/60 bg-white/40 p-4">
                  <label htmlFor={`commission-${kiosk.deviceId}`} className="text-sm font-black">
                    কমিশন (%)
                    {commissionOf(kiosk) === null && (
                      <span className="ml-2 text-xs font-bold opacity-70">এখনো বসানো হয়নি — পাইলটে ১৫% প্রস্তাবিত</span>
                    )}
                  </label>
                  <div className="mt-2 flex items-center gap-2">
                    <input
                      id={`commission-${kiosk.deviceId}`}
                      type="number"
                      min="0"
                      max="100"
                      step="0.5"
                      inputMode="decimal"
                      placeholder="15"
                      value={commissionDrafts[kiosk.deviceId] ?? (commissionOf(kiosk) !== null ? String(commissionOf(kiosk)) : '')}
                      onChange={(e) => setCommissionDrafts({ ...commissionDrafts, [kiosk.deviceId]: e.target.value })}
                      className="input-field !w-28 text-center font-black"
                    />
                    <button
                      type="button"
                      disabled={commissionBusyId === kiosk.deviceId}
                      onClick={() => handleSaveCommission(kiosk)}
                      className="btn-primary min-h-12 px-4 text-sm disabled:opacity-60"
                    >
                      {commissionBusyId === kiosk.deviceId ? 'সংরক্ষণ হচ্ছে…' : 'কমিশন সংরক্ষণ'}
                    </button>
                  </div>
               </div>

               <Link
                 href={`/admin/kiosks/${encodeURIComponent(kiosk.deviceId)}`}
                 className="mt-4 flex min-h-12 w-full items-center justify-center rounded-2xl border-2 border-primary/30 bg-white/60 text-sm font-black text-primary-dark transition hover:bg-white"
               >
                 বিস্তারিত — প্রিন্টার, তালা, দাম ও পেমেন্ট
               </Link>

               <div className="mt-8 pt-6 border-t border-white/60 flex items-center justify-between">
                  <div className="flex items-center gap-2 text-[11px] font-black uppercase opacity-70">
                     <MapPin size={12} /> {kiosk.location || 'Unknown Location'}
                  </div>
                  <div className="flex items-center gap-2">
                     {deleteConfirmId === kiosk.deviceId ? (
                       <>
                         <span className="text-sm font-bold">মুছে ফেলবেন? ফেরত আনা যাবে না।</span>
                         <button
                           type="button"
                           onClick={() => handleDelete(kiosk.deviceId)}
                           className="min-h-12 rounded-xl bg-red-600 px-3 text-xs font-black text-white"
                         >
                           নিশ্চিত মুছুন
                         </button>
                         <button
                           type="button"
                           onClick={() => setDeleteConfirmId(null)}
                           className="min-h-12 rounded-xl border border-white/80 bg-white/70 px-3 text-xs font-bold"
                         >
                           বাতিল
                         </button>
                       </>
                     ) : (
                       <button
                         type="button"
                         onClick={() => setDeleteConfirmId(kiosk.deviceId)}
                         aria-label={`${kiosk.name} মেশিন মুছে ফেলুন`}
                         className="p-2.5 rounded-xl hover:bg-red-50 hover:text-red-600 transition-all text-ink-400"
                       >
                          <Trash2 size={16} />
                       </button>
                     )}
                  </div>
               </div>
            </motion.div>
          ))
        )}
      </div>

      {/* Registration Modal */}
      <AnimatePresence>
        {showModal && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-6">
             <motion.div 
               initial={{ opacity: 0 }}
               animate={{ opacity: 1 }}
               exit={{ opacity: 0 }}
               onClick={() => setShowModal(false)}
               className="absolute inset-0 bg-black/40 backdrop-blur-md"
             />
             <motion.div 
               initial={{ scale: 0.9, opacity: 0, y: 20 }}
               animate={{ scale: 1, opacity: 1, y: 0 }}
               exit={{ scale: 0.9, opacity: 0, y: 20 }}
               role="dialog"
               aria-modal="true"
               aria-labelledby="modal-kiosk-title"
               className="relative bg-white/80 backdrop-blur-3xl rounded-[3rem] p-10 max-w-lg w-full shadow-sm border border-white"
             >
                <button onClick={() => setShowModal(false)} aria-label="Close modal" className="absolute top-8 right-8 p-3 hover:bg-black/5 rounded-2xl transition-colors">
                   <X size={24} />
                </button>

                <div className="mb-10">
                   <div className="w-16 h-16 bg-primary rounded-2xl flex items-center justify-center mb-6 shadow-xl shadow-primary/20">
                      <Printer className="text-white" size={32} />
                   </div>
                   <h2 id="modal-kiosk-title" className="page-title">নতুন <span className="text-primary-dark">মেশিন</span></h2>
                   <p className="text-[11px] font-black opacity-70">নতুন দোকানের মেশিন যোগ করুন</p>
                </div>

                <form onSubmit={handleRegister} className="space-y-6">
                   {regError && (
                     <p role="alert" className="rounded-2xl bg-red-50 p-4 text-sm font-bold text-red-700">
                       {regError}
                     </p>
                   )}
                   <div className="space-y-2">
                      <label htmlFor="kiosk-name" className="field-label">দোকানের নাম</label>
                      <input 
                        type="text" 
                        required 
                        id="kiosk-name" value={newName}
                        onChange={(e) => setNewName(e.target.value)}
                        placeholder="e.g. Dhaka University Library" 
                        className="input-field" 
                      />
                   </div>
                   <div className="space-y-2">
                      <label htmlFor="kiosk-device-id" className="field-label">মেশিনের সিরিয়াল নম্বর</label>
                      <input 
                        type="text" 
                        required 
                        id="kiosk-device-id" value={newDeviceId}
                        onChange={(e) => setNewDeviceId(e.target.value)}
                        placeholder="e.g. KSK-2024-001" 
                        className="input-field" 
                      />
                   </div>
                   <div className="space-y-2">
                      <label htmlFor="kiosk-location" className="field-label">ঠিকানা</label>
                      <input 
                        type="text" 
                        required 
                        id="kiosk-location" value={newLocation}
                        onChange={(e) => setNewLocation(e.target.value)}
                        placeholder="e.g. Sector-4, Ground Floor" 
                        className="input-field" 
                      />
                   </div>

                   <button 
                     type="submit" 
                     disabled={regLoading}
                     className="btn-primary w-full py-5 text-lg shadow-xl shadow-primary/10 flex items-center justify-center gap-3"
                   >
                      {regLoading ? <Loader2 className="animate-spin" size={24} /> : <><Plus size={20} /> মেশিন যোগ করুন</>}
                   </button>
                </form>
             </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
