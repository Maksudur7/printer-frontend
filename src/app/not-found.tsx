import Link from 'next/link';
import { FileQuestion, Home } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="min-h-[70vh] flex items-center justify-center px-4">
      <div className="glass-card max-w-md w-full p-8 text-center space-y-6">
        <div className="w-16 h-16 bg-primary/10 text-primary-dark rounded-full flex items-center justify-center mx-auto">
          <FileQuestion size={32} />
        </div>
        <div className="space-y-2">
          <h2 className="text-2xl font-black text-text-dark">এই পেজটি পাওয়া যায়নি</h2>
          <p className="text-base font-medium">
            ঠিকানাটি ভুল হতে পারে। হোম থেকে সেবা বেছে নিন।
          </p>
        </div>
        <div className="pt-2">
          <Link
            href="/"
            className="btn-primary w-full"
          >
            <Home size={18} aria-hidden /> হোমে ফিরুন
          </Link>
        </div>
      </div>
    </div>
  );
}
