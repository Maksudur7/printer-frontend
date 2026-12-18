'use client';

import { Banknote, CreditCard, Smartphone, Wallet } from 'lucide-react';
import type { PaymentMethod } from '@/lib/types';
import type { ShopPaymentMethod } from '@/lib/pricing';

// Cash FIRST: BD customers trust paying at the known shop; gateways
// are the alternative, never the pushed default.
const OPTIONS: {
  method: PaymentMethod; shopMethod: ShopPaymentMethod;
  label: string; desc: string; Icon: typeof Wallet;
}[] = [
  { method: 'CASH', shopMethod: 'CASH', label: 'দোকানে নগদ', desc: 'দোকানে টাকা দিয়ে নিশ্চিত করুন', Icon: Banknote },
  { method: 'BKASH', shopMethod: 'BKASH', label: 'বিকাশ', desc: 'bKash মোবাইল ওয়ালেট', Icon: Smartphone },
  { method: 'NAGAD', shopMethod: 'NAGAD', label: 'নগদ', desc: 'Nagad মোবাইল ওয়ালেট', Icon: Wallet },
  { method: 'SSLCOMMERZ', shopMethod: 'CARD', label: 'কার্ড / ব্যাংক', desc: 'Visa, MasterCard, ব্যাংক', Icon: CreditCard },
];

/** Checkout method for a shop method (CARD = gateway card/bank). */
export const toCheckoutMethod = (m: ShopPaymentMethod): PaymentMethod =>
  OPTIONS.find((o) => o.shopMethod === m)?.method ?? 'CASH';

export default function PaymentMethodSelect({
  selected, onSelect, disabled, methods,
}: {
  selected: PaymentMethod | null;
  onSelect: (m: PaymentMethod) => void;
  disabled?: boolean;
  /** Shop's active methods (cash first). null/undefined/empty =
   *  backend did not say -> show all, never block payment. */
  methods?: ShopPaymentMethod[] | null;
}) {
  const options = methods && methods.length > 0
    ? OPTIONS.filter((o) => methods.includes(o.shopMethod))
    : OPTIONS;
  return (
    <div role="radiogroup" aria-label="পেমেন্ট মাধ্যম বেছে নিন" className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {options.map(({ method, label, desc, Icon }) => (
        <button
          key={method} type="button" role="radio" aria-checked={selected === method}
          disabled={disabled} onClick={() => onSelect(method)}
          className={`flex min-h-16 items-center gap-3 rounded-2xl border-2 bg-white/80 p-4 text-left font-bold transition disabled:opacity-50 ${
            selected === method ? 'border-primary ring-4 ring-primary/15' : 'border-transparent'
          }`}
        >
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary-dark">
            <Icon className="h-6 w-6" aria-hidden />
          </span>
          <span>
            <span className="block text-base font-black">{label}</span>
            <span className="block text-sm font-medium opacity-80">{desc}</span>
          </span>
          {selected === method && <span aria-hidden className="ml-auto h-4 w-4 rounded-full bg-primary" />}
        </button>
      ))}
    </div>
  );
}
