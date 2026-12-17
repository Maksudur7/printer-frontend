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
}

const CACHE_MS = 60_000;
let cache: { at: number; table: PricingTable } | null = null;
let inflight: Promise<PricingTable> | null = null;

export function fetchPricing(force = false): Promise<PricingTable> {
  if (!force && cache && Date.now() - cache.at < CACHE_MS) {
    return Promise.resolve(cache.table);
  }
  if (!inflight) {
    inflight = apiClient
      .get<PricingTable>('/v1/pricing')
      .then((res) => {
        cache = { at: Date.now(), table: res.data };
        return res.data;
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
