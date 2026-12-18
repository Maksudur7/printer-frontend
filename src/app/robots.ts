import { MetadataRoute } from 'next';
import { env } from '@/lib/env';

export default function robots(): MetadataRoute.Robots {
  const baseUrl = env.APP_URL;

  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        // Transactional/private routes carry orderId/token/phone in
        // the URL — keep them out of indexes entirely.
        disallow: [
          '/admin/',
          '/api/',
          '/checkout',
          '/track',
          '/payment/',
          '/history',
          '/search',
        ],
      },
    ],
    // Omit when the public URL is not configured — never localhost.
    ...(baseUrl ? { sitemap: `${baseUrl}/sitemap.xml` } : {}),
  };
}
