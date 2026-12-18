'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiClient } from '@/lib/apiClient';

/**
 * Site-wide admin controls consumed tolerantly (backend contract may
 * land in stages):
 *
 *   GET   /v1/pricing  -> { ..., basePrices, design, document,
 *                           services, banner }
 *   GET   /v1/config   -> flat row + designPrices/documentPrices/
 *                         services/banner (fallback read)
 *   PATCH /v1/config   (admin) { bwPrice, colorPrice, photo4RPrice,
 *                         paperThreshold, designPrices, documentPrices,
 *                         services, banner }
 *
 * Exact backend shapes:
 *   services: { photo, upload, design, document, templates, suit }
 *             booleans (suit defaults OFF — suit assets are
 *             placeholders, must not sell). Frontend 'print' maps to
 *             backend 'upload'; search/track are always on.
 *   banner:   { title, text, active }
 *
 * Graceful degradation: if the backend is unreachable or does not know
 * these fields yet, customers see every service except suit and no
 * banner — never a broken page. Admin saves are verified by re-reading
 * the config, so a backend that silently ignores a field is reported
 * honestly instead of a fake "saved".
 */

export type ServiceKey =
  | 'photo'
  | 'design'
  | 'document'
  | 'print'
  | 'templates'
  | 'search'
  | 'track'
  | 'suit';

export const SERVICE_KEYS: ServiceKey[] = [
  'photo',
  'design',
  'document',
  'print',
  'templates',
  'search',
  'track',
  'suit',
];

export const SERVICE_LABELS: Record<ServiceKey, string> = {
  photo: 'AI ফটো স্টুডিও',
  design: 'ডিজাইন স্টুডিও',
  document: 'ডকুমেন্ট সার্ভিস',
  print: 'ফাইল প্রিন্ট',
  templates: 'টেমপ্লেট',
  search: 'পুরনো কাজ খোঁজুন',
  track: 'অর্ডার দেখুন',
  suit: 'স্যুট / পোশাক বদল (ছবি)',
};

export type ServiceToggles = Record<ServiceKey, boolean>;

/** Suit is OFF until an admin explicitly turns it on. */
export const DEFAULT_SERVICES: ServiceToggles = {
  photo: true,
  design: true,
  document: true,
  print: true,
  templates: true,
  search: true,
  track: true,
  suit: false,
};

export interface HomeBanner {
  enabled: boolean;
  title: string;
  subtitle: string;
  ctaLabel: string;
  ctaHref: string;
  imageUrl: string;
}

export const EMPTY_BANNER: HomeBanner = {
  enabled: false,
  title: '',
  subtitle: '',
  ctaLabel: '',
  ctaHref: '',
  imageUrl: '',
};

export interface SiteConfig {
  services: ServiceToggles;
  banner: HomeBanner;
  /** Raw config object as the backend sent it (admin verification). */
  raw: Record<string, unknown> | null;
  /** 'backend' when a config endpoint answered, else safe defaults. */
  source: 'backend' | 'default';
}

const asRecord = (v: unknown): Record<string, unknown> | null =>
  v && typeof v === 'object' && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : null;

const asBool = (v: unknown): boolean | undefined =>
  typeof v === 'boolean' ? v : undefined;

export function normalizeServices(raw: Record<string, unknown> | null): ServiceToggles {
  const out: ServiceToggles = { ...DEFAULT_SERVICES };
  if (!raw) return out;

  const map =
    asRecord(raw.services) ??
    asRecord(raw.serviceToggles) ??
    asRecord(raw.enabledServices) ??
    asRecord(raw.serviceEnabled);
  if (map) {
    for (const key of SERVICE_KEYS) {
      const v = asBool(map[key]);
      if (v !== undefined) out[key] = v;
    }
    // Backend key for file printing is 'upload'.
    const upload = asBool(map.upload);
    if (upload !== undefined) out.print = upload;
  }
  // Array shapes: enabledServices: ['photo', ...] / disabledServices.
  if (Array.isArray(raw.enabledServices)) {
    const enabled = new Set(raw.enabledServices.map(String));
    for (const key of SERVICE_KEYS) out[key] = enabled.has(key);
  }
  if (Array.isArray(raw.disabledServices)) {
    for (const key of raw.disabledServices.map(String)) {
      if ((SERVICE_KEYS as string[]).includes(key)) {
        out[key as ServiceKey] = false;
      }
    }
  }
  const suit = asBool(raw.suitEnabled) ?? asBool(raw.suitServiceEnabled);
  if (suit !== undefined) out.suit = suit;
  return out;
}

