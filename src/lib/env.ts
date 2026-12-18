const configuredApiUrl = process.env.NEXT_PUBLIC_API_URL?.trim().replace(/\/+$/, '');

/**
 * Public site URL (NEXT_PUBLIC_APP_URL), validated: only an absolute
 * http(s) URL counts, and a localhost URL in a production build is
 * treated as unset — sitemap/OG/canonical must never point at
 * localhost in production (they omit the URL instead). In dev,
 * localhost is fine.
 */
function publicAppUrl(): string {
  const raw = process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/+$/, '');
  if (!raw) return '';
  try {
    const url = new URL(raw);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return '';
    const isLocal =
      url.hostname === 'localhost' ||
      url.hostname === '127.0.0.1' ||
      url.hostname === '::1';
    if (isLocal && process.env.NODE_ENV === 'production') return '';
    return raw;
  } catch {
    return '';
  }
}

export const env = {
  // Default: same-origin '/api' proxy (see rewrites in next.config.ts,
  // which forwards to API_URL / http://localhost:5000 server-side).
  // The old default 'http://localhost:5000' was baked into the browser
  // bundle, so on a customer's phone (QR flow) or a deployed frontend
  // "localhost" meant the phone itself -> every price fetch failed with
  // 'দাম জানা যাচ্ছে না' and payment stayed disabled. Same-origin also
  // removes CORS from the customer path entirely.
  // Set NEXT_PUBLIC_API_URL only to talk to a backend directly.
  API_URL: configuredApiUrl || '/api',
  // Browser always goes through the backend proxy; the AI service and its
  // API key are server-side only and never exposed to customers.
  AI_VISION_USE_PROXY: true,
  // Optional real support contacts; empty = hide (never show a fake number).
  SUPPORT_PHONE: process.env.NEXT_PUBLIC_SUPPORT_PHONE?.trim() || '',
  SUPPORT_EMAIL: process.env.NEXT_PUBLIC_SUPPORT_EMAIL?.trim() || '',
  // '' when unset/invalid/localhost-in-prod: callers omit, never guess.
  APP_URL: publicAppUrl(),
  // Optional, zero-cost when unset: funnel analytics + error reporting
  // endpoints (see src/lib/analytics.ts). No SDK, no PII.
  ANALYTICS_ENDPOINT: process.env.NEXT_PUBLIC_ANALYTICS_ENDPOINT?.trim() || '',
  ERROR_ENDPOINT: process.env.NEXT_PUBLIC_ERROR_ENDPOINT?.trim() || '',
};

if (process.env.NODE_ENV === 'production') {
  // Build-time (server) and first-load (browser) warning, once per
  // process/bundle: launch config gaps must be visible, not silent.
  const missing: string[] = [];
  if (!env.APP_URL) missing.push('NEXT_PUBLIC_APP_URL (sitemap/OG/canonical omitted)');
  if (!env.SUPPORT_PHONE && !env.SUPPORT_EMAIL) {
    missing.push('NEXT_PUBLIC_SUPPORT_PHONE / NEXT_PUBLIC_SUPPORT_EMAIL (support contact hidden)');
  }
  if (missing.length > 0) {
    console.warn(
      `[SmartPrint] Production env not set: ${missing.join('; ')}. ` +
        'Set them in the hosting env (Vercel) and redeploy — see .env.example.',
    );
  }
}
