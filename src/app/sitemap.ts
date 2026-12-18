import { MetadataRoute } from 'next';

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = (process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000').replace(/\/+$/, '');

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
    { path: '/documents/cv', changeFrequency: 'weekly', priority: 0.7 },
    { path: '/documents/legal', changeFrequency: 'weekly', priority: 0.7 },
    { path: '/terms', changeFrequency: 'monthly', priority: 0.3 },
    { path: '/privacy', changeFrequency: 'monthly', priority: 0.3 },
  ];

  return pages.map(({ path, changeFrequency, priority }) => ({
    url: `${baseUrl}${path}`,
    changeFrequency,
    priority,
  }));
}
