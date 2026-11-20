'use client';

import { useState, useEffect } from 'react';
import { WifiOff } from 'lucide-react';

export default function OfflineBanner() {
  const [isOffline, setIsOffline] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setIsOffline(!navigator.onLine);

      const handleOnline = () => setIsOffline(false);
      const handleOffline = () => setIsOffline(true);

      window.addEventListener('online', handleOnline);
      window.addEventListener('offline', handleOffline);

      return () => {
        window.removeEventListener('online', handleOnline);
        window.removeEventListener('offline', handleOffline);
      };
    }
  }, []);

  if (!isOffline) return null;

  return (
    <div
      role="alert"
      aria-live="assertive"
      className="bg-red-600 text-white px-4 py-2 text-center text-xs sm:text-sm font-black flex items-center justify-center gap-2 sticky top-0 z-50 shadow-lg tracking-wide animate-fade-in"
    >
      <WifiOff className="w-4 h-4 shrink-0 animate-pulse" />
      <span>⚠️ ইন্টারনেট সংযোগ বিচ্ছিন্ন! আপনার নেটওয়ার্ক সংযোগ চেক করুন (No Internet Connection).</span>
    </div>
  );
}
