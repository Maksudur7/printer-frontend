export const env = {
  API_URL: (() => {
    const url = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';
    return url.replace(/\/+$/, '');
  })(),
  AI_VISION_URL: (() => {
    const url = process.env.NEXT_PUBLIC_AI_VISION_URL || 'http://localhost:8000';
    return url.replace(/\/+$/, '');
  })(),
  AI_VISION_USE_PROXY: process.env.NEXT_PUBLIC_AI_VISION_USE_PROXY === 'true',
};
