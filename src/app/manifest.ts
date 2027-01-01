import type { MetadataRoute } from 'next';

/** Lets a returning customer keep SmartPrint on the home screen. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'SmartPrint — দোকানে সহজ প্রিন্ট',
    short_name: 'SmartPrint',
    description: 'ফোন থেকে ফাইল বা ছবি দিন, পাশের দোকান থেকে প্রিন্ট নিন।',
    lang: 'bn',
    start_url: '/',
    display: 'standalone',
    background_color: '#f6f7f4',
    theme_color: '#468432',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icon-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
