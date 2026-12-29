import { MetadataRoute } from 'next';
import { env } from '@/lib/env';

export default function sitemap(): MetadataRoute.Sitemap {
  // Unset/invalid/localhost-in-production: emit no URLs rather than
  // a sitemap pointing at localhost. Set NEXT_PUBLIC_APP_URL in the
  // hosting env and redeploy (env.ts warns at build time).
  const baseUrl = env.APP_URL;
  if (!baseUrl) return [];

  // Public service pages only. Transactional routes (checkout, track,
  // payment, history, search) carry orderId/token/phone in the URL and
  // are disallowed in robots.ts — never list them here. No lastModified:
  // stamping "now" on every request fakes freshness we cannot prove.
  const pages: { path: string; changeFrequency: 'daily' | 'weekly' | 'monthly'; priority: number }[] = [
    { path: '', changeFrequency: 'daily', priority: 1.0 },
    { path: '/upload', changeFrequency: 'weekly', priority: 0.9 },
    { path: '/photo-studio', changeFrequency: 'weekly', priority: 0.8 },
    { path: '/design', changeFrequency: 'weekly', priority: 0.8 },
    { path: '/templates', changeFrequency: 'weekly', priority: 0.8 },
    { path: '/for-shops', changeFrequency: 'monthly', priority: 0.8 },
    { path: '/contact', changeFrequency: 'monthly', priority: 0.4 },
    { path: '/refund', changeFrequency: 'monthly', priority: 0.3 },
    { path: '/terms', changeFrequency: 'monthly', priority: 0.3 },
    { path: '/privacy', changeFrequency: 'monthly', priority: 0.3 },
  ];

  return pages.map(({ path, changeFrequency, priority }) => ({
    url: `${baseUrl}${path}`,
    changeFrequency,
    priority,
  }));
}
