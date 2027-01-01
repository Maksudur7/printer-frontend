'use client';

import { Copy } from 'lucide-react';
import { toast } from '@/lib/toast';
import { Modal } from './Modal';
import { btn, field } from './kit';

/** What the server answers once, when a shop is added or its secret is renewed. */
export interface ShopKey {
  name: string;
  apiSecret: string;
  serverUrl?: string | null;
  websiteUrl?: string | null;
}

/** The three values the shop PC's first setup asks for, with the same names. */
export function ShopKeyDialog({ shop, onClose }: { shop: ShopKey | null; onClose: () => void }) {
  const copy = async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(`${label} কপি হয়েছে`);
    } catch {
      toast.error('কপি হয়নি। লেখাটি চেপে ধরে কপি করুন।');
    }
  };
  const rows = [
    ['সার্ভারের ঠিকানা', shop?.serverUrl],
    ['ওয়েবসাইটের ঠিকানা', shop?.websiteUrl],
    ['কিয়স্ক সিক্রেট', shop?.apiSecret],
  ] as const;
  return (
    <Modal
      open={!!shop}
      onClose={onClose}
      title="দোকানের PC-তে এগুলো বসান"
      description={shop?.name}
      footer={<button type="button" className={btn.primary} onClick={onClose}>বসানো হয়েছে</button>}
    >
      <div className="space-y-4">
        <p className="text-sm leading-6 text-ink-600">
          দোকানের PC-তে SmartPrint সফটওয়্যার খুলুন। প্রথম সেটআপে এই ঘরগুলো পাবেন।
        </p>
        {rows.map(([label, value]) => value && (
          <div key={label}>
            <label htmlFor={`key-${label}`} className={field.label}>{label}</label>
            <div className="flex gap-2">
              <input id={`key-${label}`} readOnly value={value} onFocus={(e) => e.target.select()} className={`${field.input} font-mono`} />
              <button type="button" className={btn.secondary} onClick={() => void copy(label, value)} aria-label={`${label} কপি করুন`}>
                <Copy className="h-4 w-4" aria-hidden /> কপি
              </button>
            </div>
          </div>
        ))}
        <p role="note" className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-900">
          সিক্রেট শুধু এখনই দেখা যাবে। এটি কাউকে দেবেন না। হারিয়ে গেলে দোকানের পেজ থেকে নতুন বানাতে পারবেন।
        </p>
      </div>
    </Modal>
  );
}
