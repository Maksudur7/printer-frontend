'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { AlertCircle, RotateCcw, Home } from 'lucide-react';
import { reportError } from '@/lib/analytics';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Unhandled app error:', error);
    // React error boundary reporting; no-op unless
    // NEXT_PUBLIC_ERROR_ENDPOINT is set. Digest only, no PII.
    reportError(error, error.digest ? `digest:${error.digest}` : 'error-boundary');
  }, [error]);

  return (
    <div className="min-h-[70vh] flex items-center justify-center px-4">
      <div className="glass-card max-w-md w-full p-8 text-center space-y-6">
        <div className="w-16 h-16 bg-red-100 text-red-600 rounded-full flex items-center justify-center mx-auto">
          <AlertCircle size={32} />
        </div>
        <div className="space-y-2">
          <h2 className="text-2xl font-semibold">কিছু একটা সমস্যা হয়েছে</h2>
          <p className="text-base font-medium">
            আবার চেষ্টা করুন। টাকা দিয়ে থাকলে আবার দেবেন না — দোকানের সহায়তা নিন।
          </p>
        </div>
        <div className="flex flex-col sm:flex-row gap-3 pt-2">
          <button
            onClick={() => reset()}
            className="btn-primary flex-1"
          >
            <RotateCcw size={18} aria-hidden /> আবার চেষ্টা করুন
          </button>
          <Link
            href="/"
            className="btn-ghost flex-1"
          >
            <Home size={18} aria-hidden /> হোম
          </Link>
        </div>
      </div>
    </div>
  );
}