export function normalizeBanner(raw: Record<string, unknown> | null): HomeBanner {
  if (!raw) return { ...EMPTY_BANNER };
  const candidate = raw.banner ?? raw.homeBanner ?? raw.offer ?? raw.homeOffer;
  if (typeof candidate === 'string') {
    return { ...EMPTY_BANNER, enabled: candidate.trim().length > 0, title: candidate };
  }
  const b = asRecord(candidate);
  if (!b) return { ...EMPTY_BANNER };
  const title = String(b.title ?? b.heading ?? b.text ?? '');
  return {
    enabled: asBool(b.enabled) ?? asBool(b.active) ?? title.trim().length > 0,
    title,
    subtitle: String(b.text ?? b.subtitle ?? b.description ?? b.subtext ?? ''),
    ctaLabel: String(b.ctaLabel ?? b.ctaText ?? b.buttonLabel ?? ''),
    ctaHref: String(b.ctaHref ?? b.ctaUrl ?? b.href ?? b.link ?? ''),
    imageUrl: String(b.imageUrl ?? b.image ?? ''),
  };
}

export function normalizeSiteConfig(data: unknown): SiteConfig {
  // Some backends wrap: { config: {...} } / { data: {...} }.
  const root = asRecord(data);
  const raw = asRecord(root?.config) ?? asRecord(root?.data) ?? root;
  return {
    services: normalizeServices(raw),
    banner: normalizeBanner(raw),
    raw,
    source: raw ? 'backend' : 'default',
  };
}

const CACHE_MS = 60_000;
let cache: { at: number; config: SiteConfig } | null = null;
let inflight: Promise<SiteConfig> | null = null;

async function fetchSiteConfigUncached(): Promise<SiteConfig> {
  for (const path of ['/v1/pricing', '/v1/config']) {
    try {
      const res = await apiClient.get(path, { timeout: 10_000 });
      const config = normalizeSiteConfig(res.data);
      if (config.source === 'backend') return config;
    } catch {
      // Try the next shape; defaults below keep the page working.
    }
  }
  return {
    services: { ...DEFAULT_SERVICES },
    banner: { ...EMPTY_BANNER },
    raw: null,
    source: 'default',
  };
}

export function fetchSiteConfig(force = false): Promise<SiteConfig> {
  if (!force && cache && Date.now() - cache.at < CACHE_MS) {
    return Promise.resolve(cache.config);
  }
  if (!inflight) {
    inflight = fetchSiteConfigUncached()
      .then((config) => {
        cache = { at: Date.now(), config };
        return config;
      })
      .finally(() => {
        inflight = null;
      });
  }
  return inflight;
}

/** Drop the cache after an admin save so customer pages re-read. */
export function invalidateSiteConfig(): void {
  cache = null;
}

export interface UseSiteConfig {
  config: SiteConfig;
  /** True until the first fetch settles (defaults are shown meanwhile). */
  loading: boolean;
  isEnabled: (key: ServiceKey) => boolean;
  refresh: () => void;
}

export function useSiteConfig(): UseSiteConfig {
  const [config, setConfig] = useState<SiteConfig>(
    () =>
      cache?.config ?? {
        services: { ...DEFAULT_SERVICES },
        banner: { ...EMPTY_BANNER },
        raw: null,
        source: 'default',
      },
  );
  const [loading, setLoading] = useState(!cache);

  const load = useCallback((force: boolean) => {
    fetchSiteConfig(force)
      .then(setConfig)
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load(false);
  }, [load]);

  return {
    config,
    loading,
    isEnabled: (key) => config.services[key] !== false,
    refresh: () => load(true),
  };
}
