'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiClient } from '@/lib/apiClient';

/**
 * Server price table (GET /v1/pricing). Displayed prices must come from
 * here — the same numbers the backend charges — never from a hardcoded
 * copy in the page. While loading or on error, pages show an honest
 * loading/error state instead of a stale price.
 */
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
}

const CACHE_MS = 60_000;
let cache: { at: number; table: PricingTable } | null = null;
let inflight: Promise<PricingTable> | null = null;

const isNum = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v);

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
  return t;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** One attempt used to be all-or-nothing: a backend cold start
 *  (Render/Railway free tier, >30s) or a transient drop left the bill on
 *  'দাম জানা যাচ্ছে না' with payment disabled until manual retry.
 *  Retry network/5xx failures with backoff (~50s total window);
 *  a real 4xx (e.g. stale backend without /v1/pricing) fails fast. */
async function fetchPricingWithRetry(): Promise<PricingTable> {
  const delaysMs = [0, 1000, 2500, 5000];
  let lastError: unknown;
  for (const delay of delaysMs) {
    if (delay) await sleep(delay);
    try {
      const res = await apiClient.get<PricingTable>('/v1/pricing', {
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

export function fetchPricing(force = false): Promise<PricingTable> {
  if (!force && cache && Date.now() - cache.at < CACHE_MS) {
    return Promise.resolve(cache.table);
  }
  if (!inflight) {
    inflight = fetchPricingWithRetry()
      .then((table) => {
        cache = { at: Date.now(), table };
        return table;
      })
      .finally(() => {
        inflight = null;
      });
  }
  return inflight;
}

export interface UsePricing {
  pricing: PricingTable | null;
  loading: boolean;
  error: boolean;
  retry: () => void;
}

export function usePricing(): UsePricing {
  const [pricing, setPricing] = useState<PricingTable | null>(cache?.table ?? null);
  const [loading, setLoading] = useState(!cache);
  const [error, setError] = useState(false);

  const load = useCallback((force: boolean) => {
    setLoading(true);
    setError(false);
    fetchPricing(force)
      .then((table) => setPricing(table))
      .catch(() => {
        // No stale fallback: drop any cached table so no old price shows.
        cache = null;
        setPricing(null);
        setError(true);
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load(false);
  }, [load]);

  return { pricing, loading, error, retry: () => load(true) };
}

/** ৳ display: whole taka without decimals, poisha kept when present. */
export function formatBdt(amount: number): string {
  const rounded = Math.round(amount * 100) / 100;
  return `৳${Number.isInteger(rounded) ? rounded : rounded.toFixed(2)}`;
}
