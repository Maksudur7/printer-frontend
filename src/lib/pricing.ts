'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiClient } from '@/lib/apiClient';
import { useOrderStore } from '@/store/useOrderStore';

/**
 * Server price table (GET /v1/pricing). Displayed prices must come from
 * here — the same numbers the backend charges — never from a hardcoded
 * copy in the page. While loading or on error, pages show an honest
 * loading/error state instead of a stale price.
 *
 * Shop-aware: when the customer arrived via a shop QR (?kiosk=<deviceId>,
 * or the kiosk id stored from an earlier page), the table is fetched as
 * GET /v1/pricing?kiosk=<deviceId> so per-shop price overrides and the
 * shop's active payment methods apply. No kiosk known -> global table.
 */

/** Payment methods a shop can enable (backend contract). CARD is the
 *  gateway card/bank option (SSLCommerz) in checkout terms. */
export type ShopPaymentMethod = 'CASH' | 'BKASH' | 'NAGAD' | 'CARD';

/** Cash first: BD customers trust paying at the known shop. */
export const SHOP_PAYMENT_METHODS: ShopPaymentMethod[] = [
  'CASH', 'BKASH', 'NAGAD', 'CARD',
];

export const SHOP_PAYMENT_LABELS: Record<ShopPaymentMethod, string> = {
  CASH: 'দোকানে নগদ',
  BKASH: 'বিকাশ',
  NAGAD: 'নগদ',
  CARD: 'কার্ড / ব্যাংক',
};

/** Defensive: unknown/missing list -> null (caller falls back to all).
 *  A present list is filtered to known methods, deduped, cash first. */
export function normalizePaymentMethods(raw: unknown): ShopPaymentMethod[] | null {
  if (!Array.isArray(raw)) return null;
  const seen = new Set<ShopPaymentMethod>();
  for (const v of raw) {
    const m = String(v).toUpperCase();
    const method = m === 'SSLCOMMERZ' || m === 'STRIPE' ? 'CARD' : m;
    if ((SHOP_PAYMENT_METHODS as string[]).includes(method)) {
      seen.add(method as ShopPaymentMethod);
    }
  }
  if (seen.size === 0) return null;
  return SHOP_PAYMENT_METHODS.filter((m) => seen.has(m));
}

/** Shop features an admin can lock per shop. */
export type ShopFeature = 'photo' | 'upload' | 'design' | 'document' | 'template' | 'reprint';

export const SHOP_FEATURES: ShopFeature[] = [
  'photo', 'upload', 'design', 'document', 'template', 'reprint',
];

export const SHOP_FEATURE_LABELS: Record<ShopFeature, string> = {
  photo: 'ছবি',
  upload: 'আপলোড প্রিন্ট',
  design: 'ডিজাইন',
  document: 'ডকুমেন্ট',
  template: 'টেমপ্লেট',
  reprint: 'আবার প্রিন্ট',
};

const FEATURE_ALIASES: Record<string, ShopFeature> = {
  photo: 'photo', photos: 'photo', photostudio: 'photo',
  upload: 'upload', uploads: 'upload', print: 'upload', fileprint: 'upload',
  design: 'design', designs: 'design',
  document: 'document', documents: 'document', doc: 'document',
  template: 'template', templates: 'template',
  reprint: 'reprint', reprints: 'reprint',
};

const asFeature = (v: unknown): ShopFeature | null =>
  FEATURE_ALIASES[String(v).toLowerCase().replace(/[^a-z]/g, '')] ?? null;

/**
 * Locked features from any of the shapes the backend may use:
 * lockedFeatures: ['photo'], locks: { features: {photo: true} },
 * locks: { featureLocks: {...} }, featureLocks: {...}.
 */
export function normalizeLockedFeatures(...sources: unknown[]): ShopFeature[] {
  const locked = new Set<ShopFeature>();
  const visit = (raw: unknown) => {
    if (!raw) return;
    if (Array.isArray(raw)) {
      for (const v of raw) {
        const f = asFeature(v);
        if (f) locked.add(f);
      }
      return;
    }
    if (typeof raw === 'object') {
      const o = raw as Record<string, unknown>;
      visit(o.lockedFeatures);
      visit(o.features);
      visit(o.featureLocks);
      for (const [k, v] of Object.entries(o)) {
        const f = asFeature(k);
        if (f && v === true) locked.add(f);
      }
    }
  };
  sources.forEach(visit);
  return SHOP_FEATURES.filter((f) => locked.has(f));
}

const truthy = (...vals: unknown[]): boolean => vals.some((v) => v === true);

export interface ShopInfo {
  deviceId: string;
  name: string;
  /** Whole shop locked by admin: customers cannot order. */
  locked: boolean;
  lockedFeatures: ShopFeature[];
  /** false: the shop PC is not connected just now. */
  online: boolean;
  /** What the shop's printers can do; null = not known, offer all. */
  printOptions: { papers: PaperOption[] } | null;
}

export interface PaperOption {
  id: string;
  color: boolean;
  /** Two-sided, for a black and white job. */
  duplex: boolean;
  colorDuplex: boolean;
}

