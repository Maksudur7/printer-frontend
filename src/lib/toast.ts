import { create } from 'zustand';
import type { AlertTone } from '@/components/feedback/Alert';

export interface ToastItem {
  id: number;
  tone: AlertTone;
  title: string;
  message?: string;
}

interface ToastState {
  toasts: ToastItem[];
  push: (t: Omit<ToastItem, 'id'>, ms?: number) => number;
  dismiss: (id: number) => void;
}

let seq = 0;

export const useToastStore = create<ToastState>((set, get) => ({
  toasts: [],
  push: (t, ms) => {
    const id = ++seq;
    // Same message twice in a row (double click, retry burst) = one toast.
    const dup = get().toasts.find((x) => x.title === t.title && x.message === t.message);
    if (dup) return dup.id;
    set((s) => ({ toasts: [...s.toasts.slice(-3), { ...t, id }] }));
    const life = ms ?? (t.tone === 'error' ? 7000 : 4000);
    if (typeof window !== 'undefined') window.setTimeout(() => get().dismiss(id), life);
    return id;
  },
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) })),
}));

const errorText = (e: unknown) =>
  e instanceof Error ? e.message : typeof e === 'string' ? e : 'কিছু একটা সমস্যা হয়েছে। আবার চেষ্টা করুন।';

/** Global toasts: toast.success('সংরক্ষিত হয়েছে'), toast.error(err). */
export const toast = {
  success: (title: string, message?: string) => useToastStore.getState().push({ tone: 'success', title, message }),
  info: (title: string, message?: string) => useToastStore.getState().push({ tone: 'info', title, message }),
  warning: (title: string, message?: string) => useToastStore.getState().push({ tone: 'warning', title, message }),
  error: (err: unknown, title = 'কাজটি সম্পন্ন হয়নি') =>
    useToastStore.getState().push({ tone: 'error', title, message: errorText(err) }),
};
