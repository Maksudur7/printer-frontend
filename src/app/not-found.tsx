import Link from 'next/link';
import { FileQuestion, Home } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="min-h-[70vh] flex items-center justify-center px-4">
      <div className="glass-card max-w-md w-full p-8 text-center space-y-6">
        <div className="w-16 h-16 bg-blue-100 text-[var(--color-primary,#2563eb)] rounded-full flex items-center justify-center mx-auto">
          <FileQuestion size={32} />
        </div>
        <div className="space-y-2">
          <h2 className="text-2xl font-black text-gray-900">Page Not Found</h2>
          <p className="text-sm text-gray-600">
            The page you are looking for does not exist or has been moved.
          </p>
        </div>
        <div className="pt-2">
          <Link
            href="/"
            className="w-full py-3 px-6 bg-[var(--color-primary,#2563eb)] text-white rounded-xl font-bold flex items-center justify-center gap-2 hover:opacity-90 transition-opacity"
          >
            <Home size={18} /> Return Home
          </Link>
        </div>
      </div>
    </div>
  );
}