export interface PricingTable {
  currency: string;
  updatedAt: string | null;
  print: { bwPerPage: number; colorPerPage: number };
  photo: {
    base4RPrice: number;
    presets: Record<string, {
      preset: string;
      unitPrice: number;
      multiplier: number;
      sheetSize: string;
      photoType: string;
    }>;
  };
  design: Record<string, {
    serviceType: string;
    unitPrice: number;
    doubleSideUnitPrice: number;
    paperSize: string;
    minQuantity: number;
    minTotal: number;
  }>;
  document: Record<string, {
    docType: string;
    unitPricePerPage: number;
    colorUnitPricePerPage: number;
  }>;
  /** Raw editable base prices (admin page) + home services/banner. */
  basePrices?: {
    bwPrice: number;
    colorPrice: number;
    photo4RPrice: number;
    visitingCard100: number;
    design: Record<string, number>;
    document: Record<string, number>;
  };
  services?: Record<string, boolean>;
  banner?: { title: string; text: string; active: boolean };
  /** Shop context when fetched with ?kiosk= (absent on old backend). */
  paymentMethods?: ShopPaymentMethod[] | null;
  /** Subset of paymentMethods that can take money right now; may be
   *  empty. null = backend did not say (older backend). */
  availablePaymentMethods?: ShopPaymentMethod[] | null;
  shop?: ShopInfo | null;
}

/** Bengali labels for design/document base-price keys (admin pages). */
export const DESIGN_PRICE_LABELS: Record<string, string> = {
  VISITING_CARD: 'ভিজিটিং কার্ড',
  ID_CARD_STUDENT: 'ছাত্র আইডি কার্ড',
  ID_CARD_OFFICE: 'অফিস আইডি কার্ড',
  BANNER: 'ব্যানার',
  POSTER: 'পোস্টার',
  LEAFLET: 'লিফলেট',
  WEDDING_CARD: 'বিয়ের কার্ড',
  MILAD_CARD: 'মিলাদ কার্ড',
  CASH_MEMO: 'ক্যাশ মেমো',
  INVOICE: 'ইনভয়েস',
};

export const DOCUMENT_PRICE_LABELS: Record<string, string> = {
  CV_RESUME: 'CV / রেজুমে',
  BIODATA: 'বায়োডাটা',
  LEGAL_DEED: 'দলিল',
  AFFIDAVIT: 'হলফনামা',
  GENERAL_TYPING: 'সাধারণ টাইপিং',
  GOVT_FORM: 'সরকারি ফরম',
};

const CACHE_MS = 60_000;
/** Cache is per shop: a global table must never serve a shop page
 *  (or the reverse) once overrides exist. Key '' = global. */
const cache = new Map<string, { at: number; table: PricingTable }>();
const inflight = new Map<string, Promise<PricingTable>>();

export function invalidatePricingCache(): void {
  cache.clear();
}

/** Kiosk deviceId for pricing: URL ?kiosk=/?deviceId= wins, then the
 *  stored kiosk from the QR landing / earlier pages. */
export function resolveKioskId(): string | null {
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    const fromUrl = params.get('kiosk') || params.get('deviceId');
    if (fromUrl) return fromUrl;
  }
  const s = useOrderStore.getState();
  return s.kioskDeviceId || s.kioskId || null;
}

const isNum = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v);

/** Absent (older backend) or malformed = unknown, never "nothing". */
function normalizePrintOptions(value: unknown): ShopInfo['printOptions'] {
  const papers = (value as { papers?: unknown } | null | undefined)?.papers;
  if (!Array.isArray(papers)) return null;
  const valid = papers.filter(
    (p): p is PaperOption => !!p && typeof (p as PaperOption).id === 'string');
  return valid.length ? { papers: valid } : null;
}

/** A 200 with the wrong body (proxy HTML, stale backend, ...) must be an
 *  honest error, not a crash on pricing.print.bwPerPage downstream. */
