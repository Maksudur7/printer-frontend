import { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  const baseUrl = (process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000').replace(/\/+$/, '');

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
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
