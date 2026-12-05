import type { MetadataRoute } from 'next';

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? 'https://haforis.com').replace(/\/+$/, '');

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: ['/', '/ve', '/privacidad'],
      disallow: ['/admin', '/app', '/api', '/activate-plan', '/onboarding', '/login'],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
