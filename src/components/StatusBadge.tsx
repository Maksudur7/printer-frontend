'use client';

import type { KioskStatus } from '@/lib/types';

interface StatusBadgeProps {
  status: KioskStatus;
  showLabel?: boolean;
}

/* Semantic colours only: brand green = online, amber = needs attention,
   red = problem. Labels in Bengali — customers read these. */
const statusConfig: Record<KioskStatus, { label: string; classes: string; dot: string }> = {
  ONLINE:        { label: 'চালু আছে',        classes: 'bg-secondary-soft text-text-dark', dot: 'bg-primary' },
  OFFLINE:       { label: 'বন্ধ আছে',        classes: 'bg-red-100 text-red-800',          dot: 'bg-red-600' },
  MAINTENANCE:   { label: 'মেরামত চলছে',     classes: 'bg-background text-amber-900',     dot: 'bg-accent' },
  OUT_OF_PAPER:  { label: 'কাগজ শেষ',        classes: 'bg-accent/20 text-accent-dark',    dot: 'bg-accent' },
  OUT_OF_INK:    { label: 'কালি শেষ',        classes: 'bg-amber-100 text-amber-900',      dot: 'bg-amber-500' },
  SYSTEM_ERROR:  { label: 'মেশিনে সমস্যা',   classes: 'bg-red-100 text-red-800',          dot: 'bg-red-600' },
};

export default function StatusBadge({ status, showLabel = true }: StatusBadgeProps) {
  const cfg = statusConfig[status] ?? statusConfig.OFFLINE;

  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-bold shadow-sm ${cfg.classes}`}
    >
      <span className={`h-2 w-2 rounded-full ${cfg.dot}`} aria-hidden />
      {showLabel && cfg.label}
    </span>
  );
}
