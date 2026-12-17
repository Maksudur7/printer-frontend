'use client';

import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { 
  Settings, Save, Shield, Bell, CreditCard, 
  Database, Globe, Clock, Smartphone, Zap, RefreshCw, Loader2
} from 'lucide-react';
import { apiClient } from '@/lib/apiClient';

export default function SettingsPage() {
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(true);
  
  // Settings State
  const [bwPrice, setBwPrice] = useState('2');
  const [colorPrice, setColorPrice] = useState('5');
  const [photo4RPrice, setPhoto4RPrice] = useState('');
  const [paperThreshold, setPaperThreshold] = useState('5');
  const [loadError, setLoadError] = useState('');
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    fetchConfig();
  }, []);

  const fetchConfig = async () => {
    setFetching(true);
    setLoadError('');
    try {
      const res = await apiClient.get('/v1/config');
      setBwPrice(String(res.data.bwPrice ?? ''));
      setColorPrice(String(res.data.colorPrice ?? ''));
      setPhoto4RPrice(String(res.data.photo4RPrice ?? ''));
      setPaperThreshold(String(res.data.paperThreshold ?? ''));
    } catch (err) {
      // Do not present the hard-coded defaults as live config: saving them
      // would silently overwrite the real fleet pricing.
      setLoadError((err instanceof Error ? err.message : '') || 'Failed to load current configuration.');
    } finally {
      setFetching(false);
    }
  };

  const handleSave = async () => {
    const bw = Number(bwPrice);
    const color = Number(colorPrice);
    const photo = Number(photo4RPrice);
    const threshold = Number(paperThreshold);
    if (!Number.isFinite(bw) || bw < 0 || bw > 1000 ||
        !Number.isFinite(color) || color < 0 || color > 1000 ||
        !Number.isFinite(photo) || photo <= 0 || photo > 1000 ||
        !Number.isFinite(threshold) || threshold < 0 || threshold > 100) {
      setMessage({ type: 'error', text: 'Prices must be 0-1000 BDT and paper threshold 0-100%.' });
      return;
    }
    setLoading(true);
    setMessage(null);
    try {
      await apiClient.post('/v1/config', {
        bwPrice,
        colorPrice,
        photo4RPrice,
        paperThreshold
      });
      setMessage({ type: 'success', text: 'Configurations saved successfully!' });
    } catch (err) {
      setMessage({ type: 'error', text: (err instanceof Error ? err.message : '') || 'Failed to save settings.' });
    } finally {
      setLoading(false);
    }
  };

  if (fetching) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[50vh]">
         <Loader2 className="animate-spin text-[var(--color-primary)] mb-4" size={40} />
         <p className="text-[10px] font-black uppercase tracking-widest opacity-40">Loading System Config...</p>
      </div>
    );
  }

  return (
    <div className="space-y-8 max-w-5xl">
      <div className="flex items-center justify-between">
         <div>
            <h1 className="text-4xl font-black uppercase tracking-tighter">System <span className="text-[var(--color-primary)]">Settings</span></h1>
            <p className="text-[10px] font-black uppercase tracking-[0.4em] opacity-40">Configure Fleet Parameters & Global Rules</p>
         </div>
         <button type="button" aria-label="Reload configuration" onClick={fetchConfig} className="p-4 glass-panel hover:bg-white/40 transition-all">
            <RefreshCw size={20} className={fetching ? 'animate-spin' : ''} />
         </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Navigation Tabs */}
        <div className="space-y-2">
           {[
             { icon: Zap, label: 'General', active: true },
             { icon: CreditCard, label: 'Pricing & Payments', active: false },
             { icon: Shield, label: 'Security & Auth', active: false },
             { icon: Bell, label: 'Notifications', active: false },
             { icon: Globe, label: 'API Configuration', active: false },
           ].map((tab) => (
             <button
               type="button"
               key={tab.label}
               disabled={!tab.active}
               title={tab.active ? undefined : 'Not available yet'}
               aria-current={tab.active ? 'page' : undefined}
               className={`w-full flex items-center gap-4 px-6 py-4 rounded-2xl font-black uppercase tracking-widest text-[10px] transition-all ${
                 tab.active ? 'bg-white shadow-xl shadow-green-900/5 text-[var(--color-primary)]' : 'opacity-40 text-gray-600 cursor-not-allowed'
               }`}
             >
               <tab.icon size={18} />
               {tab.label}
             </button>
           ))}
        </div>

        {/* Content Area */}
        <div className="lg:col-span-2 space-y-6">
           {loadError && (
             <div role="alert" className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-xs font-bold flex items-center justify-between gap-3">
               <span>Current configuration could not be loaded ({loadError}). Saving is disabled so live pricing is not overwritten with defaults.</span>
               <button type="button" onClick={fetchConfig} className="underline underline-offset-2 shrink-0">Retry</button>
             </div>
           )}
           {message && (
             <div role={message.type === 'error' ? 'alert' : 'status'} className={`p-4 rounded-2xl border text-xs font-bold ${message.type === 'success' ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-red-50 border-red-200 text-red-700'}`}>
               {message.text}
             </div>
           )}
           <div className="glass-card p-8 space-y-8">
              {/* Pricing Section */}
              <div className="space-y-6">
                 <h2 className="text-xl font-black uppercase tracking-tighter flex items-center gap-3">
                    <CreditCard className="text-[var(--color-primary)]" size={24} />
                    Pricing Configuration
                 </h2>
                 <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                    <div className="space-y-2">
                       <label htmlFor="bw-price" className="text-[10px] font-black uppercase tracking-widest opacity-40 ml-1">B&W Page Price (BDT)</label>
                       <input
                         id="bw-price"
                         type="number"
                         min="0"
                         max="1000"
                         step="0.5" 
                         value={bwPrice}
                         onChange={(e) => setBwPrice(e.target.value)}
                         className="input-field" 
                       />
                    </div>
                    <div className="space-y-2">
                       <label htmlFor="color-price" className="text-[10px] font-black uppercase tracking-widest opacity-40 ml-1">Color Page Price (BDT)</label>
                       <input
                         id="color-price"
                         type="number"
                         min="0"
                         max="1000"
                         step="0.5" 
                         value={colorPrice}
                         onChange={(e) => setColorPrice(e.target.value)}
                         className="input-field" 
                       />
                    </div>
                    <div className="space-y-2">
                       <label htmlFor="photo-price" className="text-[10px] font-black uppercase tracking-widest opacity-40 ml-1">ছবি 4R বেস দাম / Photo 4R Base Price (BDT)</label>
                       <input
                         id="photo-price"
                         type="number"
                         min="1"
                         max="1000"
                         step="1"
                         value={photo4RPrice}
                         onChange={(e) => setPhoto4RPrice(e.target.value)}
                         className="input-field"
                       />
                       <p className="text-[10px] font-bold opacity-50">পাসপোর্ট/NID/স্ট্যাম্পসহ সব ছবির দাম এই বেস দাম থেকে হিসাব হয়।</p>
                    </div>
                 </div>
              </div>

              <hr className="border-white/60" />

              {/* Security Section */}
              <div className="space-y-6">
                 <h2 className="text-xl font-black uppercase tracking-tighter flex items-center gap-3">
                    <Shield className="text-[var(--color-primary)]" size={24} />
                    Auto-OFF Logic
                 </h2>
                 <div className="space-y-4">
                    <div className="flex items-center justify-between p-4 glass-panel">
                       <div>
                          <p className="text-xs font-black uppercase tracking-tight">Paper Threshold</p>
                          <p className="text-[10px] opacity-40 font-bold">Auto-OFF when paper level is below this %</p>
                       </div>
                       <input
                          type="number"
                          min="0"
                          max="100"
                          aria-label="Paper threshold percent"
                          value={paperThreshold}
                          onChange={(e) => setPaperThreshold(e.target.value)}
                          className="w-20 bg-white/60 border-none rounded-xl p-3 text-center font-black" 
                       />
                    </div>
                    <div className="flex items-center justify-between p-4 glass-panel opacity-50">
                       <div>
                          <p className="text-xs font-black uppercase tracking-tight">System Heartbeat</p>
                          <p className="text-[10px] opacity-40 font-bold">Mark offline if no signal for (minutes)</p>
                       </div>
                       <input type="number" defaultValue="10" disabled className="w-20 bg-white/20 border-none rounded-xl p-3 text-center font-black" />
                    </div>
                 </div>
              </div>

              <div className="pt-4">
                 <button
                   type="button"
                   onClick={handleSave}
                   disabled={loading || !!loadError}
                   className="btn-primary w-full py-5 flex items-center justify-center gap-3 shadow-xl shadow-green-900/10"
                 >
                    {loading ? <RefreshCw className="animate-spin" /> : <><Save size={20} /> Save Configurations</>}
                 </button>
              </div>
           </div>

           <div className="p-6 glass-card border-orange-200/50 flex items-start gap-4">
              <ShieldAlert className="text-orange-500 shrink-0" size={24} />
              <div>
                 <p className="text-xs font-black uppercase tracking-tight text-orange-700">Warning: Global Override</p>
                 <p className="text-[10px] font-bold opacity-60 leading-relaxed uppercase mt-1">
                    Changing these values will immediately affect all printing kiosks in the fleet. Please ensure the pricing is updated in compliance with local regulations.
                 </p>
              </div>
           </div>
        </div>
      </div>
    </div>
  );
}

function ShieldAlert(props: any) {
  return (
    <svg
      {...props}
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10" />
      <path d="M12 8v4" />
      <path d="M12 16h.01" />
    </svg>
  );
}
