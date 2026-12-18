import { SHOP_FEATURES, SHOP_FEATURE_LABELS, type ShopFeature } from '@/lib/pricing';

/**
 * Defensive parsing for shop feature-usage payloads (monitoring page,
 * kiosk detail). Feature values may be a plain count or
 * { count, lastUsedAt }; missing numbers stay null -> UI shows "—".
 */

export interface FeatureUse {
  key: ShopFeature;
  label: string;
  count: number | null;
  lastUsedAt: string | null;
}

const ALIASES: Record<ShopFeature, string[]> = {
  photo: ['photo', 'photos', 'photoStudio'],
  upload: ['upload', 'uploads', 'print', 'filePrint'],
  design: ['design', 'designs'],
  document: ['document', 'documents', 'doc'],
  template: ['template', 'templates'],
  reprint: ['reprint', 'reprints'],
};

export const numOrNull = (v: unknown): number | null => {
  const n = Number(v);
  return v !== undefined && v !== null && v !== '' && Number.isFinite(n) ? n : null;
};

export const pickNum = (o: Record<string, unknown>, keys: string[]): number | null => {
  for (const k of keys) {
    const v = numOrNull(o[k]);
    if (v !== null) return v;
  }
  return null;
};

export const pickStr = (o: Record<string, unknown>, keys: string[]): string | null => {
  for (const k of keys) {
    const v = o[k];
    if (typeof v === 'string' && v.trim() !== '') return v;
    if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  }
  return null;
};

export const asRecord = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};

/** Unwrap {data|report|shop|kiosk|detail: {...}} envelopes. */
export const unwrap = (data: unknown): Record<string, unknown> => {
  const root = asRecord(data);
  for (const k of ['data', 'report', 'shop', 'kiosk', 'detail']) {
    if (root[k] && typeof root[k] === 'object' && !Array.isArray(root[k])) {
      return { ...root, ...asRecord(root[k]) };
    }
  }
  return root;
};

export function normalizeFeatureUse(shopRaw: unknown): FeatureUse[] {
  const o = asRecord(shopRaw);
  const features = asRecord(o.features ?? o.featureUsage ?? o.usage);
  const lastUsedMap = asRecord(o.featureLastUsedAt ?? o.lastUsedAt);
  return SHOP_FEATURES.map((key) => {
    let raw: unknown;
    for (const a of ALIASES[key]) {
      if (features[a] !== undefined) { raw = features[a]; break; }
    }
    let count: number | null = null;
    let lastUsedAt: string | null = null;
    if (typeof raw === 'number' || typeof raw === 'string') {
      count = numOrNull(raw);
    } else if (raw && typeof raw === 'object') {
      const fo = asRecord(raw);
      count = pickNum(fo, ['count', 'total', 'uses', 'used', 'orders']);
      lastUsedAt = pickStr(fo, ['lastUsedAt', 'lastUsed', 'lastAt', 'updatedAt']);
    }
    if (!lastUsedAt) {
      for (const a of ALIASES[key]) {
        const v = lastUsedMap[a];
        if (typeof v === 'string' && v.trim() !== '') { lastUsedAt = v; break; }
      }
    }
    return { key, label: SHOP_FEATURE_LABELS[key], count, lastUsedAt };
  });
}

export const formatWhen = (iso: string | null): string => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('bn-BD', {
    day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit',
  });
};
