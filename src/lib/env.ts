const configuredApiUrl = process.env.NEXT_PUBLIC_API_URL?.trim().replace(/\/+$/, '');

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
  SUPPORT_PHONE: process.env.NEXT_PUBLIC_SUPPORT_PHONE || '',
  SUPPORT_EMAIL: process.env.NEXT_PUBLIC_SUPPORT_EMAIL || '',
};
