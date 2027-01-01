'use client';

import { useEffect, useState } from 'react';
import { Banknote, Printer, Upload } from 'lucide-react';

const STEPS = [
  { icon: Upload, title: 'ফাইল বা ছবি দিন', body: 'নিজের ফোন থেকেই। অ্যাপ বা অ্যাকাউন্ট লাগে না।' },
  { icon: Banknote, title: 'দাম দেখে টাকা দিন', body: 'আগে দাম দেখুন। দোকানে নগদেও দেওয়া যায়।' },
  { icon: Printer, title: 'দোকান থেকে নিন', body: 'টাকা দেওয়ার পর দোকানের প্রিন্টারে প্রিন্ট হয়।' },
];
const SEEN_KEY = 'smartprint-how-seen';

/** Three steps, always shown (visitors without a shop). */
export default function HowItWorks({ onDone }: { onDone?: () => void }) {
  return (
    <section aria-label="কীভাবে কাজ করে" className="mb-5 rounded-xl border border-ink-100 bg-ink-50 p-4 text-left">
      <h2 className="text-base font-bold">৩ ধাপে প্রিন্ট</h2>
      <ol className="mt-3 space-y-3">
        {STEPS.map(({ icon: Icon, title, body }) => (
          <li key={title} className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary-dark">
              <Icon className="h-5 w-5" aria-hidden />
            </span>
            <span>
              <span className="block font-bold leading-tight">{title}</span>
              <span className="mt-0.5 block text-sm text-text-dark/75">{body}</span>
            </span>
          </li>
        ))}
      </ol>
      {onDone && (
        <button type="button" onClick={onDone} className="btn-ghost mt-3 min-h-12 w-full">বুঝেছি</button>
      )}
    </section>
  );
}

/** The same steps for someone's first visit to a shop, until dismissed. */
export function FirstVisitHelp() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    try {
      setShow(!localStorage.getItem(SEEN_KEY));
    } catch {
      // Private mode: skip the help rather than show it every time.
    }
  }, []);
  if (!show) return null;
  return (
    <HowItWorks
      onDone={() => {
        setShow(false);
        try { localStorage.setItem(SEEN_KEY, '1'); } catch { /* shown again next time */ }
      }}
    />
  );
}