function assertPricingTable(data: unknown): PricingTable {
  const t = data as PricingTable | null;
  if (
    !t || typeof t !== 'object' ||
    !isNum(t.print?.bwPerPage) || !isNum(t.print?.colorPerPage) ||
    !isNum(t.photo?.base4RPrice) || !t.photo?.presets ||
    !t.design || typeof t.design !== 'object' ||
    !t.document || typeof t.document !== 'object'
  ) {
    throw new Error('Invalid pricing response');
  }
  t.paymentMethods = normalizePaymentMethods(t.paymentMethods);
  // Unlike the list above, an empty list here is a real answer.
  t.availablePaymentMethods = Array.isArray(t.availablePaymentMethods)
    ? normalizePaymentMethods(t.availablePaymentMethods) ?? []
    : null;
  const raw = t as unknown as Record<string, unknown>;
  const shop = raw.shop as Record<string, unknown> | null | undefined;
  const locks = (shop?.locks ?? raw.locks) as Record<string, unknown> | undefined;
  t.shop = shop && typeof shop.deviceId === 'string'
    ? {
        deviceId: shop.deviceId,
        name: typeof shop.name === 'string' ? shop.name : shop.deviceId,
        locked: truthy(
          shop.locked, shop.shopLocked, shop.isLocked,
          locks?.shopLocked, locks?.locked, locks?.shop,
          raw.locked, raw.shopLocked,
        ),
        lockedFeatures: normalizeLockedFeatures(shop, locks, raw),
        online: shop.online !== false,
        printOptions: normalizePrintOptions(shop.printOptions),
      }
    : null;
  return t;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** One attempt used to be all-or-nothing: a backend cold start
 *  (Render/Railway free tier, >30s) or a transient drop left the bill on
 *  'দাম জানা যাচ্ছে না' with payment disabled until manual retry.
 *  Retry network/5xx failures with backoff (~50s total window);
 *  a real 4xx (e.g. stale backend without /v1/pricing) fails fast. */
async function fetchPricingWithRetry(kioskId: string | null): Promise<PricingTable> {
  const delaysMs = [0, 1000, 2500, 5000];
  let lastError: unknown;
  for (const delay of delaysMs) {
    if (delay) await sleep(delay);
    try {
      const res = await apiClient.get<PricingTable>('/v1/pricing', {
        params: kioskId ? { kiosk: kioskId } : undefined,
        timeout: 10_000,
      });
      return assertPricingTable(res.data);
    } catch (err) {
      lastError = err;
      const status = (err as { status?: number })?.status;
      if (status && status >= 400 && status < 500 && status !== 408 && status !== 429) {
        throw err;
      }
    }
  }
  throw lastError;
}

/**
 * @param kioskId undefined = resolve from URL/store (customer pages);
 *                null = global table explicitly (admin settings);
 *                string = that shop's table.
 */
export function fetchPricing(
  force = false,
  kioskId?: string | null,
): Promise<PricingTable> {
  const id = kioskId === undefined ? resolveKioskId() : kioskId;
  const key = id ?? '';
  const hit = cache.get(key);
  if (!force && hit && Date.now() - hit.at < CACHE_MS) {
    return Promise.resolve(hit.table);
  }
  let pending = inflight.get(key);
  if (!pending) {
    pending = fetchPricingWithRetry(id)
      .then((table) => {
        cache.set(key, { at: Date.now(), table });
        return table;
      })
      .finally(() => {
        inflight.delete(key);
      });
    inflight.set(key, pending);
  }
  return pending;
}

export interface UsePricing {
  pricing: PricingTable | null;
  loading: boolean;
  error: boolean;
  retry: () => void;
  /** Active payment methods for this shop, cash first.
   *  null = backend did not say -> caller shows all methods. */
  paymentMethods: ShopPaymentMethod[] | null;
  shop: ShopInfo | null;
  kioskId: string | null;
  /** Admin locked this shop: block ordering UI. False when unknown. */
  shopLocked: boolean;
  lockedFeatures: ShopFeature[];
  isFeatureLocked: (f: ShopFeature) => boolean;
}

export function usePricing(kioskIdArg?: string | null): UsePricing {
  // First render must match the server HTML (no window URL, no price
  // cache there), otherwise React throws a hydration error. The kiosk id
  // and the (possibly cached) table are resolved right after mount.
  const [mounted, setMounted] = useState(false);
  const [resolvedKioskId, setResolvedKioskId] = useState<string | null>(null);
  const kioskId = kioskIdArg === undefined ? resolvedKioskId : kioskIdArg;
  const [pricing, setPricing] = useState<PricingTable | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    setResolvedKioskId(resolveKioskId());
    setMounted(true);
  }, []);

  // The QR landing stores the kiosk id after mount on some pages;
  // follow it so prices switch to that shop's table.
  useEffect(() => {
    if (kioskIdArg !== undefined) return;
    return useOrderStore.subscribe(() => setResolvedKioskId((prev) => {
      const next = resolveKioskId();
      return next === prev ? prev : next;
    }));
  }, [kioskIdArg]);

  const load = useCallback((force: boolean, id: string | null) => {
    setLoading(true);
    setError(false);
    fetchPricing(force, id)
      .then((table) => setPricing(table))
      .catch(() => {
        // No stale fallback: drop any cached table so no old price shows.
        cache.delete(id ?? '');
        setPricing(null);
        setError(true);
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!mounted) return;
    load(false, kioskId);
  }, [load, kioskId, mounted]);

  return {
    pricing,
    loading,
    error,
    retry: () => load(true, kioskId),
    paymentMethods: pricing?.paymentMethods ?? null,
    shop: pricing?.shop ?? null,
    kioskId,
    shopLocked: pricing?.shop?.locked ?? false,
    lockedFeatures: pricing?.shop?.lockedFeatures ?? [],
    isFeatureLocked: (f) =>
      (pricing?.shop?.locked ?? false) ||
      (pricing?.shop?.lockedFeatures ?? []).includes(f),
  };
}

/** ৳ display: whole taka without decimals, poisha kept when present. */
export function formatBdt(amount: number): string {
  const rounded = Math.round(amount * 100) / 100;
  return `৳${Number.isInteger(rounded) ? rounded : rounded.toFixed(2)}`;
}
