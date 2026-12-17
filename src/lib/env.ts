export const env = {
  API_URL: (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/+$/, ''),
  // Browser always goes through the backend proxy; the AI service and its
  // API key are server-side only and never exposed to customers.
  AI_VISION_USE_PROXY: true,
  // Optional real support contacts; empty = hide (never show a fake number).
  SUPPORT_PHONE: process.env.NEXT_PUBLIC_SUPPORT_PHONE || '',
  SUPPORT_EMAIL: process.env.NEXT_PUBLIC_SUPPORT_EMAIL || '',
};
